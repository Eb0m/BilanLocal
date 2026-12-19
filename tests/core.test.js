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
 assert.equal(reference(rows[1]).status,undefined)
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
 assert.equal(entries[3].resource.valueString,'Négatif')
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
 const full=bundle({...state,person:p})
 const health=bundle({...state,person:p},{health:true})
 assert.equal(full.entry.length,5)
 assert.equal(health.entry.length,4)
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
