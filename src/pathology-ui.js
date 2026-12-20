import {card,healthLink} from './core.js'
import {pathologies,symptoms,freshEpisode,newSymptom,episodeBundle,episodeErrors,severityLabels,diagnosisName,symptomName,inclusiveDays} from './pathologies.js'
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)
let episode=freshEpisode(),step=1,token=0,prepared=null,confirmed=false
const option=(id,name,selected)=>`<option value="${esc(id)}" ${id===selected?'selected':''}>${esc(name)}</option>`
const field=(key,label,value,type='text')=>`<label>${label}<input data-field="${key}" type="${type}" value="${esc(value)}" ${type==='date'?'max="'+today()+'"':'maxlength="120"'} autocomplete="off"></label>`
const select=(key,label,options,value)=>`<label>${label}<select data-field="${key}">${options.map(([id,n])=>option(id,n,value)).join('')}</select></label>`
const button=(action,label,cls='secondary',i='')=>`<button type="button" class="${cls}" data-path-action="${action}" data-i="${i}">${label}</button>`
const dateFields=(p,prefix='')=>`<div class="grid">${field(prefix+'start','Début',p.start,'date')}${field(prefix+'end','Fin (si connue)',p.end,'date')}</div><small data-days="${prefix}">${daysText(p)}</small>`
const daysText=p=>{const n=inclusiveDays(p.start,p.end);return n===null?'':n+' jour'+(n>1?'s':'')+' calendaires'}
const grouped=()=>{const suggested=pathologies.find(x=>x.id===episode.diagnosis)?.suggest||[];return [...symptoms].sort((a,b)=>(suggested.includes(b.id)?1:0)-(suggested.includes(a.id)?1:0))}
const symptomOptions=()=>[
 ['','Choisir un symptôme'],...grouped().map(s=>[s.id,s.name]),['other','Autre symptôme']
]
function symptomRow(s,i){const prefix='s'+i+'-';return `<div class="record stack"><div class="line"><strong>${esc(symptomName(s)||'Autre symptôme')}</strong>${button('remove','Retirer','danger',i)}</div>
 ${s.id==='other'?field(prefix+'name','Nom du symptôme',s.name):''}
 ${dateFields(s,prefix)}
 ${episode.start?button('copy-dates','Reprendre les dates de l’épisode','link',i):''}
 ${select(prefix+'severity','Intensité (facultative)',Object.entries(severityLabels),s.severity)}</div>`}
function editView(){const suggested=grouped().filter(s=>pathologies.find(p=>p.id===episode.diagnosis)?.suggest.includes(s.id));return `<section class="panel stack path-panel">
 <div class="line"><h2>Déclarer un épisode</h2>${button('reset','Effacer','danger')}</div>
 ${select('diagnosis','Pathologie (facultative)',[['','Symptômes uniquement'],...pathologies.map(p=>[p.id,p.name]),['other','Autre pathologie']],episode.diagnosis)}
 ${episode.diagnosis?`<div class="stack">${episode.diagnosis==='other'?field('custom','Nom de la pathologie',episode.custom):''}
 ${select('source','Provenance',[['reported','Déclaration personnelle / suspicion'],['documented','Diagnostic documenté (recopié)']],episode.source)}
 ${dateFields(episode)}</div>`:''}
 <h3>Symptômes réellement ressentis</h3>
 ${suggested.length?`<div class="path-suggestions"><p class="small">Suggestions à sélectionner uniquement si ressenties</p><div class="path-chips">${suggested.map(s=>`<button type="button" class="secondary" data-path-action="suggest" data-id="${s.id}" ${episode.symptoms.some(x=>x.id===s.id)?'disabled':''}>+ ${esc(s.name)}</button>`).join('')}</div></div>`:''}
 ${episode.symptoms.map(symptomRow).join('')}
 <label>Ajouter un symptôme<select id="path-add">${symptomOptions().map(([id,n])=>option(id,n,'')).join('')}</select></label>
 <details ${!episode.person.given||!episode.person.family||!episode.person.birth?'open':''}><summary>Identité · ${episode.person.given&&episode.person.family&&episode.person.birth?'renseignée':'à compléter'}</summary><div class="stack">
 ${field('given','Prénom(s)',episode.person.given)}${field('family','Nom',episode.person.family)}${field('birth','Date de naissance',episode.person.birth,'date')}
 ${select('gender','Sexe',[['','Non renseigné'],['female','Femme'],['male','Homme'],['other','Autre']],episode.person.gender)}</div></details>
 <div id="path-error" role="alert"></div>${button('review','Vérifier les informations','main')}
 </section>`}
function summary(){const period=x=>esc(x.start+(x.end?' → '+x.end:' · fin non renseignée'))+(daysText(x)?' · '+daysText(x):'');return `<div class="stack path-summary">
 ${episode.diagnosis?`<div class="record"><strong>${esc(diagnosisName(episode))}</strong><p class="small">${period(episode)} · ${episode.source==='documented'?'Documenté selon votre déclaration':'Déclaré / suspicion'}</p></div>`:''}
 ${episode.symptoms.map(s=>`<div class="record"><strong>${esc(symptomName(s))}</strong><p class="small">${period(s)}${s.severity?' · '+esc(severityLabels[s.severity]):''}</p></div>`).join('')}
 </div>`}
function reviewView(){return `<section class="panel stack path-panel"><div class="line"><h2>Vérifier l’épisode</h2>${button('edit','Modifier','link')}</div><p class="small">${esc(episode.person.given+' '+episode.person.family)} · ${esc(episode.person.birth)}</p>${summary()}<label class="check"><input type="checkbox" id="path-confirm" ${confirmed?'checked':''}>Ces informations correspondent à mon épisode réel et/ou à mon document.</label><div id="path-error" role="alert"></div>${button('prepare','Préparer l’essai dans Santé','main')}</section>`}
function finishView(){return `<section class="panel stack path-panel"><div class="line"><h2>Essayer l’ajout à Santé</h2>${button('edit','Modifier','link')}</div><p class="warn">Import expérimental : Apple Santé peut refuser la carte ou ne pas afficher les symptômes dans sa section dédiée. La carte ne certifie pas un diagnostic.</p><div id="path-handoff" class="health-box" role="status">Préparation locale…</div>${button('card','Partager ou enregistrer la carte','secondary')}${button('json','Exporter le JSON FHIR','secondary')}<p class="small">Ne confirmez l’ajout dans Santé que si vous reconnaissez toutes les données. Rien n’est conservé dans BilanLocal après fermeture ou rechargement.</p></section>`}
function locate(key){const m=key.match(/^s(\d+)-(.+)$/);return m?[episode.symptoms[Number(m[1])],m[2]]:['given','family','birth','gender'].includes(key)?[episode.person,key]:[episode,key]}
function problem(root,errors){const [key,message]=errors[0];root.querySelector('#path-error').innerHTML=`<p class="warn">${esc(message)}</p>`;const field=root.querySelector('[data-field="'+key+'"]');if(field){field.closest('details')?.setAttribute('open','');field.setAttribute('aria-invalid','true');field.scrollIntoView({block:'center'});field.focus({preventScroll:true})}}
function add(id){if(!symptoms.some(s=>s.id===id)&&id!=='other')return;if(episode.symptoms.length>=50)return;episode.symptoms.push(newSymptom(id))}
async function share(data,shc){const name='episode'+(shc?'.smart-health-card':'.json'),file=new File([JSON.stringify(data,null,shc?0:2)],name,{type:shc?'application/smart-health-card':'application/fhir+json'});if(shc&&navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file]});return}catch(e){if(e.name==='AbortError')return}}const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
export function renderPathologies(root){
 const current=++token
 root.innerHTML=`<div class="page-heading"><h1>Pathologies et symptômes</h1><p>Préparez vos données pour un essai d’import dans Apple Santé.</p></div><div class="steps">${['Déclarer','Vérifier','Ajouter'].map((s,i)=>`<span class="${i<step?'active':''}"><b>${i+1}</b>${s}</span>`).join('<hr>')}</div>`+(step===1?editView():step===2?reviewView():finishView())
 const redraw=()=>renderPathologies(root)
 root.oninput=e=>{
  const field=e.target.dataset.field;if(field){const [obj,k]=locate(field);if(obj)obj[k]=e.target.value;confirmed=false;prepared=null;e.target.removeAttribute('aria-invalid');root.querySelector('#path-error')?.replaceChildren();root.querySelectorAll('[data-days]').forEach(n=>{const p=n.dataset.days?episode.symptoms[Number(n.dataset.days.slice(1,-1))]:episode;if(p)n.textContent=daysText(p)})}
  else if(e.target.id==='path-confirm')confirmed=e.target.checked
 }
 root.onchange=e=>{if(e.target.dataset.field==='diagnosis')redraw();else if(e.target.id==='path-add'&&e.target.value){add(e.target.value);redraw()}}
 root.onclick=async e=>{
  const b=e.target.closest('[data-path-action]');if(!b)return
  const i=Number(b.dataset.i)
  switch(b.dataset.pathAction){
   case 'reset':if(!window.confirm('Effacer les informations de cet épisode ?'))return;episode=freshEpisode();step=1;confirmed=false;prepared=null;redraw();break
   case 'suggest':add(b.dataset.id);redraw();break
   case 'remove':episode.symptoms.splice(i,1);redraw();break
   case 'copy-dates':Object.assign(episode.symptoms[i],{start:episode.start,end:episode.end});redraw();break
   case 'edit':step=1;confirmed=false;prepared=null;redraw();break
   case 'review':{const errors=episodeErrors(episode,today());if(errors.length){problem(root,errors);return}step=2;confirmed=false;redraw();window.scrollTo(0,0);break}
   case 'prepare':if(!confirmed){root.querySelector('#path-error').innerHTML='<p class="warn">Confirmez les informations avant de continuer.</p>';return}step=3;redraw();window.scrollTo(0,0);break
   case 'card':if(prepared)await share(prepared,true);break
   case 'json':await share(episodeBundle(episode,{today:today()}),false);break
  }
 }
 if(step===3){
  prepared=null;const handoff=root.querySelector('#path-handoff'),cardButton=root.querySelector('[data-path-action=card]');cardButton.disabled=true
  card(episodeBundle(episode,{today:today()})).then(data=>{if(current!==token||!handoff.isConnected)return;prepared=data;const url=healthLink(data.verifiableCredential[0]);handoff.innerHTML=url.length<=60000?`<a class="main health-add" href="${esc(url)}" rel="noreferrer">Essayer dans Apple Santé</a>`:'<p>Carte trop volumineuse pour le lien direct. Enregistrez le fichier.</p>';cardButton.disabled=false}).catch(()=>{if(current===token&&handoff.isConnected)handoff.textContent='Échec de la signature locale. Le JSON reste disponible.'})
 }
}
export function leavePathologies(root){token++;root.oninput=root.onchange=root.onclick=null;prepared=null}
