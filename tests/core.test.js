import test from 'node:test'
import assert from 'node:assert/strict'
import {inflateRawSync} from 'node:zlib'
import {catalog} from '../src/catalog.js'
import {parse,match,bundle,reference,card,isValid,healthLink,offlineIssuer,hasHealthIdentity,needsOpticalRead,combinePageReadings} from '../src/core.js'
const sample=`Date de prélèvement : 02/02/2025
| Analyse | Résultat | Unité | Référence |
| --- | --- | --- | --- |
| Glycémie à jeun | 0,92 | g/L | 0,70 - 1,10 |
| CRP | <1 | mg/L | <5 |
| Antigène HBs | Négatif | — | |
Hémoglobine 14,1 g/dL 12 à 16
Donnée illisible`
const {rows,date,skipped}=parse(sample),state={rows,date,person:{}}
test('Transcription française et date',()=>{
 assert.equal(date,'2025-02-02')
 assert.equal(rows.length,4)
 assert.deepEqual(skipped,['Donnée illisible'])
 assert.equal(reference(rows[0]).status,'Dans l’intervalle')
 assert.equal(reference(rows[1]).status,'Dans l’intervalle')
 assert.equal(reference(rows[3]).high,16)
 assert.equal(isValid('1,2.4'),false)
 assert.equal(isValid('Non détecté'),true)
})
test('Correspondances limitées aux unités prévues',()=>{
 assert.equal(match('Glycémie à jeun','mmol/L').code,'14771-0')
 assert.equal(match('Glycémie à jeun','g/L').code,'1558-6')
 assert.equal(match('Glycémie à jeun','ng/L'),undefined)
 assert.equal(match('Lymphocytes','%').code,'736-9')
 for(const c of catalog)for(const unit of c.units)assert.equal(match(c.name,unit),c)
})
test('Ressources FHIR et carte personnelle',async()=>{
 const b=bundle({...state,person:{family:'Test',given:'Alice',birth:'1990-01-01'}}),signed=await card(b)
 const [header,data,sig]=signed.verifiableCredential[0].split('.').map(x=>Buffer.from(x,'base64url'))
 assert.equal(JSON.parse(header).alg,'ES256')
 assert.equal(sig.length,64)
 const body=JSON.parse(inflateRawSync(data)),entries=body.vc.credentialSubject.fhirBundle.entry
 assert.equal(body.iss,offlineIssuer)
 assert.equal(body.nbf,Date.parse(date+'T00:00:00Z')/1000)
 assert.deepEqual(entries[0].resource.name,[{family:'Test',given:['Alice']}])
 assert.equal(entries.length,5)
 assert.equal(entries[1].resource.valueQuantity.value,.92)
 assert.equal(entries[2].resource.valueQuantity.comparator,'<')
 assert.equal(entries[3].resource.valueCodeableConcept.text,'Négatif')
 assert.equal(entries[4].resource.code.coding[0].code,'718-7')
 const jws=signed.verifiableCredential[0]
 const url=new URL(healthLink(jws))
 assert.equal(url.origin,'https://redirect.health.apple.com')
 assert.equal(url.pathname,'/SMARTHealthCard/')
 assert.equal(url.search,'')
 assert.equal(url.hash.slice(1).match(/.{2}/g).map(d=>String.fromCharCode(Number(d)+45)).join(''),jws)
})
test('Déclaration de vaccination séparée',()=>{
 const b=bundle({...state,vax:{kind:'Autre',name:'Exemple',lot:'A1'}})
 assert.equal(b.entry.length,2)
 assert.equal(b.entry[1].resource.resourceType,'Immunization')
 assert.equal(b.entry[1].resource.primarySource,false)
})
test('Deux dates distinctes imposent une séparation des bilans',()=>{
 assert.equal(parse('Date de prélèvement : 2025-01-21\nDate de prélèvement : 2025-01-22').conflict,true)
})

test('La carte Santé conserve les seules lignes codées et distingue le JSON complet',()=>{
 const p={given:'Alice',family:'Test',birth:'1990-01-01'}
 assert.ok(hasHealthIdentity(p))
 assert.equal(hasHealthIdentity({name:'Alice Test'}),false)
 const uncoded={name:'Analyse sans code',value:'5',unit:'g/L',ref:''}
 const full=bundle({...state,rows:[...rows,uncoded],person:p})
 const health=bundle({...state,rows:[...rows,uncoded],person:p},{health:true})
 assert.equal(full.entry.length,6)
 assert.equal(health.entry.length,5)
 assert.ok(health.entry.slice(1).every(e=>e.resource.code.coding?.length&&!e.resource.note))
})

test('Lecture automatique : PDF natif, page scannée ou lecture incomplète',()=>{
 const normal='Date de prélèvement : 2025-02-02\nGlycémie à jeun 0,92 g/L 0,70 - 1,10'
 assert.equal(needsOpticalRead(normal),false)
 assert.equal(needsOpticalRead(normal+'\nFerritine 125 ng/ML'),true)
 assert.equal(needsOpticalRead(normal,true),true)
 assert.equal(needsOpticalRead('Date de prélèvement : 2025-02-02'),true)
})
test('OCR complémentaire : garde la valeur du PDF et repère les divergences',()=>{
 const native='Date de prélèvement : 2025-02-02\nGlycémie à jeun 0,92 g/L'
 const ocr='Glycémie à jeun 9,2 g/L\nCRP 2 mg/L'
 const result=combinePageReadings(native,ocr)
 const found=parse(result.text)
 assert.equal(found.rows.length,2)
 assert.equal(found.rows[0].value,'0,92')
 assert.equal(found.rows[1].name,'CRP')
 assert.ok(result.notes.some(s=>s.includes('Lecture différente')))
 assert.equal(found.date,'2025-02-02')
 const scan=combinePageReadings('Date de prélèvement : 2025-02-02','CRP 2 mg/L')
 assert.equal(parse(scan.text).date,'2025-02-02')
 assert.equal(parse(scan.text).rows.length,1)
 const conflict=combinePageReadings(native,'Date de prélèvement : 2025-02-03\nCRP 2 mg/L')
 assert.equal(parse(conflict.text).rows.length,1)
 assert.ok(conflict.notes.some(s=>s.includes('date')))
})

import {parseVaccinations,matchVaccine,vaccineDate,combineVaccineReadings} from '../src/vaccines.js'
test('Vaccins : étiquette sans preuve de date de vaccination',()=>{
 const {shots}=parseVaccinations('GARDASIL 9\nLOT AB1234\nEXP 12/11/2027')
 assert.equal(shots[0].name,'Gardasil 9')
 assert.equal(shots[0].lot,'AB1234')
 assert.equal(shots[0].date,'')
 assert.equal(parseVaccinations('Repevax;12/11/2027;EXP').shots[0].date,'')
 assert.equal(parseVaccinations('Vaccin | Date de péremption | Lot\nRepevax | 2027-01-01 | AB123').shots[0].date,'')
})
test('Vaccins : dates explicites, ambiguïtés et pages séparées',()=>{
 const {shots}=parseVaccinations('Repevax\nDate de vaccination : 10/02/2025\nLot AB1234\nEXP 10/03/2027\fVaxigrip\nInjecté le 15/10/2025')
 assert.deepEqual(shots.map(s=>s.date),['2025-02-10','2025-10-15'])
 assert.equal(parseVaccinations('Repevax\nDate de vaccination : 10/02/2025\nInjecté le 11/02/2025').shots[0].date,'')
 assert.equal(parseVaccinations('Date de vaccination : 10/02/2025\fRepevax').shots[0].date,'')
 assert.equal(vaccineDate('31/02/2025'),'')
 assert.equal(vaccineDate('29/02/2024'),'2024-02-29')
 assert.equal(parseVaccinations('Date de vaccination Nom du vaccin Lot\n10/02/2025 Repevax AB1234').shots[0].date,'2025-02-10')
})
test('Vaccins : tableau, plusieurs injections et export FHIR',async()=>{
 const data=parseVaccinations('| Vaccin | Date de vaccination | Lot | Dose/rappel | Professionnel |\n|---|---|---|---|---|\n| Repevax | 2025-02-10 | AB1234 | Rappel | Cabinet A |\n| Repevax | 2025-10-15 | EF5678 | 2e dose | |\n| Autre produit | 2024-01-15 | | | |')
 assert.equal(data.shots.length,3)
 const b=bundle({...state,vax:{shots:data.shots}})
 const [,first,second,unknown]=b.entry.map(e=>e.resource)
 assert.equal(first.occurrenceDateTime,'2025-02-10')
 assert.equal(second.occurrenceDateTime,'2025-10-15')
 assert.equal(first.vaccineCode.coding[0].system,'http://www.whocc.no/atc')
 assert.equal(first.vaccineCode.coding[0].code,'J07CA02')
 assert.equal(first.lotNumber,'AB1234')
 assert.equal(first.performer[0].actor.display,'Cabinet A')
 assert.equal(first.protocolApplied[0].doseNumberString,'Rappel')
 assert.equal(unknown.vaccineCode.coding,undefined)
 assert.equal(matchVaccine('gardasil 9').coding.code,'165')
 assert.equal(matchVaccine('gardasil'),undefined)
 const signed=await card(b);assert.equal(signed.verifiableCredential[0].split('.').length,3)
})
test('Vaccins : ne pas écraser une lecture PDF par une lecture OCR contradictoire',()=>{
 const native='Repevax\nDate de vaccination : 10/02/2025',ocr='Repevax\nDate de vaccination : 11/02/2025'
 const result=combineVaccineReadings(native,ocr)
 assert.equal(result.text,native);assert.ok(result.notes.length)
 assert.equal(combineVaccineReadings('',ocr).text,ocr)
})
