import {frequencies,standardFrequencies,threshold,audioDate,parseAudiogram,pointCount,projectPoint,drawAudiogram} from './audiogram.js'
import {readAudiogramFile} from './read.js'
const promptText="Retranscris uniquement les seuils réellement mesurés en audiométrie tonale par conduction aérienne en dB HL. Indique la date réelle de l'examen (AAAA-MM-JJ) sur une ligne « Date de l'examen : ». Puis un tableau Markdown : Fréquence (Hz) | OD (dB HL) | OG (dB HL). Une ligne par fréquence mesurée. Ne devine aucun point illisible, n'interpole rien, laisse vide toute case non mesurée, non répondue ou ambiguë. N'inclus ni conduction osseuse, ni audiométrie vocale, ni identité. Si un graphique est illisible, indique-le sans inventer de valeurs."
export function createAudioModule({esc,icon,today,show,redraw,active}){
 let stage=1,method='file',rows={},date='',raw='',pages=[],pageIndex=0,all=false,verified=false,busy=false,notice='',warnings=[],cal=null,pending=null,pointing=false,ear='right',exportFile=null,exportVersion=0
 const hasDraft=()=>!!(pointCount(rows)||date||raw.trim()||pages.length||Object.values(rows).some(r=>Object.values(r).some(v=>String(v??'').trim())))
 const button=(action,label,cls='',ico='')=>`<button data-audio="${action}" type="button" class="${cls}">${ico?icon(ico):''}${label}</button>`
 const options=(list,selected)=>list.map(v=>`<option value="${v}" ${v===selected?'selected':''}>${v}</option>`).join('')
 const selected=()=>pages[pageIndex]
 const refresh=(top=false)=>{if(active())redraw(top)}
 function message(s){notice=s;const n=document.querySelector('#audio-notice');if(n)n.textContent=s}
 function changed(){verified=false;exportFile=null;exportVersion++;const v=document.querySelector('#audio-verified');if(v)v.checked=false;const c=document.querySelector('#audio-count');if(c)c.textContent=pointCount(rows)+' point(s)';draw()}
 function draw(){const canvas=document.querySelector('#audio-chart');if(canvas)drawAudiogram(canvas,rows,date,{exporting:stage===3})}
 const modeButtons=()=>`<div class="tabs">${[['file','Scan IA locale'],['edit','Saisie manuelle'],['paste','Coller texte / IA']].map(([m,t])=>`<button data-audio="mode-${m}" class="${method===m?'active':''}" aria-pressed="${method===m}">${icon(m)}<span>${t}</span></button>`).join('')}</div>`
 const table=()=>`<div class="stack"><label>Date de l’examen<input type="date" id="audio-date" value="${esc(date)}" max="${today()}"></label><p class="small">Recopiez les seuils tonals aériens réellement mesurés en dB HL. Laissez vide en l’absence de mesure ou de réponse.</p>
 <table class="audio-table"><thead><tr><th>Hz</th><th class="od">○ OD <small>Droite</small></th><th class="og">× OG <small>Gauche</small></th></tr></thead><tbody>${frequencies.filter(f=>all||standardFrequencies.includes(f)||rows[f]&&Object.values(rows[f]).some(v=>String(v??'').trim())).map(f=>`<tr><th scope="row">${f}</th>${['right','left'].map(side=>`<td><input data-threshold="${f}" data-side="${side}" aria-label="${side==='right'?'Oreille droite':'Oreille gauche'} ${f} Hz (dB HL)" inputmode="decimal" type="text" autocomplete="off" placeholder="—" value="${esc(rows[f]?.[side]??'')}" maxlength="7"></td>`).join('')}</tr>`).join('')}</tbody></table>
 ${button('all',all?'Réduire les fréquences':'Afficher toutes les fréquences','link','plus')}</div>`
 function intro(){
  return `<div class="page-heading audio-heading"><h1>Vos audiogrammes<br>pour <em>Apple Santé</em></h1><p>Importez un examen auditif, vérifiez les deux oreilles et préparez un audiogramme lisible dans Santé lorsque votre iPhone le permet.</p></div>
  <div class="steps">${['Importer','Vérifier','Exporter'].map((t,i)=>`<span class="${stage===i+1?'active':''}" ${stage===i+1?'aria-current="step"':''}><b>${i+1}</b>${t}</span>`).join('<hr>')}</div>`
 }
 function importView(){
  if(busy)return `<div class="drop"><span class="stamp">${icon('file')}</span><h2>Lecture de votre audiogramme…</h2><progress></progress><p id="audio-progress">Tout reste sur cet appareil.</p></div>`
  return modeButtons()+(method==='file'?`<div class="drop" id="audio-drop"><span class="stamp">${icon('upload')}</span><h2>Importez votre audiogramme</h2><p>PDF, JPG ou PNG · 35 Mo maximum</p><input hidden type="file" id="audio-file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png">${button('choose','Choisir un fichier','main')}</div>`
  :method==='edit'?`<div class="stack"><h2>Recopiez vos seuils auditifs</h2>${table()}${button('review','Vérifier mon audiogramme','main','right')}</div>`
  :`<div class="stack"><h2>Importez un tableau existant</h2><p>Utilisez les consignes avec votre IA locale si vous souhaitez faire transcrire un document. Puis collez son tableau ici.</p>${button('copy','Copier les consignes pour mon IA','secondary','paste')}<label>Tableau ou texte<textarea id="audio-raw" placeholder="Date de l’examen : AAAA-MM-JJ&#10;Fréquence (Hz) | OD (dB HL) | OG (dB HL)">${esc(raw)}</textarea></label>${button('parse','Importer les mesures','main','right')}</div>`)+
  (hasDraft()&&method!=='edit'?`<div class="actions audio-actions">${button('review','Reprendre mon audiogramme','secondary','right')}</div>`:'')+`<button data-audio="privacy" class="hint audio-privacy">${icon('shield')} Vos audiogrammes restent sur cet appareil.</button>`
 }
 function source(){
  if(!selected())return ''
  const markers=[cal?.a,cal?.b,pending?.p].filter(Boolean).map((p,i)=>`<i class="audio-marker" style="left:${p.x*100}%;top:${p.y*100}%">${i+1}</i>`).join('')
  return `<section class="audio-source stack"><div class="line"><h3>Document original</h3>${pages.length>1?`<label class="audio-page-select">Page<select id="audio-page">${options(pages.map((_,i)=>i+1),pageIndex+1)}</select></label>`:''}</div>
  <div class="audio-image ${pointing?'pointing':''}"><img id="audio-source-image" src="${selected().url}" alt="Document auditif importé">${markers}</div>
  ${button('pointing',pointing?'Fermer le pointage':'Relever les points sur le graphique','secondary','edit')}
  ${pointing?pointTools():''}
  ${selected().text.trim()?`<details><summary>Texte reconnu localement</summary><pre>${esc(selected().text)}</pre></details>`:''}</section>`
 }
 function pointTools(){
  const cfg=cal?.cfg||{low:250,high:8000,top:0,bottom:100}
  let instruction=!cal?'Choisissez deux intersections connues de la grille, puis lancez le calibrage.':!cal.a?`Touchez l’intersection ${cfg.low} Hz · ${cfg.top} dB HL.`:!cal.b?`Touchez l’intersection ${cfg.high} Hz · ${cfg.bottom} dB HL.`:'Touchez le centre d’un symbole de l’oreille sélectionnée sur la courbe.'
  return `<div class="audio-point-tools stack"><p class="small">Pour un graphique droit à échelle logarithmique en fréquence et linéaire en dB HL. Calibrez chaque graphique séparément. N’utilisez pas les symboles de conduction osseuse, masqués ou sans réponse.</p><div class="audio-config"><label>Hz à gauche<select id="audio-low">${options(frequencies,cfg.low)}</select></label><label>Hz à droite<select id="audio-high">${options(frequencies,cfg.high)}</select></label><label>dB en haut<input id="audio-top" type="number" value="${cfg.top}" min="-10" max="120" step="5"></label><label>dB en bas<input id="audio-bottom" type="number" value="${cfg.bottom}" min="-10" max="120" step="5"></label></div>
  ${button('calibrate',cal?'Recalibrer le graphique':'Calibrer le graphique','secondary')}
  <label>Oreille à relever<select id="audio-ear"><option value="right" ${ear==='right'?'selected':''}>Droite (OD)</option><option value="left" ${ear==='left'?'selected':''}>Gauche (OG)</option></select></label>
  <p class="good">${esc(instruction)}</p>
  ${pending?`<div class="audio-pending stack"><h3>Point estimé · à confirmer</h3><div class="grid"><label>Fréquence (Hz)<select id="audio-pending-hz">${options(frequencies,pending.frequency)}</select></label><label>Seuil (dB HL)<input id="audio-pending-db" value="${pending.db}" inputmode="decimal"></label></div>${button('addpoint','Confirmer ce point','main','check')}</div>`:''}</div>`
 }
 function verifyView(){
  return `<div class="stack"><div class="line"><h2>Vérifiez votre audiogramme</h2><span class="small" id="audio-count">${pointCount(rows)} point(s)</span></div>
  ${warnings.map(w=>`<p class="warn">${esc(w)}</p>`).join('')}${source()}${table()}
  <div class="audio-chart"><canvas id="audio-chart" aria-label="Courbes des seuils saisis"></canvas></div>
  <label class="check"><input id="audio-verified" type="checkbox" ${verified?'checked':''}>J’ai comparé les seuils et la date au document original.</label>
  <div class="actions">${button('back','Retour','secondary')}${button('prepare','Préparer l’audiogramme','main','right')}</div></div>`
 }
 function exportView(){
  return `<div class="stack"><h2>Votre audiogramme est prêt</h2><p class="good">${icon('check')}${pointCount(rows)} points vérifiés · ${esc(date.split('-').reverse().join('/'))}</p><div class="audio-chart"><canvas id="audio-chart" aria-label="Audiogramme préparé"></canvas></div>
  <p>Pour les audiogrammes, Safari ne peut pas écrire directement dans Apple Santé. Utilisez l’image ci-dessus avec la fonction d’import de Santé, lorsqu’elle est disponible sur votre iPhone.</p>
  ${button('share','Partager l’audiogramme','main','upload')}<div class="actions">${button('download','Enregistrer l’image','secondary','down')}${button('csv','Exporter les valeurs CSV','secondary','down')}</div>
  <details open><summary>Comment l’ajouter à Santé ?</summary><ol class="audio-instructions"><li>Depuis Santé, ouvrez Parcourir → Audition → Audiogramme ou Résultats de test d’audition.</li><li>Touchez Ajouter des données, puis choisissez l’import depuis Photos ou Fichiers si cette option est proposée.</li><li>Sélectionnez l’image et vérifiez les seuils et la date avant de confirmer. Sur certains iPhone, utilisez la fonction d’import dans les réglages des AirPods Pro compatibles.</li></ol><p class="small">La disponibilité varie selon iOS et le matériel. L’image n’est pas un certificat et son export ne confirme pas son ajout à Santé. Si l’import n’est pas disponible, la saisie manuelle dans Santé reste possible si proposée.</p></details>
  ${button('verify','Modifier les valeurs','secondary','edit')}</div>`
 }
 function html(){return intro()+`<section class="panel audio-panel" id="audio-module" aria-label="Audiogramme">${stage===1?importView():stage===2?verifyView():exportView()}<div id="audio-notice" class="audio-notice" role="status" aria-live="polite">${esc(notice)}</div>${hasDraft()&&!busy?`<div class="audio-reset">${button('reset','Effacer mon audiogramme','danger','trash')}</div>`:''}</section>`}
 function ingest(text,extra=''){
  const parsed=parseAudiogram(text);warnings=[...parsed.warnings];if(extra)warnings.push(extra)
  if(pointCount(parsed.rows)){
   if(pointCount(rows)&&!window.confirm('Remplacer les mesures du brouillon par celles de ce tableau ?'))return false
   rows=parsed.rows
   date=parsed.date||''
  }else warnings.push('Aucun tableau de seuils fiable reconnu. Relevez les points du graphique ou complétez le tableau manuellement.')
  if(!date&&parsed.date)date=parsed.date
  changed();return true
 }
 async function fileRead(file){
  if(!file||busy)return
  if(hasDraft()&&!window.confirm('Remplacer le document et les mesures de ce brouillon ?'))return
  busy=true;notice='';refresh()
  try{
   const next=await readAudiogramFile(file,s=>{const el=document.querySelector('#audio-progress');if(el)el.textContent=s})
   pages.forEach(p=>URL.revokeObjectURL(p.url));pages=next;pageIndex=0;rows={};date='';raw='';pointing=false;cal=pending=null
   ingest(selected().text,selected().note);stage=2
  }catch(e){notice=e.message||'Impossible de lire ce document.'}
  finally{busy=false;refresh(true)}
 }
 function prepare(){
  if(!audioDate(date)||date>today())return message('Renseignez la date réelle de l’examen (pas une date future).')
  if(Object.values(rows).some(r=>Object.values(r).some(v=>String(v??'').trim()&&threshold(v)===null)))return message('Vérifiez les seuils : une valeur numérique entre −10 et 120 dB HL, ou une case vide.')
  if(!pointCount(rows))return message('Renseignez au moins un seuil auditif réel.')
  if(!verified)return message('Comparez les valeurs et cochez la case de vérification.')
  stage=3;notice='';refresh(true);const version=++exportVersion
  const canvas=document.createElement('canvas');drawAudiogram(canvas,rows,date,{exporting:true})
  canvas.toBlob(blob=>{if(blob&&version===exportVersion)exportFile=new File([blob],'Audiogramme-'+date+'.png',{type:'image/png'})},'image/png')
 }
 function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
 function reset(){if(hasDraft()&&!window.confirm('Effacer uniquement ce brouillon d’audition ?'))return;pages.forEach(p=>URL.revokeObjectURL(p.url));stage=1;method='file';rows={};date=raw=notice='';pages=[];pageIndex=0;all=verified=pointing=false;cal=pending=null;exportFile=null;exportVersion++;warnings=[];refresh(true)}
 function mount(){
  const root=document.querySelector('#audio-module');if(!root)return
  draw()
  root.addEventListener('input',e=>{
   const t=e.target
   if(t.matches('[data-threshold]')){const f=t.dataset.threshold;rows[f]??={};rows[f][t.dataset.side]=t.value;changed();message('')}
   else if(t.id==='audio-date'){date=t.value;changed();message('')}
   else if(t.id==='audio-raw')raw=t.value
   else if(t.id==='audio-verified')verified=t.checked
  })
  root.addEventListener('change',e=>{
   const t=e.target
   if(t.id==='audio-file')fileRead(t.files[0])
   if(t.id==='audio-ear'){ear=t.value;pending=null;refresh()}
   if(t.id==='audio-page'){
    const next=Number(t.value)-1
    if(!window.confirm('Afficher une autre page ? Les seuils et la date saisis sont conservés. Ne mélangez pas deux examens.')){t.value=pageIndex+1;return}
    pageIndex=next;cal=pending=null;pointing=false;changed();warnings=['Autre page du document : vérifiez qu’elle concerne le même examen.'];refresh()
   }
  })
  const drop=root.querySelector('#audio-drop')
  if(drop){drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('over')});drop.addEventListener('dragleave',()=>drop.classList.remove('over'));drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('over');fileRead(e.dataTransfer.files[0])})}
  root.querySelector('#audio-source-image')?.addEventListener('click',e=>{
   if(!pointing||!cal)return
   const r=e.currentTarget.getBoundingClientRect(),p={x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height}
   if(!cal.a){cal.a=p;message('');refresh();return}
   if(!cal.b){if(p.x-cal.a.x<.07||p.y-cal.a.y<.07)return message('Choisissez une intersection suffisamment à droite et en dessous de la première.');cal.b=p;message('');refresh();return}
   const {low,high,top,bottom}=cal.cfg,v=projectPoint(cal.a,cal.b,p,low,high,top,bottom)
   if(!v)return message('Point hors de la grille ou entre deux fréquences. Réessayez ou saisissez la valeur manuellement.')
   pending={...v,p};message('');refresh()
  })
  root.addEventListener('click',async e=>{
   const b=e.target.closest('[data-audio]');if(!b)return
   const action=b.dataset.audio
   if(action.startsWith('mode-')){method=action.slice(5);notice='';refresh();return}
   switch(action){
    case 'choose':root.querySelector('#audio-file').click();break
    case 'privacy':show('Vos audiogrammes restent sur cet appareil','<p>PDF.js lit le texte natif des PDF ; Tesseract.js utilise un modèle OCR français intégré à BilanLocal. Tout s’exécute dans le navigateur, sans envoyer votre document à un serveur.</p><p>Un audiogramme graphique exige une vérification humaine : le moteur OCR lit le texte, pas automatiquement les coordonnées de la courbe. Les brouillons d’audition restent en mémoire uniquement, jusqu’à la fermeture de cette page.</p>');break
    case 'copy':try{await navigator.clipboard.writeText(promptText);message('Consignes copiées. Collez-les dans votre propre IA locale.')}catch{show('Consignes à copier','<p>Copiez ce texte dans votre propre IA locale.</p><textarea readonly>'+esc(promptText)+'</textarea>')}break
    case 'all':all=!all;refresh();break
    case 'parse':if(!raw.trim())return message('Collez votre tableau dans le champ.');if(ingest(raw)){stage=2;notice='';refresh(true)}break
    case 'review':stage=2;notice='';refresh(true);break
    case 'back':stage=1;notice='';refresh(true);break
    case 'verify':stage=2;notice='';refresh(true);break
    case 'prepare':prepare();break
    case 'pointing':pointing=!pointing;pending=null;notice='';refresh();break
    case 'calibrate':{
     const cfg={low:Number(root.querySelector('#audio-low').value),high:Number(root.querySelector('#audio-high').value),top:threshold(root.querySelector('#audio-top').value),bottom:threshold(root.querySelector('#audio-bottom').value)}
     if(cfg.high<=cfg.low||cfg.top===null||cfg.bottom===null||cfg.bottom<=cfg.top)return message('Vérifiez les valeurs des axes : fréquence croissante vers la droite, dB croissants vers le bas.')
     cal={cfg};pending=null;notice='';refresh();break
    }
    case 'addpoint':{
     const f=Number(root.querySelector('#audio-pending-hz').value),db=threshold(root.querySelector('#audio-pending-db').value)
     if(!frequencies.includes(f)||db===null)return message('Vérifiez la fréquence et le seuil du point.')
     if(rows[f]?.[ear]!==undefined&&String(rows[f][ear]).trim()&&threshold(rows[f][ear])!==db)return message('Un seuil différent existe déjà pour cette oreille et fréquence. Corrigez-le directement dans le tableau.')
     rows[f]??={};rows[f][ear]=db;pending=null;changed();notice='Point ajouté au tableau.';refresh();break
    }
    case 'share':if(!exportFile)return message('Préparation de l’image, réessayez dans un instant.');try{if(navigator.canShare?.({files:[exportFile]})){await navigator.share({files:[exportFile],title:'Mon audiogramme'});message('Partage terminé. Vérifiez l’import dans Santé.')}else message('Partage de fichier indisponible sur ce navigateur. Utilisez Enregistrer l’image.')}catch(err){if(err.name!=='AbortError')message('Le partage a échoué. Vous pouvez enregistrer l’image.')}break
    case 'download':if(exportFile)download(exportFile,exportFile.name);else message('Préparation de l’image, réessayez dans un instant.');break
    case 'csv':download(new Blob(['Date;Fréquence (Hz);OD (dB HL);OG (dB HL)\n'+frequencies.filter(f=>rows[f]&&['right','left'].some(k=>threshold(rows[f][k])!==null)).map(f=>[date,f,threshold(rows[f].right)??'',threshold(rows[f].left)??''].join(';')).join('\n')],{type:'text/csv;charset=utf-8'}),'Audiogramme-'+date+'.csv');break
    case 'reset':reset();break
   }
  })
 }
 return {html,mount,hasDraft}
}
