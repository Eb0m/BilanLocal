import {match,norm,isValid,isReadableReference,metricKey,isDifferentialPercent} from './core.js'
import {matchVaccine,vnorm,vaccineDate} from './vaccines.js'
// A source is linked only when the exact extracted line(s) occur on a page.
// Multiple occurrences remain explicitly ambiguous, never assigned by guess.
const clean=s=>String(s??'').replace(/\u00a0/g,' ').split(/\r?\n/).map(x=>x.trim()).filter(Boolean).join('\n')
export function attachSources(entries,pages,offset=0){
 return entries.map(row=>{
  const original=clean(row.original)
  const sourceRefs=original?pages.flatMap((page,i)=>('\n'+clean(page.text)+'\n').includes('\n'+original+'\n')?[Array.isArray(offset)?offset[i]:offset+i]:[]):[]
  return {...row,sourceRefs}
 })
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
  for(const issue of p.issues||[])if(issue.key===metricKey(row))result.push(issue.message)
 return [...new Set(result)]
}
export function analysisFlags(row,rows,pages,counts){
 const flags=sourceFlags(row,pages),item=match(row.name,row.unit)
 if(row.suggestion&&row[row.suggestion.field]===row.suggestion.from)flags.push(row.suggestion.message)
 if(!row.name.trim()||!isValid(row.value)||!row.unit.trim()||(!/\d/.test(row.value)&&row.unit!=='—'))flags.push('Nom, valeur ou unité à compléter')
 else if(!item?.code)flags.push('Correspondance Santé non trouvée')
 if(row.name&&row.unit&&(counts?counts.get(analysisKey(row))>1:rows.some(r=>r!==row&&sameAnalysis(r,row))))flags.push('Doublon possible')
 if(row.ref&&/\d/.test(row.ref)&&!isReadableReference(row.ref))flags.push('Référence à comparer au document')
 if(row.original&&!row.ref&&!row.manuallyEdited&&!isDifferentialPercent(row)&&['Hémogramme','Formule leucocytaire'].includes(item?.group))flags.push('Référence non lue : vérifiez si elle figure sur le document.')
 return flags
}
export function vaccineFlags(row,rows,pages,today,birth=''){
 const flags=sourceFlags(row,pages)
 if(!row.name.trim())flags.push('Nom à compléter')
 else if(!matchVaccine(row.name)?.coding)flags.push('Code vaccinal non reconnu')
 if(!vaccineDate(row.date)||row.date>today||birth&&row.date<birth)flags.push('Date réelle à confirmer')
 if(row.date&&rows.some(r=>r!==row&&r.date===row.date&&(vnorm(r.name)===vnorm(row.name)||row.lot&&r.lot&&vnorm(r.lot)===vnorm(row.lot))))flags.push('Doublon possible')
 return flags
}
export function mergeReread(current, incoming){
 const rows=[...current],notes=[]
 for(const r of incoming){
  const existing=rows.filter(x=>sameAnalysis(x,r))
  if(existing.length){
   const x=existing[0]
   if(existing.length===1&&!x.manuallyEdited&&!x.ref&&r.ref&&isReadableReference(r.ref)&&x.value.trim().replace(',','.')===r.value.trim().replace(',','.')&&incoming.filter(y=>sameAnalysis(y,r)).length===1){
    rows[rows.indexOf(x)]={...x,ref:r.ref,reviewWarnings:[...new Set([...(x.reviewWarnings||[]),'Référence retrouvée lors de la relecture : vérifiez l’original.'])],sourceRefs:[...new Set([...(x.sourceRefs||[]),...(r.sourceRefs||[])])]}
    continue
   }
   if(!existing.some(x=>x.value.trim().replace(',','.')===r.value.trim().replace(',','.')&&x.ref.trim()===r.ref.trim())){
    for(const x of existing)rows[rows.indexOf(x)]={...x,rereadConflict:true}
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
   for(const x of existing)rows[rows.indexOf(x)]={...x,rereadConflict:true}
 }
 return {rows,conflicts:[...new Set(conflicts)]}
}
