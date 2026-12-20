import test from 'node:test'
import assert from 'node:assert/strict'
import {createImportProgress} from '../src/import-progress.js'

const tracker=count=>{
 const history=[]
 return {history,progress:createImportProgress(count,update=>history.push(update))}
}
const monotonic=history=>history.forEach((v,i)=>{
 assert.ok(v.percent>=10&&v.percent<=100)
 if(i)assert.ok(v.percent>=history[i-1].percent,'progress must never decrease')
})
function scan(progress){
 progress.beginOcr()
 // Tesseract starts at zero on every pass; repeated and out-of-order events
 // must not make the global bar jump backwards.
 for(const value of [0,.2,.6,.4,1])progress.ocr(value)
 progress.endOcr()
}
test('A photo with several OCR passes keeps one global progress bar',()=>{
 const {progress,history}=tracker(1)
 progress.startFile(0);progress.startPage(1,1);progress.preparing()
 scan(progress)
 const first=history.at(-1).percent
 progress.beginOcr();progress.ocr(0)
 assert.equal(history.at(-1).percent,first)
 assert.equal(history.at(-1).phase,'Vérifications complémentaires…')
 for(let i=0;i<60;i++)scan(progress)
 assert.ok(history.at(-1).percent>first)
 assert.ok(history.at(-1).percent<96)
 progress.endPage();progress.endFile();progress.finalizing()
 assert.equal(history.at(-1).percent,98)
 assert.ok(history.every(v=>v.percent<100))
 progress.complete();progress.ocr(0)
 assert.equal(history.at(-1).percent,100)
 monotonic(history)
})
test('Progress spans multipage PDFs and several files including text-only pages',()=>{
 const {progress,history}=tracker(3)
 progress.startFile(0)
 for(let n=1;n<=4;n++){
  progress.startPage(n,4);progress.preparing()
  assert.equal(history.at(-1).context,'Document 1/3 · Page '+n+'/4')
  if(n!==2){scan(progress);scan(progress)}
  progress.endPage()
 }
 progress.endFile()
 assert.equal(history.at(-1).percent,Math.floor(10+86/3))
 progress.startFile(1);progress.startPage(1,1);progress.preparing();scan(progress)
 assert.equal(history.at(-1).context,'Document 2/3')
 progress.endPage();progress.endFile()
 progress.startFile(2);progress.startPage(1,2);progress.preparing();progress.endPage()
 progress.startPage(2,2);progress.preparing();scan(progress);progress.endPage();progress.endFile()
 assert.equal(history.at(-1).percent,96)
 progress.finalizing();progress.complete()
 monotonic(history)
 assert.deepEqual(history.filter(v=>v.percent===100),[{percent:100,phase:'Lecture terminée',context:''}])
})
test('Interruption or failed cleanup never displays completion',()=>{
 const {progress,history}=tracker(1)
 progress.startFile(0);progress.startPage(1,1);scan(progress)
 progress.endPage();progress.endFile();progress.finalizing()
 progress.ocr(NaN);progress.ocr(-2);progress.ocr(999)
 assert.ok(history.every(v=>v.percent<100))
 monotonic(history)
})
