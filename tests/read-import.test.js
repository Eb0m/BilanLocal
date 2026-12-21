import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {gzipSync} from 'node:zlib'
import {parse} from '../src/core.js'
import {parseVaccinations} from '../src/vaccines.js'

// Exercise the real readFiles image pipeline with synthetic OCR results and
// browser canvas/worker doubles; no real records, network, or OCR dependency.
const assets={ocr:gzipSync('').toString('base64'),fra:''}
const bundled=await build({entryPoints:['src/read.js'],bundle:true,write:false,format:'esm',platform:'node',plugins:[{name:'mock-ocr',setup(b){
 b.onResolve({filter:/^tesseract\.js$/},()=>({path:'test-ocr',namespace:'mock'}))
 b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:'export const createWorker=async()=>globalThis.__bilanTestWorker'}))
 b.onLoad({filter:/src\/read\.js$/},async a=>({contents:(await import('node:fs/promises').then(fs=>fs.readFile(a.path,'utf8'))).replace('/*BINARY*/{}',()=>JSON.stringify(assets))}))
}}]})
const {readFiles}=await import('data:text/javascript;base64,'+Buffer.from(bundled.outputFiles[0].text).toString('base64'))
const complete=`HEMOGRAMME
Hematies 4.82 T/L (4.20-5.80)
Hemoglobine 14.1 g/dL (12.0-16.5)
Hematocrite 43.1 % (36-50)
VGM 91 fL (80-98)
TCMH 28.7 pg (26-34)
CCMH 32.7 g/dL (31-36)
IDR 12.7 % (11-16)
Leucocytes 6.42 G/L (4-11)
Plaquettes 264 G/L (150-400)
Volume plaquettaire moyen 10.1 fL (8-12)`
async function importImage(readings,{trimmed=false,vaccine=false}={}){
 let count=0
 const previous={document:globalThis.document,Image:globalThis.Image,worker:globalThis.__bilanTestWorker}
 globalThis.Image=class{width=100; height=200; async decode(){}}
 globalThis.document={createElement(tag){
   assert.equal(tag,'canvas')
   return {width:0,height:0,getContext(){return {
     fillRect(){},drawImage(){},getImageData(x,y,w,h){
       const data=new Uint8ClampedArray(w*h*4)
       for(let row=0;row<h;row++)for(let col=0;col<w;col++){
         const i=(row*w+col)*4,v=trimmed&&(row<h*.2||row>=h*.8)?0:255
         data[i]=data[i+1]=data[i+2]=v;data[i+3]=255
       }
       return {data,width:w,height:h}
     }
   }}}
 }}
 globalThis.__bilanTestWorker={async setParameters(){},async recognize(){const text=readings[count++];assert.notEqual(text,undefined,'Unexpected OCR pass');return {data:{text,confidence:99}}},async terminate(){}}
 try{
   const progress=new Proxy({},{get:()=>()=>{}})
   const result=await readFiles([new File(['fictif'],'document.png',{type:'image/png'})],progress,false,vaccine)
   return {result,count}
 }finally{globalThis.document=previous.document;globalThis.Image=previous.Image;globalThis.__bilanTestWorker=previous.worker}
}
test('Complete haemogram reaches the review even when no second segmentation is necessary',async()=>{
 const {result,count}=await importImage([complete])
 assert.equal(count,1)
 assert.equal(parse(result.text).rows.length,10)
})
test('Black-bordered lab screenshot reaches review without a spurious file error',async()=>{
 const {result,count}=await importImage([complete],{trimmed:true})
 assert.equal(count,1)
 assert.equal(parse(result.text).rows.length,10)
})
test('Black-bordered complete vaccine screenshot uses vaccination-specific completeness',async()=>{
 const shot='Gardasil 9\nDate de vaccination : 14/01/2024'
 const {result,count}=await importImage([shot],{trimmed:true,vaccine:true})
 assert.equal(count,1)
 assert.equal(parseVaccinations(result.text).shots[0].date,'2024-01-14')
})
test('Black-bordered incomplete vaccine image uses vaccine reconciliation rather than lab parsing',async()=>{
 const first='Gardasil 9\nEXP 14/01/2026'
 const second='Gardasil 9\nDate de vaccination : 14/01/2024\nPriorix\nDate de vaccination : 05/02/2024'
 const {result,count}=await importImage([first,second],{trimmed:true,vaccine:true})
 assert.equal(count,2)
 const shots=parseVaccinations(result.text).shots
 assert.deepEqual(shots.map(s=>[s.name,s.date]),[['Gardasil 9',''],['Priorix','2024-02-05']])
 assert.ok(result.pages[0].issues.some(i=>i.vaccineKey))
})
