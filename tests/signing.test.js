import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash,generateKeyPairSync,sign,verify} from 'node:crypto'
import {deflateSync} from 'fflate'
import {bundle,card,issuerCard,offlineIssuer} from '../src/core.js'

const issuer='https://sign.example.test'
const date='2025-02-02'
const fixture={
 date,person:{given:'Exemple',family:'Fictif',birth:'1990-01-01'},
 rows:[{name:'Hémoglobine',value:'14,6',unit:'g/dL',ref:'12,2-16,4'}]
}
const fhir=bundle(fixture,{health:true})
const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
const {crv,kty,x,y}=publicKey.export({format:'jwk'})
const kid=createHash('sha256').update(JSON.stringify({crv,kty,x,y})).digest('base64url')
const key={crv,kty,x,y,kid,alg:'ES256',use:'sig'}
const body={iss:issuer,nbf:Date.parse(date+'T00:00:00Z')/1000,vc:{type:['https://smarthealth.cards#health-card','https://smarthealth.cards#laboratory'],credentialSubject:{fhirVersion:'4.0.1',fhirBundle:fhir}}}
const unsigned=Buffer.from(JSON.stringify({alg:'ES256',zip:'DEF',kid})).toString('base64url')+'.'+Buffer.from(deflateSync(new TextEncoder().encode(JSON.stringify(body)))).toString('base64url')
const signature=sign('sha256',Buffer.from(unsigned),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url')
function fakeFetch({publicJwk=key,signed=signature,responseKid=kid,fail=false}={}){
 const calls=[]
 const fetcher=async (url,options)=>{
  calls.push({url,options})
  if(url.endsWith('/.well-known/jwks.json'))return {ok:true,json:async()=>({keys:[publicJwk]})}
  assert.equal(url,issuer+'/sign')
  assert.equal(options.method,'POST')
  assert.deepEqual(JSON.parse(options.body),{digest:createHash('sha256').update(unsigned).digest('base64url'),kid})
  return {ok:!fail,json:async()=>({kid:responseKid,signature:signed})}
 }
 return {fetcher,calls}
}
test('Signature locale : aucune requête réseau et émetteur distinct',async()=>{
 const original=globalThis.fetch
 globalThis.fetch=()=>{throw Error('La signature locale ne doit rien transmettre')}
 try{
  const c=await card(fhir)
  const payload=c.verifiableCredential[0].split('.')[1]
  const {inflateSync}=await import('fflate')
  assert.equal(JSON.parse(new TextDecoder().decode(inflateSync(Buffer.from(payload,'base64url')))).iss,offlineIssuer)
 }finally{globalThis.fetch=original}
})
test('Signature vérifiable : seule une empreinte et le kid sont transmis',async()=>{
 const {fetcher,calls}=fakeFetch()
 const c=await issuerCard(fhir,issuer,{fetcher})
 assert.equal(c.verifiableCredential[0],unsigned+'.'+signature)
 assert.equal(calls.length,2)
 for(const {options} of calls){
  assert.equal(options.credentials,'omit')
  assert.equal(options.referrerPolicy,'no-referrer')
  assert.equal(options.redirect,'error')
 }
 assert.ok(verify('sha256',Buffer.from(unsigned),{key:publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(signature,'base64url')))
})
test('Signature altérée, clé privée exposée, mauvais kid et panne : aucun export',async()=>{
 const bad=Buffer.from(signature,'base64url');bad[0]^=1
 for(const options of [{signed:bad.toString('base64url')},{publicJwk:{...key,d:'private'}},{responseKid:'different'},{fail:true}]){
  await assert.rejects(issuerCard(fhir,issuer,fakeFetch(options)))
 }
})
test('Aucune requête vers un émetteur HTTP ou l’émetteur hors ligne',async()=>{
 let called=false
 const fetcher=async()=>{called=true;throw Error('requête inattendue')}
 for(const host of ['http://example.test',offlineIssuer,'https://user:pass@example.test','https://example.test?data=x']){
  await assert.rejects(issuerCard(fhir,host,{fetcher}))
 }
 assert.equal(called,false)
})
