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

import {analysisAcknowledged,acknowledgeVaccine,canAcknowledgeVaccine,vaccineAcknowledged} from '../src/review.js'
test('La confirmation affichée exige une lecture signalée, vérifiée et inchangée',()=>{
 const r=parse('Hémoglobine 12,7 g/dL (11-16)').rows[0]
 assert.equal(analysisAcknowledged(r,[r],[]),false)
 assert.equal(acknowledgeAnalysis(r,[r],[]),false)
 r.reviewWarnings=['Lecture à comparer']
 assert.equal(analysisAcknowledged(r,[r],[]),false)
 assert.equal(acknowledgeAnalysis(r,[r],[]),true)
 assert.equal(analysisAcknowledged(r,[r],[]),true)
 assert.equal(analysisAcknowledged({...r,value:'13,1'},[r],[]),false)
 assert.equal(analysisAcknowledged(r,[r,{...r}],[]),false)
})
test('Vaccins : seules les incertitudes de lecture sont acquittables, pas les champs manquants',()=>{
 const r={name:'Repevax',date:'2025-02-14',lot:'AB1234',dose:'',provider:'',reviewWarnings:['Lecture à comparer']}
 const args=[[r],[],'2026-12-20','1993-01-01']
 assert.equal(canAcknowledgeVaccine(r,...args),true)
 assert.equal(vaccineAcknowledged(r,...args),false)
 assert.equal(acknowledgeVaccine(r,...args),true)
 assert.equal(vaccineAcknowledged(r,...args),true)
 assert.deepEqual(vaccineFlags(r,...args),[])
 const changed={...r,lot:'XY9876'}
 assert.equal(vaccineAcknowledged(changed,[changed],[],'2026-12-20'),false)
 for(const bad of [{...r,date:''},{...r,date:'2027-01-01'},{...r,date:'2025-02-30'},{...r,name:'Inconnu'}]){
  assert.equal(acknowledgeVaccine(bad,[bad],[],'2026-12-20'),false)
  assert.ok(vaccineFlags(bad,[bad],[],'2026-12-20').length)
 }
 assert.equal(acknowledgeVaccine(r,[r,{...r}],[],'2026-12-20'),false)
 const normal={...r,reviewWarnings:[]}
 assert.deepEqual(vaccineFlags(normal,[normal],[],'2026-12-20'),[])
 assert.equal(vaccineAcknowledged(normal,[normal],[],'2026-12-20'),false)
})

import {analysisReviewSections} from '../src/review.js'
test('Le tri par priorité conserve l’ordre des catégories et toutes les mesures',()=>{
 const rows=parse('Hémoglobine 13,2 g/dL (11-15)\nRecherche Antigène HBs NEGATIVE\nCRP 2 mg/L (<5)\nRecherche anticorps anti-HCV NEGATIF').rows
 assert.equal(rows.length,4)
 const flags=new Map(rows.map((r,i)=>[r,i===1?['Lecture à vérifier']:[]]))
 const normal=analysisReviewSections(rows,flags),priority=analysisReviewSections(rows,flags,true)
 assert.deepEqual(normal.map(([category])=>category),['Hémogramme','Sérologies et PCR','Inflammation'])
 assert.deepEqual(priority.map(([category])=>category),['À vérifier en priorité','Hémogramme','Sérologies et PCR','Inflammation'])
 assert.deepEqual(priority.map(([,items])=>items.map(g=>g.index)),[[1],[0],[3],[2]])
 assert.deepEqual(priority.flatMap(([,items])=>items.map(g=>g.index)).sort((a,b)=>a-b),[0,1,2,3])
})
