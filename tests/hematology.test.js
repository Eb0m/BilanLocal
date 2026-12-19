import test from 'node:test'
import assert from 'node:assert/strict'
import {parse,match,reference,isReadableReference,combinePageReadings,metricKey,bundle,analysisGroups,healthRows,isDifferentialPercent,compactAnalysisRows} from '../src/core.js'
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
 assert.equal(bundle(state).entry.length,13)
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
 assert.ok(analysisFlags(rows[0],rows,pages).some(x=>x.startsWith('Deux lectures différentes')))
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

test('Pourcentage de formule seul : pas de concentration inventée, absent des exports',()=>{
 const rows=parse('Neutrophiles 53 %\nHbA1c 5,2 %\nHématocrite 42 %').rows
 assert.equal(rows.length,3)
 assert.equal(analysisGroups(rows).groups.length,2);assert.equal(analysisGroups(rows).missingAbsolute.length,1)
 const state={person:{},date:'2025-01-05',rows}
 assert.deepEqual(healthRows(state).map(r=>r.name),['HbA1c','Hématocrite'])
 const health=bundle(state,{health:true});assert.equal(health.entry.length,3)
 assert.equal(bundle(state).entry.length,3)
})

test('Soit absent ou déformé : la concentration explicite et sa référence sont prioritaires',()=>{
 for(const marker of ['Soit','S0it','—','', 'mwsSoit']){
  const p=parse('Basophiles 0,7 % '+marker+' 0,04 G/L (0,00-0,10) 0,03')
  const rows=healthRows({rows:p.rows})
  assert.equal(rows.length,1,marker);assert.equal(rows[0].value,'0,04');assert.equal(rows[0].ref,'(0,00-0,10)')
  assert.equal(analysisGroups(p.rows).missingAbsolute.length,0)
 }
})
test('Soit sur une autre ligne ou unité perdue : reprendre seulement la concentration imprimée',()=>{
 for(const line of ['Basophiles 0,7 % Soit','Basophiles 0,7 % 0,04']){
  const p=parse(line+'\n40 /mm3 (0-100)')
  assert.equal(healthRows({rows:p.rows}).length,1)
  assert.equal(healthRows({rows:p.rows})[0].value,'40')
  assert.equal(healthRows({rows:p.rows})[0].unit,'/mm³')
  assert.equal(p.rows[0].ref,'')
 }
 const p=parse('Basophiles 0,7 % 0,04')
 assert.equal(p.rows[0].ref,'')
 assert.equal(analysisGroups(p.rows).groups.length,0)
 assert.equal(analysisGroups(p.rows).missingAbsolute.length,1)
 assert.equal(healthRows({rows:p.rows}).length,0)
 assert.equal(parse('Basophiles 0,7 %\f40 /mm3 (0-100)').rows.length,1)
})
test('Plaquettes : référence alternative reprise seulement si les résultats sont explicitement équivalents',()=>{
 const p=parse('Plaquettes 252 G/L 310\n252 000 /mm3 (170 000-440 000)')
 assert.equal(p.rows.length,1);assert.equal(p.rows[0].value,'252')
 assert.deepEqual(reference(p.rows[0]),{low:170,high:440,status:'Dans l’intervalle'})
 const q=parse('Plaquettes 252 G/L 310\n257 000 /mm3 (170 000-440 000)')
 assert.equal(q.rows[0].ref,'')
})
test('VPM : intervalle explicite fragmenté, historique exclu',()=>{
 const p=parse('Volume plaquettaire moyen 10,1 fL\n(8,0 – 12,5) 9,7')
 assert.equal(p.rows.length,1);assert.equal(p.rows[0].ref,'(8,0 – 12,5)')
 assert.equal(parse('Volume plaquettaire moyen 10,1 fL 8,0–12,5 9,7').rows[0].ref,'8,0–12,5')
 assert.equal(parse('Volume plaquettaire moyen 10,1 fL 9,7').rows[0].ref,'')
})
test('Deuxième lecture complète une référence sans remplacer une valeur déjà lue',()=>{
 const native='Plaquettes 252 G/L 310\nVolume plaquettaire moyen 10,1 fL'
 const optical='Plaquettes 252 G/L (170-440) 310\nVolume plaquettaire moyen 10,1 fL (8-12) 9,7'
 const combined=combinePageReadings(native,optical)
 assert.deepEqual(parse(combined.text).rows.map(r=>r.ref),['(170-440)','(8-12)'])
 const mismatch=combinePageReadings(native,'Plaquettes 257 G/L (170-440)')
 assert.equal(parse(mismatch.text).rows[0].ref,'')
 assert.equal(parse(mismatch.text).rows[0].value,'252')
})
test('Les pourcentages leucocytaires ne sont ni exportés ni conservés comme résultats',()=>{
 const rows=parse('Basophiles 0,7 % Soit 0,04 G/L\nNeutrophiles 50 %\nHématocrite 40 %\nHbA1c 5,4 %').rows
 const compact=compactAnalysisRows(rows)
 assert.equal(compact.filter(isDifferentialPercent).length,1)
 assert.equal(compact.find(isDifferentialPercent).value,'')
 assert.equal(analysisGroups(compact).missingAbsolute[0].name,'Neutrophiles')
 const state={person:{},date:'2025-01-05',rows:compact}
 for(const health of [true,false]){
  const codes=bundle(state,{health}).entry.slice(1).map(e=>e.resource.code.coding?.[0]?.code)
  assert.ok(codes.includes('4544-3'));assert.ok(codes.includes('704-7'))
  assert.ok(!codes.includes('706-2')&&!codes.includes('770-8'))
 }
})

test('Correction OCR unique LDR → IDR dans un hémogramme : valeur et référence intactes',()=>{
 const p=parse('Hémogramme\nHémoglobine 12,7 g/dL (11-16)\nCCMH 32,2 g/dL (31-36)\nL.D.R. 12,3 % (11-15)')
 const r=p.rows.find(r=>r.name==='IDR')
 assert.ok(r)
 assert.equal(r.value,'12,3');assert.equal(r.unit,'%');assert.equal(r.ref,'(11-15)')
 assert.equal(match(r.name,r.unit).code,'788-0');assert.equal(r.suggestion,undefined)
 assert.deepEqual(r.autoCorrection,{field:'name',from:'L.D.R.',value:'IDR'})
 assert.equal(r.original,'L.D.R. 12,3 % (11-15)')
 assert.ok(healthRows({rows:p.rows}).includes(r))
 assert.ok(!analysisFlags(r,p.rows,[]).length)
})
test('Pas de correction automatique de LDR hors contexte ou en présence d’un IDR concurrent',()=>{
 for(const t of ['LDR 12,3 % (11-15)','Hémoglobine 12,7 g/dL\nCCMH 32 g/dL\nIDR 12 %\nLDR 13 %','Hémoglobine 12,7 g/dL\nCCMH 32 g/dL\nLDR 13 %\fIDR 12 %']){
  const p=parse(t),r=p.rows.find(r=>r.name==='LDR')
  assert.ok(r?.suggestion)
  assert.equal(match(r.name,r.unit),undefined)
 }
 const p=parse('Hémoglobine 12,7 g/dL\nCCMH 32 g/dL\nVGM 88 iL')
 assert.equal(p.rows.at(-1).unit,'iL')
 assert.equal(p.rows.at(-1).suggestion.value,'fL')
})
test('Les deux concentrations concordantes lues dans des unités distinctes écartent une alerte sur le seul pourcentage',()=>{
 const p=parse('Leucocytes 6 G/L (4-11)\nNeutrophiles 600 % Soit 3,60 G/L (1,70-7,10)\n3 600 /mm3 (1 700-7 100)\nMonocytes 90 % Soit 0,54 G/L (0,15-1,10)\n540 /mm3 (150-1 100)')
 for(const r of healthRows({rows:p.rows}))assert.deepEqual(analysisFlags(r,p.rows,[]),[],r.name)
 assert.equal(healthRows({rows:p.rows}).length,3)
})
test('Une concentration non corroborée ou réellement contradictoire reste à vérifier',()=>{
 for(const t of ['Neutrophiles 600 % Soit 3,60 G/L (1,70-7,10)','Neutrophiles 600 % Soit 3,60 G/L (1,70-7,10)\n3 900 /mm3 (1 700-7 100)','Neutrophiles 600 % Soit 3,60 G/L (1,70-7,10)\n3 600 /mm3 (2 000-7 100)']){
  const p=parse(t),r=healthRows({rows:p.rows})[0]
  assert.ok(analysisFlags(r,p.rows,[]).length,t)
  assert.equal(r.value,'3,60')
 }
})
