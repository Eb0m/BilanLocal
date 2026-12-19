import test from 'node:test'
import assert from 'node:assert/strict'
import {parse,match,reference,isReadableReference,combinePageReadings,metricKey,bundle,analysisGroups,healthRows,isDifferentialPercent} from '../src/core.js'
import {attachSources,analysisFlags} from '../src/review.js'
// Entirely fictitious layout matching a common French haemogram.
const sample=`Intervalle de référence Antériorités
HEMATOLOGIE
HEMOGRAMME
(Technique SYSMEX)
Modification des valeurs de référence des lymphocytes à compter du 01/01/25
Hématies 4.65 T/L (4.10–6.20)
Hémoglobine 13.2 g/dL (12.0—16.8)
Hématocrite 41.3 % (37.0-50.0)
V.G.M. 89 fL (80–98)
T.C-M.H. 29.0 pg (26.0‑34.0)
C.C.M.H. 33.0 g/dl (31.0—36.5)
I.D.R. 12.2 % (10.5–15.2)
Leucocytes 6.00 G/L (4.00—11.50)
FORMULE LEUCOCYTAIRE
(Technique SYSMEX)
Polynucléaires neutrophiles 50.0 % Soit 3.00 G/L (1.70–7.20)
3 000 /mm3 (1 700–7 200)
Polynucléaires éosinophiles 2.0 % Soit 0.12 G/L (0.03–0.65)
120 /mm3 (30–650)
Polynucléaires basophiles 0.5 % Soit 0.03 G/L (0.00–0.12)
30 /mm3 (0–120)
Lymphocytes 40.0 % Soit 2.40 G/L (1.20–3.80)`
test('hémogramme ponctué et formule double : 16 résultats distincts, sans doubles équivalences',()=>{
 const {rows,skipped,date}=parse(sample)
 assert.equal(rows.length,16);assert.equal(skipped.length,0);assert.equal(date,'')
 assert.equal(new Set(rows.map(metricKey)).size,16)
 assert.ok(rows.every(r=>match(r.name,r.unit)?.code))
 assert.equal(rows.find(r=>r.unit==='%'&&r.name==='Polynucléaires neutrophiles').ref,'')
 assert.equal(rows.find(r=>r.unit==='G/L'&&r.name==='Polynucléaires neutrophiles').ref,'(1.70–7.20)')
 const state={person:{},date:'2025-01-05',rows}
 assert.equal(bundle(state,{health:true}).entry.length,13)
 assert.equal(bundle(state).entry.length,17)
 assert.equal(analysisGroups(rows).groups.length,12)
 assert.equal(analysisGroups(rows).complementary.size,4)
 assert.ok(healthRows(state).some(r=>r.name==='Hématocrite'&&r.unit==='%'))
 assert.ok(healthRows(state).some(r=>r.name==='I.D.R.'&&r.unit==='%'))
 assert.ok(healthRows(state).every(r=>!isDifferentialPercent(r)))
})
test('libellé OCR incertain LDR : conserver la valeur sans attribuer un code',()=>{
 const [r]=parse('LD.R. 12.2 % (10.5-15.2)').rows
 assert.equal(r.name,'LD.R.');assert.equal(match(r.name,r.unit),undefined);assert.equal(r.suggestion.value,'IDR')
})
test('intervalles : tirets longs, regroupements de milliers, signe moins',()=>{
 for(const dash of ['-','–','—','‑','−'])assert.deepEqual(reference({value:'7',ref:'(4.0'+dash+'11.0)'}),{low:4,high:11,status:'Dans l’intervalle'})
 assert.equal(reference({value:'3000',ref:'(1 700—7 200)'}).high,7200)
 assert.equal(reference({value:'-3',ref:'(−5—−1)'}).low,-5)
 assert.equal(isReadableReference('(<5)'),true)
})
test('concentration non étiquetée différente ou page séparée : aucune association inventée',()=>{
 let p=parse('Neutrophiles 50 % Soit 3.00 G/L (1.7–7.2)\n3 100 /mm3 (1700–7200)')
 assert.equal(p.rows.length,2);assert.equal(p.skipped.length,1);assert.ok(p.rows[1].reviewWarnings.length)
 p=parse('Neutrophiles 50 % Soit 3.00 G/L\f3 000 /mm3')
 assert.equal(p.skipped.length,1)
})
test('divergence ciblée, % et concentration distincts, pas de fausse alerte de page',()=>{
 const native='Neutrophiles 50 % Soit 3.00 G/L (1.7–7.2)\nLeucocytes 6.00 G/L (4.00—11.50)'
 const optical='Neutrophiles 51 % Soit 3.0 G/L (1.7-7.2)\nLeucocytes 6 G/L (4.00-11.50)'
 const c=combinePageReadings(native,optical)
 const pages=[{text:c.text,confidence:70,notes:['Antériorités'],issues:c.issues}]
 const rows=attachSources(parse(c.text).rows,pages)
 assert.equal(rows.length,3);assert.equal(c.issues.length,1)
 assert.ok(analysisFlags(rows[0],rows,pages).includes('Valeur différente entre PDF et OCR'))
 assert.deepEqual(analysisFlags(rows[1],rows,pages),[])
 assert.deepEqual(analysisFlags(rows[2],rows,pages),[])
 const extra=combinePageReadings('Leucocytes 6 G/L', 'Neutrophiles 50 % Soit 3 G/L')
 assert.equal(parse(extra.text).rows.length,3)
})

test('lecture OCR du séparateur et unité VGM incertaine : deux propositions non codées automatiquement',()=>{
 const p=parse('V.G.M. 89 iL (80-98)\nLymphocytes 40.0 % — Soit 2.40 G/L (1.20-3.80)')
 assert.equal(p.rows.length,3);assert.equal(p.rows[0].unit,'iL');assert.equal(p.rows[0].suggestion.value,'fL');assert.equal(match(p.rows[0].name,p.rows[0].unit),undefined)
 assert.equal(p.rows[1].ref,'');assert.equal(p.rows[2].unit,'G/L')
})

test('Pourcentage de formule seul : pas de concentration inventée, conservé dans le JSON',()=>{
 const rows=parse('Neutrophiles 53 %\nHbA1c 5,2 %\nHématocrite 42 %').rows
 assert.equal(rows.length,3)
 assert.equal(analysisGroups(rows).groups.length,3)
 const state={person:{},date:'2025-01-05',rows}
 assert.deepEqual(healthRows(state).map(r=>r.name),['HbA1c','Hématocrite'])
 const health=bundle(state,{health:true});assert.equal(health.entry.length,3)
 assert.equal(bundle(state).entry.length,4)
})
