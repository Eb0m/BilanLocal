import {matchVaccine,vaccineDate} from './vaccines.js'
import {catalog} from './catalog.js'
import {deflateSync} from 'fflate'
export const norm=s=>s.toLowerCase().replace(/œ/g,'oe').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9%]+/g,' ').trim()
const unitKey=u=>u.trim().replace(/μ|u(?=[gmLlUI])/g,'µ').replace(/³/g,'3').replace(/\s/g,'').replace(/^ml\/min\/1[.,]73m[2²]$/i,'mL/min/1,73m²').replace(/litre/i,'L').replace(/l$/i,'L').replace(/^giga\/L$/i,'G/L').replace(/^tera\/L$/i,'T/L').replace(/^x10[E^]3\/µL$/i,'G/L').replace(/^x10[E^]6\/µL$/i,'T/L').replace(/^(m|µ)?IU\//i,(_,p='')=>p+'UI/')
const normalizedCatalog=catalog.map(c=>({item:c,aliases:c.aliases.map(norm),units:c.units.map(unitKey)}))
export function match(name,unit){
 const key=norm(name),u=unitKey(unit)
 const exact=normalizedCatalog.filter(c=>c.aliases.includes(key)&&c.units.includes(u))
 if(exact.length)return exact.length===1?exact[0].item:undefined
 const compact=key.replace(/ /g,'')
 const joined=normalizedCatalog.filter(c=>c.aliases.some(a=>a.replace(/ /g,'')===compact)&&c.units.includes(u))
 return joined.length===1?joined[0].item:undefined
}
const numberText=String.raw`[-+−]?(?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?|[.,]\d+)`
const normalizeNumber=s=>String(s??'').trim().replace(/−/g,'-').replace(/(?<=\d)[ \u00a0\u202f](?=\d{3}(?:[.,]|\D|$))/g,'')
const normalizeReference=s=>String(s??'').trim().replace(/[()[\]]/g,'').replace(/[‐‑‒–—−]/g,'-').replace(/(?<=\d)[ \u00a0\u202f](?=\d{3}(?:[.,]|\D|$))/g,'').replaceAll(',','.').trim()
const numeric=/^(<=|>=|<|>|≤|≥)?\s*([+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+))$/
const qualitative=/^(?:n[ée]gati[fv]e?|positi[fv]e?|douteu[xs]e?|[ée]quivoque|non d[ée]tect[ée]e?|d[ée]tect[ée]e?|ind[ée]termin[ée]e?|absen(?:ce|te?)|pr[ée]sen(?:ce|te?)|traces?)$/i
export const isValid=v=>numeric.test(v.trim())||qualitative.test(v.trim())
export const validObservation=r=>!!(r.name.trim()&&r.unit.trim()&&(r.unit.trim()==='—'?qualitative.test(r.value.trim()):numeric.test(r.value.trim())))
// FHIR R4 represents optional low/high bounds as inclusive SimpleQuantity.
// Keep the original text for strict inequalities; never invent the other bound.
export function reference(row) {
 const ref=normalizeReference(row.ref)
 const bounds=ref.match(/^(-?\d+(?:\.\d+)?)\s*(?:-|à|a)\s*(-?\d+(?:\.\d+)?)$/i)
 const bound=ref.match(/^([<>≤≥]=?)\s*(-?\d+(?:\.\d+)?)$/)
 const val=row.value.trim().match(numeric)
 if(bounds&&+bounds[1]<=+bounds[2]){
  const low=+bounds[1],high=+bounds[2],v=val?Number(val[2].replace(',','.')):NaN
  return {low,high,status:!val||val[1]?'':v<low?'Sous la borne':v>high?'Au-dessus de la borne':'Dans l’intervalle'}
 }
 if(!bound)return {}
 const [,op,num]=bound,limit=Number(num),upper=/^[<≤]/.test(op),strict=op==='<'||op==='>'
 let status=''
 if(val){
  const n=Number(val[2].replace(',','.')),cmp=val[1]||''
  const inRange=upper?(strict?n<limit:n<=limit):(strict?n>limit:n>=limit)
  if(!cmp)status=inRange?'Dans l’intervalle':upper?'Au-dessus de la borne':'Sous la borne'
  else if(upper&&/^[<≤]/.test(cmp)&&(inRange||n===limit&&cmp==='<')||!upper&&/^[>≥]/.test(cmp)&&(inRange||n===limit&&cmp==='>'))status='Dans l’intervalle'
  else if(upper&&/^[>≥]/.test(cmp)&&(!inRange||n===limit&&cmp==='>'))status='Au-dessus de la borne'
  else if(!upper&&/^[<≤]/.test(cmp)&&(!inRange||n===limit&&cmp==='<'))status='Sous la borne'
 }
 return {...(upper?{high:limit}:{low:limit}),status}
}
export const isReadableReference=ref=>!String(ref??'').trim()||Object.keys(reference({ref,value:''})).length>0
export const metricKey=r=>{
 const item=match(r.name,r.unit)
 return (item?.code||norm(r.name))+'|'+unitKey(r.unit)
}
// A "Soit" row has two explicitly printed results for the same cell type.
// Only the leucocyte differential catalogue permits this split, and the
// printed reference range belongs to the concentration, not the percentage.
// The explicit count unit identifies the second value even when OCR drops
// or garbles the printed "Soit". A bare number is never a count/reference.
const dualLine=new RegExp(String.raw`^(.+?)\s+(?:(${numberText})\s*)?%\s*(?:(?:[—–:;!|]|-\s)\s*)*(?:(?:[a-z]{0,4}s[o0][i1l]t|=)\s*)?(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+(?:[.,]\d+)?)\s*(G\s*/\s*L|/\s*mm[³3])\s*(.*)$`,'i')
const continuation=new RegExp(String.raw`^(?:soit\s+|=\s*)?(${numberText})\s*(/\s*mm[³3]|G\s*/\s*L)\s*(.*)$`,'i')
const simpleLine=new RegExp(String.raw`^(.+?)\s*:?\s+([<>≤≥]=?\s*${numberText}|${numberText})\s*(?:(?:High|Low|H|L)\s+)?([a-zA-Zµμ%/][\wµμ%.\/³²,]*)\s*(.*)$`)
const differential=(name,unit)=>match(name,unit)?.group==='Formule leucocytaire'
const counted=(name,unit)=>differential(name,unit)||match(name,unit)?.code==='777-3'
// The small accreditation superscript can be rendered by OCR as punctuation,
// letters or a copyright symbol. Only strip a bounded marker after a known
// analysis label, never letters from the measurement itself.
const accreditation=/\s+['‘’"“”«»\[({!|]*\s*(?:a[cCiI©]{0,2}|©[iI]?)\s*['‘’"“”«»\])}!|]*(?=\s+(?:[<>≤≥+−-]\s*)?[0-9.,%])/gi
function cleanAccreditation(line){
 return line.replace(accreditation,(marker,offset,full)=>{
  const prefix=full.slice(0,offset)
  return catalog.some(c=>c.aliases.some(a=>norm(a).replace(/ /g,'')===norm(prefix).replace(/ /g,'')))?'':marker
 })
}
// A complete explicitly printed reference can be separated from a trailing
// historical result; a bare number after the unit is not a reference.
const bracketedRef=/^\s*\(\s*(?:norme\s*:\s*)?([^)]*)\)\s*(.*)$/i
function isolateReference(raw){
 const ref=String(raw||'').trim(),r=ref.match(bracketedRef)
 if(r&&isReadableReference(r[1])&&(!r[2]||/^(?:[+-]?\d+(?:[.,]\d+)?\s*)?[;.]?$/.test(r[2])))return '('+r[1]+')'
 // A lone number after the current unit may be the previous result.
 if(/^[+-]?\d+(?:[.,]\d+)?$/.test(ref))return ''
 // Recover explicitly printed bounds even if OCR loses a parenthesis, or
 // the lab prints them without brackets before a historical result.
 const bounds=ref.match(new RegExp(String.raw`^[([]?\s*(${numberText}\s*[-–—‑]\s*${numberText})\s*[)\]]?\s+(${numberText})\s*$`))
 if(bounds&&isReadableReference(bounds[1]))return bounds[1]
 const one=ref.match(new RegExp(String.raw`^[([]?\s*([<>≤≥]=?\s*${numberText})\s*[)\]]?\s+(${numberText})\s*$`))
 if(one&&isReadableReference(one[1]))return one[1]
 if(r&&/^\/$/.test(r[1].trim()))return ''
 return ref
}
const equivalentCount=(first,value,unit)=>{
 const x=Number(first.value.replace(',','.')),y=Number(normalizeNumber(value).replace(',','.'))
 if(!Number.isFinite(x)||!Number.isFinite(y))return false
 const a=unitKey(first.unit),b=unitKey(unit)
 if(a===b||![a,b].every(v=>v==='G/L'||v==='/mm3'))return false
 const factor=u=>u==='G/L'?1000:1
 return Math.abs(x*factor(a)-y*factor(b))<1e-6
}
// Recognize only the standard headings; never discard an arbitrary unknown
// medical result. A suspicious OCR rendition of IDR is retained un-coded.
const isHeading=s=>/^(?:nature de l['’]échantillon\s*:\s*sang|num[ée]ration plaquettaire|intervalle[s]? de r[ée]f[ée]rence(?:\s+ant[ée]riorit[ée]s?)?|ant[ée]riorit[ée]s?|h[ée]matologie|h[ée]mogramme|formule leucocytaire|num[ée]ration formule sanguine|nfs|\(technique [^)]+\)|modification des valeurs de r[ée]f[ée]rence\b.*)$/i.test(s)
// Supporting lab data are not interchangeable with the primary LOINC result.
const serology=r=>match(r.name,r.unit)?.group==='Sérologies et PCR'
const labLabel=s=>norm(s).replace(/^(?:recherche|index|indice|rapport|ratio|titre)(?: de la| de l| des| du| de)? /,'').replace(/\bac\b/g,'anticorps').replace(/\bhiv\b/g,'vih').replace(/\bhcv\b/g,'vhc').replace(/\bhav\b/g,'vha').replace(/\bqualitatif\b/g,'').trim()
const labFamily=r=>labLabel(match(r.name,r.unit)?.name||r.name)
const labAlias=(r,label)=>serology(r)&&[r.name,...match(r.name,r.unit).aliases].some(a=>labLabel(a)===labLabel(label))
const indexLine=new RegExp(String.raw`^((?:index|indice|rapport|ratio)\s+.+?)\s+([<>≤≥]=?\s*${numberText}|${numberText})(?:\s+(COI|S\s*\/\s*CO|index|ratio|U\s*\/\s*CO))?\s*((?:\([^)]*\)(?:\s+\d+(?:[.,]\d+)?)?|[<>≤≥]=?\s*\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?\s*[-–—]\s*\d+(?:[.,]\d+)?)?)$`,'i')
const labInterpretation=s=>/^(?:interpr[ée]tation\s*:|(?:index|indice|rapport|ratio|titre)\s*(?:[<>≤≥]|entre\b))/i.test(s)&&/\d/.test(s)&&/n[ée]gati|positi|[ée]quivoque|douteu|ind[ée]termin/i.test(s)
function attachLabDetails(page,pageRows,skipped,skipStart){
 const candidates=pageRows.filter(serology)
 if(!candidates.length)return
 const consumed=new Set()
 let active=null
 const add=(r,d)=>{if(!r.labDetails)r.labDetails=[];if(!r.labDetails.some(x=>x.text===d.text))r.labDetails.push(d)}
 for(const raw of page.split(/\r?\n/)){
  const s=raw.replace(/[*_]/g,'').trim()
  if(!s)continue
  const exact=candidates.filter(r=>r.original===raw)
  if(exact.length===1){active=exact[0];continue}
  if(active&&labInterpretation(s)){
   add(active,{kind:'interpretation',text:raw});consumed.add(raw);continue
  }
  const index=s.match(indexLine)
  if(index){
   const [,name,value,unit='',rest]=index,ref=isolateReference(rest)
   const matching=candidates.filter(r=>labAlias(r,name))
   if(matching.length===1&&(!rest||ref&&isReadableReference(ref))&&numeric.test(normalizeNumber(value))){
    active=matching[0]
    add(active,{kind:'index',name,value:normalizeNumber(value),unit,ref,text:raw})
    consumed.add(raw);continue
   }
   // A named but unreadable/ambiguous index never establishes context for a note.
   active=null;continue
  }
  if(active&&/^\((?:technique\b|m[ée]thode\b|[ée]lectro\w*|immuno\w*|chimiluminescence\b|elisa\b|eclia\b|cmia\b)/i.test(s)){
   add(active,{kind:'method',text:raw});consumed.add(raw);continue
  }
  active=null
 }
 // Combine an explicitly reported qualitative result and a quantitative
 // titre only if the catalogue names identify the same analyte uniquely.
 // The original qualitative statement is preserved, never calculated.
 for(const q of candidates.filter(r=>r.unit==='—')){
  const family=labFamily(q),qual=candidates.filter(r=>r.unit==='—'&&labFamily(r)===family)
  const quantitative=candidates.filter(r=>r.unit!=='—'&&labFamily(r)===family)
  if(qual.length!==1||quantitative.length!==1||!/^titre\b/i.test(quantitative[0].name))continue
  const r=quantitative[0]
  add(r,{kind:'qualitative',name:q.name,value:q.value,unit:'—',ref:q.ref,text:q.original})
  for(const d of q.labDetails||[])add(r,d)
  q.contextOnly=true
 }
 for(const r of candidates){
  const indices=(r.labDetails||[]).filter(d=>d.kind==='index')
  if(new Set(indices.map(d=>JSON.stringify([labLabel(d.name),comparable(d.value),d.unit,normalizeReference(d.ref)]))).size>1){
   r.reviewWarnings=[...new Set([...(r.reviewWarnings||[]),'Plusieurs indices lus pour cette analyse : comparez les lignes au document.'])]
  }
 }
 // Remove only successfully attached contextual lines from the residual text.
 for(let k=skipped.length-1;k>=skipStart;k--)if(consumed.has(skipped[k]))skipped.splice(k,1)
}
export function parse(text,{contextRows=[]}={}){
 const rows=[],skipped=[]
 let date='',conflict=false
 for(const page of String(text).split('\f')){
  let previous=null,unreadCreatinine=null
  const pageStart=rows.length,skipStart=skipped.length
  const englishTable=/test\s+name\s+result\s+reference\s+range|test values\s+lab\s*:/i.test(page)
  // A table with several date headers and blank cells cannot be flattened
  // safely: results might belong to earlier draws. Do not select one.
  if(page.split(/\r?\n/).some(l=>(l.match(/\b\d{1,2}[/.–-]\d{1,2}[/.–-]\d{2,4}\b/g)||[]).length>=3&&/unit[ée]s?|v\.?\s*r\.?/i.test(l))){conflict=true;skipped.push(page);continue}
  // A pleural-fluid or other explicitly non-blood cytology is not a blood CBC.
  if(/liquide\s+(?:pleural|de ponction|c[ée]phalo[- ]rachidien)|origine de la ponction/i.test(page)&&/cytologie|microbiologie/i.test(page)){skipped.push(page);continue}
  for(const raw of page.split(/\r?\n/)){
   let s=raw.replace(/[*_]/g,'').replace(/[\u00a0\u202f]/g,' ').trim()
   s=s.replace(/\b(\d{1,2})\s*[−–—‑-]\s*(\d{1,2})\s*[−–—‑-]\s*(\d{4})\b/g,'$1-$2-$3')
   // Explicit IDR label and result may be attached in a PDF text layer.
// Never move a historical number from after the unit into a blank result.
s=s.replace(/^(I\s*\.?\s*D\s*\.?\s*R\s*\.?)\s*\.?\s*(?=\d)/i,'$1 ')
   if(/^I[ .]*D[ .]*R\b/i.test(s))s=s.replace(/(\d)\s*([.,])\s+(\d+)\s*%/,'$1$2$3 %')
   s=cleanAccreditation(s).replace(/\s*:\s*(?=[<>≤≥+−-]?[0-9.,])/,' ').replace(/;\s*(?:©)?\s*$/,'')
   if(/^\d{1,2}[-–/.]\d{1,2}[-–/.]\d{4}$/.test(s))continue // unlabeled historical date: never use as the draw date
   if(!s||/^[| :\-]+$/.test(s)||/^\|?\s*(analyse|paramètre|examen)\s*[|;\t]/i.test(s))continue
   const prior=previous,priorCreatinine=unreadCreatinine;previous=null;unreadCreatinine=null
   if(isHeading(s)||/^valid[ée] par\s+.+\s+page\s+\d+\s+(?:sur|\/)\s*\d+$/i.test(s))continue
   if(labInterpretation(s)){skipped.push(raw);continue}
   if(/^à confirmer \(lectures /i.test(s)){skipped.push(raw);continue}
   const dates=[...s.matchAll(/(?:pr[ée]l[èe]v(?:[ée]s?|ement)|date du bilan)(?: le)?\s*:?\s*(\d{4}-\d\d-\d\d|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})/gi)]
   if(dates.length){for(const d of dates){const valid=vaccineDate(d[1].replace(/^(\d{1,2})-(\d{1,2})-(\d{4})$/,'$1/$2/$3'));if(!valid){skipped.push(raw);continue}if(date&&date!==valid)conflict=true;date=valid}continue}
   if(/^(?:date de naissance|sexe|nom|patient)\s*:/i.test(s))continue
   // When OCR damages the micro symbol in a named creatinine row, a
   // directly adjacent, explicitly printed alternate mass result can be
   // recovered. No conversion or decimal reconstruction is performed.
   if(priorCreatinine){
    const alt=s.match(/^\(m[ée]thode enzymatique\)\s+([0-9]+(?:[.,][0-9]+)?)\s+(mg\/L|mg\/dL)\s*(.*)$/i)
    if(alt&&match(priorCreatinine.name,alt[2])?.code==='2160-0'){
     rows.push({name:priorCreatinine.name,value:alt[1],unit:match(priorCreatinine.name,alt[2]).units.find(u=>unitKey(u)===unitKey(alt[2])),ref:isolateReference(alt[3]),original:priorCreatinine.raw+'\n'+raw,reviewWarnings:['Valeur retrouvée dans la seconde unité imprimée : vérifiez l’original.']})
     continue
    }
   }
   const dual=s.match(dualLine)
   if(dual){
    const [,name,percent,value,rawUnit,ref]=dual,unit=rawUnit.replace(/\s/g,'')
    if(differential(name,'%')&&differential(name,unit)){
     const percentage={name,value:normalizeNumber(percent),unit:'%',ref:'',original:raw}
     const absolute={name,value:normalizeNumber(value),unit:match(name,unit).units.find(u=>unitKey(u)===unitKey(unit)),ref:isolateReference(ref),original:raw}
     if(percentage.value&&Number(percentage.value.replace(',','.'))>=0&&Number(percentage.value.replace(',','.'))<=100)rows.push(percentage)
     else if(percentage.value){skipped.push(raw);absolute.percentageUnread=true}
     rows.push(absolute);previous=absolute;continue
    }
    skipped.push(raw);continue
   }
   const repeat=s.match(continuation)
   if(repeat){
    // A named percentage immediately followed by an explicitly printed
    // concentration is one differential, even if OCR lost the first count.
    // Require a range or a visible "soit"; never join across pages/headings.
    if(prior&&differential(prior.name,'%')&&prior.unit==='%'&&(isReadableReference(isolateReference(repeat[3]))&&!!isolateReference(repeat[3])||/^soit\b/i.test(s))){
     const rawUnit=repeat[2].replace(/\s/g,''),item=match(prior.name,rawUnit)
     if(item){
      const absolute={name:prior.name,value:normalizeNumber(repeat[1]),unit:item.units.find(u=>unitKey(u)===unitKey(rawUnit)),ref:isolateReference(repeat[3]),original:prior.original+'\n'+raw,reviewWarnings:['Concentration retrouvée sur la ligne suivante : vérifiez l’original.']}
      rows.push(absolute);previous=absolute
      // The percentage has no printed interval in this layout.
      prior.ref='';prior.reviewWarnings=[]
      continue
     }
    }
    if(prior&&counted(prior.name,prior.unit)&&equivalentCount(prior,repeat[1],repeat[2].replace(/\s/g,''))){
     prior.countCorroborated=true
     // It is the same explicitly printed count in an alternate unit, not
     // a new observation. The original chosen value remains untouched.
     const r1=reference(prior),r2=reference({value:normalizeNumber(repeat[1]),ref:isolateReference(repeat[3])})
     if(r1.low==null&&r1.high==null&&r2.low!=null&&r2.high!=null){
      const f=u=>unitKey(u)==='G/L'?1000:1
      // Exact unit conversion of the explicitly printed alternate interval.
      const k=f(repeat[2])/f(prior.unit)
      prior.ref=String(Number((r2.low*k).toPrecision(12)))+' – '+String(Number((r2.high*k).toPrecision(12)))
      prior.reviewWarnings=[...new Set([...(prior.reviewWarnings||[]),'Référence reprise de l’autre unité imprimée : vérifiez l’original.'])]
      prior.original+='\n'+raw
     }else if(r1.low!=null&&r1.high!=null&&r2.low!=null&&r2.high!=null){
      const f=u=>unitKey(u)==='G/L'?1000:1
      if(Math.abs(r1.low*f(prior.unit)-r2.low*f(repeat[2]))>1e-6||Math.abs(r1.high*f(prior.unit)-r2.high*f(repeat[2]))>1e-6){
       prior.reviewWarnings=[...new Set([...(prior.reviewWarnings||[]),'Intervalles différents entre les deux unités imprimées.'])]
       skipped.push(raw)
      }
     }
     continue
    }
    if(prior&&counted(prior.name,prior.unit))prior.reviewWarnings=[...new Set([...(prior.reviewWarnings||[]),'Autre concentration sur la ligne suivante : vérifiez les deux unités et valeurs.'])]
    skipped.push(raw);continue
   }
   // Some text extractors emit the reference in a separate visual line.
   // Accept only a complete, explicitly bracketed interval immediately after
   // a named quantitative result without a readable reference.
   if(prior&&prior.unit!=='%'&&(!prior.ref||!isReadableReference(prior.ref))&&/^[([]/.test(s)){
    const candidate=isolateReference(s)
    if(isReadableReference(candidate)&&candidate){prior.ref=candidate;prior.original+='\n'+raw;previous=prior;continue}
   }
   let name,value,unit,ref,potentialIDR=false,potentialVGMUnit=false
   // Exact, dimensionless INR with an explicitly printed result.
   const inr=s.match(/^INR\s+([0-9]+(?:[.,][0-9]+)?)\s*(?:\(\s*Norme\s*:\s*([^)]*)\))?\s*;?$/i)
   if(inr){rows.push({name:'INR',value:inr[1],unit:'ratio',ref:inr[2]&&isReadableReference(inr[2])?inr[2]:'',original:raw});continue}
   // In this specific column order, units printed after a reference belong
   // to the result only when the actual result is explicitly present.
   if(englishTable){
    const t=s.match(/^(.+?)\s+([<>≤≥]?\s*\d+(?:[.,]\d+)?)(?:\s+[HL])?\s+([<>]=?\s*\d+(?:[.,]\d+)?|[<>]\s+OR\s+=\s*\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?\s*[-–—]\s*\d+(?:[.,]\d+)?)\s+(mg\/dL|%)(?:\s+.*)?$/i)
    const ratio=s.match(/^Cholesterol\s*\/\s*HDL Ratio\s+(\d+(?:[.,]\d+)?)\s+([<>]\s+OR\s+=\s*\d+(?:[.,]\d+)?)\s*\(calc\)$/i)
    if(ratio){rows.push({name:'Rapport cholestérol total/HDL',value:ratio[1],unit:'ratio',ref:ratio[2].replace(/([<>])\s+OR\s+=/i,'$1='),original:raw});continue}
    if(t&&match(t[1],t[4])){rows.push({name:t[1],value:t[2],unit:match(t[1],t[4]).units.find(u=>unitKey(u)===unitKey(t[4])),ref:t[3].replace(/([<>])\s+OR\s+=/i,'$1='),original:raw});continue}
    // Avoid treating a threshold in the third column as a measurement.
    const empty=s.match(/^(.+?)\s+[<>]=?\s*\d+(?:[.,]\d+)?\s*(mg\/dL|%)(?:\s+.*)?$/i)
    if(empty&&match(empty[1],empty[2])){skipped.push(raw);continue}
   }
   if(/[|;\t]/.test(s)){
    const columns=s.replace(/^\||\|$/g,'').split(/\s*[|;\t]\s*/).map(v=>v.trim())
    if(columns.length>4&&columns.slice(4).some(Boolean)){skipped.push(raw);continue}
    ;[name,value,unit,ref]=columns
    if(!unit&&qualitative.test(value))unit='—'
    if(unit&&/^(?:r[ée]sultat|haut|bas|normal|positif|n[ée]gatif|interpr[ée]tation)\b/i.test(unit)){skipped.push(raw);continue}
   }else{
    const qualitativeMatch=s.match(new RegExp('^(.+?)\\s+('+qualitative.source.slice(1,-1)+')$','i'))
    if(qualitativeMatch&&qualitative.test(qualitativeMatch[2])&&match(qualitativeMatch[1],'—')){
     name=qualitativeMatch[1];value=qualitativeMatch[2];unit='—'
    }
    // A numeric substring in a name (e.g. HIV 1/2) is not a result.
    let hit=unit?null:s.replace(/\.{2,}/g,' ').match(simpleLine)
    if(!hit&&!unit){
     hit=s.match(new RegExp('^(.+?)\\s+('+qualitative.source.slice(1,-1)+')$','i'))
     if(hit){name=hit[1];value=hit[2];unit='—'}
    }else if(hit) [,name,value,unit,ref]=hit
    potentialIDR=!!name&&norm(name).replace(/ /g,'')==='ldr'&&unit==='%'
    potentialVGMUnit=!!name&&match(name,'fL')?.code==='787-2'&&/^[il1]L$/i.test(unit||'')&&!match(name,unit)
    if(!unit||(!match(name,unit)&&!potentialIDR&&!potentialVGMUnit)){
     if(name&&unit&&match(name,'µmol/L')?.code==='14682-9'&&/^[jyiu]{1,3}mol\/L$/i.test(unit)&&numeric.test(normalizeNumber(value)))unreadCreatinine={name,raw}
     skipped.push(raw);continue
    }
   }
   value=normalizeNumber(value)
   if(!name||!value||!isValid(value)||!unit||name.length>120||unit.length>36){skipped.push(raw);continue}
   const item=match(name,unit)
   if(!validObservation({name,value,unit})){skipped.push(raw);continue}
   if(item)unit=item.units.find(u=>unitKey(u)===unitKey(unit))
   const row={name,value,unit,ref:isolateReference(ref),original:raw}
   if(unit==='%'&&differential(name,unit)&&Number(value.replace(',','.'))>100){skipped.push(raw);continue}
   if(unit==='%'&&differential(name,unit)&&(/\bsoit\b|G\s*\/\s*L|\/\s*mm[³3]/i.test(row.ref)||ref&&(!isReadableReference(row.ref)||/^[+-]?\d+(?:[.,]\d+)?$/.test(ref.trim())))){
    row.ref='';row.reviewWarnings=['Seconde valeur non reconnue : vérifiez la concentration sur le document.'];skipped.push(raw)
   }
   if(potentialIDR&&!item)row.suggestion={field:'name',from:name,value:'IDR',message:'Libellé incertain : vérifiez s’il s’agit de l’IDR sur le document.'}
   if(potentialVGMUnit&&!item)row.suggestion={field:'unit',from:unit,value:'fL',message:'Unité OCR incertaine : vérifiez le fL sur le document.'}
   rows.push(row)
   if(item&&numeric.test(value))previous=row
  }
  // An isolated fuzzy suggestion is not proof. Only this bounded glyph
  // confusion may be repaired automatically, with actual CBC context,
  // an explicit compatible unit, a numeric value and no competing IDR.
  const pageRows=rows.slice(pageStart)
  attachLabDetails(page,pageRows,skipped,skipStart)
  for(const r of pageRows.filter(r=>r.contextOnly))rows.splice(rows.indexOf(r),1)
  const cbcCodes=new Set(pageRows.filter(r=>match(r.name,r.unit)?.group==='Hémogramme').map(r=>match(r.name,r.unit).code))
  const idrCandidates=pageRows.filter(r=>r.suggestion?.field==='name'&&r.suggestion.value==='IDR')
  if(idrCandidates.length===1&&cbcCodes.size>=2&&!rows.some(r=>match(r.name,r.unit)?.code==='788-0')&&!contextRows.some(r=>match(r.name,r.unit)?.code==='788-0')){
   const row=idrCandidates[0]
   if(numeric.test(row.value)&&match('IDR',row.unit)?.code==='788-0'){
    row.autoCorrection={field:'name',from:row.name,value:'IDR'}
    row.name='IDR';delete row.suggestion
   }
  }
 }
 // Compare percentages only against explicitly read values from the same
 // draw. Existing verified/edited rows may be supplied by the repair UI.
 // Without a total, independent paired observations can flag a discordant
 // ratio, but NEVER generate a new percentage or concentration.
 const all=[...rows,...contextRows.filter(x=>!rows.some(r=>metricKey(r)===metricKey(x)))]
 const scalar=r=>/^\d+(?:[.,]\d+)?$/.test(r.value.trim())?Number(r.value.replace(',','.')):NaN
 const totals=all.filter(r=>match(r.name,r.unit)?.code==='6690-2'&&['G/L','/mm3'].includes(unitKey(r.unit)))
 const total=totals.length===1?scalar(totals[0])/(unitKey(totals[0].unit)==='/mm3'?1000:1):NaN
 const paired=all.filter(r=>differential(r.name,r.unit)&&r.unit==='%').flatMap(r=>{
  const others=all.filter(x=>differential(x.name,x.unit)&&x.unit!=='%'&&norm(x.name)===norm(r.name))
  if(others.length!==1)return []
  const p=scalar(r),c=scalar(others[0])/(unitKey(others[0].unit)==='/mm3'?1000:1)
  return Number.isFinite(p)&&Number.isFinite(c)?[{r,other:others[0],p,c,ratio:p>0?c*100/p:NaN}]:[]
 })
 const rejected=new Set()
 const reject=({r,other},warning)=>{
  if(!rows.includes(r))return
  rejected.add(r)
  skipped.push(r.original)
  if(rows.includes(other)&&!other.countCorroborated)other.reviewWarnings=[...new Set([...(other.reviewWarnings||[]),warning])]
 }
 if(total>0){
  for(const item of paired)if(Math.abs(item.p-item.c/total*100)>Math.max(3,0.12*item.p))reject(item,'Lecture de la concentration à vérifier sur l’original.')
 }else if(!totals.length){
  // At least three sufficiently precise independent pairs and a majority
  // agreeing on the ratio are required to identify an outlier. The ratio is
  // used only for screening and is never shown or exported as a measurement.
  const anchors=paired.filter(x=>x.p>=2&&x.c>=0.1&&x.ratio>0)
  const groups=anchors.map(a=>anchors.filter(b=>Math.abs(a.ratio-b.ratio)<=0.15*Math.max(a.ratio,b.ratio))).sort((a,b)=>b.length-a.length)
  if(anchors.length>=3&&groups[0].length>=2&&groups[0].length>anchors.length/2){
   const ratio=groups[0].map(x=>x.ratio).sort((a,b)=>a-b)[Math.floor(groups[0].length/2)]
   for(const item of paired)if(Math.abs(item.p-item.c/ratio*100)>Math.max(3,0.15*item.p))reject(item,'Lecture de la concentration à vérifier sur l’original.')
  }
 }
 // Disjoint ordinary white-cell categories cannot total far above 100%.
 // If no individual outlier could be safely isolated, withhold percentages
 // rather than guess which one is wrong. Counts remain independently read.
 const standardCodes=new Set(['770-8','713-8','706-2','736-9','5905-5'])
 const percentages=all.filter(r=>!rejected.has(r)&&r.unit==='%'&&standardCodes.has(match(r.name,r.unit)?.code))
 if(new Set(percentages.map(metricKey)).size===percentages.length&&percentages.every(r=>Number.isFinite(scalar(r)))&&percentages.reduce((n,r)=>n+scalar(r),0)>101){
  for(const r of percentages){
   if(!rows.includes(r))continue
   const other=paired.find(x=>x.r===r)?.other
   reject({r,other},'Lecture de la concentration à vérifier sur l’original.')
  }
 }
 const idrRows=rows.filter(r=>match(r.name,r.unit)?.code==='788-0'||r.suggestion?.value==='IDR')
 if(idrRows.length>1){
  for(const row of idrRows){
   if(row.autoCorrection?.value!=='IDR')continue
   const from=row.autoCorrection.from
   row.name=from;delete row.autoCorrection
   row.suggestion={field:'name',from,value:'IDR',message:'Libellé incertain : vérifiez s’il s’agit de l’IDR sur le document.'}
  }
 }
 for(const row of rows){
  if(row.percentageUnread&&!row.countCorroborated)row.reviewWarnings=[...new Set([...(row.reviewWarnings||[]),'Pourcentage mal lu : vérifiez la concentration sur l’original.'])]
  delete row.percentageUnread;delete row.countCorroborated
 }
 return {rows:rows.filter(r=>!rejected.has(r)),skipped:[...new Set(skipped)],date,conflict}
}
// Prefer the actual text of a PDF. OCR can recover missing lines but must not
// silently replace a parsed result, infer its units, or combine different draws.
const dateLine=d=>'Date de prélèvement : '+d
const sameAnalysis=(a,b)=>{
 const x=match(a.name,a.unit),y=match(b.name,b.unit)
 return x?.code&&y?.code?x.code===y.code:metricKey(a)===metricKey(b)
}
const comparable=v=>{
 const text=normalizeNumber(v).replaceAll(',','.').replace(/\s/g,'').replace('≤','<=').replace('≥','>=')
 const n=text.match(numeric)
 const label=norm(text)
 return n?(n[1]||'')+String(Number(n[2])):/^negati[fv]e?$/.test(label)?'negatif':/^positi[fv]e?$/.test(label)?'positif':label
}
const equalResult=(a,b)=>unitKey(a.unit)===unitKey(b.unit)&&comparable(a.value)===comparable(b.value)||equivalentCount(a,b.value,b.unit)
const comparableReference=r=>{
 const ref=normalizeReference(r.ref).replace(/\s/g,'').replace('≤','<=').replace('≥','>=')
 const {low,high}=reference(r),op=ref.match(/^[<>]=?/)?.[0]
 return low!=null||high!=null?JSON.stringify([low??null,high??null,op||'']):ref
}
export const readingCandidate=r=>JSON.stringify([metricKey(r),comparable(r.value),comparableReference(r)])
const labDetailKey=d=>d.kind+'|'+(d.name?labLabel(d.name):'')
const labDetailValue=d=>d.kind==='index'||d.kind==='qualitative'?JSON.stringify([comparable(d.value),unitKey(d.unit),normalizeReference(d.ref).replace(/\s/g,'')]):d.text.trim()
const serializedRow=r=>[r.name,r.value,r.unit,r.ref].join(' | ')+(r.labDetails?.length?'\n'+r.labDetails.map(d=>d.text).join('\n'):'')
export function needsOpticalRead(text,hasLargeImage=false){
 const parsed=parse(text)
 if(!parsed.rows.length||hasLargeImage||parsed.conflict)return true
 if(analysisGroups(parsed.rows).missingAbsolute.length||parsed.rows.some(r=>['Hémogramme','Formule leucocytaire'].includes(match(r.name,r.unit)?.group)&&!isDifferentialPercent(r)&&(!r.ref||!isReadableReference(r.ref))))return true
 // Detect plausible result lines that the native parser couldn't recognize.
 return parsed.skipped.some(line=>{
   if(!/\d/.test(line))return false
   const words=norm(line)
   return catalog.some(c=>c.aliases.some(a=>norm(a).length>=3&&(words===norm(a)||words.startsWith(norm(a)+' '))))||
     /\d[.,]?\d*\s*(?:[µμmngk]?g\s*\/\s*[dDmM]?L|[mµμ]?mol\s*\/\s*L|[Uu]I?\s*\/\s*L|%|G\s*\/\s*L|T\s*\/\s*L)\b/i.test(line)
 })
}
export function combinePageReadings(native,optical,{force=false,verifiedPDF=false,visualFirst=false,independent=true}={}){
 const a=parse(native),b=parse(optical),notes=[],issues=[],agreements=[]
 // Never merge two visible sampling dates or a page containing multiple dates.
 if(a.conflict||b.conflict||a.date&&b.date&&a.date!==b.date){
   notes.push('Les deux lectures ne concordent pas sur la date du prélèvement. Vérifiez le document et séparez les bilans si nécessaire.')
   const text=a.rows.length||a.date||a.conflict?native:optical
   return {text,notes}
 }
 const date=a.date||b.date
 const withDate=(text,parsed)=>date&&!parsed.date?dateLine(date)+'\n'+text:text
 if(force)notes.push('Nouvelle lecture optique : vérifiez les éventuelles divergences.')
 if(!a.rows.length){
   if(b.rows.length)return {text:withDate(optical,b),notes:['Lecture optique automatique utilisée : vérifiez les valeurs reconnues.']}
   return {text:withDate(native.trim()?native:optical,native.trim()?a:b),notes:['Aucune analyse reconnue sur une page. Vérifiez les lignes non importées.']}
 }
 if(!b.rows.length)return {text:withDate(native,a),notes:force?['La nouvelle lecture optique n’a reconnu aucun résultat supplémentaire sur une page. Le texte du PDF a été conservé.']:[]}
 const extra=[],repairs=new Map()
 for(const r of b.rows){
   const existing=a.rows.filter(x=>sameAnalysis(x,r))
   // A qualitative reading may have been folded into the explicit titre
   // of the other reading. Compare it rather than creating a second titre.
   if(!existing.length&&serology(r)&&r.unit==='—'){
    const paired=a.rows.filter(x=>serology(x)&&x.unit!=='—'&&labFamily(x)===labFamily(r)&&/^titre\b/i.test(x.name))
    if(paired.length===1){
     const x=paired[0],d=x.labDetails?.find(d=>d.kind==='qualitative')
     if(d&&comparable(d.value)!==comparable(r.value))issues.push({key:metricKey(x),message:'Résultat qualitatif différent entre les lectures : '+d.value+' / '+r.value+'. Vérifiez l’original.'})
     if(d)continue
    }
   }
   if(existing.length){
     if(!existing.some(x=>equalResult(x,r))){
       notes.push('Lecture différente pour '+r.name+' ('+r.unit+') : vérifiez la valeur sur l’original.')
       for(const x of existing)issues.push({key:metricKey(x),message:verifiedPDF?'Deux lectures différentes : '+(visualFirst?'rendu '+x.value+' '+x.unit+' · texte '+r.value+' '+r.unit:'texte '+x.value+' '+x.unit+' · rendu '+r.value+' '+r.unit)+'. Vérifiez l’original.':'Deux lectures différentes : '+x.value+' '+x.unit+' / '+r.value+' '+r.unit+'. Vérifiez l’original.'})
     }
     else for(const x of existing){
       if(!equalResult(x,r))continue
       if(independent&&readingCandidate(x)===readingCandidate(r)&&existing.length===1&&b.rows.filter(y=>sameAnalysis(y,r)).length===1)agreements.push(readingCandidate(x))
       // Context from the other reading can supplement a unique primary
       // result, but conflicting details are not silently substituted.
       if(r.labDetails?.length&&existing.length===1&&b.rows.filter(y=>sameAnalysis(y,r)).length===1){
        const additions=[]
        for(const d of r.labDetails){
         const known=(x.labDetails||[]).filter(k=>labDetailKey(k)===labDetailKey(d))
         if(known.length&&!known.some(k=>labDetailValue(k)===labDetailValue(d)))issues.push({key:metricKey(x),message:'Informations complémentaires différentes entre les lectures : vérifiez le document.'})
         else if(!known.length)additions.push(d)
        }
        if(additions.length&&!x.original.includes('\n')&&native.split('\n').filter(l=>l===x.original).length===1){
         const old=repairs.get(x.original)||a.rows.filter(y=>y.original===x.original)
         repairs.set(x.original,old.map(y=>metricKey(y)===metricKey(x)?{...y,labDetails:[...(y.labDetails||[]),...additions]}:y))
         issues.push({key:metricKey(x),message:'Informations complémentaires retrouvées lors de la relecture : vérifiez le document.'})
        }
       }
       const aRef=reference(x),bRef=reference(r),sameUnit=unitKey(x.unit)===unitKey(r.unit)
       if(sameUnit&&x.ref&&r.ref&&isReadableReference(x.ref)&&isReadableReference(r.ref)&&(aRef.low!==bRef.low||aRef.high!==bRef.high||normalizeReference(x.ref).replaceAll(' ','').replace('≤','<=').replace('≥','>=')!==normalizeReference(r.ref).replaceAll(' ','').replace('≤','<=').replace('≥','>=')&&(/^[<>≤≥]/.test(normalizeReference(x.ref))||/^[<>≤≥]/.test(normalizeReference(r.ref)))))issues.push({key:metricKey(x),message:'Intervalle de référence différent entre les lectures'})
       if(sameUnit&&equalResult(x,r)&&(!x.ref||!isReadableReference(x.ref))&&r.ref&&isReadableReference(r.ref)&&existing.length===1&&b.rows.filter(y=>sameAnalysis(y,r)).length===1&&!x.original.includes('\n')&&native.split('\n').filter(l=>l===x.original).length===1){
         const siblings=a.rows.filter(y=>y.original===x.original)
         // Keep both fields of a paired observation if replacing a line.
         const current=repairs.get(x.original)||siblings
         repairs.set(x.original,current.map(y=>metricKey(y)===metricKey(x)?{...y,ref:r.ref}:y))
         issues.push({key:metricKey(x),kind:'recovered',candidate:readingCandidate({...x,ref:r.ref}),message:'Référence retrouvée lors d’une seconde lecture : vérifiez l’original.'})
       }
     }
     continue
   }
   if(!match(r.name,r.unit)?.code||b.rows.filter(x=>sameAnalysis(x,r)).length>1||extra.some(x=>sameAnalysis(x,r))){
     notes.push('Une ligne optique ambiguë n’a pas été ajoutée : '+r.original)
     continue
   }
   if(serology(r)&&r.unit!=='—'){
    const paired=a.rows.filter(x=>serology(x)&&x.unit==='—'&&labFamily(x)===labFamily(r))
    const q=r.labDetails?.find(d=>d.kind==='qualitative')
    if(paired.length===1&&q){
     if(comparable(q.value)!==comparable(paired[0].value)){
      issues.push({key:metricKey(paired[0]),message:'Résultat qualitatif différent entre les lectures : '+paired[0].value+' / '+q.value+'. Vérifiez l’original.'})
      notes.push('Titre complémentaire non réuni : résultats qualitatifs divergents pour '+r.name+'.')
      continue
     }
     // The existing printed qualitative line is already present in native.
     r.labDetails=r.labDetails.filter(d=>d.kind!=='qualitative')
    }
   }
   extra.push(r);issues.push({key:metricKey(r),kind:'recovered',candidate:readingCandidate(r),message:'Résultat retrouvé lors d’une seconde lecture : vérifiez la valeur, l’unité et la colonne sur l’original.'})
 }
 if(extra.length)notes.push(extra.length+' analyse(s) supplémentaire(s) détectée(s) par OCR. Vérifiez ces résultats sur le document.')
 const repaired=native.split('\n').map(l=>repairs.has(l)?repairs.get(l).map(r=>serializedRow({...r,labDetails:(r.labDetails||[]).filter(d=>!native.split('\n').includes(d.text))})).join('\n'):l).join('\n')
 return {text:withDate(repaired,a)+(extra.length?'\n'+extra.map(serializedRow).join('\n'):''),notes,issues,agreements}
}
// Every lab PDF is compared with its actual rendered page. A scan with a
// hidden text layer, or an obviously less complete native reading, can use
// the visual reading as the base. Never adjudicate numerical disagreements
// by apparent clinical normality; flag them with both observed values.
export function reconcilePdfPage(native,visual,{largeImage=false,force=false}={}){
 const a=parse(native),b=parse(visual)
 const coverage=p=>{
   const counts=new Map()
   for(const r of p.rows){
     const key=match(r.name,r.unit)?.code
     if(key&&!isDifferentialPercent(r))counts.set(key,(counts.get(key)||0)+1)
   }
   return new Set([...counts].filter(([,n])=>n===1).map(([k])=>k)).size
 }
 const na=coverage(a),nb=coverage(b)
 const visualFirst=!a.conflict&&!b.conflict&&!(a.date&&b.date&&a.date!==b.date)&&nb>0&&(
   largeImage&&nb>=na||nb>na&&needsOpticalRead(native))
 const selected=visualFirst?visual:native,other=visualFirst?native:visual
 const merged=combinePageReadings(selected,other,{force,verifiedPDF:true,visualFirst})
 const ignored=new Set([...a.rows,...b.rows].filter(isDifferentialPercent).map(metricKey))
 return {...merged,notes:[...(na||nb?['Double lecture locale : '+(visualFirst?'rendu visuel privilégié, texte PDF comparé.':'texte PDF et rendu visuel comparés.')]:[]),...merged.notes],issues:(merged.issues||[]).filter(issue=>!ignored.has(issue.key))}
}
// Relative differential results are used transiently to locate a missing
// absolute count. They never become visible measured results or exports.
const differentialPairs=new Map([
 ['751-8','770-8'],['711-2','713-8'],['704-7','706-2'],
 ['731-0','736-9'],['742-7','5905-5']
])
export function analysisGroups(rows){
 const byCode=new Map()
 rows.forEach((r,i)=>{
  const code=match(r.name,r.unit)?.code
  if(!code)return
  if(!byCode.has(code))byCode.set(code,[])
  byCode.get(code).push(i)
 })
 const complementary=new Set(rows.flatMap((r,i)=>isDifferentialPercent(r)?[i]:[])),pairs=new Map(),missingAbsolute=[]
 for(const [absolute,relative] of differentialPairs){
  const a=byCode.get(absolute)||[],b=byCode.get(relative)||[]
  for(const i of b)complementary.add(i)
  if(a.length===1&&b.length===1)pairs.set(a[0],b[0])
  if(!a.length&&b.length)missingAbsolute.push({index:b[0],name:catalog.find(c=>c.code===absolute).name})
 }
 const groups=rows.flatMap((r,i)=>complementary.has(i)?[]:[{index:i,relative:pairs.get(i),category:match(r.name,r.unit)?.group||(r.suggestion&&match(r.suggestion.field==='name'?r.suggestion.value:r.name,r.suggestion.field==='unit'?r.suggestion.value:r.unit)?.group)||'Autres analyses'}])
 return {groups,complementary,missingAbsolute}
}
const differentialPercentCodes=new Set(differentialPairs.values())
export const isDifferentialPercent=r=>r.unit.trim()==='%'&&(differentialPercentCodes.has(match(r.name,r.unit)?.code)||match(r.name,r.unit)?.group==='Formule leucocytaire')
export const exportRows=rows=>rows.filter(r=>!isDifferentialPercent(r))
export function compactAnalysisRows(rows){
 const {complementary,missingAbsolute}=analysisGroups(rows),missing=new Set(missingAbsolute.map(g=>g.index))
 // Keep only an empty marker for a missing concentration, with the original
 // page link when available. No relative result or reference is retained.
 return rows.flatMap((r,i)=>!complementary.has(i)?[r]:missing.has(i)?[{...r,value:'',ref:'',internalMissing:true}]:[])
}
export function healthRows(state){
 return exportRows(state.rows).filter(r=>validObservation(r)&&match(r.name,r.unit)?.code)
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
   let valueString=r.value,valueQuantity,valueCodeableConcept
   const n=r.value.trim().match(numeric)
   if(n){valueString=undefined;valueQuantity=quantity(Number(n[2].replace(',','.')),r.unit)
     if(n[1])valueQuantity.comparator=({'≤':'<=','≥':'>='})[n[1]]||n[1]}
   else if(item?.group==='Sérologies et PCR'&&item.code){
     const result=norm(r.value),negative=/^negati[fv]e?$/.test(result),positive=/^positi[fv]e?$/.test(result)
     if(negative||positive){
       valueCodeableConcept={coding:[{system:'http://snomed.info/sct',code:negative?'260385009':'10828004',display:negative?'Negative':'Positive'}],text:r.value}
       valueString=undefined
     }else if(qualitative.test(r.value)){valueCodeableConcept={text:r.value};valueString=undefined}
   }
   const {low,high}=reference(r)
   const range={...(low!=null?{low:quantity(low,r.unit)}:{}),...(high!=null?{high:quantity(high,r.unit)}:{}),...(low==null||high==null?{text:r.ref}: {})}
   const printedQual=(r.labDetails||[]).filter(d=>d.kind==='qualitative')
   const supporting=(r.labDetails||[]).filter(d=>d.kind==='index').map(d=>{
     const n=d.value.match(numeric),{low,high}=reference(d)
     return {code:{text:d.name},valueQuantity:{value:Number(n[2].replace(',','.')),...(n[1]?{comparator:({'≤':'<=','≥':'>='})[n[1]]||n[1]}:{}),...(d.unit?{unit:d.unit}:{})},...(d.ref?{referenceRange:[{...(low!=null?{low:{value:low,...(d.unit?{unit:d.unit}:{})}}:{}),...(high!=null?{high:{value:high,...(d.unit?{unit:d.unit}:{})}}:{}),text:d.ref}]}:{})}
   })
   const contextNotes=(r.labDetails||[]).filter(d=>['interpretation','method'].includes(d.kind)).map(d=>({text:d.text}))
   return {resourceType:'Observation',status:'final',category:[{coding:[{system:'http://terminology.hl7.org/CodeSystem/observation-category',code:'laboratory'}]}],subject,code,effectiveDateTime:date,valueString,valueQuantity,valueCodeableConcept,...(r.ref&&(!health||low!=null||high!=null)&&{referenceRange:[range]}),...(printedQual.length===1?{interpretation:[{text:printedQual[0].value}]}:{}),...(!health&&{...(supporting.length?{component:supporting}:{}),note:[{text:'Transcription personnelle non vérifiée.'},...contextNotes]})}
 }
 const resources=vax?(vax.shots||[vax]).map(shot=>{
   const known=matchVaccine(shot.name)
   return {resourceType:'Immunization',status:'completed',vaccineCode:{text:shot.name,...(known?.coding?{coding:[known.coding]}:{})},patient:subject,occurrenceDateTime:shot.date||date,primarySource:false,reportOrigin:{text:'Déclaration personnelle'},...(shot.lot&&{lotNumber:shot.lot}),...(shot.place&&{location:{display:shot.place}}),...(shot.provider&&{performer:[{actor:{display:shot.provider}}]}),...(shot.dose&&{protocolApplied:[{doseNumberString:shot.dose}]})}
 }):(health?healthRows(state):exportRows(rows)).map(observation)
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
export const hasHealthIdentity=p=>!!(p.family?.trim()&&p.given?.trim()&&vaccineDate(p.birth))
const es256={name:'ECDSA',hash:'SHA-256'}
const thumbprint=async ({crv,kty,x,y})=>b64(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes(JSON.stringify({crv,kty,x,y})))))
function unsignedCard(fhirBundle,issuer,kid){
 if(fhirBundle.entry.length<2)throw Error('Aucun résultat codé disponible pour Santé.')
 const header=b64(bytes(JSON.stringify({alg:'ES256',zip:'DEF',kid})))
 const type=['https://smarthealth.cards#health-card']
 const resources=fhirBundle.entry.slice(1).map(e=>e.resource)
 const laboratory=resources.every(r=>r.resourceType==='Observation'&&r.category?.some(c=>c.coding?.some(x=>x.system==='http://terminology.hl7.org/CodeSystem/observation-category'&&x.code==='laboratory')))
 const immunization=resources.every(r=>r.resourceType==='Immunization')
 if(laboratory)type.push('https://smarthealth.cards#laboratory')
 if(immunization)type.push('https://smarthealth.cards#immunization')
 // Conditions and subjective symptom observations use only the generic Health
 // Card type; never masquerade as laboratory or vaccination records.
 const first=resources[0]
 const date=first.effectiveDateTime||first.occurrenceDateTime
 const nbf=laboratory||immunization?Math.floor(Date.parse(date+'T00:00:00Z')/1000):Math.floor(Date.now()/1000)
 const body={iss:issuer,nbf,vc:{type,credentialSubject:{fhirVersion:'4.0.1',fhirBundle}}}
 return header+'.'+b64(deflateSync(bytes(JSON.stringify(body))))
}
const signedCard=(unsigned,sig)=>({verifiableCredential:[unsigned+'.'+b64(new Uint8Array(sig))]})
export async function card(fhirBundle){
 const subtle=globalThis.crypto?.subtle
 if(!subtle)throw Error('Ouvrez BilanLocal via HTTPS, localhost ou le fichier autonome pour activer la signature locale.')
 const keys=await subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify'])
 const kid=await thumbprint(await subtle.exportKey('jwk',keys.publicKey))
 const unsigned=unsignedCard(fhirBundle,offlineIssuer,kid)
 const sig=await subtle.sign(es256,keys.privateKey,bytes(unsigned))
 if(!await subtle.verify(es256,keys.publicKey,sig,bytes(unsigned)))throw Error('Signature locale incorrecte.')
 return signedCard(unsigned,sig)
}
// Optional online signer. The caller must choose a fixed, controlled HTTPS
// issuer and obtain user consent before asking for a signature. No FHIR
// resource, document, timestamp, or patient name is sent to the signer.
export async function issuerCard(fhirBundle,issuer,{fetcher=globalThis.fetch,signal}={}){
 const u=new URL(issuer)
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.href.replace(/\/$/,'')!==issuer||issuer===offlineIssuer)throw Error('Émetteur HTTPS invalide.')
 const options={cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal}
 const publicResponse=await fetcher(issuer+'/.well-known/jwks.json',options)
 if(!publicResponse.ok)throw Error('La clé publique de signature est indisponible.')
 const jwks=await publicResponse.json()
 const key=jwks.keys?.[0]
 if(!key||key.kty!=='EC'||key.crv!=='P-256'||key.use!=='sig'||key.alg!=='ES256'||'d' in key||key.kid!==await thumbprint(key))throw Error('Clé publique de signature invalide.')
 const pub=await crypto.subtle.importKey('jwk',key,{name:'ECDSA',namedCurve:'P-256'},false,['verify'])
 const unsigned=unsignedCard(fhirBundle,issuer,key.kid)
 const digest=b64(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes(unsigned))))
 const response=await fetcher(issuer+'/sign',{...options,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({digest,kid:key.kid})})
 if(!response.ok)throw Error('Le service de signature est indisponible.')
 const {signature,kid}=await response.json()
 if(kid!==key.kid||typeof signature!=='string'||!/^[-_A-Za-z0-9]{86}$/.test(signature))throw Error('Réponse de signature invalide.')
 const sig=Uint8Array.from(atob(signature.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
 if(sig.length!==64||b64(sig)!==signature||!await crypto.subtle.verify(es256,pub,sig,bytes(unsigned)))throw Error('La signature de l’émetteur n’a pas pu être vérifiée.')
 return signedCard(unsigned,sig)
}
