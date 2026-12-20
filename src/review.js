import {match,norm,isValid,validObservation,isReadableReference,metricKey,isDifferentialPercent,readingCandidate,analysisGroups} from './core.js'
import {matchVaccine,vnorm,vaccineDate,vaccineReadingKey} from './vaccines.js'
// A source is linked only when the exact extracted line(s) occur on a page.
// Multiple occurrences remain explicitly ambiguous, never assigned by guess.
const clean=s=>String(s??'').replace(/\u00a0/g,' ').split(/\r?\n|\f/).map(x=>x.trim()).filter(Boolean).join('\n')
export function attachSources(entries,pages,offset=0){
 return entries.map(row=>{
  const original=clean(row.original)
  const sourceRefs=original?pages.flatMap((page,i)=>('\n'+clean(page.text)+'\n').includes('\n'+original+'\n')?[Array.isArray(offset)?offset[i]:offset+i]:[]):[]
  return {...row,sourceRefs}
 })
}
// Establish the order from the entire document before moving flagged rows.
 // Switching priority mode never changes the relative order of categories.
export function analysisReviewSections(rows,flags,priority=false){
 const {groups,missingAbsolute}=analysisGroups(rows)
 const categories=new Map(),urgent=[]
 const entries=[...groups,...missingAbsolute.map(g=>({...g,category:'Formule leucocytaire',missing:true}))].sort((a,b)=>a.index-b.index)
 for(const g of entries){
  if(!categories.has(g.category))categories.set(g.category,[])
  if(priority&&(g.missing||flags.get(rows[g.index])?.length))urgent.push(g)
  else categories.get(g.category).push(g)
 }
 return [...(urgent.length?[['À vérifier en priorité',urgent]]:[]),...[...categories].filter(([,items])=>items.length)]
}

export const analysisKey=metricKey
const sameAnalysis=(a,b)=>analysisKey(a)===analysisKey(b)
export function sourceFlags(row,pages){
 const refs=Array.isArray(row.sourceRefs)?row.sourceRefs:[]
 const result=[...(row.reviewWarnings||[])]
 if(row.rereadConflict)result.push('Nouvelle lecture différente · valeur conservée')
 if(refs.length>1)result.push('Plusieurs pages possibles')
 // Global OCR confidence and column headings belong to the document-level
 // notes, not to unrelated result cards. Only a specific matching issue
 // may be shown beside a laboratory observation.
 if(row.unit)for(const p of refs.map(i=>pages[i]).filter(Boolean))
  for(const issue of p.issues||[])if(issue.key===metricKey(row)){
   // Candidate-specific checks must describe the selected reading, not
   // another OCR hypothesis. A real disagreement remains a separate alert.
   if(issue.candidate&&issue.candidate!==readingCandidate(row))continue
   if(issue.kind==='recovered'&&p.agreements?.includes(issue.candidate))continue
   result.push(issue.message)
  }
 if(!row.unit)for(const p of refs.map(i=>pages[i]).filter(Boolean))
  for(const issue of p.issues||[])if(issue.vaccineKey===vaccineReadingKey(row))result.push(issue.message)
 // Reverse-order reports from the two OCR passes represent the same
 // disagreement; show it once, without suppressing a genuinely different pair.
 const keys=new Set()
 return result.filter(message=>{
  const pair=message.match(/^Deux lectures différentes : (.+?) \/ (.+?)\. Vérifiez l’original\.$/)
  const key=pair?JSON.stringify([pair[1],pair[2]].sort()):message
  if(keys.has(key))return false
  keys.add(key);return true
 })
}
// Keep the acknowledgement bound to these exact fields and the observed
// OCR warnings. A later modification or conflicting reread invalidates it.
const readingSignature=(row,flags)=>JSON.stringify([row.name,row.value,row.unit,row.ref,row.labDetails||[],[...flags].sort()])
function readingProblems(row,rows,pages,counts){
 const reading=sourceFlags(row,pages),blocking=[],item=match(row.name,row.unit)
 if(row.suggestion&&row[row.suggestion.field]===row.suggestion.from)blocking.push(row.suggestion.message)
 if(!validObservation(row))blocking.push('Nom, valeur ou unité à compléter')
 else if(!item?.code)blocking.push('Correspondance Santé non trouvée')
 if(row.name&&row.unit&&(counts?counts.get(analysisKey(row))>1:rows.some(r=>r!==row&&sameAnalysis(r,row))))blocking.push('Doublon possible')
 if(row.ref&&/\d/.test(row.ref)&&!isReadableReference(row.ref))blocking.push('Référence à comparer au document')
 if(row.original&&!row.ref&&!isDifferentialPercent(row)&&['Hémogramme','Formule leucocytaire'].includes(item?.group))reading.push('Référence non lue : vérifiez si elle figure sur le document.')
 return {reading,blocking}
}
export function canAcknowledgeAnalysis(row,rows,pages){
 const {reading,blocking}=readingProblems(row,rows,pages)
 return !blocking.length&&reading.length>0&&row.readingAcknowledged!==readingSignature(row,reading)
}
export function acknowledgeAnalysis(row,rows,pages){
 const {reading,blocking}=readingProblems(row,rows,pages)
 if(blocking.length||!reading.length)return false
 row.readingAcknowledged=readingSignature(row,reading)
 return true
}
export function analysisAcknowledged(row,rows,pages){
 const {reading,blocking}=readingProblems(row,rows,pages)
 return !blocking.length&&reading.length>0&&row.readingAcknowledged===readingSignature(row,reading)
}
export function analysisFlags(row,rows,pages,counts){
 const {reading,blocking}=readingProblems(row,rows,pages,counts)
 return [...blocking,...(row.readingAcknowledged===readingSignature(row,reading)?[]:reading)]
}
const vaccineSignature=(row,reading)=>JSON.stringify([row.name,row.date,row.lot,row.dose,row.provider,row.place,[...reading].sort()])
function vaccineProblems(row,rows,pages,today,birth=''){
 const reading=sourceFlags(row,pages),blocking=[]
 if(!row.name.trim())blocking.push('Nom à compléter')
 else if(!matchVaccine(row.name)?.coding)blocking.push('Code vaccinal non reconnu')
 if(!row.date||vaccineDate(row.date)!==row.date||row.date>today||birth&&row.date<birth)blocking.push('Date réelle à confirmer')
 if(row.date&&rows.some(r=>r!==row&&r.date===row.date&&(vnorm(r.name)===vnorm(row.name)||row.lot&&r.lot&&vnorm(r.lot)===vnorm(row.lot))))blocking.push('Doublon possible')
 return {reading,blocking}
}
export function vaccineAcknowledged(row,rows,pages,today,birth=''){
 const {reading,blocking}=vaccineProblems(row,rows,pages,today,birth)
 return !blocking.length&&reading.length>0&&row.readingAcknowledged===vaccineSignature(row,reading)
}
export function canAcknowledgeVaccine(row,rows,pages,today,birth=''){
 const {reading,blocking}=vaccineProblems(row,rows,pages,today,birth)
 return !blocking.length&&reading.length>0&&row.readingAcknowledged!==vaccineSignature(row,reading)
}
export function acknowledgeVaccine(row,rows,pages,today,birth=''){
 const {reading,blocking}=vaccineProblems(row,rows,pages,today,birth)
 if(blocking.length||!reading.length)return false
 row.readingAcknowledged=vaccineSignature(row,reading)
 return true
}
export function vaccineFlags(row,rows,pages,today,birth=''){
 const {reading,blocking}=vaccineProblems(row,rows,pages,today,birth)
 return [...blocking,...(row.readingAcknowledged===vaccineSignature(row,reading)?[]:reading)]
}
export function mergeReread(current, incoming){
 const rows=[...current],notes=[]
 for(const r of incoming){
  const existing=rows.filter(x=>sameAnalysis(x,r))
  if(existing.length){
   const x=existing[0]
   if(existing.length===1&&!x.manuallyEdited&&!x.ref&&r.ref&&isReadableReference(r.ref)&&x.value.trim().replace(',','.')===r.value.trim().replace(',','.')&&incoming.filter(y=>sameAnalysis(y,r)).length===1){
    rows[rows.indexOf(x)]={...x,ref:r.ref,readingAcknowledged:undefined,reviewWarnings:[...new Set([...(x.reviewWarnings||[]),'Référence retrouvée lors de la relecture : vérifiez l’original.'])],sourceRefs:[...new Set([...(x.sourceRefs||[]),...(r.sourceRefs||[])])]}
    continue
   }
   if(!existing.some(x=>x.value.trim().replace(',','.')===r.value.trim().replace(',','.')&&x.ref.trim()===r.ref.trim())){
    for(const x of existing)rows[rows.indexOf(x)]={...x,rereadConflict:true,readingAcknowledged:undefined}
    notes.push('Nouvelle lecture différente pour '+r.name+' : valeur actuelle conservée. Comparez au document original.')
   }
  }else if(match(r.name,r.unit)?.code&&incoming.filter(x=>sameAnalysis(x,r)).length===1){
   rows.push(r);notes.push('Résultat supplémentaire détecté : '+r.name+'. Vérifiez-le sur le document.')
  }else notes.push('Ligne supplémentaire non ajoutée car ambiguë : '+r.original)
 }
 return {rows,notes:[...new Set(notes)]}
}

// Reprocessing the residual text is not the same as adding an independent
// draw. Keep the existing editable row, avoid duplicates, and keep conflicts
// visible instead of overwriting user-confirmed values.
export function mergeRepair(current,incoming){
 const rows=[...current],conflicts=[]
 const comparable=v=>{
  const plain=String(v||'').trim().replace(',','.')
  const n=plain.match(/^(<=|>=|<|>|≤|≥)?\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))$/)
  return n?(n[1]||'')+String(Number(n[2])):plain
 }
 for(const r of incoming){
   const existing=rows.filter(x=>sameAnalysis(x,r))
   if(!existing.length){rows.push(r);continue}
   if(existing.length===1&&comparable(existing[0].value)===comparable(r.value))continue
   conflicts.push(r.original)
   for(const x of existing)rows[rows.indexOf(x)]={...x,rereadConflict:true,readingAcknowledged:undefined}
 }
 return {rows,conflicts:[...new Set(conflicts)]}
}
