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
