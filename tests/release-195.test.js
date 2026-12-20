import test from 'node:test'
import assert from 'node:assert/strict'
import {parse,match,bundle,combinePageReadings,reconcilePdfPage,readingCandidate,metricKey} from '../src/core.js'
import {attachSources,sourceFlags} from '../src/review.js'
const byCode=(rows,c)=>rows.find(r=>match(r.name,r.unit)?.code===c)
const panel=`Recherche antigène HBs Négatif
Index de l'antigène HBs 0.53 (<0.8)
(Électrochimiluminescence - Réactif A)
Index <0,8 : négatif ; Index >= 1 : positif
Recherche anticorps anti-HBc totaux NEGATIF
Rapport anticorps anti-HBc totaux 1.77 COI
Interprétation : Index <= 0,7 positif ; Index > 1,2 négatif
Recherche anticorps anti-HBs Négative
Titre des anticorps anti-HBs <3.0 UI/L (<12.0)
Titre <12 : Négatif ; Titre >=12 : Positif
Recherche des Ac anti HIV 1/2 + AgP24 POSITIF
Index anticorps anti-VIH 1/2 + AgP24 1.31 (<1.20)
Recherche IgM anti-VHA NEGATIF
Indice IgM anti-VHA 0,13 (0,0-0,8)`
test('Named indices, titers, printed categorical results and lab-specific rules remain distinct',()=>{
 const p=parse(panel)
 assert.equal(p.rows.length,5)
 const ag=byCode(p.rows,'5195-3'),hb=byCode(p.rows,'16933-4'),titer=byCode(p.rows,'16935-9'),hiv=byCode(p.rows,'56888-1')
 assert.equal(ag.labDetails.find(d=>d.kind==='index').value,'0.53')
 assert.equal(ag.labDetails.find(d=>d.kind==='method').text,'(Électrochimiluminescence - Réactif A)')
 assert.ok(ag.labDetails.some(d=>d.kind==='interpretation'&&d.text.includes('>= 1')))
 assert.equal(hb.labDetails.find(d=>d.kind==='index').value,'1.77')
 assert.equal(hb.labDetails.find(d=>d.kind==='index').unit,'COI')
 assert.ok(hb.labDetails.some(d=>d.kind==='interpretation'&&d.text.includes('> 1,2 négatif')))
 assert.equal(titer.labDetails.find(d=>d.kind==='qualitative').value,'Négative')
 assert.equal(hiv.labDetails.find(d=>d.kind==='index').value,'1.31')
 assert.equal(p.skipped.length,0)
 const state={...p,date:'2025-03-01',person:{}}
 const json=bundle(state).entry.slice(1).map(e=>e.resource)
 const health=bundle(state,{health:true}).entry.slice(1).map(e=>e.resource)
 assert.equal(json[0].component[0].valueQuantity.value,.53)
 assert.equal(json[0].component[0].code.coding,undefined)
 assert.equal(json[0].component[0].referenceRange[0].high.value,.8)
 assert.equal(json[0].valueCodeableConcept.text,'Négatif')
 assert.equal(json[2].valueQuantity.comparator,'<')
 assert.equal(health[2].interpretation[0].text,'Négative')
 assert.equal(health[0].component,undefined)
 assert.equal(health[0].valueCodeableConcept.text,'Négatif')
})
test('Unknown index and cross-page or duplicate labels are not assigned to a neighbouring test',()=>{
 const p=parse('Recherche antigène HBs Négatif\nIndex anticorps anti-HCV 0.3 (<0.8)\nIndex <0.8 : négatif\fIndex de l’antigène HBs 0.4 (<0.8)')
 assert.equal(p.rows.length,1);assert.equal(p.rows[0].labDetails,undefined)
 assert.equal(p.skipped.length,3)
 const duplicate=parse('Recherche antigène HBs Négatif\nRecherche antigène HBs Positif\nIndex de l’antigène HBs 0.3 (<0.8)')
 assert.equal(duplicate.rows.length,2)
 assert.ok(duplicate.rows.every(r=>!r.labDetails))
})
test('Merge preserves supplement and flags conflicting index without altering primary result',()=>{
 const a='Recherche antigène HBs Négatif'
 const b=a+'\nIndex de l’antigène HBs 0.53 (<0.8)\nIndex <0.8 : négatif'
 const m=combinePageReadings(a,b)
 assert.ok(parse(m.text).rows[0].labDetails.some(d=>d.kind==='index'))
 assert.ok(parse(m.text).rows[0].labDetails.some(d=>d.kind==='interpretation'))
 const c=combinePageReadings(b,b.replace('0.53','0.83'))
 assert.ok(c.issues.some(i=>i.message.includes('complémentaires différentes')))
 assert.equal(parse(c.text).rows[0].labDetails.find(d=>d.kind==='index').value,'0.53')
 const mixed=combinePageReadings('Recherche anticorps anti-HBs Négative','Recherche anticorps anti-HBs Positif\nTitre des anticorps anti-HBs 23 UI/L (>12)')
 assert.ok(mixed.issues.some(i=>i.message.includes('qualitatif différent')))
})
test('Recovery alert only disappears with independent agreement on selected value, unit and bound',()=>{
 const a='Sodium 139 mmol/L (136-145)',b='Triglycérides 2.2 g/L (<1.8)'
 const recovered=combinePageReadings(a,b)
 const repeat=combinePageReadings(recovered.text,'Triglycérides 2,20 g/L ( < 1,80 )')
 const row=byCode(attachSources(parse(recovered.text).rows,[{text:recovered.text}]),'2571-8')
 assert.equal(sourceFlags(row,[{issues:recovered.issues}]).length,1)
 assert.equal(sourceFlags(row,[{issues:recovered.issues,agreements:repeat.agreements}]).length,0)
 const sameOcr=combinePageReadings(recovered.text,b,{independent:false})
 assert.equal(sourceFlags(row,[{issues:recovered.issues,agreements:sameOcr.agreements}]).length,1)
 const wrongRef=combinePageReadings(recovered.text,b.replace('1.8','1.9'))
 assert.equal(sourceFlags(row,[{issues:recovered.issues,agreements:wrongRef.agreements}]).length,1)
})
test('Warnings specific to rejected decimal candidate never contaminate the retained result; true disagreement remains',()=>{
 const m=reconcilePdfPage('Potassium 4.2 mmol/L (3.3-5.0)','Potassium 42 mmol/L (3.3-5.0)')
 const row=attachSources(parse(m.text).rows,[{text:m.text}])[0]
 const rejected=parse('Potassium 42 mmol/L (3.3-5.0)').rows[0]
 const issues=[...m.issues,{key:metricKey(rejected),candidate:readingCandidate(rejected),kind:'candidate',message:'Valeur très éloignée de la référence imprimée'}]
 assert.equal(sourceFlags(row,[{issues}]).length,1)
 assert.match(sourceFlags(row,[{issues}])[0],/Deux lectures différentes/)
 assert.ok(sourceFlags({...rejected,sourceRefs:[0]},[{issues}]).some(m=>m.includes('très éloignée')))
})
