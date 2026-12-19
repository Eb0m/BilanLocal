import test from 'node:test'
import assert from 'node:assert/strict'
import {parse,match,reference,combinePageReadings} from '../src/core.js'
// Synthetic numbers, intentionally different from any document used in validation.
test('Accreditation suffix, accent and OCR punctuation variants, with historical values',()=>{
 const p=parse(`Date de prélèvement : 12-02-2025
Intervalle de référence Antériorités
Hématies [AC] 4,80 T/L (4,10–5,20) 4,63
Hémoglobine (AC! 12,7 g/dL (11,5–15,0) 10,8
Hématocrite (A! 40,7 % (34–45) 35,0
V.G.M. AI 85 fL (75–95) 80
T.C.M.H. AC 26,5 pg (25–33) 24
C.C.M.H. (AC) 31,2 g/dL (31–36) 30
I.D.R. AC] % 19,5
Leucocytes 6,00 G/L (4–11) 5,00
Polynucléaires neutrophiles (AC! 60,0 % Soit 3,60 G/L (1,70–7,10) 2,00
3 600 /mm3 (1 700–7 100)
Plaquettes (A 260 G/L (180–400) 320
260 000 /mm3 (180 000–400 000)
Volume plaquettaire moyen [AC] 10,1 fL (8–12) 9,9
01-01-2024`)
 assert.equal(p.date,'2025-02-12')
 assert.equal(p.rows.length,11)
 assert.equal(p.rows.find(r=>r.name==='Hématies').value,'4,80')
 assert.equal(p.rows.find(r=>r.name==='Hématies').ref,'(4,10–5,20)')
 assert.ok(p.skipped.some(x=>x.startsWith('I.D.R.')))
 assert.ok(!p.rows.some(r=>r.value==='19,5'||r.value==='320'))
 assert.ok(p.rows.every(r=>match(r.name,r.unit)?.code))
})
test('Percentages with missed decimal are never guessed or exported as typed',()=>{
 const p=parse('Leucocytes 6 G/L\nNeutrophiles 600 % Soit 3,60 G/L\nMonocytes 90 % Soit 0,54 G/L')
 assert.equal(p.rows.length,3)
 assert.ok(!p.rows.some(r=>r.unit==='%'))
 assert.equal(p.skipped.length,2)
 const correct=parse('Leucocytes 6 G/L\nNeutrophiles 60,0 % Soit 3,60 G/L\nMonocytes 9,0 % Soit 0,54 G/L')
 assert.equal(correct.rows.length,5)
})
test('PDF text fragments and common alternative units',()=>{
 const p=parse('Hémogl obine 144 g/L\nT C MH 30 pg\nIDR - CV 14,0 %\nPlaquettes : 240 Giga/L (Norme : 150-400) ;\nINR : 1,1 (Norme : / ) ;')
 assert.equal(p.rows.length,5)
 assert.equal(p.rows[3].unit,'G/L')
 assert.equal(p.rows[4].unit,'ratio')
 assert.ok(p.rows.every(r=>match(r.name,r.unit)?.code))
})
test('Explicit unit-last English table: keep current values and never import a reference alone',()=>{
 const p=parse('Test Name Result Reference Range/Comments\nGlucose 90 H 70-110 mg/dL\nTriglycerides <150 mg/dL\nHemoglobin A1c 5.4 <5.7 % of total Hgb\nTotal Cholesterol 160 120-200 mg/dL\nCholesterol/HDL Ratio 3.0 < OR = 5.0 (calc)')
 assert.equal(p.rows.length,4)
 assert.equal(p.rows[0].value,'90')
 assert.ok(!p.rows.some(r=>r.value==='<150'||r.value==='<5.7'))
})
test('An explicitly dated multi-draw grid and non-blood cytology are not imported as a single blood draw',()=>{
 assert.equal(parse('01/01/25 02/01/25 03/01/25 Unités V.R.\nGlycémie 0,9 g/L').conflict,true)
 const p=parse('MICROBIOLOGIE\nLiquide pleural\nCYTOLOGIE\nLeucocytes 3 /mm3')
 assert.equal(p.rows.length,0)
})
test('Accreditation punctuation and damaged commas in residual OCR text without a total',()=>{
 const p=parse(`Nature de l'échantillon : Sang
02-02-2025
Hématies !A©I 4,87 T/L (4,10-5,20) 4,60
Hémoglobine ‘Ac! 12,5 g/dL (11,5-15,0) 10,7
I.D.R. (AC % 173
Neutrophiles AC! 600 % — Soit 3,60 G/L (1,70-7,10) 2,10
Éosinophiles ‘Ac! 5,0 % Soit 0,30 G/L (0,02-0,60) 0,25
Basophiles A! 0,5 % Soit 0,03 G/L (0,00-0,10) 0,01
Lymphocytes !A©I 25,0 % Soit 1,50 G/L (1,20-3,60) 1,40
Monocytes !AC! 95 % mwsSoit 0,57 G/L (0,15-1,10) 0,36
Plaquettes !A©I 252 G/L (170-440) 310
252000 /mm3 (170 000-440 000)
Volume plaquettaire moyen (A) 10,0 fL (8,0-12,5) 10,2
Validé par Dr Exemple Page 1 sur 2`)
 assert.equal(p.date,'')
 assert.equal(p.rows.length,12)
 assert.ok(p.rows.every(r=>match(r.name,r.unit)?.code))
 assert.deepEqual(p.rows.filter(r=>r.unit==='%').map(r=>r.value),['5,0','0,5','25,0'])
 assert.ok(!p.rows.some(r=>['600','95','173','310'].includes(r.value)))
 assert.equal(p.skipped.length,3)
})
test('Repair can screen a percentage using an already imported current leucocyte total',()=>{
 const contextRows=parse('Leucocytes 6 G/L').rows
 const p=parse('Monocytes 90 % Soit 0,54 G/L',{contextRows})
 assert.equal(p.rows.length,1)
 assert.equal(p.rows[0].value,'0,54')
 assert.equal(p.skipped.length,1)
})
test('When it is unclear which disjoint percentages are wrong, withhold them rather than guess',()=>{
 const p=parse('Neutrophiles 80 % Soit 4 G/L\nLymphocytes 55 % Soit 2 G/L')
 assert.equal(p.rows.length,2)
 assert.ok(p.rows.every(r=>r.unit==='G/L'))
 assert.equal(p.skipped.length,2)
})

test('PDF avec texte incomplet : comparer la lecture du rendu et récupérer les concentrations',async()=>{
 const {reconcilePdfPage,healthRows}=await import('../src/core.js')
 const native='Plaquettes 252 G/L 310\nBasophiles 0,7 % 0,04'
 const visual='Plaquettes 252 G/L (170-440) 310\nBasophiles 0,7 % Soit 0,04 G/L (0-0,10)\nVolume plaquettaire moyen 10,1 fL (8-12)'
 const result=reconcilePdfPage(native,visual)
 const rows=healthRows({rows:parse(result.text).rows})
 assert.equal(rows.length,3)
 assert.equal(rows.find(r=>r.name==='Plaquettes').ref,'(170-440)')
 assert.equal(rows.find(r=>r.name==='Basophiles').unit,'G/L')
 assert.equal(rows.find(r=>r.name==='Volume plaquettaire moyen').ref,'(8-12)')
})
test('PDF avec couche OCR erronée : divergence explicite sans fabriquer de valeurs',async()=>{
 const {reconcilePdfPage}=await import('../src/core.js')
 const native='Plaquettes 310 G/L (170-440)'
 const visual='Plaquettes 252 G/L (170-440)'
 const result=reconcilePdfPage(native,visual,{largeImage:true})
 assert.equal(parse(result.text).rows[0].value,'252')
 assert.ok(result.issues.some(i=>i.message.includes('310 G/L')&&i.message.includes('252 G/L')))
 const digital=reconcilePdfPage(native,visual)
 assert.equal(parse(digital.text).rows[0].value,'310')
 assert.ok(digital.issues.some(i=>i.message.includes('310 G/L')&&i.message.includes('252 G/L')))
})
test('Double lecture PDF : aucune fusion entre prélèvements différents',async()=>{
 const {reconcilePdfPage}=await import('../src/core.js')
 const a='Date de prélèvement : 2025-01-03\nPlaquettes 252 G/L (170-440)'
 const b='Date de prélèvement : 2025-02-03\nHémoglobine 13,2 g/dL (11-16)'
 const r=reconcilePdfPage(a,b,{largeImage:true})
 assert.equal(parse(r.text).rows.length,1)
 assert.equal(parse(r.text).date,'2025-01-03')
 assert.ok(r.notes.some(n=>n.includes('date du prélèvement')))
})

test('Une ligne PDF mixte conserve les unités, références et annotations malgré les baselines décalées',async()=>{
 const {pdfTextLines}=await import('../src/pdf-layout.js')
 const fragment=(str,x,y,height)=>({str,transform:[height,0,0,height,x,y],height})
 const fragments=[
  fragment('Hématies',30,100,10),fragment('[AC]',76,102.95,6),
  fragment('4,80',315,100,10),fragment('T/L',340,100.95,9),
  fragment('(4,10',395,100.95,9),fragment('−',420,100.95,9),
  fragment('5,20)',425,100.95,9),fragment('4,63',540,100.95,9),
  fragment('Plaquettes',30,88,10),fragment('260 G/L',315,88,10),fragment('(180 − 400)',395,88.95,9)
 ]
 const p=parse(pdfTextLines(fragments.reverse()))
 assert.equal(p.rows.length,2)
 assert.equal(p.rows[0].name,'Hématies')
 assert.equal(p.rows[0].value,'4,80')
 assert.deepEqual(reference(p.rows[0]),{low:4.1,high:5.2,status:'Dans l’intervalle'})
 assert.equal(p.rows[1].value,'260')
})
test('Date de prélèvement PDF fragmentée par des tirets Unicode, sans utiliser les antériorités',()=>{
 const p=parse('Prélevé le 03 − 01 − 2025 09:00\n02 − 01 − 2024\nHémoglobine 13,2 g/dL (11-16)')
 assert.equal(p.date,'2025-01-03')
 assert.equal(p.rows.length,1)
})

test('Qualified biochemical labels and the explicit second creatinine unit',()=>{
 const p=parse(`Sodium plasmatique 139 mmol/L (135-145)
Potassium sérique 4,2 mmol/L (3,5-5)
ASAT (Transaminases TGO) 29 U/L (8-40)
ALAT (Transaminases TGP) 31 U/L (8-40)
Estimation du DFG selon la formule CKD-EPI 91 mL/min/1,73m2
Créatinine 83 jyumol/L (55-100)
(Méthode enzymatique) 9,4 mg/L (6-12)`)
 assert.deepEqual(p.rows.map(r=>match(r.name,r.unit)?.code),['2951-2','2823-3','1920-8','1742-6','62238-1','2160-0'])
 assert.equal(p.rows.at(-1).value,'9,4')
 assert.ok(p.rows.at(-1).reviewWarnings.length)
 assert.equal(parse('Créatinine 83 µmol/L (55-100)\n(Méthode enzymatique) 9,4 mg/L (6-12)').rows.length,1)
 assert.equal(parse('Créatinine 83 jyumol/L (55-100)\nBIOCHIMIE\n(Méthode enzymatique) 9,4 mg/L (6-12)').rows.length,0)
})
