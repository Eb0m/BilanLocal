import test from 'node:test'
import assert from 'node:assert/strict'
import {inflateRawSync} from 'node:zlib'
import {parse,match,bundle,card,reference,isReadableReference,reconcilePdfPage,healthRows,hasHealthIdentity} from '../src/core.js'
import {analysisFlags,acknowledgeAnalysis,canAcknowledgeAnalysis,analysisKey} from '../src/review.js'
import {pdfTextLines} from '../src/pdf-layout.js'
// Synthetic data only. No personal health records in this fixture.
test('Reference bounds are preserved in the actual signed FHIR payload, including strict text',async()=>{
 const p=parse('Date de prélèvement : 2025-03-15\nTriglycérides 2.4 g/L (<1.6)\nCholestérol HDL 0.6 g/L (>0.4)\nCRP <2 mg/L (≤5)\nHémoglobine 13.8 g/dL (11.5–15.5)\nEstimation du DFG selon la formule CKD-EPI 93 mL/min/1,73m2')
 const b=bundle({...p,person:{given:'Exemple',family:'Fictif',birth:'1990-01-01'}},{health:true})
 const jws=(await card(b)).verifiableCredential[0]
 const obs=JSON.parse(inflateRawSync(Buffer.from(jws.split('.')[1],'base64url'))).vc.credentialSubject.fhirBundle.entry.slice(1).map(e=>e.resource)
 assert.equal(obs.length,5)
 const tg=obs[0].referenceRange[0]
 assert.equal(tg.high.value,1.6);assert.equal(tg.high.code,'g/L');assert.equal(tg.low,undefined);assert.equal(tg.text,'(<1.6)')
 assert.equal(obs[1].referenceRange[0].low.value,.4);assert.equal(obs[1].referenceRange[0].high,undefined)
 assert.equal(obs[2].valueQuantity.comparator,'<');assert.equal(obs[2].referenceRange[0].high.value,5)
 assert.equal(obs[3].referenceRange[0].low.value,11.5);assert.equal(obs[3].referenceRange[0].high.value,15.5)
 assert.equal(obs[4].referenceRange,undefined)
})
test('One-sided ranges distinguish strict equality and avoid claiming uncertain comparisons',()=>{
 for(const [value,ref,status] of [['1.6','<1.6','Au-dessus de la borne'],['1.6','≤1.6','Dans l’intervalle'],['4','>4','Sous la borne'],['4','≥4','Dans l’intervalle'],['<2','<10','Dans l’intervalle'],['<9','<5',''],['>5','≤5','Au-dessus de la borne']]){
  assert.equal(reference({value,ref}).status,status)
  assert.ok(isReadableReference(ref))
 }
 assert.ok(!isReadableReference('9'))
 assert.equal(parse('Triglycérides 2.4 g/L <1.6 1.8').rows[0].ref,'<1.6')
 const merged=reconcilePdfPage('Triglycérides 2.4 g/L (<1.6)','Triglycérides 2.4 g/L (<1.8)')
 assert.ok(merged.issues.some(i=>i.message.includes('référence différent')))
})
test('Serology qualitative and titers: code exactly the printed test; no indexes or interpretation thresholds masquerading as measurements',()=>{
 const p=parse(`Recherche Antigène HBs NEGATIVE
Index de l'antigène HBs 0.44 (<0.90)
Index <0,90 : négatif ; Index entre 0,90 et 1,00 : équivoque ; Index >= 1,00 : positif
Recherche anticorps anti-HBc totaux NEGATIF
Index anticorps anti-HBc totaux 1.92
Recherche anticorps anti-HBs Négative
Titre des anticorps anti-HBs <3.0 UI/L (<10.0)
Recherche anticorps anti-HCV NEGATIF
Index anticorps anti-HCV 0.12 (<0.90)
Recherche IgM anti-VHA ** NEGATIF
Index IgM anti-VHA  0.19 (<1.00)
Recherche des Ac anti HIV 1/2 + AgP24 POSITIF
Index anticorps anti-VIH 1/2 + AgP24 1.21 (<1.00)`)
 const codes=healthRows(p).map(r=>match(r.name,r.unit).code)
 assert.deepEqual(codes,['5195-3','16933-4','16935-9','16128-1','13950-1','56888-1'])
 assert.equal(p.rows.find(r=>r.unit==='UI/L').value,'<3.0')
 assert.ok(p.rows.find(r=>match(r.name,r.unit)?.code==='5195-3').labDetails.some(d=>d.kind==='index'&&d.value==='0.44'))
 assert.ok(!p.rows.some(r=>r.name.startsWith('Index')))
 assert.equal(match('Sérologie VIH 1 et 2','—').code,'') // no inference of p24
 assert.equal(match('Anticorps anti-VHA','—').code,'') // no inference of IgM
 assert.equal(match('Anticorps anti-HBc IgM','—'),undefined)
 const fallback=parse('Recherche anticorps anti-HBs Négative')
 assert.equal(match(fallback.rows[0].name,'—').code,'22322-2')
})
test('PDF: attached IDR, split decimal and OCR recovery; empty current column never reads historical result',()=>{
 const native='Hémoglobine 14 g/dL (12-16)\nHématocrite 42 % (35-48)\nI.D.R.13.4% (11-16)'
 assert.equal(parse(native).rows.find(r=>match(r.name,r.unit)?.code==='788-0').value,'13.4')
 assert.equal(parse('I. D. R. 13 . 4 % (11-16)').rows[0].value,'13.4')
 assert.equal(parse('I.D.R. [AC] % 19,5').rows.length,0)
 const a='Hémoglobine 14 g/dL (12-16)\nHématocrite 42 % (35-48)'
 const b='Hémoglobine 14 g/dL (12-16)\nI.D.R. 13.4 % (11-16)'
 const combined=reconcilePdfPage(a,b)
 assert.ok(parse(combined.text).rows.some(r=>match(r.name,r.unit)?.code==='788-0'))
 assert.ok(combined.issues.some(i=>i.key.startsWith('788-0')))
 const fragments=[['I.',20],['D.',28],['R.',36],['13',200],['.',212],['4',216],['%',250],['(11–16)',300]].map(([str,x])=>({str,transform:[10,0,0,10,x,100],height:10}))
 assert.equal(parse(pdfTextLines(fragments)).rows[0].value,'13.4')
})
test('Reverse duplicated OCR warnings appear once; explicit verify never hides unresolved structural error',()=>{
 const r=parse('Potassium 4.1 mmol/L (3-5)').rows[0];r.sourceRefs=[0]
 const key=analysisKey(r),pages=[{issues:[{key,message:'Deux lectures différentes : 4.1 mmol/L / 41 mmol/L. Vérifiez l’original.'},{key,message:'Deux lectures différentes : 41 mmol/L / 4.1 mmol/L. Vérifiez l’original.'}]}]
 assert.equal(analysisFlags(r,[r],pages).length,1)
 assert.equal(canAcknowledgeAnalysis(r,[r],pages),true)
 assert.equal(acknowledgeAnalysis(r,[r],pages),true)
 assert.equal(canAcknowledgeAnalysis(r,[r],pages),false)
 assert.ok(analysisFlags({...r,value:'4.2'},[r],pages).length)
 assert.equal(canAcknowledgeAnalysis(r,[r,{...r}],pages),false)
 assert.equal(hasHealthIdentity({given:'A',family:'B',birth:'2025-02-31'}),false)
})
