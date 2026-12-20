// Names and indications from the French public vaccination catalogue; CVX codes
// describe the vaccine type, not a proof of product identity or administration.
export const vnorm=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim()
const cvx='http://hl7.org/fhir/sid/cvx',atc='http://www.whocc.no/atc'
export const vaccines=[
 ['Abrysvo','VRS','305'],['Arexvy','VRS','303'],['mRESVIA','VRS','326'],
 ['Act-Hib','Haemophilus influenzae b','17'],['Avaxim','Hépatite A','85'],['Havrix','Hépatite A','85'],['Vaqta','Hépatite A','85'],
 ['Bexsero','Méningocoque B','164'],['Trumenba','Méningocoque B','162'],['Menquadfi','Méningocoques A, C, W, Y','203'],['Nimenrix','Méningocoques A, C, W, Y','203'],['Menveo','Méningocoques A, C, W, Y','136'],
 ['Boostrixtetra','Diphtérie, tétanos, coqueluche, poliomyélite','J07CA02'],['Repevax','Diphtérie, tétanos, coqueluche, poliomyélite','J07CA02'],
 ['Capvaxive','Pneumocoque','327'],['Prevenar 13','Pneumocoque','133'],['Prevenar 20','Pneumocoque','216'],['Vaxneuvance','Pneumocoque','215'],['Pneumovax','Pneumocoque','33'],
 ['Comirnaty','COVID-19','213'],['Spikevax','COVID-19','213'],
 ['Efluelda','Grippe','88'],['Fluad','Grippe','88'],['Flucelvax','Grippe','88'],['Influvac','Grippe','88'],['Vaxigrip','Grippe','88'],
 ['Engerix B','Hépatite B','45'],['HBVaxPro','Hépatite B','45'],['Gardasil 9','Papillomavirus (HPV)','165'],
 ['Hexyon','Diphtérie, tétanos, coqueluche, poliomyélite, Hib, hépatite B','146'],['Infanrix Hexa','Diphtérie, tétanos, coqueluche, poliomyélite, Hib, hépatite B','146'],['Vaxelis','Diphtérie, tétanos, coqueluche, poliomyélite, Hib, hépatite B','146'],
 ['Infanrix Quinta','Diphtérie, tétanos, coqueluche, poliomyélite, Hib','170'],['Pentavac','Diphtérie, tétanos, coqueluche, poliomyélite, Hib','170'],['Infanrix Tetra','Diphtérie, tétanos, coqueluche, poliomyélite','130'],['Tetravac-acellulaire','Diphtérie, tétanos, coqueluche, poliomyélite','130'],
 ['Imovax Polio','Poliomyélite','10'],['Imvanex','Mpox','206'],['Jynneos','Mpox','206'],['Imvamune','Mpox','206'],['M-M-RVaxPro','Rougeole, oreillons, rubéole','03'],['Priorix','Rougeole, oreillons, rubéole','03'],
 ['Rotarix','Rotavirus','119'],['RotaTeq','Rotavirus','116'],['Shingrix','Zona','187'],['Spirolept','Leptospirose',''],['Stamaril','Fièvre jaune','37'],['Ticovac','Encéphalite à tiques','222'],['Encepur','Encéphalite à tiques','222'],
 ['Twinrix','Hépatites A et B','104'],['Tyavax','Hépatite A et typhoïde',''],['Typhim Vi','Typhoïde','101'],['Vivotif','Typhoïde','25'],['Qdenga','Dengue',''],['Rabipur','Rage','90'],['Vaccin rabique Pasteur','Rage','90'],
 ['Varilrix','Varicelle','21'],['Varivax','Varicelle','21'],['Dukoral','Choléra','172'],['Vaxchora','Choléra','174'],['Ixchiq','Chikungunya','317'],['Ixiaro','Encéphalite japonaise','134'],['Vimkunya','Chikungunya','329']
].map(([name,targets,code])=>({name,targets,coding:code?{system:code.startsWith('J')?atc:cvx,code}:null}))
export const matchVaccine=name=>vaccines.find(v=>vnorm(v.name)===vnorm(name))
const known=line=>vaccines.filter(v=>(' '+vnorm(line)+' ').includes(' '+vnorm(v.name)+' ')).sort((a,b)=>b.name.length-a.name.length)
export const blankShot=()=>({name:'',date:'',lot:'',dose:'',provider:''})
export function vaccineDate(s){
 const m=String(s??'').trim().match(/^(\d{4})-(\d{2})-(\d{2})$|^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/)
 if(!m)return ''
 const d=m[1]?m[0]:m[6]+'-'+m[5].padStart(2,'0')+'-'+m[4].padStart(2,'0')
 const date=new Date(d+'T00:00:00Z')
 return !isNaN(date)&&date.toISOString().slice(0,10)===d?d:''
}
const expiry=/\b(?:exp(?:iry|iration)?|p[ée]remption|p[ée]rim[ée]|validit[ée]|[àa] utiliser avant)\b/i
const admin=/(?:date\s+(?:de\s+vaccination|d[’' ]+(?:injection|administration))|vaccin[ée]e?\s+le|inject[ée]e?\s+le|administr[ée]e?\s+le)\s*[:\-]?\s*(\d{4}-\d{2}-\d{2}|\d{1,2}[/.\-]\d{1,2}[/.\-]\d{4})/gi
const dates=line=>[...new Set([...line.matchAll(admin)].map(m=>vaccineDate(m[1])).filter(Boolean))]
const clean=s=>String(s??'').trim().replace(/^(?:—|-|n\/a|inconnu|non renseign[ée])$/i,'').trim()
export function parseVaccinations(text){
 const shots=[],skipped=[]
 for(const page of String(text).split('\f')){
  let active=null,pending='',pendingConflict=false,table=null,plainTable=false
  const flush=()=>{if(active){if(active.dates.size===1&&!active.conflict)active.shot.date=[...active.dates][0];shots.push({...active.shot,original:active.lines.join('\n')});active=null}}
  for(const raw of page.split(/\r?\n/)){
   const line=raw.replace(/[*_]/g,'').replace(/\u00a0/g,' ').trim()
   if(!line||/^[| :\-]+$/.test(line)||/^```/.test(line))continue
   const delimited=/[|;\t]/.test(line)
   const cols=delimited?line.replace(/^\||\|$/g,'').split(/\s*[|;\t]\s*/).map(clean):[]
   if(cols.length>=2&&/^(?:vaccin|nom(?: du vaccin)?|produit)$/i.test(cols[0])){
    flush();table=cols.map(vnorm);continue
   }
   if(cols.length>=2&&(table||vaccineDate(cols[1])||known(cols[0]).length)){
    flush()
    const dateIndex=table?table.findIndex(c=>/^(?:date de vaccination|date d injection|date d administration|date de l injection)$/.test(c)):-1
    const pick=re=>{const i=table?.findIndex(c=>re.test(c));return i>=0?clean(cols[i]):''}
    if(cols[0]&&!expiry.test(cols[0])&&!(table&&cols.length>table.length&&cols.slice(table.length).some(Boolean))){
     const d=dateIndex>=0&&!expiry.test(cols[dateIndex]??'')?vaccineDate(cols[dateIndex]):''
     shots.push({...blankShot(),name:cols[0],date:d,lot:table?pick(/^(?:lot|numero de lot|n de lot)$/):clean(cols[2]),dose:table?pick(/^(?:dose|dose rappel|rappel)$/):clean(cols[3]),provider:table?pick(/^(?:professionnel|vaccinateur|professionnel de sante)$/):clean(cols[4]),original:raw})
    }else skipped.push(raw)
    continue
   }
   if(/\bdate\s+(?:de vaccination|d[’' ]+(?:injection|administration))\b/i.test(line)&&/\b(?:vaccin|produit)\b/i.test(line)&&! /\d/.test(line)){
    flush();plainTable=!expiry.test(line);skipped.push(raw);continue
   }
   const named=line.match(/^(?:nom du vaccin|vaccin|produit)\s*:\s*(.+)$/i)
   const hits=known(line),unique=hits.filter(a=>!hits.some(b=>a!==b&&vnorm(b.name).includes(vnorm(a.name))))
   let name=unique.length===1?unique[0].name:(named&&!expiry.test(named[1])?named[1].trim():'')
   // More than one product on a line is ambiguous; preserve it for manual review.
   if(unique.length>1){flush();skipped.push(raw);pending='';pendingConflict=false;continue}
   const ds=dates(line)
   if(plainTable&&name&&!expiry.test(line)){
    const candidates=[...line.matchAll(/\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/.\-]\d{1,2}[/.\-]\d{4})\b/g)].map(m=>vaccineDate(m[0])).filter(Boolean)
    if(candidates.length===1&&!ds.length)ds.push(candidates[0])
   }
   if(name){
    flush()
    active={shot:{...blankShot(),name},dates:new Set(pending?[pending]:[]),lines:[],conflict:pendingConflict}
    pending='';pendingConflict=false
   }
   if(active){
    active.lines.push(raw);ds.forEach(d=>active.dates.add(d))
    const lot=line.match(/\b(?:n[°o]\s*(?:de\s*)?)?lot\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{1,39})\b/i)
    if(lot&&/\d/.test(lot[1])&&!active.lotConflict){if(active.shot.lot&&active.shot.lot!==lot[1]){active.shot.lot='';active.lotConflict=true}else active.shot.lot=lot[1]}
    const dose=line.match(/^(?:dose|rappel)\s*:\s*(.+)$/i),provider=line.match(/^(?:vaccinateur|professionnel(?: de sant[ée])?)\s*:\s*(.+)$/i)
    if(dose)active.shot.dose=clean(dose[1]);if(provider)active.shot.provider=clean(provider[1])
   }else if(ds.length){
    if(ds.length!==1||pending&&pending!==ds[0])pendingConflict=true
    else pending=ds[0]
    skipped.push(raw)
   }else skipped.push(raw)
  }
  flush()
 }
 return {shots,skipped}
}
export const needsVaccineOptical=(text,large=false)=>{const a=parseVaccinations(text);return large||!a.shots.length||a.shots.some(s=>!s.date)}
// Compare the transcribed fields, not just the number of injections. A second
// reading is evidence, never automatic confirmation of administration.
export const vaccineReadingKey=s=>JSON.stringify([vnorm(s.name),s.date||'',vnorm(s.lot),vnorm(s.dose),vnorm(s.provider),vnorm(s.place)])
export function combineVaccineReadings(native,optical){
 const a=parseVaccinations(native),b=parseVaccinations(optical)
 if(!a.shots.length&&!b.shots.length)return {text:native||optical,notes:['Aucun vaccin reconnu automatiquement sur cette page.'],issues:[]}
 const issues=[],notes=[],extra=[]
 const flag=(shot,message)=>issues.push({vaccineKey:vaccineReadingKey(shot),message})
 if(!a.shots.length&&b.shots.length){
  for(const s of b.shots)flag(s,'Vaccination retrouvée par lecture optique : vérifiez le document et la date réelle.')
  return {text:optical,notes:['Lecture optique utilisée. Vérifiez le nom, le lot et la date réelle de chaque injection.'],issues}
 }
 const aKeys=new Set(a.shots.map(vaccineReadingKey)),bKeys=new Set(b.shots.map(vaccineReadingKey))
 for(const s of a.shots){
  if(bKeys.has(vaccineReadingKey(s)))continue
  const candidates=b.shots.filter(t=>vnorm(t.name)===vnorm(s.name)||s.lot&&t.lot&&vnorm(s.lot)===vnorm(t.lot))
  if(candidates.length)flag(s,'Lectures PDF et OCR différentes pour cette vaccination : vérifiez le nom, la date et les autres champs.')
  else if(b.shots.length)flag(s,'Vaccination présente dans une seule lecture : vérifiez le document.')
 }
 for(const s of b.shots){
  if(aKeys.has(vaccineReadingKey(s)))continue
  // Only append a distinct known product, with explicit dates and originally
  // parsed evidence. A second occurrence of the same product may be a
  // contradictory OCR date, not another injection; do not guess.
  const possible=a.shots.some(t=>vnorm(t.name)===vnorm(s.name)||s.lot&&t.lot&&vnorm(s.lot)===vnorm(t.lot))
  const independentlyParsed=parseVaccinations(s.original).shots
  if(!possible&&matchVaccine(s.name)?.coding&&s.date&&independentlyParsed.length===1&&vaccineReadingKey(independentlyParsed[0])===vaccineReadingKey(s)&&!extra.some(t=>vaccineReadingKey(t)===vaccineReadingKey(s))){
   extra.push(s);flag(s,'Vaccination retrouvée uniquement lors de la lecture optique : vérifiez le document.')
  }
 }
 if(issues.length||b.shots.some(s=>!aKeys.has(vaccineReadingKey(s)))){
  notes.push('Lectures PDF et OCR différentes : vérifiez les lignes signalées et les vaccinations éventuellement manquantes. Autre lecture : '+optical.slice(0,1500))
 }
 if(!b.shots.length)notes.push('La lecture optique n’a reconnu aucune vaccination : texte PDF conservé.')
 return {text:extra.length?[native,...extra.map(s=>s.original)].join('\f'):native,notes,issues}
}
