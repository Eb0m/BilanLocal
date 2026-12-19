import {match,norm,isValid,reference} from './core.js'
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
export function analysisKey(r){
 const item=match(r.name,r.unit)
 return (item?.code||norm(r.name))+'|'+r.unit.trim().replace(/\s/g,'').replace(/μ/g,'µ').replace(/l$/i,'L')
}
const sameAnalysis=(a,b)=>analysisKey(a)===analysisKey(b)
export function sourceFlags(row,pages){
 const refs=Array.isArray(row.sourceRefs)?row.sourceRefs:[]
 const result=row.rereadConflict?['Nouvelle lecture différente · valeur conservée']:[]
 if(refs.length>1)result.push('Plusieurs pages possibles')
 const relevant=refs.map(i=>pages[i]).filter(Boolean)
 if(relevant.some(p=>p.confidence!==null&&p.confidence<85))result.push('Lecture optique incertaine sur la page')
 if(relevant.some(p=>(p.notes||[]).some(n=>/diff[ée]rent|concordent|ambigu|ant[ée]rieur|[ée]chou[ée]|suppl[ée]mentaire/.test(n.toLowerCase()))))result.push('Divergence ou colonnes à vérifier sur la page')
 return result
}
export function analysisFlags(row,rows,pages,counts){
 const flags=sourceFlags(row,pages),item=match(row.name,row.unit)
 if(!row.name.trim()||!isValid(row.value)||!row.unit.trim()||(!/\d/.test(row.value)&&row.unit!=='—'))flags.push('Nom, valeur ou unité à compléter')
 else if(!item?.code)flags.push('Correspondance Santé non trouvée')
 if(row.name&&row.unit&&(counts?counts.get(analysisKey(row))>1:rows.some(r=>r!==row&&sameAnalysis(r,row))))flags.push('Doublon possible')
 if(row.ref&&/\d/.test(row.ref)&&reference(row).low==null&&!/^\s*[<>≤≥]=?\s*-?\d+(?:[.,]\d+)?\s*$/.test(row.ref))flags.push('Référence à comparer au document')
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
