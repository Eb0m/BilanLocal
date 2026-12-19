import test from 'node:test'
import assert from 'node:assert/strict'
import {parse,combinePageReadings} from '../src/core.js'
import {parseVaccinations} from '../src/vaccines.js'
import {analysisFlags,vaccineFlags,attachSources,mergeReread,analysisKey} from '../src/review.js'
const line='Glycémie à jeun 0,92 g/L',page=(text,confidence=null,notes=[])=>({text,confidence,notes})
test('source exacte et pages ambiguës',()=>{
 const rows=parse(line).rows
 const pages=[page('Autre document 0,92 g/L'),page(line,65),page(line)]
 const [row]=attachSources(rows,pages)
 assert.deepEqual(row.sourceRefs,[1,2])
 assert.ok(analysisFlags(row,[row],pages).includes('Plusieurs pages possibles'))
 assert.ok(!analysisFlags(row,[row],pages).some(s=>s.includes('incertaine'))) // confidence is page-level
 assert.deepEqual(attachSources(rows,[page('Autre texte')])[0].sourceRefs,[])
 assert.deepEqual(attachSources(rows,[page(line)],[8])[0].sourceRefs,[8])
})
test('la relecture conserve les modifications et ajoute seulement les nouvelles lignes codées',()=>{
 const current=parse(line).rows;current[0].value='0,95'
 const incoming=parse('Glycémie à jeun 9,2 g/L\nCRP 2 mg/L').rows
 const {rows,notes}=mergeReread(current,incoming)
 assert.equal(rows[0].value,'0,95');assert.equal(rows[0].rereadConflict,true);assert.equal(current[0].rereadConflict,undefined)
 assert.equal(rows[1].name,'CRP')
 assert.ok(notes.some(s=>s.includes('conservée')))
 assert.equal(parse(combinePageReadings(line,'Glycémie à jeun 9,2 g/L',{force:true}).text).rows[0].value,'0,92')
})
test('dates invalides ou multiples et colonnes surnuméraires refusées',()=>{
 assert.equal(parse('Date de prélèvement : 31/02/2025').date,'')
 assert.equal(parse('Date de prélèvement : 01/02/2025 · Date de prélèvement : 02/02/2025').conflict,true)
 const result=parse('Glycémie à jeun | 0,92 | g/L | 0,7 - 1,1 | 1,45')
 assert.equal(result.rows.length,0);assert.equal(result.skipped.length,1)
})
test('doublons et dates à compléter sans deviner',()=>{
 const r=parse(line).rows[0],other={...r}
 assert.equal(analysisKey(r),analysisKey(other))
 assert.ok(analysisFlags(r,[r,other],[]).includes('Doublon possible'))
 const shots=parseVaccinations('GARDASIL 9\nLOT AB1234\nEXP 12/11/2027').shots
 assert.ok(vaccineFlags(shots[0],shots,[],'2026-12-19').includes('Date réelle à confirmer'))
 assert.equal(parseVaccinations('Repevax\nLOT AB1234\nLOT CD1234\nLOT AB1234').shots[0].lot,'')
})

import {mergeRepair} from '../src/review.js'
test('Residual text is merged without duplicated values or overwriting existing results',()=>{
 const current=parse('Leucocytes 6 G/L\nMonocytes 0,54 G/L').rows
 const incoming=parse('Leucocytes 6,0 G/L\nMonocytes 0,59 G/L\nPlaquettes 250 G/L').rows
 const merged=mergeRepair(current,incoming)
 assert.equal(merged.rows.length,3)
 assert.equal(merged.rows[1].value,'0,54')
 assert.ok(merged.rows[1].rereadConflict)
 assert.equal(merged.conflicts.length,1)
})
test('La relecture complète une référence vide, sans écraser une ligne corrigée',()=>{
 const current=parse('Plaquettes 252 G/L').rows
 const next=parse('Plaquettes 252 G/L (170-440)').rows
 assert.equal(mergeReread(current,next).rows[0].ref,'(170-440)')
 current[0].manuallyEdited=true
 assert.equal(mergeReread(current,next).rows[0].ref,'')
})

import {acknowledgeAnalysis} from '../src/review.js'
test('Explicit acknowledgement clears only OCR warnings for the same result and unit',()=>{
 const r=parse('Hémoglobine 12,7 g/dL (11-16)').rows[0]
 const pages=[{text:r.original,issues:[{key:analysisKey(r),message:'Deux lectures différentes'}]}]
 r.sourceRefs=[0]
 assert.equal(analysisFlags(r,[r],pages).length,1)
 assert.equal(acknowledgeAnalysis(r,[r],pages),true)
 assert.deepEqual(analysisFlags(r,[r],pages),[])
 assert.ok(analysisFlags({...r,value:'12,8'},[r],pages).length)
 const next=mergeReread([r],parse('Hémoglobine 12,9 g/dL').rows).rows[0]
 assert.ok(analysisFlags(next,[next],pages).length)
 const duplicate={...r}
 assert.ok(analysisFlags(r,[r,duplicate],pages).includes('Doublon possible'))
 assert.equal(acknowledgeAnalysis(r,[r,duplicate],pages),false)
 assert.equal(acknowledgeAnalysis({...r,unit:'??'},[],pages),false)
})
