import test from 'node:test'
import assert from 'node:assert/strict'
import {match,bundle,healthRows} from '../src/core.js'
import {catalog} from '../src/catalog.js'
import {matchVaccine,combineVaccineReadings,parseVaccinations} from '../src/vaccines.js'
import {vaccineFlags,attachSources} from '../src/review.js'

// All example values and vaccine dates below are synthetic.
test('New codes preserve the dimension and distinguish mass and molar results',()=>{
 const pairs=[
 ['Peptide C','ng/mL','1986-9'],['Peptide C','nmol/L','14633-2'],
 ['Cortisol','µg/dL','2143-6'],['Cortisol','nmol/L','14675-3'],
 ['Bilirubine conjuguée','µmol/L','14629-0'],
 ['Bilirubine libre','µmol/L','14630-8'],
 ['Lipoprotéine (a) molaire','nmol/L','43583-4'],
 ['Granulocytes immatures','G/L','53115-2'],
 ['Plaquettocrite','%','51637-7'],['Anti-TPO','UI/mL','8099-4'],
 ['DFG MDRD','mL/min/1,73m²','77147-7'],
 ['Troponine T ultrasensible','ng/L','67151-1'],
 ['Troponine I ultrasensible','ng/L','89579-7'],
 ['CA 125','U/mL','10334-1']
 ]
 for(const [name,unit,code] of pairs)assert.equal(match(name,unit)?.code,code,name)
 assert.equal(match('Cortisol','UI/mL'),undefined)
 assert.equal(match('Troponine','ng/L'),undefined)
 assert.equal(match('DFG','mL/min/1,73m²'),undefined)
 const state={person:{},date:'2024-01-15',rows:pairs.map(([name,unit])=>({name,unit,value:'12.3',ref:'<20'}))}
 assert.equal(healthRows(state).length,pairs.length)
 const resources=bundle(state,{health:true}).entry.slice(1).map(e=>e.resource)
 assert.deepEqual(resources.map(r=>r.code.coding[0].code),pairs.map(p=>p[2]))
 assert.ok(resources.every(r=>r.referenceRange[0].high.value===20&&!r.referenceRange[0].low))
})
test('LOINC identifiers in the catalogue obey the check-digit algorithm',()=>{
 for(const item of catalog.filter(x=>x.code)){
  const [digits,check]=item.code.split('-')
  const sum=[...digits].reverse().reduce((n,c,i)=>{const a=Number(c)*(i%2===0?2:1);return n+Math.floor(a/10)+a%10},0)
  assert.equal((10-sum%10)%10,Number(check),item.name)
 }
})
test('RSV and Mpox products use distinct verified vaccine types',()=>{
 const known=[['Abrysvo','305'],['Arexvy','303'],['mRESVIA','326'],['Imvanex','206'],['Jynneos','206'],['Imvamune','206']]
 for(const [name,code] of known)assert.equal(matchVaccine(name).coding.code,code)
})
test('PDF/OCR: conflicting date or lot remains a single flagged vaccine',()=>{
 const native='Gardasil 9\nDate de vaccination : 14/01/2024\nLot ZX901'
 const optical='Gardasil 9\nDate de vaccination : 15/01/2024\nLot ZX902'
 const result=combineVaccineReadings(native,optical)
 assert.equal(result.text,native)
 const pages=[result],rows=attachSources(parseVaccinations(result.text).shots,pages)
 assert.equal(rows.length,1)
 assert.equal(rows[0].date,'2024-01-14')
 assert.ok(vaccineFlags(rows[0],rows,pages,'2025-01-01').some(s=>s.includes('différentes')))
})
test('PDF/OCR: a distinct printed product can be recovered but remains flagged',()=>{
 const native='Gardasil 9\nDate de vaccination : 14/01/2024'
 const optical=native+'\nPriorix\nDate de vaccination : 05/02/2024'
 const result=combineVaccineReadings(native,optical)
 const pages=[result],rows=attachSources(parseVaccinations(result.text).shots,pages)
 assert.deepEqual(rows.map(r=>r.name),['Gardasil 9','Priorix'])
 assert.deepEqual(vaccineFlags(rows[0],rows,pages,'2025-01-01'),[])
 assert.ok(vaccineFlags(rows[1],rows,pages,'2025-01-01').some(s=>s.includes('uniquement')))
})
test('PDF/OCR: expiry dates do not create an injection; unreadable date is not guessed',()=>{
 const native='Gardasil 9\nDate de vaccination : 14/01/2024'
 const optical=native+'\nPriorix\nEXP 14/01/2026'
 assert.equal(parseVaccinations(combineVaccineReadings(native,optical).text).shots.length,1)
 const missing='Gardasil 9\nEXP 14/01/2026'
 const found='Gardasil 9\nDate de vaccination : 14/01/2024'
 assert.equal(parseVaccinations(combineVaccineReadings(missing,found).text).shots[0].date,'')
})
