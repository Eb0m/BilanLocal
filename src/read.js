import {createWorker} from 'tesseract.js'
import {gunzipSync} from 'fflate'
import {needsOpticalRead,combinePageReadings} from './core.js'
import {needsVaccineOptical,combineVaccineReadings} from './vaccines.js'
const data=/*BINARY*/{}
const bytes=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0))
const jsURL=name=>URL.createObjectURL(new Blob([gunzipSync(bytes(data[name]))],{type:'text/javascript'}))
let pdfModule
function lines(items){
 const groups=[]
 for(const item of items.filter(x=>x.str?.trim()).sort((a,b)=>b.transform[5]-a.transform[5])){
   const y=item.transform[5]
   const last=groups.at(-1)
   if(!last||Math.abs(last.y-y)>2.5)groups.push({y,items:[item]})
   else last.items.push(item)
 }
 return groups.map(g=>g.items.sort((a,b)=>a.transform[4]-b.transform[4]).map(x=>x.str.trim()).join(' ')).join('\n')
}
export async function readFiles(files,notify,force,vaccine=false){
 const needs=vaccine?needsVaccineOptical:needsOpticalRead
 const combine=vaccine?combineVaccineReadings:combinePageReadings
 let worker,workerPath,doc
 const results=[],notes=[]
 let hasPdf=false
 async function scan(canvas){
   notify('IA locale · Reconnaissance du document…')
   if(!worker){
     notify('IA locale · Chargement du modèle embarqué…')
     workerPath=jsURL('ocr')
     worker=await createWorker([{code:'fra',data:bytes(data.fra)}],1,{workerPath,workerBlobURL:false,cacheMethod:'none',errorHandler:()=>{},logger:m=>{if(m.status==='recognizing text')notify('Reconnaissance du texte · '+Math.round(m.progress*100)+' %')}})
     await worker.setParameters({tessedit_pageseg_mode:'6'})
   }
   const result=await worker.recognize(canvas)
   canvas.width=canvas.height=1
   return result.data.text
 }
 try{
   for(const file of files){
     if(file.size>35*1024*1024)throw Error('Fichier trop volumineux. Utilisez des fichiers de moins de 35 Mo.')
     notify('Lecture locale du document…')
     if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){
       hasPdf=true
       if(!pdfModule){
         pdfModule=await import(jsURL('pdf'))
         pdfModule.GlobalWorkerOptions.workerSrc=jsURL('pdfWorker')
       }
       doc=await pdfModule.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true,useWasm:false,enableXfa:false}).promise
       for(let n=1;n<=doc.numPages;n++){
         notify('Page '+n+' sur '+doc.numPages)
         const page=await doc.getPage(n)
         notify('Page '+n+' sur '+doc.numPages+' · lecture du texte PDF…')
         let text=''
         try{text=lines((await page.getTextContent()).items)}catch{notes.push('Le texte d’une page est illisible. Lecture optique utilisée.')}
         let largeImage=false
         if(!force&&!needs(text)){
           try{
             const ops=await page.getOperatorList(),O=pdfModule.OPS
             largeImage=ops.fnArray.some((op,i)=>{
               const args=ops.argsArray[i]||[]
               const size=op===O.paintImageXObject?[args[1],args[2]]:op===O.paintInlineImageXObject?[args[0]?.width,args[0]?.height]:[0,0]
               return size[0]>=300&&size[1]>=250&&size[0]*size[1]>=250000
             })
           }catch{/* optional image detection; native reading remains usable */}
         }
         if(force||needs(text,largeImage)){
           const v=page.getViewport({scale:1}),viewport=page.getViewport({scale:Math.min(3,2400/Math.max(v.width,v.height))})
           const canvas=document.createElement('canvas')
           canvas.width=viewport.width;canvas.height=viewport.height
           try{
             await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise
             const recognized=await scan(canvas)
             const combined=combine(text,recognized,{force})
             text=combined.text
             notes.push(...combined.notes.map(note=>'Page '+n+' · '+note))
           }catch(e){
             if(!text.trim())throw e
             notes.push('Page '+n+' · La lecture optique a échoué. Le texte du PDF a été conservé.')
           }finally{canvas.width=canvas.height=1}
         }
         results.push(text)
         page.cleanup()
       }
       await doc.destroy();doc=null
     }else{
       const img=new Image(),url=URL.createObjectURL(file)
       try{
         img.src=url;await img.decode()
         const c=document.createElement('canvas'),s=Math.min(2,2400/Math.max(img.width,img.height))
         c.width=img.width*s;c.height=img.height*s
         const ctx=c.getContext('2d')
         ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height)
         results.push(await scan(c))
       }finally{URL.revokeObjectURL(url)}
     }
   }
   return {text:results.join(vaccine?'\f':'\n'),notes:[...new Set(notes)],hasPdf}
 }finally{
   await doc?.destroy()
   await worker?.terminate()
   if(workerPath)URL.revokeObjectURL(workerPath)
 }
}
