import test from 'node:test'
import assert from 'node:assert/strict'
import {inflateRawSync} from 'node:zlib'
import {catalog} from '../src/catalog.js'
import {parse,match,bundle,reference,card,isValid} from '../src/core.js'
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
 const b=bundle(state),signed=await card(b)
 const [header,data,sig]=signed.verifiableCredential[0].split('.').map(x=>Buffer.from(x,'base64url'))
 assert.equal(JSON.parse(header).alg,'ES256')
 assert.equal(sig.length,64)
 const body=JSON.parse(inflateRawSync(data)),entries=body.vc.credentialSubject.fhirBundle.entry
 assert.equal(body.iss,'https://bilanlocal.invalid')
 assert.equal(entries.length,5)
 assert.equal(entries[1].resource.valueQuantity.value,.92)
 assert.equal(entries[2].resource.valueQuantity.comparator,'<')
 assert.equal(entries[3].resource.valueString,'Négatif')
 assert.equal(entries[4].resource.code.coding[0].code,'718-7')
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
