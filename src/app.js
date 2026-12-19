import {catalog} from './catalog.js'
import {norm,match,parse,isValid,reference,bundle,card,healthLink,hasHealthIdentity} from './core.js'
import {readFiles} from './read.js'
const $=s=>document.querySelector(s),panel=$('#panel'),dialog=$('#modal')
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const paths={
 shield:'M12 2 3.5 5.5V11Q4 18 12 22q8-4 8.5-11V5.5Z M8.5 11.5l2.5 2.6 5-5',
 lock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2Zm1 0V7a5 5 0 0 1 10 0v3m-5 5v2',
 phone:'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2Zm4 17h2',
 close:'M6 6l12 12M6 18 18 6',plus:'M5 12h14M12 5v14',check:'M4 13l5 5L20 6',
 file:'M14 2H5v20h14V7l-5-5v6h5M9 13h6m-6 4h4',
 upload:'M4 15v4q0 2 2 2h12q2 0 2-2v-4M7 9l5-5 5 5m-5-5v12',
 edit:'M14 5l5 5M3 21l5-1 13-13q1-1 0-2l-2-2q-1-1-2 0L4 16ZM13 21h8',
 paste:'M8 5H5v17h14V5h-3M9 3h6v4H9Zm0 9h6m-6 5h4',
 trash:'M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15m-9 4v7m4-7v7',
 right:'M3 12h17m-6-6 6 6-6 6',down:'M4 17v4h16v-4M12 3v13m-5-5 5 5 5-5'
}
const icon=n=>`<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[n]}"/></svg>`
document.querySelectorAll('i[data-icon]').forEach(i=>i.outerHTML=icon(i.dataset.icon))
const btn=(a,t,c='',i='')=>`<button data-action="${a}" class="${c}">${i?icon(i):''}${t}</button>`
const opt=(v,t,s)=>`<option value="${esc(v)}" ${s===v?'selected':''}>${esc(t)}</option>`
const input=(k,t,v,ph='',type='text')=>`<label>${t}<input name="${k}" type="${type}" value="${esc(v)}" placeholder="${esc(ph)}" autocomplete="off" spellcheck="false" maxlength="160" ${type==='date'?'max="'+today()+'"':''}></label>`
const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)
const empty=()=>({person:{name:'',family:'',given:'',gender:'',birth:''},date:'',rows:[],vax:null})
const key='BilanLocal.v1'
let prepared=null
let state=empty(),stage=1,method='file',raw='',missed=[],sel=new Set(),busy=false,remember=false,identity=false,offline=location.protocol==='file:',demo=false
const intro=$('#intro').innerHTML
const show=(title,html)=>{$('#modalTitle').textContent=title;$('#body').innerHTML=html;if(!dialog.open)dialog.showModal();dialog.scrollTop=0}
const notice=(s,success=false)=>{$('#notice').innerHTML=s?`<div class="${success?'good':'warn'}">${esc(s)}</div>`:''}
const alertUser=s=>show('À vérifier',`<p>${esc(s)}</p>`+btn('close','Corriger','main'))
function save(){
 try{
  if(!remember||demo)localStorage.removeItem(key)
  else localStorage.setItem(key,JSON.stringify({...state,person:identity?state.person:empty().person,rows:state.rows.map(({name,value,unit,ref})=>({name,value,unit,ref})),identity}))
 }catch{if(remember){remember=identity=false;notice('Mémoire du navigateur indisponible. Rien n’a pu être enregistré.')}}
}
function reset(vax=false){
 remember=identity=demo=false;state=empty();stage=1;raw='';missed=[];method='file';sel.clear()
 if(vax)state.vax={kind:'Grippe saisonnière',name:'',place:'',lot:''}
 save();render(true)
}
function render(top=false){
 notice('')
 const vaccine=!!state.vax
 $('#intro').innerHTML=stage===1?(vaccine?intro.replace('Vos analyses','Vos vaccins').replace('Importez votre bilan et ajoutez-le à Santé depuis votre iPhone.','Recopiez les informations de votre carnet de vaccination.'):intro):''
 $('#intro').style.display=stage===1?'':'none'
 $('#steps').style.paddingTop=stage===1?'':'26px'
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.action===(vaccine?'vaccin':'home')))
 $('#steps').innerHTML='<div class="steps">'+[vaccine?'Saisir':'Importer','Vérifier','Ajouter'].map((t,i)=>`<span class="${i+1<=stage?'active':''}" ${i+1===stage?'aria-current="step"':''}><b>${i+1<stage?icon('check'):i+1}</b>${t}</span>`).join('<hr>')+'</div>'
 if(stage===1&&!vaccine)start()
 else if(stage===3)finish()
 else review()
 if(top)window.scrollTo(0,0)
}
function start(){
 panel.innerHTML=`<div class="tabs">${[['file','Scan IA locale','Scan IA'],['edit','Saisie manuelle','Saisie'],['paste','Coller un tableau','Coller']].map(([a,t,m])=>`<button data-action="${a}" class="${method===a?'active':''}" aria-pressed="${method===a}">${icon(a)}<span class="desktop">${t}</span><span class="mobile">${m}</span></button>`).join('')}</div>
 <div id="method"></div>${state.rows.length?'<div class="actions">'+btn('return','Revenir au bilan ('+state.rows.length+')','link')+'</div>':''}
 <div class="hint">${icon('shield')} Vos analyses restent sur cet appareil.</div>`
 const area=$('#method')
 if(method==='file'){
  area.innerHTML=`<div class="drop" id="drop"><div class="stamp">${icon('upload')}</div><h2>Scanner votre bilan</h2><p>Reconnaissance IA locale intégrée. Aucun compte, réglage ou serveur nécessaire.</p>
  <div class="scan-actions">${btn('browse','Choisir un PDF ou une photo','main','file')}${btn('camera','Prendre une photo','secondary','phone')}</div>
  <input type="file" id="file" accept=".pdf,image/jpeg,image/png,image/webp,image/heic,image/heif" multiple hidden><input type="file" id="camera" accept="image/*" capture="environment" hidden>
  <p class="small">Glissez aussi vos fichiers ici · 35 Mo par fichier</p><details class="scan-options"><summary>Options de lecture</summary><label class="check small"><input type="checkbox" id="force">Forcer l’OCR sur toutes les pages du PDF</label></details></div>`
  const drop=$('#drop')
  drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')}
  drop.ondragleave=()=>drop.classList.remove('over')
  drop.ondrop=e=>{e.preventDefault();process(e.dataTransfer.files)}
  $('#file').onchange=e=>process(e.target.files)
  $('#camera').onchange=e=>process(e.target.files)
 }else if(method==='edit'){
  area.innerHTML=`<div class="stack"><div class="line"><h2>Choisir les analyses</h2>${btn('blank','Ligne libre','link','plus')}</div><div class="search"><input id="query" type="search" placeholder="Rechercher parmi ${catalog.length} entrées" aria-label="Rechercher une analyse"><select id="group" aria-label="Catégorie"><option value="">Toutes les catégories</option>${[...new Set(catalog.map(c=>c.group))].map(g=>opt(g,g)).join('')}</select></div><div id="pick" class="pick"></div><div class="actions">${btn('add','Ajouter','main')}</div></div>`
  $('#query').oninput=choices;$('#group').onchange=choices;choices()
 }else{
  area.innerHTML=`<div class="stack"><div class="line"><h2>Coller les résultats</h2>${btn('prompt','Consigne pour une IA','link')}</div>
  <p class="small">Utilisez un tableau Markdown, des tabulations ou des points-virgules. Ordre des colonnes à respecter <strong>Analyse · Résultat · Unité · Référence</strong>.</p>
  <textarea id="raw" aria-label="Texte du bilan" autocomplete="off" spellcheck="false" placeholder="Glycémie à jeun ; 0,92 ; g/L ; 0,70 - 1,10">${esc(raw)}</textarea>
  <div class="line">${!state.rows.length?btn('sample','Essayer un exemple','link'):''}${btn('parse','Lire le tableau','main','right')}</div></div>`
  $('#raw').oninput=e=>{raw=e.target.value;demo=false}
 }
}
function choices(){
 const query=norm($('#query').value),group=$('#group').value
 $('#pick').innerHTML=catalog.map((c,i)=>(!group||group===c.group)&&norm([c.code,...c.aliases].join(' ')).includes(query)?`<button data-action="choose" data-i="${i}" aria-pressed="${sel.has(i)}" class="${sel.has(i)?'chosen':''}"><span>${esc(c.name)}<small>${esc(c.units.join(' · '))}${c.code?' · LOINC '+c.code:''}</small></span>${icon(sel.has(i)?'check':'plus')}</button>`:'').join('')||'<p>Aucun résultat. Vous pouvez ajouter une ligne libre.</p>'
 const add=$('[data-action=add]')
 add.textContent=sel.size?'Ajouter ma sélection ('+sel.size+')':'Sélectionnez une analyse'
 add.disabled=!sel.size
}
function ingest(){
 const result=parse(raw)
 if(result.conflict){method='paste';render();alertUser('Plusieurs dates de prélèvement détectées. Séparez les bilans avant de poursuivre.');return}
 if(!result.rows.length){method='paste';render();alertUser('Aucune ligne reconnue. Corrigez le texte en séparant les colonnes par des points-virgules ou passez à la saisie manuelle.');return}
 if(state.date&&result.date&&result.date!==state.date){alertUser('La date diffère de celle du bilan en cours. Exportez chaque prélèvement séparément.');return}
 if(result.date)state.date=result.date
 state.rows.push(...result.rows);missed.push(...result.skipped);raw=''
 stage=2;save();render(true)
}
async function process(files){
 if(!files.length||busy)return
 const force=$('#force')?.checked
 busy=true;panel.innerHTML='<div class="drop"><h2 id="progress">IA locale · Préparation…</h2><progress></progress><p>Le modèle embarqué lit votre document sur cet appareil. Gardez cet onglet ouvert.</p></div>'
 try{
   raw=await readFiles([...files],s=>$('#progress').textContent=s,force)
   ingest()
 }catch(e){render();alertUser(e.name==='PasswordException'?'Ce PDF est verrouillé. Importez une copie déverrouillée.':'Lecture impossible. Essayez un PDF non protégé ou une image JPG ou PNG de moins de 35 Mo.')}
 finally{busy=false}
}
function profile(){
 const p=state.person
 return `<details ${!hasHealthIdentity(p)?'open':''}><summary>Identité · ${hasHealthIdentity(p)?'renseignée':'nécessaire pour Santé'}</summary>
 <p class="small">Indiquez les mêmes nom, prénom et date de naissance que dans votre dossier Santé. Facultatif pour le JSON.</p>
 ${p.name?'<p class="small">Ancienne identité : '+esc(p.name)+' · renseignez les champs séparés ci-dessous.</p>':''}
 <div class="grid">${input('given','Prénom(s)',p.given)}${input('family','Nom de famille',p.family)}${input('birth','Date de naissance',p.birth,'','date')}<label>Sexe<select name="gender">${[['','Non renseigné'],['female','Femme'],['male','Homme'],['other','Autre']].map(([v,t])=>opt(v,t,p.gender)).join('')}</select></label></div></details>`
}
const controls=()=>demo?'<div class="warn">Exemple fictif. Effacez-le avant de saisir votre bilan.</div>':`<details><summary>Mémoire du navigateur · ${remember?'activée':'désactivée'}</summary><div class="stack"><p class="small">Le brouillon reste en clair dans ce navigateur. Évitez les appareils partagés. Désactiver cette option supprime la sauvegarde.</p><label class="check"><input id="remember" type="checkbox" ${remember?'checked':''}>Conserver ce brouillon</label><label class="check"><input id="identity" type="checkbox" ${identity?'checked':''} ${remember?'':'disabled'}>Inclure mon identité</label></div></details>`
const blank=()=>({name:'',value:'',unit:'',ref:''})
function meta(r){
 const item=match(r.name,r.unit),status=reference(r).status
 return (item?.code?'LOINC '+item.code:'Sans code LOINC')+(status?' · '+status:'')+(r.value&&!isValid(r.value)?' · Valeur à corriger':'')
}
function record(r,i){
 return `<div class="record" data-row="${i}"><div class="line"><strong>${i+1}.</strong><span><small>${esc(meta(r))}</small></span><button data-action="remove" data-i="${i}" class="icon danger" aria-label="Retirer la ligne ${i+1}">${icon('trash')}</button></div><div class="fields">
 ${input('name','Analyse',r.name,'Nom de l’analyse')}${input('value','Résultat',r.value,'0,92')}
 <label>Unité<input name="unit" autocomplete="off" list="units" value="${esc(r.unit)}" placeholder="g/L"></label>
 ${input('ref','Référence',r.ref,'0,70 - 1,10')}</div>${r.original?'<p class="small" style="margin-top:10px">Lu sur le document · '+esc(r.original)+'</p>':''}</div>`
}
function review(){
 const v=state.vax
 panel.innerHTML=`<div class="stack"><div class="line"><h2>${v?(stage===1?'Mon vaccin':'Vérifier mon vaccin'):'Vérifier mon bilan'}</h2>${btn('reset','Effacer','danger','trash')}</div>
 ${v?`<div class="grid"><label>Vaccination<select name="kind">${['Grippe saisonnière','COVID-19','Autre'].map(x=>opt(x,x,v.kind)).join('')}</select></label>${input('product','Nom exact du vaccin',v.name)}${input('lot','Lot · facultatif',v.lot)}${input('place','Lieu · facultatif',v.place)}</div>`:''}
 ${input('date',v?'Date de vaccination':'Date de prélèvement',state.date,'','date')}${profile()}
 ${v?'':`<div class="warn">Comparez chaque valeur, unité et date au document original. La lecture peut omettre des lignes ou des virgules. Les intervalles viennent du bilan.</div>
 ${missed.length?`<details><summary>${missed.length} ligne${missed.length>1?'s':''} non importée${missed.length>1?'s':''}</summary><p class="small">Corrigez les lignes utiles en séparant les colonnes par des points-virgules. Retirez les autres.</p><textarea id="repair" aria-label="Lignes non importées" spellcheck="false">${esc(missed.join('\n'))}</textarea><button data-action="repair" class="link">Relire les lignes corrigées</button></details>`:''}
 <div class="line"><h3>${state.rows.length} résultat${state.rows.length>1?'s':''}</h3>${btn('sort','Grouper par catégorie','link')}</div>
 <datalist id="units">${[...new Set(catalog.flatMap(c=>c.units))].map(x=>opt(x,x)).join('')}</datalist>
 <div class="list">${state.rows.map(record).join('')}</div>
 <div class="line">${btn('more','Ajouter des analyses','secondary','plus')}${btn('blank','Ligne libre','link','plus')}</div>`}
 ${controls()}
 ${stage===2?'<label class="check"><input id="verified" type="checkbox">J’ai vérifié les informations avec mon document original.</label>':''}
 <div class="actions">${btn('next',stage===1?'Vérifier les informations':'Préparer l’ajout à Santé','main','right')}</div></div>`
}
panel.oninput=e=>{
 const el=e.target,k=el.name,row=el.closest('[data-row]'),v=state.vax
 if(!k)return
 if(row){const r=state.rows[row.dataset.row];r[k]=el.value;row.querySelector('small').textContent=meta(r)}
 else if(k==='date')state.date=el.value
 else if(v&&['kind','lot','place','product'].includes(k))v[k==='product'?'name':k]=el.value
 else {state.person[k]=el.value;const summary=el.closest('details')?.querySelector('summary');if(summary)summary.textContent='Identité · '+(hasHealthIdentity(state.person)?'renseignée':'nécessaire pour Santé')}
 if($('#verified'))$('#verified').checked=false
 prepared=null
 save()
}
panel.onchange=e=>{
 if(e.target.id==='remember'||e.target.id==='identity'){
  remember=$('#remember').checked
  identity=remember&&$('#identity').checked
  $('#identity').disabled=!remember;$('#identity').checked=identity
  e.target.closest('details').querySelector('summary').textContent='Mémoire du navigateur · '+(remember?'activée':'désactivée')
  save()
 }
}
function advance(){
 const {date,rows,vax,person}=state
 if(!date||!$('input[name=date]').value||!$('input[name=date]').validity.valid||date>today()||person.birth>date||person.birth&&!$('input[name=birth]').validity.valid)return alertUser('Vérifiez la date de votre document et, si elle est renseignée, votre date de naissance.')
 if(vax&&!vax.name.trim())return alertUser('Recopiez le nom exact du vaccin.')
 for(const [i,r] of rows.entries()){
   for(const k of ['name','value','unit','ref'])r[k]=r[k].trim()
   if(!r.name||!isValid(r.value)||!r.unit||(!/\d/.test(r.value)&&r.unit!=='—'))return alertUser('Ligne '+(i+1)+' incomplète ou incorrecte. Pour un résultat qualitatif comme « Négatif », indiquez — dans l’unité.')
 }
 if(new Set(rows.map(r=>norm(r.name)+'|'+r.unit)).size<rows.length)return alertUser('Plusieurs lignes portent le même nom et la même unité. Supprimez les doublons ou précisez le nom de chaque mesure.')
 if(!vax&&!rows.length)return alertUser('Ajoutez au moins une analyse.')
 if(stage===2&&!$('#verified').checked)return alertUser('Confirmez la vérification des informations avant de poursuivre.')
 stage++;save();render(true)
}
function finish(){
 const uncoded=state.rows.filter(r=>!match(r.name,r.unit)?.code)
 const count=state.rows.length-uncoded.length
 const eligible=hasHealthIdentity(state.person)&&(state.vax||count>0)
 prepared=null
 panel.dataset.exportVersion=String(Number(panel.dataset.exportVersion||0)+1)
 const version=panel.dataset.exportVersion
 panel.innerHTML=`<div class="stack"><div class="line"><h2>Ajouter à Apple Santé</h2>${btn('return','Modifier','link','edit')}</div>
 <p>${esc(state.vax?.name||count+' résultat(s) compatible(s)')} · ${esc(state.date.split('-').reverse().join('/'))}</p>
 ${demo?'<div class="warn">Exemple fictif. Ne l’ajoutez pas à votre dossier.</div>':''}
 ${!hasHealthIdentity(state.person)?'<div class="warn">Renseignez le prénom, le nom et la date de naissance du patient pour préparer une carte Santé.</div>'+btn('return','Compléter l’identité','secondary','edit'):''}
 ${uncoded.length?'<div class="warn">'+uncoded.length+' ligne(s) sans code LOINC ne seront pas ajoutées à la carte Santé. Elles restent dans le JSON.<details><summary>Voir les lignes concernées</summary><ul>'+uncoded.map(r=>'<li>'+esc(r.name+' · '+r.unit)+'</li>').join('')+'</ul></details></div>':''}
 <div class="health-box"><div class="health-symbol" aria-hidden="true">♥</div><div><h3>Transfert direct sur iPhone</h3><p class="small">Aucun passage par les téléchargements. Santé vous demandera de confirmer l’ajout.</p></div>
 <div id="handoff" role="status" aria-live="polite">${eligible?'<p>Signature locale en cours…</p>':'<p class="small">Complétez les informations manquantes ci-dessus.</p>'}</div>
 <p class="small">Carte personnelle signée localement, sans certification d’un laboratoire. iOS peut la signaler comme non vérifiée ou refuser l’import. Le transfert direct des résultats reste expérimental.</p></div>
 <details><summary>Autres formats et solutions</summary><p class="small">Pour sauvegarder une copie ou si Santé n’ouvre pas le lien direct.</p><div class="grid">${btn('card','Partager ou enregistrer la carte','secondary','down')}${btn('json','Exporter toutes les lignes en JSON','secondary','down')}</div></details>
 <div class="line">${btn('privacy','Confidentialité','link','shield')}${btn('reset','Effacer et recommencer','danger','trash')}</div></div>`
 if(!eligible){$('[data-action=card]').disabled=true;return}
 $('[data-action=card]').disabled=true
 const snap=bundle(state,{health:true})
 card(snap).then(data=>{
   if(stage!==3||panel.dataset.exportVersion!==version||!$('#handoff'))return
   prepared=data
   const url=healthLink(data.verifiableCredential[0])
   $('#handoff').innerHTML=url.length<=60000?`<a id="health-add" class="main health-add" href="${esc(url)}" rel="noreferrer">${icon('plus')}Ajouter à Apple Santé</a><p class="small">Sur l’iPhone, touchez le bouton puis confirmez dans Santé. Sur ordinateur ou Android, ouvrez BilanLocal sur votre iPhone.</p>`:'<p class="warn">Carte trop volumineuse pour un lien direct. Partagez la carte par les autres formats ou préparez plusieurs petits bilans.</p>'
   $('[data-action=card]').disabled=false
 }).catch(e=>{if(stage===3&&panel.dataset.exportVersion===version&&$('#handoff'))$('#handoff').textContent=e.message||'La signature locale a échoué.'})
}
async function download(shc){
 try{
  const data=shc?prepared:bundle(state)
  if(!data)throw Error('La carte Santé n’est pas encore prête.')
  const type=shc?'application/smart-health-card':'application/fhir+json'
  const filename=(demo?'EXEMPLE-':'')+(state.vax?'vaccin-':'bilan-')+state.date+(shc?'.smart-health-card':'.json')
  const file=new File([JSON.stringify(data,null,shc?0:2)],filename,{type})
  if(shc&&navigator.canShare?.({files:[file]})){
    try{await navigator.share({files:[file]});return}catch(e){if(e.name==='AbortError')return}
  }
  const a=document.createElement('a');a.href=URL.createObjectURL(file)
  a.download=filename
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
  notice('Fichier préparé sur cet appareil. Vérifiez vos téléchargements.',true)
 }catch(e){alertUser(e.message||'Export indisponible sur ce navigateur.')}
}
const promptText='Transcris les résultats de ce compte rendu sans les interpréter. Indique la date de prélèvement au format AAAA-MM-JJ sur une première ligne commençant par « Date de prélèvement ». Produis ensuite un tableau Markdown à quatre colonnes Analyse | Résultat | Unité | Référence. Conserve les décimales, signes et unités. Pour les résultats qualitatifs, écris — comme unité. Ne retranscris ni identité ni antériorités. N’invente rien. Signale les éléments illisibles après le tableau.'
const info={
 privacy:()=>show('Traitement local',`<div class="good">${icon('shield')}Lecture, vérification et création des fichiers sur cet appareil.</div>
 <h3>Que voit l’hébergeur ?</h3><p>Il reçoit les requêtes de chargement et de mise à jour de l’application, dont votre adresse IP. Le code de BilanLocal ne transmet ni document ni résultat. Les outils de lecture sont intégrés. Aucun traceur ni publicité. Le lien d’ajout utilise le fragment d’URL (après #) : le navigateur ne transmet pas les résultats au serveur HTTP d’Apple. Santé reçoit la carte et peut vérifier son émetteur selon ses propres règles.</p>
 <h3>Faites le test</h3><p>${offline?'Le mode hors ligne est prêt.':'Gardez la page ouverte une fois chargée.'} Activez le mode avion, importez un exemple et préparez-le sans vous reconnecter. L’ouverture et la vérification dans Santé dépendent d’iOS.</p>
 <h3>Ce qui reste sur l’appareil</h3><p>Le document est lu en mémoire. Par défaut, aucun brouillon n’est sauvegardé par l’app. Si vous activez la mémoire locale, le brouillon reste en clair dans ce navigateur jusqu’à son effacement. Les autres pages du même domaine peuvent y avoir accès.</p>
 <p>Les extensions, claviers connectés, traductions, sauvegardes système, services d’IA externes et destinations d’export ont leurs propres règles. « Effacer » ne supprime pas les fichiers téléchargés.</p>`),
 help:()=>show('Guide de BilanLocal',`<h3>1. Importez un seul prélèvement</h3><p>Choisissez un PDF ou photographiez votre bilan. Le moteur OCR neuronal intégré lit le document automatiquement sans connexion. Vous pouvez aussi saisir vos valeurs ou coller un tableau. Vous pouvez sélectionner plusieurs pages d’un même bilan. Si un PDF scanné passe mal, forcez la lecture optique.</p>
 <h3>2. Relisez le document</h3><p>Une valeur comme 0,92 reste 0,92. Vérifiez les virgules, les unités, les doublons et les lignes absentes. Le code LOINC dépend de l’analyse et de l’unité. Une ligne libre vous permet d’ajouter une analyse manquante.</p>
 <h3>3. Ajoutez à Santé</h3><p>Renseignez votre identité, vérifiez les lignes et touchez Ajouter à Apple Santé sur iPhone. Confirmez dans Santé. La carte personnelle est non certifiée et son import dépend d’iOS. Le JSON FHIR reste disponible en secours.</p>
 <details><summary>Comment lire les intervalles ?</summary><p>La comparaison se limite aux bornes numériques indiquées dans votre bilan. Aucun diagnostic n’est établi. Gardez votre document original.</p></details>
 <details><summary>Comment retrouver un brouillon ?</summary><p>Activez sa conservation pendant la vérification. Revenez dans ce navigateur avec le même profil. Un seul brouillon est conservé.</p></details>${btn('install','Installer l’app','secondary','phone')}`),
 install:()=>show('Installer BilanLocal',`<p class="${offline?'good':'warn'}">${offline?'Utilisation hors ligne prête.':'Page chargée. La réouverture hors ligne n’est pas encore confirmée.'}</p>
 <h3>iPhone ou iPad</h3><p>Ouvrez la version web dans Safari. Dans Partager, choisissez « Sur l’écran d’accueil », puis Ajouter.</p>
 <h3>Android</h3><p>Dans le menu de Chrome, choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ».</p>
 <h3>Ordinateur</h3><p>Ouvrez la version web ou le fichier HTML autonome dans un navigateur récent. Pour installer l’application web, utilisez HTTPS ou localhost.</p>`),
 about:()=>show('À propos',`<p>BilanLocal 1.1 · Application indépendante en français, inspirée de LabCard de Jakub Misiura. Aucun lien avec Apple ni avec un laboratoire.</p>
 <h3>Historique</h3><p>Version 1.1 · Scan IA simplifié, caméra, transfert direct Apple Santé, signature personnelle adaptée et export JSON.</p>
 <p>Contient des codes LOINC® © Regenstrief Institute, Inc. LOINC est une marque déposée de Regenstrief Institute, Inc. Les libellés courts sont ceux de BilanLocal. UCUM · HL7® FHIR® R4 · SMART Health Cards © Boston Children’s Hospital (CC BY 4.0).</p>
 <details><summary>Logiciels intégrés</summary><p>PDF.js, Tesseract.js, Tesseract.js Core, données françaises Tesseract, fflate.</p><pre>${esc(LICENSES)}</pre></details>`),
 prompt:()=>show('Transcription avec votre IA',`<p>Utilisez de préférence un modèle hors ligne. Si vous envoyez un document à une IA en ligne, il quitte votre appareil. BilanLocal ne contacte aucun service d’IA.</p><textarea id="prompt" readonly>${esc(promptText)}</textarea>${btn('copy','Copier la consigne','main','paste')}`)
}
function confirmReset(v=false){
 if(!state.rows.length&&!state.person.name&&!state.person.family&&!state.person.given&&!state.person.birth&&!state.person.gender&&!state.date&&!state.vax&&!raw&&!remember&&!sel.size){reset(v);return}
 show('Effacer le brouillon ?',`<p>Cette action supprime les informations en cours et leur éventuelle sauvegarde locale. Vos téléchargements restent intacts.</p><div class="actions">${btn('close','Annuler','secondary')}${btn(v?'newVax':'new','Effacer et continuer','main')}</div>`)
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button[data-action]')
 if(!b)return
 const action=b.dataset.action,i=Number(b.dataset.i)
 if(action==='close')return dialog.close()
 if(Object.hasOwn(info,action))return info[action]()
 if(busy)return
 switch(action){
 case 'home':if(state.vax)confirmReset();else if(stage!==1){stage=1;render(true)}else window.scrollTo(0,0);break
 case 'vaccin':if(!state.vax)confirmReset(true);else{stage=1;render(true)}break
 case 'reset':confirmReset(!!state.vax);break
 case 'new':case 'newVax':dialog.close();reset(action==='newVax');break
 case 'paste':case 'edit':case 'file':method=action;render();break
 case 'browse':$('#file').click();break
 case 'camera':$('#camera').click();break
 case 'prompt':info.prompt();break
 case 'copy':try{await navigator.clipboard.writeText(promptText);b.textContent='Consigne copiée'}catch{$('#prompt').select();b.textContent='Texte sélectionné · Copier'}break
 case 'sample':raw='Date de prélèvement : 2025-02-10\n| Analyse | Résultat | Unité | Référence |\n| --- | --- | --- | --- |\n| Glycémie à jeun | 0,92 | g/L | 0,70 - 1,10 |\n| Hémoglobine | 14,1 | g/dL | 12 - 16 |\n| CRP | <1 | mg/L | <5 |';demo=true;ingest();break
 case 'repair':{
  const result=parse($('#repair').value)
  if(result.conflict||result.date&&state.date&&state.date!==result.date)return alertUser('Vérifiez les dates de prélèvement.')
  if(!result.rows.length&&result.skipped.length)return alertUser('Utilisez la forme Analyse ; Résultat ; Unité ; Référence.')
  missed=result.skipped;state.rows.push(...result.rows);save();render();break
 }
 case 'parse':ingest();break
 case 'choose':sel.has(i)?sel.delete(i):sel.add(i);choices();break
 case 'add':for(const n of sel){const c=catalog[n];state.rows.push({...blank(),name:c.name,unit:c.units[0]})}sel.clear();stage=2;save();render(true);break
 case 'return':stage=2;render(true);break
 case 'more':stage=1;method='edit';render(true);break
 case 'blank':state.rows.push(blank());stage=2;save();render();$('.record:last-child input').focus();break
 case 'sort':state.rows.sort((a,b)=>(match(a.name,a.unit)?.group||'ZZ').localeCompare(match(b.name,b.unit)?.group||'ZZ','fr'));save();render();break
 case 'remove':state.rows.splice(i,1);save();render();break
 case 'next':advance();break
 case 'card':case 'json':await download(action==='card');break
 }
})
try{
 const draft=JSON.parse(localStorage.getItem(key))
 if(draft&&Array.isArray(draft.rows)&&draft.person){state=draft;identity=!!draft.identity;remember=true;stage=2}
}catch{}
render()
if(remember)notice('Brouillon restauré depuis cet appareil.',true)
if(!offline&&'serviceWorker' in navigator&&window.isSecureContext){
 navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{offline=true}).catch(()=>{})
}
