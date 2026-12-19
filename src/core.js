import {matchVaccine,vaccineDate} from './vaccines.js'
import {catalog} from './catalog.js'
import {deflateSync} from 'fflate'
export const norm=s=>s.toLowerCase().replace(/œ/g,'oe').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9%]+/g,' ').trim()
const unitKey=u=>u.trim().replace(/μ|u(?=[gmLlUI])/g,'µ').replace(/³/g,'3').replace(/\s/g,'').replace(/litre/i,'L').replace(/l$/i,'L')
export function match(name,unit){
 const key=norm(name)
 return catalog.find(c=>c.aliases.some(a=>norm(a)===key)&&c.units.some(u=>unitKey(u)===unitKey(unit)))
}
const numeric=/^(<=|>=|<|>|≤|≥)?\s*([+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+))$/
const qualitative=/^(?:n[ée]gati[fv]e?|positi[fv]e?|douteux|non d[ée]tect[ée]e?|d[ée]tect[ée]e?|ind[ée]termin[ée]|absen(?:ce|t)|pr[ée]sen(?:ce|t)|traces?)$/i
export const isValid=v=>numeric.test(v.trim())||qualitative.test(v.trim())
export function reference(row) {
 const ref=row.ref.trim().replaceAll(',','.').replace(/[()[\]]/g,'').trim()
 const bounds=ref.match(/^(-?\d+(?:\.\d+)?)\s*(?:-|–|à|a)\s*(-?\d+(?:\.\d+)?)$/i)
 const val=row.value.trim().match(numeric)
 if(!bounds||+bounds[1]>+bounds[2])return {}
 const low=+bounds[1],high=+bounds[2],v=val?Number(val[2].replace(',','.')):NaN
 return {low,high,status:!val||val[1]?'':v<low?'Sous la borne':v>high?'Au-dessus de la borne':'Dans l’intervalle'}
}
export function parse(text){
 const rows=[],skipped=[]
 let date='',conflict=false
 for(let raw of text.split(/\r?\n/)){
   let s=raw.replace(/[*_]/g,'').replace(/\u00a0/g,' ').trim()
   if(!s||/^[| :\-]+$/.test(s)||/^\|?\s*(analyse|paramètre|examen)\s*[|;\t]/i.test(s))continue
   const dates=[...s.matchAll(/(?:pr[ée]l[èe]v(?:[ée]|ement)|date du bilan)(?: le)?\s*:?\s*(\d{4}-\d\d-\d\d|\d{1,2}[/.]\d{1,2}[/.]\d{4})/gi)]
   if(dates.length){for(const d of dates){const valid=vaccineDate(d[1]);if(!valid){skipped.push(raw);continue}if(date&&date!==valid)conflict=true;date=valid}continue}
   if(/^(?:date de naissance|sexe|nom|patient)\s*:/i.test(s))continue
   let name,value,unit,ref
   if(/[|;\t]/.test(s)){
     const columns=s.replace(/^\||\|$/g,'').split(/\s*[|;\t]\s*/).map(v=>v.trim())
     if(columns.length>4&&columns.slice(4).some(Boolean)){skipped.push(raw);continue}
     ;[name,value,unit,ref]=columns
     if(!unit&&qualitative.test(value))unit='—'
   }else{
     let hit=s.replace(/\.{2,}/g,' ').match(/^(.+?)\s*:?\s+([<>≤≥]=?\s*[-+]?\d+(?:[.,]\d+)?|[-+]?\d+(?:[.,]\d+)?)\s*([a-zA-Zµμ%/][\wµμ%.\/³²,]*)\s*(.*)$/)
     if(!hit){
       hit=s.match(/^(.+?)\s+(négatif|positif|non détecté|douteux)$/i)
       if(hit){name=hit[1];value=hit[2];unit='—'}
     }else [,name,value,unit,ref]=hit
     if(!unit||!match(name,unit)){skipped.push(raw);continue}
   }
   if(!name||!value||!isValid(value)||!unit||name.length>120||unit.length>36){skipped.push(raw);continue}
   const item=match(name,unit)
   if(item)unit=item.units.find(u=>unitKey(u)===unitKey(unit))
   rows.push({name,value,unit,ref:ref||'',original:raw})
 }
 return {rows,skipped,date,conflict}
}
// Prefer the actual text of a PDF. OCR can recover missing lines but must not
// silently replace a parsed result, infer its units, or combine different draws.
const dateLine=d=>'Date de prélèvement : '+d
const sameAnalysis=(a,b)=>{
 const x=match(a.name,a.unit),y=match(b.name,b.unit)
 return norm(a.name)===norm(b.name)||!!(x?.code&&x.code===y?.code)
}
const comparable=v=>v.trim().replaceAll(',','.').replace(/\s/g,'').replace('≤','<=').replace('≥','>=')
export function needsOpticalRead(text,hasLargeImage=false){
 const parsed=parse(text)
 if(!parsed.rows.length||hasLargeImage||parsed.conflict)return true
 // Detect plausible result lines that the native parser couldn't recognize.
 return parsed.skipped.some(line=>{
   if(!/\d/.test(line))return false
   const words=norm(line)
   return catalog.some(c=>c.aliases.some(a=>norm(a).length>=3&&(words===norm(a)||words.startsWith(norm(a)+' '))))||
     /\d[.,]?\d*\s*(?:[µμmngk]?g\s*\/\s*[dDmM]?L|[mµμ]?mol\s*\/\s*L|[Uu]I?\s*\/\s*L|%|G\s*\/\s*L|T\s*\/\s*L)\b/i.test(line)
 })
}
export function combinePageReadings(native,optical,{force=false}={}){
 const a=parse(native),b=parse(optical),notes=[]
 // Never merge two visible sampling dates or a page containing multiple dates.
 if(a.conflict||b.conflict||a.date&&b.date&&a.date!==b.date){
   notes.push('Les deux lectures ne concordent pas sur la date du prélèvement. Vérifiez le document et séparez les bilans si nécessaire.')
   const text=a.rows.length||a.date||a.conflict?native:optical
   return {text,notes}
 }
 const date=a.date||b.date
 const withDate=(text,parsed)=>date&&!parsed.date?dateLine(date)+'\n'+text:text
 if(force)notes.push('Nouvelle lecture optique : le texte PDF reconnu est privilégié en cas de divergence.')
 if(!a.rows.length){
   if(b.rows.length)return {text:withDate(optical,b),notes:['Lecture optique automatique utilisée : vérifiez les valeurs reconnues.']}
   return {text:withDate(native.trim()?native:optical,native.trim()?a:b),notes:['Aucune analyse reconnue sur une page. Vérifiez les lignes non importées.']}
 }
 if(!b.rows.length)return {text:withDate(native,a),notes:force?['La nouvelle lecture optique n’a reconnu aucun résultat supplémentaire sur une page. Le texte du PDF a été conservé.']:[]}
 const extra=[]
 for(const r of b.rows){
   const existing=a.rows.filter(x=>sameAnalysis(x,r))
   if(existing.length){
     if(!existing.some(x=>x.unit===r.unit&&comparable(x.value)===comparable(r.value)))notes.push('Lecture différente pour '+r.name+' : le texte du PDF a été conservé. Vérifiez sur l’original.')
     continue
   }
   if(!match(r.name,r.unit)?.code||b.rows.filter(x=>sameAnalysis(x,r)).length>1||extra.some(x=>sameAnalysis(x,r))){
     notes.push('Une ligne optique ambiguë n’a pas été ajoutée : '+r.original)
     continue
   }
   extra.push(r)
 }
 if(extra.length)notes.push(extra.length+' analyse(s) supplémentaire(s) détectée(s) par OCR. Vérifiez ces résultats sur le document.')
 return {text:withDate(native,a)+(extra.length?'\n'+extra.map(r=>r.original).join('\n'):''),notes}
}
const ucum={'G/L':'10*9/L','T/L':'10*12/L','/mm³':'/mm3','mL/min/1,73m²':'mL/min/{1.73_m2}',ratio:'1',pH:'[pH]',mmHg:'mm[Hg]','mm/h':'mm/h'}
function quantity(value,unit){
 const code=ucum[unit]||unit.replace(/µ/g,'u').replace('UI','[IU]').replace('24h','(24.h)')
 const ok=catalog.some(c=>c.units.includes(unit))&&!['—','copies/mL','mOsm/kg'].includes(unit)
 return {value,...(unit==='—'?{}:{unit}),...(ok?{system:'http://unitsofmeasure.org',code}:{})}
}
export function bundle(state,{health=false}={}){
 const {person:p,date,rows,vax}=state
 const patient={resourceType:'Patient',...(p.family&&p.given?{name:[{family:p.family.trim(),given:[p.given.trim()]}]}:p.name?{name:[{text:p.name}]}:{}),...(p.gender&&{gender:p.gender}),...(p.birth&&{birthDate:p.birth})}
 const subject={reference:'resource:0'}
 const observation=r=>{
   const item=match(r.name,r.unit),code={text:r.name}
   if(item?.code)code.coding=[{system:'http://loinc.org',code:item.code,display:item.name}]
   let valueString=r.value,valueQuantity
   const n=r.value.trim().match(numeric)
   if(n){valueString=undefined;valueQuantity=quantity(Number(n[2].replace(',','.')),r.unit)
     if(n[1])valueQuantity.comparator=({'≤':'<=','≥':'>='})[n[1]]||n[1]}
   const {low,high}=reference(r)
   const range=low!=null?{low:quantity(low,r.unit),high:quantity(high,r.unit)}:{text:r.ref}
   return {resourceType:'Observation',status:'final',category:[{coding:[{system:'http://terminology.hl7.org/CodeSystem/observation-category',code:'laboratory'}]}],subject,code,effectiveDateTime:date,valueString,valueQuantity,...(r.ref&&(!health||low!=null)&&{referenceRange:[range]}),...(!health&&{note:[{text:'Transcription personnelle non vérifiée.'}]})}
 }
 const resources=vax?(vax.shots||[vax]).map(shot=>{
   const known=matchVaccine(shot.name)
   return {resourceType:'Immunization',status:'completed',vaccineCode:{text:shot.name,...(known?.coding?{coding:[known.coding]}:{})},patient:subject,occurrenceDateTime:shot.date||date,primarySource:false,reportOrigin:{text:'Déclaration personnelle'},...(shot.lot&&{lotNumber:shot.lot}),...(shot.place&&{location:{display:shot.place}}),...(shot.provider&&{performer:[{actor:{display:shot.provider}}]}),...(shot.dose&&{protocolApplied:[{doseNumberString:shot.dose}]})}
 }):rows.filter(r=>!health||match(r.name,r.unit)?.code).map(observation)
 return {resourceType:'Bundle',type:'collection',entry:[patient,...resources].map((resource,i)=>({fullUrl:'resource:'+i,resource}))}
}
const bytes=s=>new TextEncoder().encode(s)
function b64(arr){
 let s=''
 for(const v of arr)s+=String.fromCharCode(v)
 return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
}
export const offlineIssuer='https://eb0m.github.io/BilanLocal/offline'
export const healthLink=jws=>'https://redirect.health.apple.com/SMARTHealthCard/#'+Array.from(jws,c=>String(c.charCodeAt(0)-45).padStart(2,'0')).join('')
export const hasHealthIdentity=p=>!!(p.family?.trim()&&p.given?.trim()&&p.birth)
export async function card(fhirBundle){
 const subtle=globalThis.crypto.subtle
 if(!subtle)throw Error('Ouvrez BilanLocal via HTTPS, localhost ou le fichier autonome pour activer la signature locale.')
 const keys=await subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify'])
 const {crv,kty,x,y}=await subtle.exportKey('jwk',keys.publicKey)
 const kid=b64(new Uint8Array(await subtle.digest('SHA-256',bytes(JSON.stringify({crv,kty,x,y})))))
 const header=b64(bytes(JSON.stringify({alg:'ES256',zip:'DEF',kid})))
 if(fhirBundle.entry.length<2)throw Error('Aucun résultat codé disponible pour Santé.')
 const type=['https://smarthealth.cards#health-card']
 type.push('https://smarthealth.cards#'+(fhirBundle.entry[1].resource.resourceType==='Observation'?'laboratory':'immunization'))
 const first=fhirBundle.entry[1].resource
 const date=first.effectiveDateTime||first.occurrenceDateTime
 const body={iss:offlineIssuer,nbf:Math.floor(Date.parse(date+'T00:00:00Z')/1000),vc:{type,credentialSubject:{fhirVersion:'4.0.1',fhirBundle}}}
 const unsigned=header+'.'+b64(deflateSync(bytes(JSON.stringify(body))))
 const alg={name:'ECDSA',hash:'SHA-256'}
 const sig=await subtle.sign(alg,keys.privateKey,bytes(unsigned))
 if(!await subtle.verify(alg,keys.publicKey,sig,bytes(unsigned)))throw Error('Signature locale incorrecte.')
 return {verifiableCredential:[unsigned+'.'+b64(new Uint8Array(sig))]}
}
