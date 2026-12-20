// Named SNOMED CT references, not diagnosis rules. See README for sources.
import {vaccineDate} from './vaccines.js'
export const pathologies=[
 {id:'covid',name:'COVID-19',code:'840539006',suggest:['fever','cough','fatigue','headache','throat','congestion','smell','taste']},
 {id:'flu',name:'Grippe',code:'6142004',suggest:['fever','ache','fatigue','headache','cough','throat']},
 {id:'gastro',name:'Gastro-entérite',code:'25374005',suggest:['diarrhea','nausea','vomiting','fever','fatigue']}
]
export const symptoms=[
 ['diarrhea','Diarrhée','62315008'],['nausea','Nausées','422587007'],['vomiting','Vomissements','422400008'],
 ['fever','Fièvre','386661006'],['cough','Toux','49727002'],['fatigue','Fatigue','84229001'],
 ['headache','Maux de tête','25064002'],['ache','Courbatures','68962001'],['throat','Mal de gorge','162397003'],
 ['congestion','Nez bouché','68235000'],['runny','Nez qui coule','64531003'],
 ['smell','Perte de l’odorat','44169009'],['taste','Perte du goût','36955009']
].map(([id,name,code])=>({id,name,code}))
export const freshEpisode=()=>({person:{given:'',family:'',birth:'',gender:''},diagnosis:'',custom:'',source:'reported',start:'',end:'',symptoms:[]})
export const newSymptom=id=>({id,name:'',start:'',end:'',severity:''})
export const severityLabels={'':'Non renseignée',mild:'Légère',moderate:'Modérée',severe:'Forte'}
export const diagnosisName=e=>e.diagnosis==='other'?String(e.custom||'').trim():pathologies.find(x=>x.id===e.diagnosis)?.name||''
export const symptomName=s=>s.id==='other'?String(s.name||'').trim():symptoms.find(x=>x.id===s.id)?.name||''
const validDate=(date,today)=>!!date&&vaccineDate(date)===date&&date<=today
const concept=(item,text)=>({text,...(item?.code?{coding:[{system:'http://snomed.info/sct',code:item.code}]}:{})})
export function episodeErrors(e,today=new Date().toISOString().slice(0,10),{identity=true}={}){
 const errors=[]
 const dateRange=(p,prefix)=>{
  if(!validDate(p.start,today))errors.push([prefix+'start','Indiquez une date de début valide.'])
  else if(validDate(e.person.birth,today)&&p.start<e.person.birth)errors.push([prefix+'start','Le début ne peut pas précéder la naissance.'])
  if(p.end&&(!validDate(p.end,today)||p.end<p.start))errors.push([prefix+'end','Indiquez une date de fin valide, après ou le jour du début.'])
 }
 if(identity){
  if(!e.person.given.trim())errors.push(['given','Indiquez le prénom.'])
  if(!e.person.family.trim())errors.push(['family','Indiquez le nom.'])
  if(!validDate(e.person.birth,today))errors.push(['birth','Indiquez la date de naissance.'])
 }
 if(!e.diagnosis&&!e.symptoms.length)errors.push(['diagnosis','Sélectionnez une pathologie ou au moins un symptôme.'])
 if(e.diagnosis){
  if(!diagnosisName(e))errors.push([e.diagnosis==='other'?'custom':'diagnosis','Indiquez le nom du diagnostic.'])
  if(!['reported','documented'].includes(e.source))errors.push(['source','Précisez la provenance du diagnostic.'])
  dateRange(e,'')
 }
 const seen=new Set()
 e.symptoms.forEach((s,i)=>{
  const prefix='s'+i+'-'
  const name=symptomName(s)
  if(!name)errors.push([prefix+'name','Indiquez le nom du symptôme.'])
  const key=name.toLocaleLowerCase('fr')+'|'+s.start+'|'+s.end
  if(seen.has(key))errors.push([prefix+'start','Ce symptôme est déjà renseigné pour cette période.'])
  seen.add(key)
  if(!Object.hasOwn(severityLabels,s.severity))errors.push([prefix+'severity','Intensité inconnue.'])
  dateRange(s,prefix)
 })
 return errors
}
export function episodeBundle(e,{today,identity=true}={}){
 const errors=episodeErrors(e,today,{identity})
 if(errors.length)throw Error(errors[0][1])
 const p=e.person,ref={reference:'resource:0'}
 const patient={resourceType:'Patient',...(p.family.trim()&&p.given.trim()?{name:[{family:p.family.trim(),given:[p.given.trim()]}]}:{}),...(p.birth?{birthDate:p.birth}:{}),...(['male','female','other','unknown'].includes(p.gender)?{gender:p.gender}:{})}
 const resources=[patient]
 if(e.diagnosis)resources.push({
  resourceType:'Condition',subject:ref,asserter:ref,
  code:concept(pathologies.find(x=>x.id===e.diagnosis),diagnosisName(e)),
  verificationStatus:{coding:[{system:'http://terminology.hl7.org/CodeSystem/condition-ver-status',code:'unconfirmed'}]},
  onsetDateTime:e.start,
  ...(e.end?{abatementDateTime:e.end,clinicalStatus:{coding:[{system:'http://terminology.hl7.org/CodeSystem/condition-clinical',code:'resolved'}]}}:{}),
  note:[{text:e.source==='documented'?'Diagnostic indiqué comme documenté par le patient. Document et diagnostic non certifiés par BilanLocal.':'Pathologie déclarée par le patient, non confirmée par BilanLocal.'}]
 })
 for(const s of e.symptoms)resources.push({
  resourceType:'Observation',status:'final',subject:ref,performer:[ref],
  category:[{coding:[{system:'http://terminology.hl7.org/CodeSystem/observation-category',code:'survey'}]}],
  code:concept(symptoms.find(x=>x.id===s.id),symptomName(s)),
  effectivePeriod:{start:s.start,...(s.end?{end:s.end}:{})},valueBoolean:true,
  ...(s.severity?{component:[{code:{coding:[{system:'http://loinc.org',code:'64750-3'}]},valueCodeableConcept:{text:severityLabels[s.severity]}}]}:{}),
  note:[{text:'Symptôme déclaré par le patient.'}]
 })
 return {resourceType:'Bundle',type:'collection',entry:resources.map((resource,i)=>({fullUrl:'resource:'+i,resource}))}
}
export function inclusiveDays(start,end){
 if(!start||!end||vaccineDate(start)!==start||vaccineDate(end)!==end||end<start)return null
 return Math.round((Date.parse(end)-Date.parse(start))/86400000)+1
}
