import {catalog} from './catalog.js'
import {renderPathologies,leavePathologies} from './pathology-ui.js'
import {norm,match,parse,isValid,validObservation,reference,bundle,card,issuerCard,healthLink,hasHealthIdentity,analysisGroups,healthRows,isDifferentialPercent,compactAnalysisRows,exportRows} from './core.js'
import {readFiles,previewPage} from './read.js'
import {verifiedIssuer} from './signing-config.js'
import {createImportProgress} from './import-progress.js'
import {attachSources,analysisFlags,acknowledgeAnalysis,canAcknowledgeAnalysis,analysisAcknowledged,analysisReviewSections,vaccineFlags,vaccineAcknowledged,canAcknowledgeVaccine,acknowledgeVaccine,analysisKey,mergeReread,mergeRepair} from './review.js'
import {vaccines,matchVaccine,vnorm,blankShot,vaccineDate,parseVaccinations} from './vaccines.js'
const appearance=window.__bilanAppearance
const $=s=>document.querySelector(s),panel=$('#panel'),dialog=$('#modal')
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const paths={
 theme:'M12 3a9 9 0 1 0 0 18V3Zm0 0a9 9 0 0 1 0 18',
 camera:'M3 7h4l2-3h6l2 3h4v13H3Zm9 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
 laboratory:'M9 3h6m-5 0v7l-6 8a2 2 0 0 0 1.6 3.2h12.8A2 2 0 0 0 20 18l-6-8V3M7 15h10m-5-2v.1m3 5v.1',
 vaccination:'M16 3l5 5M19 5l-4 4m-2-2 4 4-9 9H4v-4l9-9ZM4 20l-2 2M8 12l4 4m-1-7 4 4',
 shield:'M12 2 3.5 5.5V11Q4 18 12 22q8-4 8.5-11V5.5Z M8.5 11.5l2.5 2.6 5-5',
 lock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2Zm1 0V7a5 5 0 0 1 10 0v3m-5 5v2',
 phone:'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2Zm4 17h2',
 warning:'M12 3 2.5 20h19L12 3Zm0 6v5m0 3v.1',close:'M6 6l12 12M6 18 18 6',plus:'M5 12h14M12 5v14',check:'M4 13l5 5L20 6',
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
const key='BilanLocal.v1',vaxKey='BilanLocal.vax.v1'
let signingRequest=null
let prepared=null,readingNotes=[],replayFiles=[],sourcePages=[],activeSource=0
let labEditor=null,labPriority=false,vaxEditor=null,vaxPriority=false
const freshEntry=()=>({query:'',index:null,name:'',value:'',unit:'',ref:''})
let entry=freshEntry(),vEntry=blankShot()
let state=empty(),stage=1,method='file',raw='',missed=[],busy=false,remember=false,identity=false,offline=location.protocol==='file:',demo=false
const intro=$('#intro').innerHTML
const clearPreviews=root=>root.querySelectorAll('[data-preview-url]').forEach(el=>{URL.revokeObjectURL(el.dataset.previewUrl);delete el.dataset.previewUrl})
const show=(title,html)=>{clearPreviews(dialog);dialog.classList.remove('source-modal');$('#modalTitle').textContent=title;$('#body').innerHTML=html;if(!dialog.open)dialog.showModal();dialog.scrollTop=0}
const notice=(s,success=false)=>{$('#notice').innerHTML=s?`<div class="${success?'good':'warn'}">${esc(s)}</div>`:''}
const alertUser=s=>show('À vérifier',`<p>${esc(s)}</p>`+btn('close','Corriger','main'))
function save(){
 const storageKey=state.vax?vaxKey:key
 try{
  if(!remember||demo)localStorage.removeItem(storageKey)
  else localStorage.setItem(storageKey,JSON.stringify({...state,vax:state.vax?{shots:state.vax.shots.map(({name,date,lot,dose,provider,place})=>({name,date,lot,dose,provider,place}))}:null,person:identity?state.person:empty().person,rows:compactAnalysisRows(state.rows).map(({name,value,unit,ref,internalMissing})=>({name,value,unit,ref,...(internalMissing?{internalMissing}:{} )})),identity}))
 }catch{if(remember){remember=identity=false;notice('Mémoire du navigateur indisponible. Rien n’a pu être enregistré.')}}
}
function reset(vax=!!state.vax){restore(initial(vax));save();render(true)}
const freshVEntry=()=>blankShot()
const vaccinesCount=()=>state.vax?.shots.length||0
const hasData=()=>state.rows.length||vaccinesCount()||Object.values(state.person).some(Boolean)||state.date||raw||remember||entry.index!==null||entry.query||Object.values(vEntry).some(Boolean)
function capture(){return {state,stage,method,raw,missed,readingNotes,replayFiles,sourcePages,activeSource,entry,vEntry,remember,identity,demo}}
const sessions={}
function initial(vax=false){
 const state=empty();if(vax)state.vax={shots:[]}
 return {state,stage:1,method:'file',raw:'',missed:[],readingNotes:[],replayFiles:[],sourcePages:[],activeSource:0,entry:freshEntry(),vEntry:freshVEntry(),remember:false,identity:false,demo:false}
}
function restore(s){({state,stage,method,raw,missed,readingNotes,replayFiles,sourcePages,activeSource,entry,vEntry,remember,identity,demo}=s);prepared=null;labEditor=null;labPriority=false;vaxEditor=null;vaxPriority=false}
function activateMode(vax){
 const current=state.vax?'vaccins':'analyses',next=vax?'vaccins':'analyses'
 if(current===next)return
 save();sessions[current]=capture();restore(sessions[next]||initial(vax))
}
const routes={accueil:'accueil',home:'analyses',vaccin:'vaccins',pathologie:'pathologies',help:'guide'}
let route='accueil'
const routeFromHash=()=>{
 const next=location.hash.slice(1)
 if(Object.values(routes).includes(next))return next
 if(next){try{history.replaceState(null,'','#accueil')}catch{location.hash='accueil'}}
 return 'accueil'
}
function navigate(next,{push=true}={}){
 if(busy)return
 if(next!==route&&!flushEditor()){if(!push){try{history.replaceState(null,'','#'+route)}catch{}}return}
 if(next===route){
  window.scrollTo(0,0);return
 }
 if(next==='analyses'||next==='vaccins')activateMode(next==='vaccins')
 if(route==='pathologies'&&next!==route)leavePathologies($('#page'))
 route=next
 if(push&&location.hash!=='#'+next){
  try{history.pushState(null,'','#'+next)}catch{location.hash=next}
 }
 render(true)
}
function syncRoute(){
 const next=routeFromHash()
 if(busy){
  if(next!==route){try{history.replaceState(null,'','#'+route)}catch{}}
  return
 }
 navigate(next,{push:false})
}
function draftIn(vax){
 const mode=vax?'vaccins':'analyses'
 const s=(!!state.vax===vax)?capture():sessions[mode]
 if(!s)return false
 return !!(s.state.rows.length||s.state.vax?.shots.length||s.raw||s.state.date||Object.values(s.state.person).some(Boolean)||s.entry.query||s.entry.index!==null||Object.values(s.vEntry).some(Boolean))
}
function moduleCard(action,title,description,kind,vax){
 const draft=draftIn(vax)
 return `<button class="module-card ${kind}" data-action="${action}"><span class="module-icon">${icon(vax?'vaccination':'laboratory')}</span>
 <span class="module-body"><span class="module-title">${title}</span><span class="module-description">${description}</span>
 <span class="module-link">${draft?'Reprendre mon brouillon':vax?'Importer mes vaccins':'Importer mes analyses'}${icon('right')}</span></span></button>`
}
function welcome(){
 return `<section class="launch-hero">
 <div class="launch-copy"><h1>Vos données dans <em>Apple Santé</em>,<br>en une seule fois.</h1>
 <p>Photographiez ou importez vos documents médicaux, vérifiez les informations et préparez un ajout groupé à Santé.</p>
 <div class="launch-privacy">${icon('shield')}<span>100 % du traitement sur votre appareil · Sans compte</span></div></div>
 <div class="transfer-demo" aria-label="Exemple fictif : un bilan contenant plusieurs résultats devient une seule carte Santé.">
 <div class="transfer-caption">Un document, plusieurs résultats</div>
 <div class="transfer-flow">
 <div class="transfer-paper"><div class="transfer-paper-icon">${icon('file')}</div><strong>Bilan biologique</strong><small>PDF ou photo</small><span class="paper-lines" aria-hidden="true"><i></i><i></i><i></i></span></div>
 <div class="transfer-direction" aria-hidden="true">${icon('right')}</div>
 <div class="transfer-card"><div class="transfer-card-head"><span class="transfer-heart" aria-hidden="true">♥</span><strong>Carte Santé</strong></div><div class="transfer-samples"><span>Glycémie${icon('check')}</span><span>Hémoglobine${icon('check')}</span><span>CRP${icon('check')}</span></div><div class="transfer-ready">${icon('plus')} Prête à ajouter</div></div>
 </div><span class="transfer-demo-note">Illustration d’un import groupé</span></div>
 </section>
 <div class="module-grid" aria-label="Choisir le type de document">
 ${moduleCard('home','Analyses','Bilans sanguins, résultats biologiques et examens de laboratoire.','lab-module',false)}
 ${moduleCard('vaccin','Vaccins','Carnets, attestations de vaccination et étiquettes.','vax-module',true)}
 <button class="module-card path-module" data-action="pathologie"><span class="module-icon">${icon('file')}</span><span class="module-body"><span class="module-title">Pathologies</span><span class="module-description">Maladies déclarées et symptômes réellement ressentis.</span><span class="module-link">Préparer un épisode${icon('right')}</span></span></button>
 </div>
 <div class="start-help"><span>Première utilisation ?</span>${btn('help','Suivre le guide interactif','link','right')}</div>`
}
const guideState={topic:'analyses',mode:'file',step:1,value:'8,7',date:'',verified:false,simulated:false}
const guideModes=[['file','Scan IA locale'],['edit','Saisie manuelle'],['paste','Coller texte / IA']]
function resetGuideExample(){
 guideState.value='8,7';guideState.date='';guideState.verified=false;guideState.simulated=false
}
const guideVaccine=()=>guideState.topic==='vaccins'
function guideImport(){
 const v=guideVaccine(),mode=guideState.mode
 const text=v?'Choisissez une photo de votre carnet, une attestation ou une étiquette.':'Choisissez le PDF de votre bilan ou photographiez les pages du même prélèvement.'
 const modes={
 file:`<div class="guide-preview guide-drop"><span class="stamp">${icon('upload')}</span><strong>${v?'carnet-exemple.pdf':'bilan-exemple.pdf'}</strong><span class="small">PDF · exemple prêt à lire</span><span class="guide-preview-status">${icon('check')} Lecture locale</span></div><p>${text} La lecture optique est automatique.</p>`,
 edit:`<div class="guide-preview"><span class="small">${v?'Nom du vaccin':'Nom de l’analyse'}</span><div class="guide-field">${v?'Repevax':'Glycémie à jeun'}</div><span class="small">${v?'Date de vaccination':'Résultat · unité'}</span><div class="guide-field">${v?'14/02/2025':'0,87 g/L'}</div></div><p>Recherchez le nom, recopiez les informations du document puis ajoutez chaque ${v?'vaccination':'analyse'} avant de vérifier.</p>`,
 paste:`<div class="guide-preview guide-text-preview"><span class="small">Texte ou tableau obtenu</span><pre>${v?'Vaccin | Date de vaccination | Lot\nRepevax | 2025-02-14 | AB1234':'Analyse | Résultat | Unité\nGlycémie à jeun | 0,87 | g/L'}</pre></div><p>Copiez les consignes dans votre propre IA ou collez un tableau existant. Une IA en ligne recevrait votre document ; préférez une IA locale.</p>`
 }
 return `<div class="guide-step-content"><h2>Choisissez comment importer</h2><p>Essayez l’un des trois modes avec un exemple fictif.</p>
 <div class="tabs guide-tabs">${guideModes.map(([a,t])=>`<button data-action="guide-mode" data-mode="${a}" class="${mode===a?'active':''}" aria-pressed="${mode===a}">${icon(a)}<span>${t}</span></button>`).join('')}</div>
 ${modes[mode]}<div class="actions guide-actions">${btn('guide-next','Continuer avec l’exemple','main','right')}</div></div>`
}
function guideVerify(){
 const v=guideVaccine()
 const sample=v?'<strong>Repevax</strong><span>Date de vaccination : 14/02/2025</span><span>Lot : AB1234</span>':'<strong>Glycémie à jeun</strong><span>Résultat : 0,87 g/L</span>'
 const exercise=v?'<p>La date de vaccination n’a pas été reconnue. Recopiez-la depuis le document, jamais depuis une date de péremption.</p>':'<p>Dans cet exemple, une erreur s’est glissée dans la valeur. Corrigez le résultat à partir du document original.</p>'
 const field=v?`<label for="guide-date">Date de vaccination<input id="guide-date" type="date" value="${esc(guideState.date)}" max="${today()}"></label>`:`<label for="guide-value">Résultat (g/L)<input id="guide-value" type="text" inputmode="decimal" value="${esc(guideState.value)}" autocomplete="off"></label>`
 return `<div class="guide-step-content"><h2>Comparez les informations</h2><p>Le moteur peut mal lire des valeurs ou des dates. Faites le test.</p><div class="guide-comparison">
 <div class="guide-preview guide-original"><span class="small">${icon('file')} Document original</span>${sample}</div>
 <div class="guide-preview guide-correction"><span class="small">${icon('edit')} Données à vérifier</span><strong>${v?'Repevax':'Glycémie à jeun'}</strong>${field}${v?'<span class="small">Lot : AB1234</span>':''}</div></div>
 ${exercise}<label class="check guide-checked"><input type="checkbox" id="guide-verified" ${guideState.verified?'checked':''}>J’ai vérifié les informations de l’exemple.</label>
 <div id="guide-error" class="guide-error" role="status" aria-live="polite"></div><p class="small">Avec vos propres documents, renseignez aussi l’identité du patient pour préparer la carte.</p>
 <div class="actions guide-actions">${btn('guide-prev','Précédent','secondary')}${btn('guide-next','Préparer l’exemple','main','right')}</div></div>`
}
function guideFinish(){
 const v=guideVaccine()
 return `<div class="guide-step-content"><h2>Ajouter à Apple Santé</h2><p>Sur iPhone, touchez le bouton d’ajout de la carte, puis confirmez dans Santé.</p>
 <div class="guide-preview guide-health"><span class="transfer-heart" aria-hidden="true">♥</span><div><h3>${v?'Vaccination':'Résultat de laboratoire'}</h3><span class="small">Carte de démonstration · aucune donnée réelle</span></div><div class="guide-health-action">${guideState.simulated?'<div class="good">'+icon('check')+'Simulation terminée. Aucune donnée n’a été envoyée à Santé.</div>':btn('guide-simulate','Simuler l’ajout à Santé','main','plus')}</div></div>
 <p class="small">La carte réelle est signée localement par défaut, mais n’est pas un certificat médical. iOS peut refuser l’import. Le partage de la carte et le JSON restent disponibles en secours.</p>
 <div class="actions guide-actions">${btn('guide-prev','Précédent','secondary')}${btn('guide-start',draftIn(v)?'Reprendre mon brouillon':v?'Ouvrir Vaccins':'Ouvrir Analyses','main','right')}</div></div>`
}
function guide(){
 const step=guideState.step
 return `<div class="page-heading guide-heading"><h1>Guide d’utilisation</h1><p>Apprenez à importer vos données avec un exemple, en trois étapes.</p></div>
 <section class="panel guide-wizard" aria-label="Parcours interactif">
 <div class="guide-top"><span class="small">Que souhaitez-vous ajouter ?</span><div class="guide-topic tabs">${[['analyses','Analyses','laboratory'],['vaccins','Vaccins','vaccination']].map(([topic,t,i])=>`<button data-action="guide-topic" data-topic="${topic}" aria-pressed="${guideState.topic===topic}" class="${guideState.topic===topic?'active':''}">${icon(i)}${t}</button>`).join('')}</div></div>
 <div class="guide-stepper" aria-label="Étapes du guide">${['Importer','Vérifier','Ajouter'].map((t,i)=>`<button data-action="guide-step" data-i="${i+1}" class="${i+1===step?'active':''}" ${i+1===step?'aria-current="step"':''}><b>${i+1}</b><span>${t}</span></button>`).join('<hr>')}</div>
 <div class="guide-demo-note">${icon('file')}Exemple fictif · aucun ajout réel à Santé</div>
 ${step===1?guideImport():step===2?guideVerify():guideFinish()}
 </section>
 <section class="guide-faq"><h2>Questions fréquentes</h2>
 <details><summary>Quelle IA lit mes documents ?</summary><p>Tesseract.js utilise un modèle de reconnaissance optique français embarqué. PDF.js lit le texte natif des PDF. Les deux moteurs fonctionnent dans le navigateur, sans service distant.</p></details>
 <details><summary>Puis-je utiliser BilanLocal hors ligne ?</summary><p>Oui, une fois la page chargée et sa mise en cache terminée. L’ouverture et la vérification d’une carte dans Santé dépendent d’iOS.</p>${btn('install','Installer l’application','link','phone')}</details>
 <details><summary>Mes brouillons sont-ils conservés ?</summary><p>Vous pouvez naviguer entre les sections sans perdre vos brouillons en cours. Par défaut, ils restent uniquement en mémoire pendant la session. Pour les retrouver après avoir fermé l’application, activez la mémoire du navigateur lors de la vérification.</p></details>
 <details><summary>Comment vérifier les informations reconnues ?</summary><p>Après un scan, affichez le document original sur la page de vérification ou touchez « Voir l’original » près d’une ligne. Les mentions orange signalent des points à vérifier en priorité, mais ne garantissent pas l’exactitude des autres lignes. La relecture d’un PDF conserve vos corrections.</p></details>
 <details><summary>Que faire si Santé refuse la carte ?</summary><p>Vérifiez l’identité, les dates et les données, puis essayez le partage de la carte. Certaines cartes personnelles ne sont pas acceptées ; conservez votre export JSON et votre document original.</p></details>
 <details><summary>Comment les intervalles sont-ils lus ?</summary><p>La comparaison se limite aux bornes numériques indiquées dans le document. Ce n’est pas une interprétation médicale.</p></details>
 </section>`
}
function guideValid(){
 return guideState.verified&&(guideVaccine()?guideState.date==='2025-02-14':/^(?:0[,.]87(?:0*)?)$/.test(guideState.value.trim()))
}
function guideStep(next){
 guideState.step=Math.max(1,Math.min(3,next));render(true)
 $('#page .guide-stepper [aria-current=step]')?.focus({preventScroll:true})
}
function guideNext(){
 if(guideState.step===2&&!guideValid()){
  $('#guide-error').textContent=guideVaccine()&&guideState.date!=='2025-02-14'?'Recopiez le 14/02/2025 indiqué sur le document.':!guideVaccine()&&!/^(?:0[,.]87(?:0*)?)$/.test(guideState.value.trim())?'Le résultat du document est 0,87 g/L. Corrigez la valeur.':'Cochez la case après avoir vérifié l’exemple.'
  return
 }
 guideStep(guideState.step+1)
}
const vaccinePrompt='Transcris uniquement les vaccinations réellement administrées figurant sur ce document, sans interprétation. Fournis un tableau Markdown à cinq colonnes : Vaccin | Date de vaccination | Lot | Dose/rappel | Professionnel. Une injection par ligne, même si le vaccin est identique. Recopie le nom exact, la date réelle d’injection au format AAAA-MM-JJ, le lot et les autres mentions si présentes. Une étiquette seule ne prouve pas une injection : si la date réelle n’est pas écrite, laisse-la vide. Ne confonds jamais date de péremption, fabrication, édition ou rendez-vous avec la date de vaccination. Laisse les autres champs absents vides. N’invente rien, ne retranscris pas l’identité du patient. Ne mets pas le tableau dans un bloc de code.'
const vaccineFields=(s,required=true)=>`<label>Nom du vaccin${required?' *':''}<input name="name" list="vaccine-names" value="${esc(s.name)}" placeholder="Ex. Repevax" autocomplete="off" spellcheck="false" maxlength="160"></label>
${input('date','Date de vaccination'+(required?' *':''),s.date,'','date')}
<div class="vax-target small">${esc(matchVaccine(s.name)?.targets||'')}</div><details ${s.lot||s.dose||s.provider?'open':''}><summary>Informations complémentaires · facultatives</summary><div class="grid">${input('lot','Numéro de lot',s.lot,'Ex. AB1234')}${input('dose','Dose ou rappel',s.dose,'Ex. 2e dose')}${input('provider','Professionnel de santé',s.provider)}</div></details>`
const vaxList=()=>`<datalist id="vaccine-names">${vaccines.map(v=>opt(v.name,v.targets)).join('')}</datalist>`
const vaxCommon=['Repevax','Boostrixtetra','Vaxigrip','Comirnaty','Gardasil 9','Priorix']
function vaccineChoices(){
 const el=$('#vaccine-pick');if(!el)return
 const q=vnorm(vEntry.name)
 const found=vaccines.filter(x=>q?q.split(' ').every(w=>vnorm(x.name+' '+x.targets).includes(w)):vaxCommon.includes(x.name)).slice(0,10)
 el.innerHTML=found.length?found.map(v=>`<button data-action="vax-pick" data-i="${vaccines.indexOf(v)}"><span>${esc(v.name)}<small>${esc(v.targets)}</small></span>${icon('right')}</button>`).join(''):'<p class="small">Vous pouvez conserver le nom exact indiqué sur votre carnet.</p>'
}
function startVaccines(){
 panel.innerHTML=`<div class="tabs">${[['file','Scan IA locale'],['edit','Saisie manuelle'],['paste','Coller texte / IA']].map(([a,t])=>`<button data-action="${a}" class="${method===a?'active':''}" aria-pressed="${method===a}">${icon(a)}<span>${t}</span></button>`).join('')}</div>
 <div id="method"></div>${vaccinesCount()&&method!=='edit'?'<div class="actions">'+btn('return','Vérifier mes vaccins ('+vaccinesCount()+')','secondary','right')+'</div>':''}
 <button type="button" class="hint hint-button" data-action="${method==='file'?'ocrInfo':'privacy'}" aria-haspopup="dialog">${icon('shield')}<span>Vos vaccins restent sur cet appareil.</span></button>`
 const area=$('#method')
 if(method==='file'){
  area.innerHTML=`<div class="drop" id="drop"><div class="stamp">${icon('upload')}</div><h2>Importez vos vaccins</h2><p>Carnet, certificat ou étiquette de vaccin</p><p class="small">PDF, JPG ou PNG · 35 Mo par fichier</p>${btn('browse','Choisir un fichier','main')}<input type="file" id="file" accept=".pdf,image/jpeg,image/png,image/webp,image/heic,image/heif" multiple hidden></div>`
  const drop=$('#drop')
  drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')}
  drop.ondragleave=()=>drop.classList.remove('over')
  drop.ondrop=e=>{e.preventDefault();process(e.dataTransfer.files)}
  $('#file').onchange=e=>process(e.target.files)
 }else if(method==='edit'){
  area.innerHTML=`<div class="stack"><div><h2>Saisir une vaccination</h2><p>Recopiez le nom et la date réelle de l’injection. Le reste est facultatif.</p></div>
  ${vaccinesCount()?'<div class="manual-progress"><strong>'+vaccinesCount()+' vaccination(s) ajoutée(s)</strong>'+btn('return','Vérifier mes vaccins','main','right')+'</div>':''}
  <div class="entry-card stack" id="vax-entry">${vaxList()}${vaccineFields(vEntry)}<div id="vaccine-pick" class="pick"></div>${btn('vax-add','Ajouter cette vaccination','main','plus')}</div>
  ${vaccinesCount()?'<div class="manual-list"><h3>Vaccinations ajoutées</h3><div class="manual-rows">'+state.vax.shots.map((s,i)=>`<div class="manual-row"><div><strong>${esc(s.name)}</strong><span>${esc(s.date||'Date à compléter')}</span></div><button data-action="vax-remove" data-i="${i}" class="icon danger" aria-label="Retirer ${esc(s.name)}">${icon('trash')}</button></div>`).join('')+'</div></div>':''}</div>`
  vaccineChoices()
 }else{
  area.innerHTML=`<div class="stack"><div><h2>Importer le texte de vos vaccinations</h2><p>Collez les informations de votre carnet ou le tableau obtenu avec votre propre IA.</p></div>
  <div class="ai-guide"><div class="line"><strong>Vous utilisez une autre IA ?</strong>${btn('copy','Copier les consignes','secondary','paste')}</div><p class="small">Joignez le document à votre IA locale avec les consignes, puis collez sa réponse. Une IA en ligne recevrait votre document.</p></div>
  <div class="line"><label for="raw">Texte ou tableau obtenu</label>${btn('clipboard','Coller le texte','link','paste')}</div>
  <textarea id="raw" aria-label="Texte des vaccinations" spellcheck="false" placeholder="Vaccin | Date de vaccination | Lot | Dose/rappel | Professionnel&#10;Repevax | 2025-02-10 | AB1234 | Rappel |">${esc(raw)}</textarea>
  <p class="small">Une injection par ligne. Laissez vide une date inconnue, ne recopiez jamais la date de péremption.</p>
  <div class="line">${!vaccinesCount()?btn('sample','Voir un exemple fictif','link'):''}${btn('clear-text','Vider le texte','link','trash')}${btn('parse','Importer les vaccinations','main','right')}</div></div>`
  $('#raw').oninput=e=>{raw=e.target.value}
 }
}
function ingestVaccines(pages=[]){
 const parsed=parseVaccinations(raw)
 if(!parsed.shots.length){if(!vaccinesCount()){sourcePages.push(...pages)}method='paste';render();alertUser('Aucun vaccin reconnu automatiquement. Le texte lu est conservé : vérifiez-le ou passez à la saisie manuelle.');return}
 state.vax.shots.push(...attachSources(parsed.shots,pages,sourcePages.length));sourcePages.push(...pages);missed.push(...parsed.skipped);raw='';stage=2;save();render(true)
}
function validateShot(s){
 if(!s.name.trim())return 'Indiquez le nom exact du vaccin.'
 if(!s.date||vaccineDate(s.date)!==s.date||s.date>today()||(state.person.birth&&s.date<state.person.birth))return 'Renseignez la date réelle de vaccination (pas la date de péremption).'
 return ''
}
function addVaccine(){
 const s=Object.fromEntries(Object.entries(vEntry).map(([k,v])=>[k,v.trim()]))
 const error=validateShot(s);if(error)return alertUser(error)
 if(state.vax.shots.some(x=>vnorm(x.name)===vnorm(s.name)&&x.date===s.date))return alertUser('Ce vaccin existe déjà à cette date. Vérifiez la vaccination en cours.')
 state.vax.shots.push(s);vEntry=freshVEntry();save();render();notice('Vaccination ajoutée. Vous pouvez en ajouter une autre ou vérifier vos vaccins.',true)
}
const currentRows=()=>state.vax?state.vax.shots:state.rows
const flagsFor=(row,counts)=>state.vax?vaccineFlags(row,currentRows(),sourcePages,today(),state.person.birth):analysisFlags(row,currentRows(),sourcePages,counts)
function allFlags(){
 const rows=currentRows(),counts=new Map()
 if(!state.vax)for(const r of rows){const k=analysisKey(r);counts.set(k,(counts.get(k)||0)+1)}
 return new Map(rows.map(r=>[r,flagsFor(r,counts)]))
}
const pendingSuggestion=row=>row.suggestion&&row[row.suggestion.field]===row.suggestion.from
const suggestionButton=(row,i)=>pendingSuggestion(row)?`<button data-action="suggestion" data-i="${i}" class="secondary suggestion-action">${icon('edit')} Vérifier ${row.suggestion.field==='unit'?'l’unité':'le nom'} : ${esc(row.suggestion.value)}</button>`:''
const sourceLink=(row,i)=>Array.isArray(row.sourceRefs)&&row.sourceRefs.some(n=>sourcePages[n])?'<button data-action="rowSource" data-i="'+i+'" class="link source-link">'+icon('file')+'Voir l’original</button>':''
const sourceLabel=(p,i)=>'Document '+([...new Set(sourcePages.map(q=>q.file))].indexOf(p.file)+1)+' · page '+p.page+(p.total>1?' / '+p.total:'')+' · '+p.file.name
function viewer(index=activeSource,modal=false){
 if(!sourcePages.length)return ''
 index=Math.max(0,Math.min(index,sourcePages.length-1))
 return `<div class="source-viewer" data-source-index="${index}"><div class="line source-actions">${modal?btn('zoomImage','Zoom +','secondary','plus'):btn('zoomSource','Agrandir','link','file')}</div>
 ${sourcePages.length>1?`<label class="small">Page à afficher<select class="source-select" aria-label="Page à afficher">${sourcePages.map((p,i)=>opt(String(i),sourceLabel(p,i),String(index))).join('')}</select></label>`:''}
 <div class="source-frame" aria-live="polite"><p class="small">Préparation de l’aperçu local…</p></div><p class="small source-caption"></p>
 <div class="source-local small">${icon('shield')}Aperçu local · non sauvegardé</div></div>`
}
function sourcePanel(open=true){return sourcePages.length?`<details class="source-panel" ${open?'open':''}><summary>${icon('file')} Document original · ${sourcePages.length} page(s)</summary>${viewer()}</details>`:''}
async function loadPreview(root,index){
 const frame=root?.querySelector('.source-frame'),caption=root?.querySelector('.source-caption'),source=sourcePages[index]
 if(!frame||!source)return
 clearPreviews(root);root.dataset.sourceIndex=String(index)
 const token=String(Number(root.dataset.previewToken||0)+1);root.dataset.previewToken=token
 frame.innerHTML='<p class="small">Préparation de l’aperçu local…</p>'
 caption.textContent=sourceLabel(source,index)
 try{
  const blob=await previewPage(source)
  if(!root.isConnected||root.dataset.previewToken!==token||root.closest('dialog')&&!dialog.open)return
  const url=URL.createObjectURL(blob)
  const img=new Image();img.alt='Aperçu de la page originale';img.src=url;img.dataset.previewUrl=url
  frame.replaceChildren(img)
 }catch{if(root.isConnected&&root.dataset.previewToken===token)frame.innerHTML='<p class="warn">Aperçu indisponible sur ce navigateur. Comparez avec votre fichier d’origine.</p>'}
}
function mountSource(){
 const root=panel.querySelector('.source-viewer')
 if(root){
  const details=root.closest('details')
  if(details?.open)loadPreview(root,Number(root.dataset.sourceIndex))
  else details?.addEventListener('toggle',()=>{if(details.open&&!root.dataset.previewToken)loadPreview(root,Number(root.dataset.sourceIndex))})
 }
 refreshFlags()
}
function refreshFlags(){
 const el=$('#attention-count');if(!el||$('.lab-review'))return
 const rows=currentRows(),flags=allFlags(),count=rows.filter(r=>flags.get(r).length).length
 if(el)el.textContent=count?count+' ligne(s) à contrôler en priorité':'Aucun point particulier détecté · vérifiez chaque ligne'
 panel.querySelectorAll('[data-review-flags]').forEach(el=>{
  const r=rows[Number(el.dataset.reviewFlags)];if(!r)return
  const list=flags.get(r);el.innerHTML=list.map(f=>'<span class="review-flag">'+esc(f)+'</span>').join('');el.closest('.record,.vax-record')?.classList.toggle('needs-attention',!!list.length);const suggestion=el.closest('.record')?.querySelector('.suggestion-action');if(suggestion)suggestion.hidden=!pendingSuggestion(r)
 })
}
function sourceModal(index,row=null){
 if(!sourcePages[index])return
 const text=row?(state.vax?[row.name,row.date||'Date manquante',row.lot?'Lot '+row.lot:''].filter(Boolean).join(' · '):[row.name,row.value,row.unit,row.ref?'Réf. '+row.ref:''].filter(Boolean).join(' · ')):''
 show('Comparer au document original',(row?`<div class="source-reading"><strong>Donnée saisie</strong><p>${esc(text)}</p>${row.sourceRefs?.length>1?'<p class="small">Plusieurs pages contiennent cette ligne. Sélectionnez la bonne page.</p>':''}</div>`:'')+viewer(index,true))
 dialog.classList.add('source-modal')
 loadPreview(dialog.querySelector('.source-viewer'),index)
}
dialog.addEventListener('close',()=>{clearPreviews(dialog);dialog.classList.remove('source-modal');dialog.querySelectorAll('.source-frame').forEach(el=>el.replaceChildren())})
document.addEventListener('change',e=>{
 if(!e.target.matches('.source-select'))return
 const root=e.target.closest('.source-viewer'),i=Number(e.target.value)
 if(!root.closest('dialog'))activeSource=i
 loadPreview(root,i)
})
const vaxFields=['name','date','lot','dose','provider','place']
const sameVaxFields=(a,b)=>vaxFields.every(k=>String(a[k]||'').trim()===String(b[k]||'').trim())
const vaxHasChanges=()=>!!vaxEditor&&!sameVaxFields(vaxEditor.draft,vaxEditor.baseline)
const vaxArgs=rows=>[rows,sourcePages,today(),state.person.birth]
function saveVax({renderAfter=true,explicit=true}={}){
 if(!vaxEditor)return true
 const {index,draft}=vaxEditor,rows=[...state.vax.shots]
 const changed=vaxHasChanges(),r={...draft,...Object.fromEntries(vaxFields.map(k=>[k,String(draft[k]||'').trim()]))}
 if(changed)delete r.readingAcknowledged
 if(index===null){
  if(!changed&&!explicit){vaxEditor=null;return true}
  if(!r.name)return fieldProblem('#vax-editor input[name=name]','Indiquez le nom du vaccin.')
  rows.push(r)
 }else rows[index]=r
 // Incomplete imported shots may remain in the draft; final export still
 // requires a real date and name. Only an explicit check confirms OCR.
 if(explicit&&index!==null&&canAcknowledgeVaccine(state.vax.shots[index],...vaxArgs(state.vax.shots)))acknowledgeVaccine(r,...vaxArgs(rows))
 state.vax.shots=rows;vaxEditor=null;prepared=null;save()
 if(renderAfter)render()
 return true
}
function flushVax(){
 if(!vaxEditor)return true
 if(!vaxHasChanges()){vaxEditor=null;return true}
 return saveVax({renderAfter:false,explicit:false})
}
function flushEditor(){return flushLab()&&flushVax()}
function editorHasChanges(){return !!labEditor&&labHasChanges()||vaxHasChanges()}
function closeEditor(){
 const changed=editorHasChanges(),verified=$('#verified')?.checked
 if(!flushEditor())return false
 render()
 if(!changed&&verified&&$('#verified'))$('#verified').checked=true
 return true
}
function editVax(index=null){
 if(vaxEditor?.index===index){closeEditor();return}
 if(!flushVax())return
 if(index!==null&&!state.vax.shots[index])return
 const draft=index===null?blankShot():{...state.vax.shots[index]}
 vaxEditor={index,draft,baseline:{...draft}}
 render();$('#vax-editor')?.scrollIntoView({block:'nearest'})
 if(index===null)$('#vax-editor input')?.focus()
}
function vaxEditorContent(){
 const {index,draft}=vaxEditor,original=index==null?null:state.vax.shots[index]
 const points=original?flagsFor(original):[],verify=original&&canAcknowledgeVaccine(original,...vaxArgs(state.vax.shots))
 return `<div class="lab-editor" id="vax-editor" role="group" aria-label="Modifier la vaccination">
 <h3>${index===null?'Ajouter une vaccination':'Modifier la vaccination'}</h3>
 <div class="lab-edit-fields" data-vax-draft>${vaccineFields(draft)}
 ${points.length?'<div class="lab-flags">'+points.map(f=>'<span>'+esc(f)+'</span>').join('')+'</div>':''}
 ${original?sourceLink(original,index):''}
 ${original?.original?'<details class="lab-raw"><summary>Texte lu sur le document</summary><p class="small">'+esc(original.original)+'</p></details>':''}
 ${original?`<button class="link danger lab-remove" data-action="vax-remove" data-i="${index}">${icon('trash')}Retirer cette vaccination</button>`:''}</div>
 ${verify?'<p class="small">Comparez la lecture à l’original avant de vérifier.</p>':''}
 <div class="lab-edit-actions">${btn('vax-save',verify?'Vérifier':'Enregistrer','main')}${btn('vax-cancel','Annuler','secondary')}</div></div>`
}
const checkedLabel=()=>'<span class="lab-status lab-checked">Vérifié manuellement</span>'
function vaxRow(s,i,points){
 const open=vaxEditor?.index===i,item=matchVaccine(s.name),valid=!!s.date&&vaccineDate(s.date)===s.date&&s.date<=today()&&(!state.person.birth||s.date>=state.person.birth)
 const status=points.length?(canAcknowledgeVaccine(s,...vaxArgs(state.vax.shots))?'Vérifier':'À compléter'):''
 return `<article class="lab-result vax-record ${points.length?'lab-attention':''}" data-shot="${i}"><div class="lab-row">
 <div class="lab-description"><strong>${esc(s.name||'Vaccin à compléter')}</strong><small>${esc(item?.targets||'')}</small>${status?'<span class="lab-status">'+status+'</span>':vaccineAcknowledged(s,...vaxArgs(state.vax.shots))?checkedLabel():''}</div>
 <div class="lab-value"><strong class="lab-number vax-date">${esc(s.date?s.date.split('-').reverse().join('/'):'—')}</strong><small class="${valid?'':'lab-status'}">${valid?'':s.date?'Date à vérifier':'Date manquante'}</small></div>
 <div class="lab-reference"><span>${esc(s.lot||'—')}</span><small>${esc(s.dose||'')}</small></div>
 <button class="lab-edit-button" data-action="vax-edit" data-i="${i}" aria-label="${open?'Fermer':'Modifier'} ${esc(s.name||'la vaccination')}" aria-expanded="${open}">${icon(open?'close':'edit')}</button></div>
 ${open?vaxEditorContent():''}</article>`
}
function reviewVaccines(){
 const flags=allFlags(),rows=state.vax.shots.map((s,i)=>({s,i,points:flags.get(s)}))
 rows.sort((a,b)=>(a.s.date||'9999').localeCompare(b.s.date||'9999')||a.i-b.i)
 const priority=rows.filter(r=>r.points.length),groups=vaxPriority&&priority.length?[['À vérifier en priorité',priority],['Vaccinations',rows.filter(r=>!r.points.length)]]:[['Vaccinations',rows]]
 panel.innerHTML=`<div class="stack lab-review vax-review"><div class="line lab-review-title"><div><h2>Vérifier mes vaccins</h2><p class="small">${vaccinesCount()} vaccination(s) · ${state.vax.shots.filter(s=>!s.date).length} date(s) à compléter</p></div>${btn('reset','Effacer','danger','trash')}</div>
 ${profile()}
 <div class="lab-alert"><strong>Vérifiez chaque injection avec le carnet original.</strong> Une étiquette ne prouve pas une injection. Ne recopiez jamais la date de péremption.</div>
 ${sourcePanel(false)}
 ${priority.length?`<div class="lab-tools"><span id="attention-count" class="small">${priority.length} à vérifier en priorité</span><button class="link" data-action="attention" aria-pressed="${vaxPriority}">${vaxPriority?'Par date':'Priorité'}</button></div>`:''}
 ${vaxList()}<div class="lab-results vax-results"><div class="lab-table-head"><span>Vaccin</span><span>Date</span><span>Lot</span><button class="lab-edit-button" data-action="vax-blank" aria-label="Ajouter une vaccination">${icon('plus')}</button></div>
 ${groups.filter(([,g])=>g.length).map(([label,g])=>`<section class="lab-category"><h3>${label} <span>${g.length}</span></h3>${g.map(({s,i,points})=>vaxRow(s,i,points)).join('')}</section>`).join('')}
 ${!rows.length?'<p class="small lab-empty">Ajoutez une vaccination pour continuer.</p>':''}
 ${vaxEditor?.index===null?vaxEditorContent():''}</div>
 <div class="lab-bottom">${btn('vax-blank','Ajouter une vaccination','link','plus')}</div>
 <details class="lab-import-details"><summary>Détails de l’import</summary>
 ${readingNotes.length?'<details><summary>Notes de lecture</summary><ul>'+readingNotes.map(n=>'<li>'+esc(n)+'</li>').join('')+'</ul></details>':''}
 ${missed.length?'<details><summary>Texte non associé à un vaccin</summary><pre class="vax-original">'+esc(missed.join('\n'))+'</pre></details>':''}
 ${controls()}</details>
 <label class="check"><input id="verified" type="checkbox">J’ai vérifié le nom et la date réelle de chaque injection avec mon document original.</label>
 <div class="actions">${btn('next','Préparer l’ajout à Santé','main','right')}</div></div>`
 mountSource()
}
function advanceVaccines({json=false}={}){
 if(!vaccinesCount())return fieldProblem('[data-action=vax-blank]','Ajoutez au moins une vaccination.')
 if(state.person.birth&&!validBirth())return fieldProblem('#profile input[name=birth]','Vérifiez la date de naissance.')
 for(const [i,s] of state.vax.shots.entries()){
  const error=validateShot(s)
  if(error){editVax(i);return fieldProblem('#vax-editor input[name='+(!s.name.trim()?'name':'date')+']',error)}
 }
 const seen=new Set()
 for(const [i,s] of state.vax.shots.entries()){
  const key=vnorm(s.name)+'|'+s.date
  if(seen.has(key)){editVax(i);return fieldProblem('#vax-editor input[name=date]','Vérifiez ce doublon : même vaccin et même date.')}
  seen.add(key)
 }
 if(!json&&!identityProblem(true))return
 if(!$('#verified').checked)return fieldProblem('#verified','Confirmez la vérification des informations avant de poursuivre.')
 stage=3;save();render(true)
}
function render(top=false){
 signingRequest?.abort();signingRequest=null
 clearPreviews(panel)
 notice('')
 const isTool=route==='analyses'||route==='vaccins'
 document.querySelectorAll('nav button,.brand').forEach(b=>{
  const active=routes[b.dataset.action]===route
  if(!b.classList.contains('brand'))b.classList.toggle('active',active)
  if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')
 })
 $('#page').hidden=isTool;panel.hidden=!isTool;$('#steps').hidden=!isTool
 const titles={accueil:'Accueil',analyses:'Analyses',vaccins:'Vaccins',pathologies:'Pathologies',guide:'Guide'}
 document.title='BilanLocal · '+titles[route]
 if(!isTool){
   $('#intro').style.display='none'
   panel.replaceChildren();$('#steps').replaceChildren();prepared=null
   if(route==='pathologies')renderPathologies($('#page'));else $('#page').innerHTML=route==='guide'?guide():welcome()
 }else{
   $('#page').replaceChildren()
   const vaccine=!!state.vax
   $('#intro').innerHTML=stage===1?(vaccine?intro.replace('Vos analyses','Vos vaccins').replace('Importez votre bilan et ajoutez-le à Santé depuis votre iPhone.','Importez votre carnet de vaccination ou une étiquette de vaccin.'):intro):''
   const showIntro=stage===1
   $('#intro').style.display=showIntro?'':'none'
   $('#steps').style.paddingTop=showIntro?'':'26px'
   $('#steps').innerHTML='<div class="steps">'+['Importer','Vérifier','Ajouter'].map((t,i)=>`<span class="${i+1<=stage?'active':''}" ${i+1===stage?'aria-current="step"':''}><b>${i+1<stage?icon('check'):i+1}</b>${t}</span>`).join('<hr>')+'</div>'
   if(stage===1){if(vaccine)startVaccines();else start()}
   else if(stage===3)finish()
   else if(vaccine)reviewVaccines();else review()
 }
 if(top)window.scrollTo(0,0)
}
function start(){
 panel.innerHTML=`<div class="tabs">${[['file','Scan IA locale','Scan IA locale'],['edit','Saisie manuelle','Saisie manuelle'],['paste','Coller texte ou IA','Coller texte / IA']].map(([a,t,m])=>`<button data-action="${a}" class="${method===a?'active':''}" aria-pressed="${method===a}">${icon(a)}<span class="desktop">${t}</span><span class="mobile">${m}</span></button>`).join('')}</div>
 <div id="method"></div>${state.rows.length&&method!=='edit'?'<div class="actions">'+btn('return','Revenir au bilan ('+state.rows.length+')','secondary','right')+'</div>':''}
 <button type="button" class="hint hint-button" data-action="${method==='file'?'ocrInfo':'privacy'}" aria-haspopup="dialog" aria-label="Vos analyses restent sur cet appareil. En savoir plus.">${icon('shield')}<span>Vos analyses restent sur cet appareil.</span></button>`
 const area=$('#method')
 if(method==='file'){
  area.innerHTML=`<div class="drop" id="drop"><div class="stamp">${icon('upload')}</div><h2>Importez votre bilan</h2><p>PDF, JPG ou PNG · 35 Mo par fichier</p>${btn('browse','Choisir un fichier','main')}<input type="file" id="file" accept=".pdf,image/jpeg,image/png,image/webp,image/heic,image/heif" multiple hidden></div>`
  const drop=$('#drop')
  drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')}
  drop.ondragleave=()=>drop.classList.remove('over')
  drop.ondrop=e=>{e.preventDefault();process(e.dataTransfer.files)}
  $('#file').onchange=e=>process(e.target.files)
 }else if(method==='edit'){
  manual(area)
 }else{
  area.innerHTML=`<div class="stack"><div><h2>Importer le texte d’un bilan</h2><p>Collez un tableau existant ou la réponse de votre propre IA. BilanLocal transforme ce texte en analyses, localement.</p></div>
  <div class="ai-guide"><div class="line"><strong>Vous utilisez une autre IA ?</strong>${btn('copy','Copier les consignes','secondary','paste')}</div><ol><li>Ouvrez votre IA locale (ex. modèle vision dans Ollama).</li><li>Joignez le bilan à cette IA avec les consignes copiées.</li><li>Collez sa réponse ci-dessous.</li></ol><p class="small">Aucune connexion automatique à une IA externe. Une IA en ligne recevrait votre document.</p></div>
  <div class="line"><label for="raw">Texte ou tableau obtenu</label>${btn('clipboard','Coller le texte','link','paste')}</div>
  <textarea id="raw" aria-label="Texte du bilan" autocomplete="off" spellcheck="false" placeholder="Analyse | Résultat | Unité | Référence&#10;Glycémie à jeun | 0,87 | g/L | 0,70 - 1,10">${esc(raw)}</textarea>
  ${demo&&!state.rows.length?'<p class="warn">Exemple fictif. Pour utiliser votre propre bilan, videz ce texte avant de coller vos résultats.</p>':''}<p class="small">Formats acceptés : tableau Markdown, tabulations, points-virgules ou lignes reconnues. Les quatre colonnes sont le nom, le résultat, l’unité et les références.</p>
  <div class="line">${!state.rows.length?btn('sample','Voir un exemple fictif','link'):''}${btn('clear-text','Vider le texte','link','trash')}${btn('parse','Importer les résultats','main','right')}</div></div>`
  $('#raw').oninput=e=>{raw=e.target.value}
 }
}
const common=['Hémoglobine','Glycémie à jeun','Cholestérol total','Créatinine','Ferritine','CRP']
function manual(area){
 const chosen=entry.index===-1?null:catalog[entry.index]
 const editing=entry.index!==null
 area.innerHTML=`<div class="stack"><div><h2>Saisir une analyse à la main</h2><p>Choisissez une analyse, recopiez sa valeur et son unité, puis ajoutez-la au bilan.</p></div>
 ${state.rows.length?`<div class="manual-progress"><span><strong>${exportRows(state.rows).length}</strong> analyse${exportRows(state.rows).length>1?'s':''} ajoutée${exportRows(state.rows).length>1?'s':''}</span>${btn('return','Vérifier mon bilan','main','right')}</div>`:''}
 ${!editing?`<div class="stack manual-picker"><label for="query">Rechercher le nom de l’analyse</label><input id="query" type="search" value="${esc(entry.query)}" placeholder="Ex. Cholestérol, glycémie, ferritine…" aria-label="Rechercher une analyse" autocomplete="off">
 <div id="pick" class="pick"></div>${btn('manual-custom','Mon analyse ne figure pas dans la liste','link','plus')}</div>`:
 `<div class="entry-card stack"><div class="line"><div><span class="small">Analyse sélectionnée</span><h3>${esc(chosen?.name||'Autre analyse')}</h3>${chosen?`<span class="small">${esc(chosen.group)}</span>`:''}</div>${btn('manual-change','Changer','link','edit')}</div>
 ${!chosen?`<label>Nom exact de l’analyse<input id="entry-name" data-entry="name" value="${esc(entry.name)}" placeholder="Nom indiqué sur le bilan" autocomplete="off"></label>`:''}
 <div class="grid"><label>Résultat<input id="entry-value" data-entry="value" value="${esc(entry.value)}" placeholder="Ex. 0,87 ou Négatif" autocomplete="off" spellcheck="false"></label>
 <label>Unité ${chosen?`<select id="entry-unit" data-entry="unit"><option value="">Choisir l’unité du bilan</option>${chosen.units.map(u=>opt(u,u==='—'?'Sans unité (qualitatif)':u,entry.unit)).join('')}</select>`:`<input id="entry-unit" data-entry="unit" value="${esc(entry.unit)}" placeholder="Ex. g/L ou —" autocomplete="off">`}</label></div>
 <label>Valeurs de référence (facultatif)<input data-entry="ref" value="${esc(entry.ref)}" placeholder="Ex. 0,70 - 1,10" autocomplete="off"></label>
 <div class="actions">${btn('manual-add','Ajouter cette analyse','main','plus')}</div></div>`}
 ${state.rows.length?`<div class="manual-list"><h3>Analyses ajoutées</h3><div class="manual-rows">${state.rows.map((r,i)=>isDifferentialPercent(r)?'':`<div class="manual-row"><div><strong>${esc(r.name||'Analyse à compléter')}</strong><span>${esc([r.value,r.unit].filter(Boolean).join(' ')||'Valeur à compléter')}</span></div><button data-action="manual-remove" data-i="${i}" class="icon danger" aria-label="Retirer ${esc(r.name)}">${icon('trash')}</button></div>`).join('')}</div>
</div>`:'<p class="small">Les analyses ajoutées apparaîtront ici avant la vérification finale.</p>'}
 </div>`
 if(!editing){$('#query').oninput=e=>{entry.query=e.target.value;choices()};choices()}
}
function choices(){
 const query=norm(entry.query)
 const list=catalog.map((c,i)=>({c,i})).filter(({c})=>!isDifferentialPercent({name:c.name,unit:'%'})||!c.units.includes('%')).filter(({c})=>query?query.split(' ').every(word=>norm([c.code,...c.aliases,c.group].join(' ')).includes(word)):common.includes(c.name))
 $('#pick').innerHTML=`<p class="small">${query?list.length+' résultat(s)':'Analyses fréquentes'}</p>`+list.map(({c,i})=>`<button data-action="choose" data-i="${i}"><span>${esc(c.name)}<small>${esc(c.units.map(u=>u==='—'?'Sans unité':u).join(' · '))}</small></span>${icon('right')}</button>`).join('')+(list.length?'':'<p>Aucun résultat. Vous pouvez saisir une analyse libre ci-dessous.</p>')
}
function addManual(){
 const r={name:entry.name.trim(),value:entry.value.trim(),unit:entry.unit.trim(),ref:entry.ref.trim()}
 if(!validObservation(r))return alertUser('Recopiez le nom, une valeur valide et l’unité exacte du bilan. Pour un résultat qualitatif, choisissez « Sans unité » ou indiquez —.')
 if(isDifferentialPercent(r))return alertUser('Recopiez la concentration après « soit » en G/L ou /mm³.')
 if(state.rows.some(x=>norm(x.name)===norm(r.name)&&x.unit===r.unit))return alertUser('Cette analyse avec la même unité est déjà dans votre bilan. Modifiez la ligne existante lors de la vérification.')
 state.rows=compactAnalysisRows([...state.rows,r]);entry=freshEntry();save();render();notice('Analyse ajoutée. Vous pouvez en ajouter une autre ou vérifier votre bilan.',true)
}
function ingest(pages=[]){
 const result=parse(raw)
 if(result.conflict){method='paste';render();alertUser('Plusieurs dates de prélèvement détectées. Séparez les bilans avant de poursuivre.');return}
 if(!result.rows.length){if(!state.rows.length)sourcePages.push(...pages);method='paste';render();alertUser('Aucune ligne reconnue. Corrigez le texte en séparant les colonnes par des points-virgules ou passez à la saisie manuelle.');return}
 if(state.date&&result.date&&result.date!==state.date){method='paste';render();alertUser('La date diffère de celle du bilan en cours. Exportez chaque prélèvement séparément.');return}
 const newFiles=[...new Set(pages.map(p=>p.file))]
 const missingFileDate=newFiles.some(f=>!parse(pages.filter(p=>p.file===f).map(p=>p.text).join('\n')).date)
 if(pages.length&&((state.rows.length&&(!result.date||!state.date))||newFiles.length>1&&missingFileDate)){
  if(!window.confirm('Certaines dates de prélèvement manquent. Confirmez que tous les documents appartiennent au même prélèvement. Si ce n’est pas le cas, importez-les séparément.')){method='paste';render();return}
 }
 if(result.date)state.date=result.date
 state.rows=compactAnalysisRows([...state.rows,...attachSources(result.rows,pages,sourcePages.length)]);sourcePages.push(...pages);missed.push(...result.skipped);raw=''
 stage=2;save();render(true)
}
async function process(files,{retry=false}={}){
 if(!files.length||busy)return
 if(demo)return alertUser('Effacez l’exemple fictif avant d’importer votre document.')
 const batch=[...files],allowReplay=!state.rows.length&&!state.vax
 busy=true;clearPreviews(panel);panel.innerHTML='<div class="drop import-loading"><h2>Lecture automatique…</h2><div class="import-meter"><progress id="progress" max="100" value="10" aria-label="Progression globale estimée"></progress><strong id="progress-percent" aria-hidden="true">10 %</strong></div><p id="progress-status" role="status">Préparation de la lecture…</p><p class="small">Le document est lu directement sur cet appareil. Gardez cet onglet ouvert.</p></div>'
 const meter=$('#progress'),percent=$('#progress-percent'),status=$('#progress-status')
 const progress=createImportProgress(batch.length,update=>{
   meter.value=update.percent;percent.textContent=update.percent+' %'
   const label=[update.context,update.phase].filter(Boolean).join(' · ')
   if(status.textContent!==label)status.textContent=label
 })
 try{
   const result=await readFiles(batch,progress,retry,!!state.vax)
   progress.complete()
   // Let the completed reading be visible before displaying the results.
   await new Promise(resolve=>setTimeout(resolve,150))
   if(state.vax){readingNotes.push(...result.notes);raw=result.text;ingestVaccines(result.pages);return}
   if(retry){
     const parsed=parse(result.text)
     if(parsed.conflict||!parsed.rows.length){render();return alertUser('La seconde lecture n’a pas donné de bilan exploitable. Les résultats actuels ont été conservés.')}
     if(parsed.date&&state.date&&parsed.date!==state.date){render();return alertUser('La nouvelle lecture indique une autre date. Votre bilan actuel est conservé. Vérifiez le document.')}
     const pageIds=result.pages.map(p=>{
       const i=sourcePages.findIndex(q=>q.file===p.file&&q.page===p.page)
       if(i<0){sourcePages.push(p);return sourcePages.length-1}
       const previous=sourcePages[i],scores=[previous.confidence,p.confidence].filter(Number.isFinite)
       sourcePages[i]={...previous,notes:[...new Set([...previous.notes,...p.notes])],issues:[...(previous.issues||[]),...(p.issues||[])],agreements:[...(previous.agreements||[]),...(p.agreements||[])],confidence:scores.length?Math.min(...scores):null}
       return i
     })
     const incoming=compactAnalysisRows(attachSources(parsed.rows,result.pages,pageIds)),merged=mergeReread(state.rows,incoming)
     state.rows=compactAnalysisRows(merged.rows);missed=[...new Set([...missed,...parsed.skipped])]
     if(parsed.date&&!state.date)state.date=parsed.date
     readingNotes=[...new Set([...readingNotes,...result.notes,...merged.notes])];raw='';stage=2;save();render(true)
     notice('Nouvelle lecture terminée. Vos valeurs actuelles ont été conservées.',true)
   }else{
     // Only retain the first imported batch for an explicit re-read; never
     // replace a collection built from several separate imports.
     replayFiles=allowReplay?batch:[]
     readingNotes=allowReplay?result.notes:[...readingNotes,...result.notes]
     raw=result.text
     ingest(result.pages)
   }
 }catch(e){render();alertUser(e.name==='PasswordException'?'Ce PDF est verrouillé. Importez une copie déverrouillée.':retry?'La nouvelle lecture a échoué. Les résultats actuels ont été conservés.':e instanceof ReferenceError?'Une erreur interne a interrompu la lecture. Actualisez BilanLocal et réessayez.':'Lecture impossible. Essayez un PDF non protégé ou une image JPG ou PNG de moins de 35 Mo.')}
 finally{busy=false}
}
const validDate=d=>!!d&&vaccineDate(d)===d&&d<=today()
const validBirth=()=>validDate(state.person.birth)&&(!state.date||state.vax||state.person.birth<=state.date)
const completeIdentity=()=>hasHealthIdentity(state.person)&&validBirth()
const statusIcon=(ok,good,bad)=>`<span class="completion-status ${ok?'complete':'incomplete'}" title="${esc(ok?good:bad)}" aria-label="${esc(ok?good:bad)}">${icon(ok?'check':'warning')}</span>`
const dateStatus=()=>statusIcon(validDate(state.date),'Date renseignée','Date à renseigner')
const profileStatus=()=>statusIcon(completeIdentity(),'Identité renseignée','Identité à compléter')
const profileStatusText=()=>completeIdentity()?'renseignée':'à compléter'
function refreshCompletion(){
 const date=$('#date-status'),person=$('#profile-status')
 if(date)date.innerHTML=dateStatus()
 if(person){person.innerHTML=profileStatus();$('#profile-text').textContent=profileStatusText()}
 const hint=$('#date-hint');if(hint)hint.hidden=validDate(state.date)
}
// Keep error feedback next to its actual control and open collapsed sections.
function clearProblem(){
 panel.querySelectorAll('.field-problem').forEach(el=>el.remove())
 panel.querySelectorAll('.validation-error').forEach(el=>el.classList.remove('validation-error'))
 panel.querySelectorAll('[data-validation-invalid]').forEach(el=>{el.removeAttribute('aria-invalid');el.removeAttribute('aria-describedby');el.removeAttribute('data-validation-invalid')})
}
function fieldProblem(target,message,{json=false,focus=true}={}){
 clearProblem()
 const el=typeof target==='string'?$(target):target
 if(!el)return alertUser(message)
 for(let ancestor=el.closest('details');ancestor;ancestor=ancestor.parentElement?.closest('details'))ancestor.open=true
 const box=el.closest('label')||el.closest('.lab-result,.vax-record')||(el.matches('button')?el.parentElement:el)
 box.classList.add('validation-error')
 const msg=document.createElement('p');msg.id='validation-message';msg.className='field-problem';msg.setAttribute('role','alert');msg.textContent=message
 if(json){const b=document.createElement('button');b.type='button';b.className='link';b.dataset.action='next-json';b.textContent='Continuer uniquement pour le JSON';msg.append(b)}
 box.append(msg)
 if(el.matches('input,select,textarea')){el.setAttribute('aria-invalid','true');el.setAttribute('aria-describedby',msg.id);el.setAttribute('data-validation-invalid','')}
 if(focus){
  const control=el.matches('input,select,button,textarea')?el:el.querySelector('input,select,button,textarea')
  // Focus the offending field without opening a date picker automatically.
  if(control&&control.type!=='date')control.focus({preventScroll:true})
 }
 box.scrollIntoView({block:'center',behavior:'smooth'})
 return false
}
function identityProblem(json=false){
 const p=state.person
 if(!p.given?.trim())return fieldProblem('#profile input[name=given]','Renseignez le prénom pour Apple Santé.',{json})
 if(!p.family?.trim())return fieldProblem('#profile input[name=family]','Renseignez le nom pour Apple Santé.',{json})
 if(!validBirth())return fieldProblem('#profile input[name=birth]','Renseignez une date de naissance valide, antérieure ou égale au prélèvement.',{json:json&&!p.birth})
 return true
}
function profile(){
 const p=state.person
 return `<details id="profile" ${!completeIdentity()?'open':''}><summary>Identité · <span id="profile-text">${profileStatusText()}</span> <span id="profile-status">${profileStatus()}</span></summary>
 <p class="small">Indiquez les mêmes nom, prénom et date de naissance que dans votre dossier Santé. Facultatif pour le JSON.</p>
 ${p.name?'<p class="small">Ancienne identité : '+esc(p.name)+' · renseignez les champs séparés ci-dessous.</p>':''}
 <div class="grid">${input('given','Prénom(s)',p.given)}${input('family','Nom de famille',p.family)}${input('birth','Date de naissance',p.birth,'','date')}<label>Sexe<select name="gender">${[['','Non renseigné'],['female','Femme'],['male','Homme'],['other','Autre']].map(([v,t])=>opt(v,t,p.gender)).join('')}</select></label></div></details>`
}
const controls=()=>demo?'<div class="warn">Exemple fictif. Effacez-le avant de saisir votre bilan.</div>':`<details><summary>Mémoire du navigateur · ${remember?'activée':'désactivée'}</summary><div class="stack"><p class="small">Le brouillon reste en clair dans ce navigateur. Évitez les appareils partagés. Désactiver cette option supprime la sauvegarde.</p><label class="check"><input id="remember" type="checkbox" ${remember?'checked':''}>Conserver ce brouillon</label><label class="check"><input id="identity" type="checkbox" ${identity?'checked':''} ${remember?'':'disabled'}>Inclure mon identité</label></div></details>`
const blank=()=>({name:'',value:'',unit:'',ref:''})
// A compact review shows the original units and values. The relative
// differential is kept separately from the primary concentration and from
// the Health card. Only the currently edited row expands into inputs.
const resultName=r=>match(r.name,r.unit)?.name||r.name||'Analyse à compléter'
const fmtRef=s=>String(s||'').trim().replace(/^\((.*)\)$/,'$1').replace(/([0-9])\s*[-–—]\s*(?=[0-9])/g,'$1 – ')
function rangeCell(r){
 const {low,high,status}=reference(r),value=Number(r.value.replace(',','.'))
 const threshold=match(r.name,r.unit)?.group==='Sérologies et PCR'&&(low==null||high==null)
 const label=threshold&&status==='Dans l’intervalle'?'Satisfait le seuil imprimé':status==='Sous la borne'?'↓ Sous la borne':status==='Au-dessus de la borne'?'↑ Au-dessus':status==='Dans l’intervalle'?'Dans l’intervalle':''
 const position=low!=null&&high>low&&Number.isFinite(value)&&status?Math.max(1,Math.min(99,20+(value-low)/(high-low)*60)):null
 return `<div class="lab-reference"><span>${esc(fmtRef(r.ref)||'—')}</span>${position==null?'':`<div class="lab-range ${status==='Dans l’intervalle'?'in-range':'out-range'}" style="--marker:${position.toFixed(2)}%" role="img" aria-label="${esc(status)}"><i></i><b></b></div>`}<small>${esc(label)}</small></div>`
}
function labEditorContent(){
 if(!labEditor)return ''
 const verify=labEditor.indices.some(i=>i!=null&&canAcknowledgeAnalysis(state.rows[i],state.rows,sourcePages))
 return `<div class="lab-editor" id="lab-editor" role="group" aria-label="Modifier l’analyse">
 <div class="line"><h3>${labEditor.orphanIndex!=null?'Compléter la concentration':labEditor.indices[0]===null?'Ajouter une analyse':'Modifier le résultat'}</h3></div>
 ${labEditor.drafts.map((r,j)=>{
  const i=labEditor.indices[j],sourceIndex=i??labEditor.orphanIndex,original=sourceIndex==null?null:state.rows[sourceIndex],item=match(r.name,r.unit)
  return `<div class="lab-edit-fields" data-lab-draft="${j}">
   ${input('name','Analyse',r.name,'Nom de l’analyse')}
   <span class="small lab-code">LOINC : ${esc(item?.code||'non reconnu')}</span>
   <div class="grid lab-edit-grid">${input('value','Résultat',r.value,'Valeur exacte')}<label>Unité<input name="unit" autocomplete="off" list="units" value="${esc(r.unit)}" placeholder="Unité du document"></label></div>
   ${pendingSuggestion(r)?`<button data-action="lab-suggest" data-i="${j}" class="secondary suggestion-action">${icon('edit')}Proposition : ${esc(r.suggestion.value)}</button>`:''}
   ${input('ref','Référence (facultative)',r.ref,'Bornes du document uniquement')}
   ${original&&sourceIndex!=null?(i!=null&&flagsFor(original).length?'<div class="lab-flags">'+flagsFor(original).map(f=>'<span>'+esc(f)+'</span>').join('')+'</div>':'')+sourceLink(original,sourceIndex):''}
   ${original?.labDetails?.length?`<details class="lab-raw"><summary>Informations du laboratoire</summary><p class="small">Transcription de l’original, sans interprétation automatique. Les indices et commentaires sont conservés dans le JSON ; Santé peut ne pas les afficher.</p>${original.labDetails.map(d=>`<p class="small">${esc(d.text)}</p>`).join('')}</details>`:''}
   ${original?.original?`<details class="lab-raw"><summary>Texte lu sur le document</summary>${original.autoCorrection?`<p class="small">Libellé corrigé automatiquement : ${esc(original.autoCorrection.from)} → ${esc(original.autoCorrection.value)}. Valeur et unité inchangées.</p>`:''}<p class="small">${esc(original.original)}</p></details>`:''}
   ${i!=null?`<button class="link danger lab-remove" data-action="lab-remove" data-i="${i}">${icon('trash')}Retirer cette mesure</button>`:''}
  </div>`
 }).join('')}
 ${verify?'<p class="small">Comparez la lecture à l’original avant de vérifier.</p>':''}
 <div class="lab-edit-actions"><button class="main" data-action="lab-save">${verify?'Vérifier':'Enregistrer'}</button><button class="secondary" data-action="lab-cancel">Annuler</button></div></div>`
}
function labGroupRow(g,flags){
 const {index:i}=g,r=state.rows[i],item=match(r.name,r.unit)
 const points=flags.get(r)||[]
 const open=labEditor?.indices[0]===i,mainStatus=!item?.code?'Correspondance à vérifier':points.length?(canAcknowledgeAnalysis(r,state.rows,sourcePages)?'Vérifier':'À corriger'):''
 return `<article class="lab-result ${points.length?'lab-attention':''}" data-row="${i}">
 <div class="lab-row">
  <div class="lab-description"><strong>${esc(resultName(r))}</strong><small>${esc(item?.code?'LOINC '+item.code:'Code à vérifier')}</small>${mainStatus?`<span class="lab-status">${esc(mainStatus)}</span>`:analysisAcknowledged(r,state.rows,sourcePages)?checkedLabel():''}</div>
  <div class="lab-value"><strong class="lab-number">${esc(r.value||'—')}</strong><small>${esc(r.unit==='—'?'':r.unit)}</small></div>
  ${rangeCell(r)}
  <button class="lab-edit-button" data-action="lab-edit" data-i="${i}" aria-label="${open?'Fermer':'Modifier'} ${esc(resultName(r))}" aria-expanded="${open}">${icon(open?'close':'edit')}</button>
 </div>

 ${open?labEditorContent():''}
 </article>`
}
function labResults(flags){
 const {groups,missingAbsolute}=analysisGroups(state.rows)
 const ordered=analysisReviewSections(state.rows,flags,labPriority)
 return `<div class="lab-results">
 <div class="lab-table-head"><span>Analyse</span><span>Résultat</span><span>Référence</span><button class="lab-edit-button" data-action="blank" aria-label="Ajouter une analyse au tableau">${icon('plus')}</button></div>
 ${ordered.map(([category,group])=>`<section class="lab-category"><h3>${esc(category)} <span>${group.length}</span></h3>${group.map(g=>g.missing?labMissingRow(g):labGroupRow(g,flags)).join('')}</section>`).join('')}
 ${!groups.length&&!missingAbsolute.length?'<p class="small lab-empty">Ajoutez une analyse pour continuer.</p>':''}
 ${labEditor?.indices[0]===null&&labEditor.orphanIndex==null?labEditorContent():''}
 </div>`
}
function labMissingRow(g){
 const open=labEditor?.orphanIndex===g.index
 return `<article class="lab-result lab-attention lab-missing" data-missing="${g.index}">
 <div class="lab-row"><div class="lab-description"><strong>${esc(g.name)}</strong><span class="lab-status">Concentration non lue</span></div><div class="lab-value"><strong class="lab-number">—</strong></div><div class="lab-reference"><span>À compléter</span></div><button class="lab-edit-button" data-action="lab-complete" data-i="${g.index}" aria-label="Compléter ${esc(g.name)}" aria-expanded="${open}">${icon(open?'close':'edit')}</button></div>
 ${open?labEditorContent():''}</article>`
}
const labFields=['name','value','unit','ref']
const equalLabFields=(a,b)=>labFields.every(k=>String(a[k]||'').trim()===String(b[k]||'').trim())
function labHasChanges(){
 return labEditor.drafts.some((draft,j)=>!equalLabFields(draft,labEditor.baselines[j]))
}
function flushLab(){
 if(!labEditor)return true
 if(!labHasChanges()){labEditor=null;return true}
 return saveLab({renderAfter:false,explicit:false})
}
// A completed orphan can remove a preceding row when the data is compacted.
// Reidentify the clicked row after committing the previous draft.
function switchLabTarget(index){
 const target=index==null?null:state.rows[index]
 if(!flushLab())return {ok:false}
 if(!target)return {ok:true,index:null}
 let next=state.rows.indexOf(target)
 if(next<0){
  const found=state.rows.map((r,i)=>analysisKey(r)===analysisKey(target)?i:-1).filter(i=>i>=0)
  next=found.length===1?found[0]:-1
 }
 if(next<0){render();return {ok:false}}
 return {ok:true,index:next}
}
function completeLab(index){
 if(labEditor?.orphanIndex===index){closeEditor();return}
 const target=switchLabTarget(index)
 if(!target.ok)return
 index=target.index
 const orphan=analysisGroups(state.rows).missingAbsolute.find(g=>g.index===index)
 if(!orphan){render();return}
 const draft={...blank(),name:orphan.name}
 labEditor={indices:[null],drafts:[draft],baselines:[{...draft}],orphanIndex:index}
 render();$('#lab-editor')?.scrollIntoView({block:'nearest'})
}
function editLab(index=null){
 if(labEditor&&labEditor.indices[0]===index&&labEditor.orphanIndex==null){closeEditor();return}
 const target=switchLabTarget(index)
 if(!target.ok)return
 index=target.index
 if(index===null)labEditor={indices:[null],drafts:[blank()],baselines:[blank()]}
 else{
  const group=analysisGroups(state.rows).groups.find(g=>g.index===index)
  if(!group){render();return}
  const indices=[index]
  labEditor={indices,drafts:indices.map(i=>({...state.rows[i]})),baselines:indices.map(i=>({...state.rows[i]}))}
 }
 render();$('#lab-editor')?.scrollIntoView({block:'nearest'});if(index===null)$('#lab-editor input')?.focus()
}
function saveLab({renderAfter=true,explicit=true}={}){
 if(!labEditor)return true
 const {indices,orphanIndex}=labEditor
 const drafts=labEditor.drafts.map(r=>({...r,...Object.fromEntries(labFields.map(k=>[k,String(r[k]||'').trim()]))}))
 const fail=(message,field='value')=>fieldProblem('#lab-editor input[name='+field+']',message)
 if(orphanIndex!=null&&(!['G/L','/mm³','/mm3'].includes(drafts[0].unit)||match(drafts[0].name,drafts[0].unit)?.code!==match(state.rows[orphanIndex].name,'G/L')?.code))return fail('Recopiez la concentration imprimée (G/L ou /mm³), sans la calculer à partir du pourcentage.')
 for(const r of drafts){
  if(!validObservation(r))return fail('Recopiez le nom, un résultat et son unité. Pour un résultat qualitatif, indiquez — dans l’unité.',!r.name?'name':!isValid(r.value)?'value':'unit')
  if(isDifferentialPercent(r))return fail('Pour la formule leucocytaire, recopiez la concentration imprimée en G/L ou /mm³.')
 }
 const next=[...state.rows]
 drafts.forEach((r,j)=>{
  if(!equalLabFields(r,labEditor.baselines[j]))delete r.readingAcknowledged
  if(analysisKey(r)!==analysisKey(labEditor.baselines[j]))delete r.labDetails
  if(!pendingSuggestion(r))delete r.suggestion
  if(r.autoCorrection&&r[r.autoCorrection.field]!==r.autoCorrection.value)delete r.autoCorrection
  r.manuallyEdited=true
  // Keep the original document link when the user completes a missing count.
  if(orphanIndex!=null){
   const source=next[orphanIndex]
   next[orphanIndex]={...r,original:source.original,sourceRefs:source.sourceRefs}
  }else if(indices[j]===null)next.push(r)
  else next[indices[j]]=r
 })
 const keys=next.map(analysisKey)
 if(drafts.some(r=>keys.filter(k=>k===analysisKey(r)).length>1))return fail('Cette mesure existe déjà. Modifiez la ligne existante plutôt que de créer un doublon.')
 // Explicitly saving a flagged line confirms the displayed transcription
 // against the source. Automatic saving on navigation does not confirm it.
 if(explicit)drafts.forEach((r,j)=>{
  const i=next.indexOf(r),original=state.rows[indices[j]]
  if(i>=0&&original&&canAcknowledgeAnalysis(original,state.rows,sourcePages))acknowledgeAnalysis(r,next,sourcePages)
 })
 state.rows=compactAnalysisRows(next);labEditor=null;prepared=null;save()
 if(renderAfter)render()
 return true
}
function review(){
 const flags=allFlags(),{groups,missingAbsolute}=analysisGroups(state.rows),exportCount=healthRows(state).length
 const uncoded=state.rows.filter(r=>!match(r.name,r.unit)?.code).length
 const priority=groups.filter(g=>(flags.get(state.rows[g.index])||[]).length).length+missingAbsolute.length
 panel.innerHTML=`<div class="stack lab-review">
  <div class="line lab-review-title"><div><h2>Vérifier mon bilan</h2><p class="small">${exportCount} résultat${exportCount!==1?'s':''} pour Apple Santé</p></div>${btn('reset','Effacer','danger','trash')}</div>
  <div class="lab-date">${input('date','<span class="field-title">Date de prélèvement <span id="date-status">'+dateStatus()+'</span></span>',state.date,'','date')}<p class="small" id="date-hint" ${validDate(state.date)?'hidden':''}>Recopiez la date du prélèvement actuel, pas celle des antériorités.</p></div>
  ${profile()}
  <div class="lab-alert"><strong>Comparez les résultats, unités et éventuelles lignes manquantes à l’original.</strong></div>
  ${sourcePanel(false)}
  ${missingAbsolute.length?`<p class="small lab-missing-note">${missingAbsolute.length===1?'Une concentration n’a pas été lue.':missingAbsolute.length+' concentrations n’ont pas été lues.'} Les lignes à compléter ne seront pas ajoutées à Santé.</p>`:''}
  ${priority?`<div class="lab-tools"><span id="attention-count" class="small">${priority} à vérifier en priorité</span><button class="link" data-action="attention" aria-pressed="${labPriority}">${labPriority?'Par catégorie':'Priorité'}</button></div>`:''}
  ${uncoded?'<div class="lab-alert small">'+uncoded+' mesure(s) sans correspondance Santé. Vérifiez le nom ou l’unité.</div>':''}
  <datalist id="units">${[...new Set(catalog.flatMap(c=>c.units))].map(x=>opt(x,x)).join('')}</datalist>
  ${labResults(flags)}
  <div class="lab-bottom"><button class="link" data-action="blank">${icon('plus')} Ajouter une analyse</button>${replayFiles.length?`<button class="link" data-action="retryRead">${icon('file')} Relire</button>`:''}</div>
  <details class="lab-import-details"><summary>Détails de l’import</summary>
   ${missed.length?`<details><summary>Texte non importé</summary><p class="small">Le texte peut contenir des titres, résultats historiques et caractères illisibles. Vérifiez uniquement les résultats actuels sur l’original.</p><textarea id="repair" aria-label="Lignes non importées" spellcheck="false">${esc(missed.join('\n'))}</textarea><button data-action="repair" class="link">Relire les lignes corrigées</button></details>`:''}
   ${readingNotes.length?`<details><summary>Notes de lecture</summary><ul>${readingNotes.map(note=>'<li>'+esc(note)+'</li>').join('')}</ul></details>`:''}
   ${controls()}
  </details>
  <label class="check"><input id="verified" type="checkbox">J’ai vérifié les informations avec mon document original.</label>
  <div class="actions">${btn('next','Préparer l’ajout à Santé','main','right')}</div></div>`
 const root=panel.querySelector('.source-viewer')
 if(root)mountSource()
}
panel.oninput=e=>{
 const el=e.target,k=el.name,v=state.vax
 if(el.closest('.validation-error'))clearProblem()
 const draft=el.closest('[data-lab-draft]')
 if(draft&&k&&labEditor){labEditor.drafts[Number(draft.dataset.labDraft)][k]=el.value;return}
 if(el.dataset.entry){entry[el.dataset.entry]=el.value;return}
 if(state.vax&&k&&el.closest('#vax-entry')){vEntry[k]=el.value;if(k==='name'){vaccineChoices();el.closest('#vax-entry').querySelector('.vax-target').textContent=matchVaccine(el.value)?.targets||''}return}
 if(k==='signature-mode')return
 const shot=el.closest('[data-vax-draft]');if(shot&&k&&vaxEditor){vaxEditor.draft[k]=el.value;if(k==='name')shot.querySelector('.vax-target').textContent=matchVaccine(el.value)?.targets||'';return}
 if(!k)return
 if(k==='date')state.date=el.value
 else if(v&&['kind','lot','place','product'].includes(k))v[k==='product'?'name':k]=el.value
 else {state.person[k]=el.value}
 refreshCompletion()
 if($('#verified'))$('#verified').checked=false
 prepared=null
 refreshFlags();save()
}
panel.onchange=e=>{
 if(e.target.name==='signature-mode'&&e.target.checked&&stage===3){prepareHealthCard(e.target.value);return}
 if(e.target.dataset.entry){entry[e.target.dataset.entry]=e.target.value;return}
 if(e.target.id==='remember'||e.target.id==='identity'){
  remember=$('#remember').checked
  identity=remember&&$('#identity').checked
  $('#identity').disabled=!remember;$('#identity').checked=identity
  e.target.closest('details').querySelector('summary').textContent='Mémoire du navigateur · '+(remember?'activée':'désactivée')
  save()
 }
}
function advance({json=false}={}){
 if(state.vax)return advanceVaccines({json})
 const {date,person}=state,rows=exportRows(state.rows)
 if(!validDate(date)||!$('input[name=date]').validity.valid)return fieldProblem('.lab-date input[name=date]','Renseignez la date réelle du prélèvement.')
 if(person.birth&&!validBirth())return fieldProblem('#profile input[name=birth]','La date de naissance doit être valide et ne pas suivre le prélèvement.')
 if(!json&&!identityProblem(true))return
 for(const r of rows){
   for(const k of ['name','value','unit','ref'])r[k]=r[k].trim()
   if(!validObservation(r)){
    const i=state.rows.indexOf(r);editLab(i)
    return fieldProblem('#lab-editor input[name='+(!r.name?'name':!isValid(r.value)?'value':'unit')+']','Recopiez le nom, le résultat et l’unité exacts depuis l’original.')
   }
 }
 const seen=new Set()
 for(const r of rows){
  const key=analysisKey(r)
  if(seen.has(key)){const i=state.rows.indexOf(r);editLab(i);return fieldProblem('#lab-editor input[name=name]','Cette analyse est en double. Vérifiez-la ou retirez la mesure en trop.')}
  seen.add(key)
 }
 if(!rows.length)return fieldProblem('.lab-results [data-action=blank]','Ajoutez au moins une analyse.')
 if(!json&&!healthRows(state).length)return fieldProblem('.lab-results','Aucun résultat associé à Santé. Vérifiez les noms et unités du tableau.',{json:true})
 if(stage===2&&!$('#verified').checked)return fieldProblem('#verified','Confirmez la vérification des informations avant de poursuivre.')
 stage++;save();render(true)
}
function finish(){
 const uncoded=state.rows.filter(r=>!match(r.name,r.unit)?.code)
 const count=healthRows(state).length
 const eligible=hasHealthIdentity(state.person)&&(state.vax?vaccinesCount()>0:count>0)
 prepared=null
 panel.dataset.exportVersion=String(Number(panel.dataset.exportVersion||0)+1)
 panel.innerHTML=`<div class="stack"><div class="line"><h2>Ajouter à Apple Santé</h2>${btn('return','Modifier','link','edit')}</div>
 <p>${esc(state.vax?vaccinesCount()+' vaccination(s)':count+' résultat(s) compatible(s)')} · ${esc(state.vax?[...new Set(state.vax.shots.map(s=>s.date.split('-').reverse().join('/')))].join(', '):state.date.split('-').reverse().join('/'))}</p>
 ${demo?'<div class="warn">Exemple fictif. Ne l’ajoutez pas à votre dossier.</div>':''}
 ${!hasHealthIdentity(state.person)?'<div class="warn">Renseignez le prénom, le nom et la date de naissance du patient pour préparer une carte Santé.</div>'+btn('complete-identity','Compléter l’identité','secondary','edit'):''}
 ${uncoded.length?'<div class="warn">'+uncoded.length+' ligne(s) sans code LOINC ne seront pas ajoutées à la carte Santé. Elles restent dans le JSON.<details><summary>Voir les lignes concernées</summary><ul>'+uncoded.map(r=>'<li>'+esc(r.name+' · '+r.unit)+'</li>').join('')+'</ul></details></div>':''}
 ${state.vax?'<div class="warn">Carte personnelle non certifiée. La compatibilité avec Santé des vaccins autres que la COVID-19 et des déclarations personnelles doit être vérifiée sur iPhone. Les vaccins sans code reconnu sont conservés sans code inventé.</div>':''}
 <div class="health-box"><div class="health-symbol" aria-hidden="true">♥</div><div><h3>Transfert direct sur iPhone</h3><p class="small">Aucun passage par les téléchargements. Santé vous demandera de confirmer l’ajout.</p></div>
 ${eligible&&verifiedIssuer&&!demo?`<fieldset class="signature-choice"><legend>Signature de la carte</legend>
 <label class="signature-option"><input type="radio" name="signature-mode" value="local" checked><span><strong>Hors ligne</strong><small>100 % locale · émetteur non vérifiable publiquement</small></span></label>
 <label class="signature-option"><input type="radio" name="signature-mode" value="verified"><span><strong>Vérifiable en ligne</strong><small>Seule l’empreinte cryptographique est envoyée au service de signature (qui voit aussi votre adresse IP).</small></span></label>
 </fieldset>`:''}
 <div id="handoff" role="status" aria-live="polite">${eligible?'<p>Signature locale en cours…</p>':'<p class="small">Complétez les informations manquantes ci-dessus.</p>'}</div>
 <p class="small">Carte personnelle, non certifiée par un laboratoire. ${verifiedIssuer?'Une signature vérifiable atteste seulement de son intégrité et de son émetteur.':'Signée localement, sans vérification publique de son émetteur.'} Santé décide de la vérification et de l’import.</p></div>
 <details><summary>Autres formats et solutions</summary><p class="small">Pour sauvegarder une copie ou si Santé n’ouvre pas le lien direct.</p><div class="grid">${btn('card','Partager ou enregistrer la carte','secondary','down')}${btn('json','Exporter les résultats en JSON','secondary','down')}</div></details>
 <div class="line">${btn('privacy','Confidentialité','link','shield')}${btn('reset','Effacer et recommencer','danger','trash')}</div></div>`
 if(!eligible){if(!state.vax&&!count)$('#handoff').textContent='Aucun résultat sélectionnable pour la carte Santé. Le JSON des résultats reste disponible.';$('[data-action=card]').disabled=true;return}
 prepareHealthCard('local')
}
async function prepareHealthCard(mode){
 if(stage!==3||!$('#handoff')||!hasHealthIdentity(state.person)||mode==='verified'&&(!verifiedIssuer||demo))return
 signingRequest?.abort()
 const controller=new AbortController()
 signingRequest=controller
 const version=panel.dataset.exportVersion
 const current=()=>stage===3&&panel.dataset.exportVersion===version&&signingRequest===controller&&!!$('#handoff')
 prepared=null
 $('[data-action=card]').disabled=true
 $('#handoff').textContent=mode==='verified'?'Signature vérifiable en cours…':'Signature locale en cours…'
 const snap=bundle(state,{health:true})
 const timeout=setTimeout(()=>controller.abort(),15000)
 try{
   const data=await (mode==='verified'?issuerCard(snap,verifiedIssuer,{signal:controller.signal}):card(snap))
   if(!current())return
   if(controller.signal.aborted)throw Error('La signature a expiré.')
   prepared=data
   const url=healthLink(data.verifiableCredential[0])
   $('#handoff').innerHTML=url.length<=60000?`<a id="health-add" class="main health-add" href="${esc(url)}" rel="noreferrer">${icon('plus')}Ajouter à Apple Santé</a><p class="small">Sur l’iPhone, touchez le bouton puis confirmez dans Santé. Sur ordinateur ou Android, ouvrez BilanLocal sur votre iPhone.</p>`:'<p class="warn">Carte trop volumineuse pour un lien direct. Partagez la carte par les autres formats ou préparez plusieurs petits bilans.</p>'
   $('[data-action=card]').disabled=false
 }catch{
   if(!current())return
   $('#handoff').innerHTML=mode==='verified'?'<p class="warn">La signature vérifiable est indisponible. Réessayez ou choisissez la signature hors ligne.</p>'+btn('sign-retry','Réessayer','secondary'):'<p class="warn">La signature locale a échoué. Réessayez.</p>'+btn('sign-retry','Réessayer','secondary')
 }finally{clearTimeout(timeout)}
}

async function download(shc){
 try{
  const data=shc?prepared:bundle(state)
  if(!data)throw Error('La carte Santé n’est pas encore prête.')
  const type=shc?'application/smart-health-card':'application/fhir+json'
  const filename=(demo?'EXEMPLE-':'')+(state.vax?'vaccin-':'bilan-')+(state.vax?state.vax.shots.map(s=>s.date).sort().at(-1):state.date)+(shc?'.smart-health-card':'.json')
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
const promptText='Transcris uniquement les résultats de ce compte rendu, sans interprétation. Commence par « Date de prélèvement : AAAA-MM-JJ » (date réelle du bilan). Puis fournis un tableau Markdown à 4 colonnes : Analyse | Résultat | Unité | Valeurs de référence. Une analyse par ligne. Pour les neutrophiles, éosinophiles, basophiles, lymphocytes et monocytes, retranscris uniquement la concentration absolue imprimée (souvent après « soit »), avec son unité et son intervalle ; ne calcule rien à partir du pourcentage. Les analyses intrinsèquement exprimées en pourcentage, comme l’hématocrite, doivent rester en %. Reproduis exactement les noms, résultats, décimales, signes et unités du document, sans conversion. Pour un résultat qualitatif, écris — dans la colonne unité. Laisse la référence vide si absente. Ne mélange pas les résultats antérieurs. Ne retranscris aucune identité et n’invente aucune valeur. Signale les éléments illisibles à part. Ne mets pas le tableau dans un bloc de code.'
const info={
 appearance:()=>show('Apparence',`<fieldset class="theme-options"><legend class="small">Choisissez le thème de BilanLocal</legend>${[['system','Automatique','Suit les réglages de votre appareil'],['light','Clair','Toujours en mode clair'],['dark','Sombre','Toujours en mode sombre']].map(([value,label,detail])=>`<label class="theme-option"><input type="radio" name="appearance" value="${value}" ${appearance.preference===value?'checked':''}><span><strong>${label}</strong><small>${detail}</small></span></label>`).join('')}</fieldset>${btn('close','Terminé','main')}`),
 ocrInfo:()=>show(state.vax?'Vos vaccins restent sur cet appareil':'Vos analyses restent sur cet appareil',`<div class="good">${icon('shield')}Tesseract.js 6.0.1 · Reconnaissance optique locale</div><p>Le moteur et son modèle sont intégrés à BilanLocal. Aucun fichier ni résultat n’est envoyé à un serveur d’IA pendant la lecture. Aucun compte n’est nécessaire.</p><h3>Quelle IA lit le document ?</h3><p>Tesseract utilise un réseau neuronal LSTM entraîné à reconnaître les caractères. Le modèle français est inclus dans BilanLocal et s’exécute dans votre navigateur, sans ChatGPT, Ollama ou API distante.</p><h3>Et les PDF ?</h3><p>Pour les bilans, PDF.js récupère le texte de chaque page et Tesseract analyse aussi son rendu visuel en haute résolution. Cette double lecture est automatique. Le rendu peut être privilégié si le texte intégré est incomplet ou si le PDF contient une image. Si les valeurs diffèrent, comparez les deux lectures au document original. Pour les vaccins, la lecture optique est déclenchée si le texte est incomplet. Si la lecture est incomplète, différentes segmentations des lignes et colonnes ainsi qu’une relecture ciblée sont utilisées. Les divergences sont signalées. Pour les analyses, vous pouvez relire le document depuis l’écran de vérification. BilanLocal associe ensuite les informations à son catalogue avec des règles locales. Pour les vaccins, seules les dates explicitement identifiées comme dates de vaccination sont reprises. Les étiquettes et dates incertaines doivent être complétées manuellement.</p><h3>Ce que le moteur ne fait pas</h3><p>Il n’interprète pas vos résultats médicaux et peut mal lire certains caractères, unités ou colonnes. Vérifiez le bilan avant l’ajout. La lecture est gratuite et fonctionne hors ligne une fois la page chargée.</p>`),

 privacy:()=>show('Traitement local',`<div class="good">${icon('shield')}Lecture, vérification et création des fichiers sur cet appareil.</div>
 <h3>Que voit l’hébergeur ?</h3><p>Il reçoit les requêtes de chargement et de mise à jour de l’application, dont votre adresse IP. ${verifiedIssuer?'BilanLocal ne transmet ni document, ni identité, ni résultat au service de signature. Si vous choisissez une signature vérifiable en ligne, seule l’empreinte SHA-256 de la carte et l’identifiant de la clé sont envoyés à l’émetteur, qui reçoit aussi votre adresse IP. La signature hors ligne reste le choix par défaut.':'BilanLocal ne transmet ni document, ni identité, ni résultat à un serveur. La signature est générée sur cet appareil.'} Les outils de lecture sont intégrés. Aucun traceur ni publicité. Le lien d’ajout utilise le fragment d’URL (après #) : le navigateur ne transmet pas les résultats au serveur HTTP d’Apple. Santé reçoit la carte et peut vérifier son émetteur selon ses propres règles.</p>
 <h3>Faites le test</h3><p>${offline?'Le mode hors ligne est prêt.':'Gardez la page ouverte une fois chargée.'} Activez le mode avion, importez un exemple et préparez-le sans vous reconnecter. L’ouverture et la vérification dans Santé dépendent d’iOS.</p>
 <h3>Ce qui reste sur l’appareil</h3><p>Le document et ses aperçus restent en mémoire uniquement pendant la session. Par défaut, aucun brouillon n’est sauvegardé par l’app. Si vous activez la mémoire locale, le brouillon reste en clair dans ce navigateur jusqu’à son effacement. Les autres pages du même domaine peuvent y avoir accès.</p>
 <p>Les extensions, claviers connectés, traductions, sauvegardes système, services d’IA externes et destinations d’export ont leurs propres règles. « Effacer » ne supprime pas les fichiers téléchargés.</p>`),
 install:()=>show('Installer BilanLocal',`<p class="${offline?'good':'warn'}">${offline?'Utilisation hors ligne prête.':'Page chargée. La réouverture hors ligne n’est pas encore confirmée.'}</p>
 <h3>iPhone ou iPad</h3><p>Ouvrez la version web dans Safari. Dans Partager, choisissez « Sur l’écran d’accueil », puis Ajouter.</p>
 <h3>Android</h3><p>Dans le menu de Chrome, choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ».</p>
 <h3>Ordinateur</h3><p>Ouvrez la version web ou le fichier HTML autonome dans un navigateur récent. Pour installer l’application web, utilisez HTTPS ou localhost.</p>`),
 about:()=>show('À propos',`<p>BilanLocal 2.1.1 · Application indépendante en français, inspirée de LabCard de Jakub Misiura. Aucun lien avec Apple ni avec un laboratoire.</p>
 <h3>Historique</h3><p>Version 2.1.1 · Correctif de lecture locale des documents. Version 2.1.0 · Catalogue étendu, double lecture des PDF de vaccination et essai d’import de pathologies et symptômes. Version 2.0.2 · Un seul bouton d’import de fichier. Version 2.0.1 · Apparence automatique, claire ou sombre et exemples de test fictifs. Version 2.0.0 · Ordre des catégories stable dans les deux modes de tri ; signature locale conservée. Version 1.9.7 · Navigation libre entre les lignes, vérification individuelle visible et tableau compact des vaccins. Version 1.9.6 · Progression globale de l’import, sans retour à zéro. Version 1.9.5 · Indices et interprétations du laboratoire, alertes liées à la lecture retenue. Version 1.9.4 · Sérologies, bornes de référence et validation guidée. Version 1.9.3 · Vérification individuelle et lecture des captures optimisée. Version 1.9.2 · Corrections OCR contextualisées et sauvegarde des lignes en changeant de résultat. Version 1.9.1 · Vérification simplifiée et lecture complémentaire des colonnes. Version 1.9.0 · Bilan compact et concentrations prioritaires. Version 1.8.3 · Lecture robuste et relecture des photos. Version 1.8.2 · Lecture des tableaux, antériorités et vérification OCR ciblée. Version 1.8.1 · Hémogrammes, formule leucocytaire et alertes ciblées. Version 1.8 · Aperçu des documents et contrôle de lecture local. Version 1.6.1 · Espacement du logo. Version 1.6 · Nouvel accueil, guide interactif avec exemple fictif, et en-tête stable dans les trois modes d’import.</p>
 <p>Contient des codes LOINC® © Regenstrief Institute, Inc. LOINC est une marque déposée de Regenstrief Institute, Inc. Les libellés courts sont ceux de BilanLocal. UCUM · HL7® FHIR® R4 · SMART Health Cards © Boston Children’s Hospital (CC BY 4.0).</p>
 <details><summary>Logiciels intégrés</summary><p>PDF.js, Tesseract.js, Tesseract.js Core, données françaises Tesseract, fflate.</p><pre>${esc(LICENSES)}</pre></details>`),
 prompt:()=>show('Transcription avec votre IA',`<p>Utilisez de préférence un modèle hors ligne. Si vous envoyez un document à une IA en ligne, il quitte votre appareil. BilanLocal ne contacte aucun service d’IA.</p><textarea id="prompt" readonly>${esc(state.vax?vaccinePrompt:promptText)}</textarea>${btn('copy','Copier la consigne','main','paste')}`)
}
function confirmReset(v=false){
 if(!hasData()){reset(v);return}
 show('Effacer le brouillon ?',`<p>Cette action supprime les informations en cours et leur éventuelle sauvegarde locale. Vos téléchargements restent intacts.</p><div class="actions">${btn('close','Annuler','secondary')}${btn(v?'newVax':'new','Effacer et continuer','main')}</div>`)
}
dialog.addEventListener('change',e=>{if(e.target.name==='appearance'&&e.target.checked)appearance.set(e.target.value)})
$('#page').addEventListener('input',e=>{
 const id=e.target.id
 if(id==='guide-value'){guideState.value=e.target.value;guideState.verified=false;guideState.simulated=false}
 else if(id==='guide-date'){guideState.date=e.target.value;guideState.verified=false;guideState.simulated=false}
 else if(id==='guide-verified'){guideState.verified=e.target.checked;guideState.simulated=false}
 else return
 if(id!=='guide-verified'&&$('#guide-verified'))$('#guide-verified').checked=false
 if($('#guide-error'))$('#guide-error').textContent=''
})
document.addEventListener('click',async e=>{
 const b=e.target.closest('button[data-action]')
 if(!b){
  if(busy||stage!==2||!panel.contains(e.target)||e.target.closest('button,a,input,label,select,textarea,summary,details,.lab-editor'))return
  const row=e.target.closest('.lab-row')
  if(row){row.querySelector('button[data-action]')?.click();return}
  if(labEditor||vaxEditor)closeEditor()
  return
 }
 const action=b.dataset.action,i=Number(b.dataset.i)
 const repairText=action==='repair'?$('#repair')?.value:''
 if(action==='close')return dialog.close()
 if(Object.hasOwn(info,action))return info[action]()
 if(busy)return
 if((labEditor||vaxEditor)&&['accueil','home','vaccin','pathologie','help','reset','attention','sort','retryRead','doRetry','repair','more','chrono','vax-more'].includes(action)){
  if(!closeEditor())return
  // Retain the user's residual-text edits when closing the expanded row.
  if(action==='repair'&&$('#repair'))$('#repair').value=repairText
 }
 switch(action){
 case 'accueil':case 'home':case 'vaccin':case 'pathologie':case 'help':
  if(route===routes[action]&&(route==='analyses'||route==='vaccins')&&stage!==1){stage=1;render(true)}else navigate(routes[action]);break
 case 'guide-topic':if(guideState.topic!==b.dataset.topic){guideState.topic=b.dataset.topic;resetGuideExample();guideState.step=1;render();$('#page [data-topic="'+guideState.topic+'"]')?.focus({preventScroll:true})}break
 case 'guide-mode':if(guideState.mode!==b.dataset.mode){guideState.mode=b.dataset.mode;resetGuideExample();render();$('#page [data-mode="'+guideState.mode+'"]')?.focus({preventScroll:true})}break
 case 'guide-step':guideStep(i);break
 case 'guide-next':guideNext();break
 case 'guide-prev':guideStep(guideState.step-1);break
 case 'guide-simulate':if(!guideValid()){guideStep(2);$('#guide-error').textContent='Vérifiez d’abord les informations de l’exemple.'}else{guideState.simulated=true;render();}break
 case 'guide-start':{
  const v=guideVaccine(),draft=draftIn(v),mode=guideState.mode
  navigate(v?'vaccins':'analyses')
  if(!draft){stage=1;method=mode;render(true)}
  break
 }
 case 'reset':confirmReset(!!state.vax);break
 case 'new':case 'newVax':dialog.close();reset(action==='newVax');break
 case 'paste':case 'edit':case 'file':method=action;render();break
 case 'browse':$('#file').click();break
 case 'zoomSource':sourceModal(Number(b.closest('.source-viewer').dataset.sourceIndex));break
 case 'suggestion':{
  const row=state.rows[i];if(!row||!pendingSuggestion(row))break
  const {field,from,value}=row.suggestion,idx=row.sourceRefs?.find(n=>sourcePages[n])
  show('Vérifier la proposition',`<p>Le moteur a lu <strong>${esc(from)}</strong>. Proposition : <strong>${esc(value)}</strong>. Comparez avec le document original avant de confirmer, aucune valeur numérique ne sera modifiée.</p>${idx===undefined?'':viewer(idx,true)}<div class="actions">${btn('close','Annuler','secondary')}<button data-action="confirmSuggestion" data-i="${i}" class="main">Confirmer ${esc(value)}</button></div>`)
  if(idx!==undefined){dialog.classList.add('source-modal');loadPreview(dialog.querySelector('.source-viewer'),idx)}
  break
 }
 case 'confirmSuggestion':{const row=state.rows[i];if(row&&pendingSuggestion(row)){row[row.suggestion.field]=row.suggestion.value;delete row.suggestion;dialog.close();save();render()}break}
 case 'rowSource':{const row=currentRows()[i],index=row?.sourceRefs?.find(n=>sourcePages[n]);if(index!==undefined)sourceModal(index,row);break}
 case 'zoomImage':{const frame=b.closest('.source-viewer').querySelector('.source-frame'),zoom=frame.classList.toggle('zoomed');b.textContent=zoom?'Zoom −':'Zoom +';break}
 case 'attention':if(state.vax)vaxPriority=!vaxPriority;else labPriority=!labPriority;render();break
 case 'chrono':if(state.vax){state.vax.shots.sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'));save();render()}break
 case 'retryRead':if(replayFiles.length)show('Relire le document ?',`<p>La lecture locale peut prendre un peu plus de temps. Les valeurs et corrections existantes sont conservées ; les nouvelles concentrations ou références clairement retrouvées sont ajoutées.</p><div class="actions">${btn('close','Annuler','secondary')}${btn('doRetry','Relire le document','main')}</div>`);break
 case 'doRetry':dialog.close();await process(replayFiles,{retry:true});break
 case 'prompt':info.prompt();break
 case 'copy':try{await navigator.clipboard.writeText(state.vax?vaccinePrompt:promptText);b.textContent='Consignes copiées ✓'}catch{info.prompt();$('#prompt').select()}break
 case 'clipboard':try{const t=await navigator.clipboard.readText();if(t.trim()){raw=t;if(!state.rows.length&&!vaccinesCount())demo=false;render();$('#raw').focus()}else alertUser('Le presse-papiers est vide. Copiez le texte de votre bilan ou utilisez un appui long pour le coller.')}catch{$('#raw').focus();notice('Collez votre texte dans le champ (appui long sur téléphone).')}break
 case 'clear-text':raw='';if(!state.rows.length&&!vaccinesCount())demo=false;render();break
 case 'sample':if(state.vax){raw='| Vaccin | Date de vaccination | Lot | Dose/rappel | Professionnel |\n| --- | --- | --- | --- | --- |\n| Repevax | 2025-02-10 | AB1234 | Rappel | |\n| Vaxigrip | 2025-10-15 | EF5678 | | |';demo=true;render();break}raw='Date de prélèvement : 2025-02-10\n| Analyse | Résultat | Unité | Référence |\n| --- | --- | --- | --- |\n| Glycémie à jeun | 0,87 | g/L | 0,70 - 1,10 |\n| Hémoglobine | 14,1 | g/dL | 12 - 16 |\n| CRP | <1 | mg/L | <5 |';demo=true;render();notice('Exemple fictif chargé. Touchez Importer les résultats pour essayer.',true);break
 case 'repair':{
  const result=parse(repairText,{contextRows:state.rows})
  if(result.conflict||result.date&&state.date&&state.date!==result.date)return alertUser('Vérifiez les dates de prélèvement.')
  if(!result.rows.length&&result.skipped.length)return alertUser('Utilisez la forme Analyse ; Résultat ; Unité ; Référence.')
  const recovered=mergeRepair(state.rows,compactAnalysisRows(attachSources(result.rows,sourcePages)))
  missed=[...new Set([...result.skipped,...recovered.conflicts])];state.rows=compactAnalysisRows(recovered.rows)
  if(result.date&&!state.date)state.date=result.date
  save();render();if(recovered.conflicts.length)notice('Certaines lignes existent avec une autre valeur. Comparez au document : aucune valeur actuelle n’a été remplacée.');break
 }
 case 'parse':if(!raw.trim())return alertUser('Collez le texte ou le tableau de votre bilan dans le champ.');if(state.rows.length)replayFiles=[];if(state.vax)ingestVaccines();else ingest();break
 case 'choose':{const c=catalog[i];entry={...freshEntry(),index:i,name:c.name,unit:c.units.length===1?c.units[0]:''};render();$('#entry-value').focus();break}
 case 'manual-custom':entry={...freshEntry(),index:-1,name:entry.query};render();$('#entry-name').focus();break
 case 'manual-change':entry=freshEntry();render();$('#query').focus();break
 case 'manual-add':addManual();break
 case 'manual-remove':state.rows.splice(i,1);save();render();break
 case 'vax-pick':vEntry.name=vaccines[i].name;render();$('#vax-entry input[name=date]').focus();break
 case 'vax-add':addVaccine();break
 case 'vax-edit':editVax(i);break
 case 'vax-blank':editVax();break
 case 'vax-save':saveVax();break
 case 'vax-cancel':vaxEditor=null;render();break
 case 'vax-remove':state.vax.shots.splice(i,1);vaxEditor=null;save();render();break
 case 'vax-more':stage=1;method='edit';render(true);break
 case 'return':if(state.vax&&stage===1&&method==='edit'&&Object.values(vEntry).some(Boolean))return alertUser('Ajoutez la vaccination en cours ou videz ses champs avant de vérifier.');if(stage===1&&method==='edit'&&entry.index!==null&&(entry.value||entry.ref))return alertUser('Ajoutez d’abord l’analyse en cours à votre bilan, ou choisissez Changer pour l’annuler.');stage=2;render(true);break
 case 'complete-identity':stage=2;render();identityProblem(true);break
 case 'more':stage=1;method='edit';entry=freshEntry();render(true);break
 case 'lab-edit':editLab(i);break
 case 'lab-complete':completeLab(i);break
 case 'lab-save':saveLab();break
 case 'lab-cancel':labEditor=null;render();break
 case 'lab-suggest':{const row=labEditor?.drafts[i];if(row&&pendingSuggestion(row)){row[row.suggestion.field]=row.suggestion.value;render()}break}
 case 'lab-remove':if(labEditor?.indices.includes(i)){state.rows.splice(i,1);labEditor=null;save();render()}break
 case 'blank':stage=2;editLab();break
 case 'sort':state.rows.sort((a,b)=>(match(a.name,a.unit)?.group||'ZZ').localeCompare(match(b.name,b.unit)?.group||'ZZ','fr'));save();render();break
 case 'remove':state.rows.splice(i,1);save();render();break
 case 'next-json':case 'next':e.preventDefault();if(labEditor||vaxEditor){const changed=editorHasChanges(),verified=$('#verified')?.checked;if(!flushEditor())break;render();if(!changed&&verified&&$('#verified'))$('#verified').checked=true;if(changed){fieldProblem('#verified','Modification enregistrée. Confirmez à nouveau la vérification du bilan.');break}}advance({json:action==='next-json'});break
 case 'sign-retry':prepareHealthCard($('input[name=signature-mode]:checked')?.value||'local');break
 case 'card':case 'json':await download(action==='card');break
 }
})
try{
 const lab=JSON.parse(localStorage.getItem(key)),vax=JSON.parse(localStorage.getItem(vaxKey))
 if(lab&&Array.isArray(lab.rows)&&lab.person&&!lab.vax){state={...lab,rows:compactAnalysisRows(lab.rows)};identity=!!lab.identity;remember=true;stage=2}
 const old=lab?.vax&&!vax?lab:null
 const draft=vax||old
 if(draft?.person&&draft.vax){
  const shots=draft.vax.shots||[{...blankShot(),name:draft.vax.name||'',date:draft.date||'',lot:draft.vax.lot||'',place:draft.vax.place||''}].filter(s=>s.name||s.date||s.lot)
  sessions.vaccins={...initial(true),state:{...empty(),person:draft.person,vax:{shots}},identity:!!draft.identity,remember:true,stage:2}
  if(old){localStorage.setItem(vaxKey,JSON.stringify({...sessions.vaccins.state,identity:!!draft.identity}));localStorage.removeItem(key)}
 }
}catch{}
route=routeFromHash()
if(route==='vaccins')activateMode(true)
window.addEventListener('popstate',syncRoute);window.addEventListener('hashchange',syncRoute)
render()
if(remember&&(route==='analyses'||route==='vaccins'))notice('Brouillon restauré depuis cet appareil.',true)
if(!offline&&'serviceWorker' in navigator&&window.isSecureContext){
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(()=>{offline=true}).catch(()=>{})
}
