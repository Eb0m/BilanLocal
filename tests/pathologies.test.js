import {test} from 'node:test'
import assert from 'node:assert/strict'
import {inflateSync} from 'fflate'
import {freshEpisode,newSymptom,episodeBundle,episodeErrors,inclusiveDays,pathologies} from '../src/pathologies.js'
import {card} from '../src/core.js'
const today='2025-03-01'
const make=()=>({...freshEpisode(),person:{given:'Exemple',family:'Fictif',birth:'1990-01-01',gender:''}})
const dated=id=>({...newSymptom(id),start:'2025-02-10',end:'2025-02-11'})
test('La sélection de la pathologie ne crée aucun symptôme ni diagnostic confirmé',()=>{
 const e={...make(),diagnosis:'gastro',source:'reported',start:'2025-02-10',end:'2025-02-13'}
 assert.ok(pathologies.find(p=>p.id==='gastro').suggest.length)
 assert.deepEqual(e.symptoms,[])
 const b=episodeBundle(e,{today})
 assert.equal(b.entry.length,2)
 const c=b.entry[1].resource
 assert.equal(c.resourceType,'Condition')
 assert.equal(c.code.coding[0].code,'25374005')
 assert.equal(c.verificationStatus.coding[0].code,'unconfirmed')
 assert.equal(c.asserter.reference,'resource:0')
 assert.equal(c.abatementDateTime,'2025-02-13')
})
test('Les symptômes déclarés conservent leurs propres dates, sans référence biologique',()=>{
 const e={...make(),symptoms:[{...dated('fever'),severity:'moderate'},{...dated('diarrhea'),start:'2025-02-12',end:''}]}
 const b=episodeBundle(e,{today})
 assert.equal(b.entry.length,3)
 const f=b.entry[1].resource,d=b.entry[2].resource
 assert.equal(f.code.coding[0].code,'386661006')
 assert.deepEqual(f.effectivePeriod,{start:'2025-02-10',end:'2025-02-11'})
 assert.equal(f.component[0].valueCodeableConcept.text,'Modérée')
 assert.deepEqual(d.effectivePeriod,{start:'2025-02-12'})
 assert.equal(f.valueBoolean,true)
 assert.equal(f.category[0].coding[0].code,'survey')
 assert.ok(!f.referenceRange&&!d.component)
 assert.equal(inclusiveDays('2025-02-10','2025-02-10'),1)
 assert.equal(inclusiveDays('2025-02-10','2025-02-12'),3)
})
test('Date incohérente, identité manquante, champ vide, doublon : refus sans inventer',()=>{
 assert.ok(episodeErrors(freshEpisode(),today).length>=4)
 for(const s of [{...dated('fever'),end:'2025-02-09'},{...dated('fever'),start:'2025-03-03'},{...dated('fever'),start:'2025-02-30'},dated('other')]){
  assert.throws(()=>episodeBundle({...make(),symptoms:[s]},{today}))
 }
 assert.throws(()=>episodeBundle({...make(),symptoms:[dated('fever'),dated('fever')]},{today}))
 assert.throws(()=>episodeBundle({...make(),diagnosis:'other',start:'2025-02-10'},{today}))
})
test('Libellé personnalisé : le texte est conservé sans créer de code',()=>{
 const e={...make(),diagnosis:'other',custom:'Exemple de libellé fictif',start:'2025-02-10',symptoms:[{...dated('other'),name:'Symptôme fictif'}]}
 const b=episodeBundle(e,{today})
 assert.deepEqual(b.entry[1].resource.code,{text:e.custom})
 assert.deepEqual(b.entry[2].resource.code,{text:'Symptôme fictif'})
})
test('Carte générique : aucune prétention de laboratoire ou de vaccination',async()=>{
 for(const e of [{...make(),diagnosis:'covid',start:'2025-02-10',symptoms:[dated('fever')]},{...make(),symptoms:[dated('fever')]}]){
  const data=await card(episodeBundle(e,{today}))
  const claims=JSON.parse(new TextDecoder().decode(inflateSync(Buffer.from(data.verifiableCredential[0].split('.')[1],'base64url'))))
  assert.deepEqual(claims.vc.type,['https://smarthealth.cards#health-card'])
  assert.ok(Number.isInteger(claims.nbf))
  assert.equal(claims.vc.credentialSubject.fhirBundle.entry[1].resource.resourceType,e.diagnosis?'Condition':'Observation')
 }
})
