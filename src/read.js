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
 const results=[],notes=[],pages=[]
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
   return {text:result.data.text,confidence:Number.isFinite(result.data.confidence)?result.data.confidence:null}
 }
 try{
   for(const [fileIndex,file] of files.entries()){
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
         let text='',confidence=null,method='pdf',pageNotes=[],issues=[]
         try{text=lines((await page.getTextContent()).items)}catch{pageNotes.push('Le texte de cette page est illisible. Lecture optique utilisée.')}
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
             confidence=recognized.confidence;method='mixte'
             const combined=combine(text,recognized.text,{force})
             text=combined.text
             pageNotes.push(...combined.notes);issues.push(...(combined.issues||[]))
           }catch(e){
             if(!text.trim())throw e
             pageNotes.push('La lecture optique a échoué. Le texte du PDF a été conservé.')
           }finally{canvas.width=canvas.height=1}
         }
         if(confidence!==null&&confidence<85)pageNotes.push('Reconnaissance optique incertaine sur cette page : vérifiez particulièrement les caractères et les chiffres.')
         if(!vaccine&&/ant[ée]riorit[ée]|r[ée]sultats? ant[ée]rieurs?|historique des r[ée]sultats/i.test(text))pageNotes.push('Des résultats antérieurs sont mentionnés : vérifiez la colonne du prélèvement actuel.')
         notes.push(...pageNotes.map(note=>'Document '+(fileIndex+1)+' · page '+n+' · '+note))
         pages.push({file,page:n,total:doc.numPages,text,method,confidence,notes:pageNotes,issues})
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
         try{
          const recognized=await scan(c),pageNotes=[]
          if(recognized.confidence!==null&&recognized.confidence<85)pageNotes.push('Reconnaissance optique incertaine sur cette photo : vérifiez particulièrement les caractères et les chiffres.')
          if(!vaccine&&/ant[ée]riorit[ée]|r[ée]sultats? ant[ée]rieurs?|historique des r[ée]sultats/i.test(recognized.text))pageNotes.push('Des résultats antérieurs sont mentionnés : vérifiez la colonne du prélèvement actuel.')
          notes.push(...pageNotes.map(note=>'Document '+(fileIndex+1)+' · '+note))
          pages.push({file,page:1,total:1,text:recognized.text,method:'ocr',confidence:recognized.confidence,notes:pageNotes})
          results.push(recognized.text)
         }finally{c.width=c.height=1}
       }finally{URL.revokeObjectURL(url)}
     }
   }
   return {text:results.join('\f'),notes:[...new Set(notes)],hasPdf,pages}
 }finally{
   await doc?.destroy()
   await worker?.terminate()
   if(workerPath)URL.revokeObjectURL(workerPath)
 }
}

// Reading one exam at a time; each PDF page remains separate.
export async function readAudiogramFile(file,notify){
 const {parseAudiogram,pointCount}=await import('./audiogram.js')
 if(file.size>35*1024*1024)throw Error('Le fichier dépasse 35 Mo.')
 const pages=[];let doc,worker,workerPath
 async function capture(canvas,text='',number=1){
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
  if(!blob)throw Error('Impossible de préparer l’aperçu.')
  let note=''
  if(!pointCount(parseAudiogram(text).rows)){
   try{
    if(!worker){
     notify('Chargement du moteur OCR local…')
     workerPath=jsURL('ocr')
     worker=await createWorker([{code:'fra',data:bytes(data.fra)}],1,{workerPath,workerBlobURL:false,cacheMethod:'none',errorHandler:()=>{},logger:m=>{if(m.status==='recognizing text')notify('Page '+number+' · lecture optique '+Math.round(m.progress*100)+' %')}})
     await worker.setParameters({tessedit_pageseg_mode:'6'})
    }
    const ocr=(await worker.recognize(canvas)).data.text
    if(pointCount(parseAudiogram(ocr).rows)||!text.trim())text=ocr
    else if(ocr.trim())note='La lecture optique ne fournit pas de tableau fiable. Utilisez le graphique ou la saisie manuelle.'
   }catch{note='La lecture optique a échoué. Le document reste disponible pour la saisie.'}
  }
  pages.push({text,blob,note})
 }
 try{
  if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){
   if(!pdfModule){pdfModule=await import(jsURL('pdf'));pdfModule.GlobalWorkerOptions.workerSrc=jsURL('pdfWorker')}
   doc=await pdfModule.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true,useWasm:false,enableXfa:false}).promise
   if(doc.numPages>10)throw Error('Sélectionnez un document de 10 pages maximum contenant un seul examen.')
   for(let n=1;n<=doc.numPages;n++){
    notify('Lecture locale · page '+n+' sur '+doc.numPages)
    const page=await doc.getPage(n),v=page.getViewport({scale:1}),viewport=page.getViewport({scale:Math.min(3,2000/Math.max(v.width,v.height))})
    const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height)
    let text='';try{text=lines((await page.getTextContent()).items)}catch{}
    try{await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;await capture(canvas,text,n)}finally{canvas.width=canvas.height=1;page.cleanup()}
   }
  }else if(/\.(png|jpe?g)$/i.test(file.name)||/^image\/(png|jpeg)$/.test(file.type)){
   const img=new Image(),url=URL.createObjectURL(file)
   try{img.src=url;await img.decode();const canvas=document.createElement('canvas'),s=Math.min(2,2000/Math.max(img.width,img.height));canvas.width=Math.round(img.width*s);canvas.height=Math.round(img.height*s);const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);try{await capture(canvas)}finally{canvas.width=canvas.height=1}}finally{URL.revokeObjectURL(url)}
  }else throw Error('Choisissez un PDF, une photo JPG ou PNG.')
  return pages.map(p=>({...p,url:URL.createObjectURL(p.blob)}))
 }finally{await doc?.destroy();await worker?.terminate();if(workerPath)URL.revokeObjectURL(workerPath)}
}

// The original is rasterized on demand, in memory, without loading remote content.
export async function previewPage(source){
 const {file,page}=source,canvas=document.createElement('canvas')
 let doc,url
 try{
  if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){
   if(!pdfModule){pdfModule=await import(jsURL('pdf'));pdfModule.GlobalWorkerOptions.workerSrc=jsURL('pdfWorker')}
   doc=await pdfModule.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true,useWasm:false,enableXfa:false}).promise
   const p=await doc.getPage(page),v=p.getViewport({scale:1}),view=p.getViewport({scale:Math.min(3,2400/Math.max(v.width,v.height))})
   canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height)
   await p.render({canvasContext:canvas.getContext('2d'),viewport:view}).promise
   p.cleanup()
  }else{
   const img=new Image();url=URL.createObjectURL(file);img.src=url;await img.decode()
   const scale=Math.min(1,2400/Math.max(img.width,img.height))
   canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale))
   const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height)
  }
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
  if(!blob)throw Error('Aperçu indisponible.')
  return blob
 }finally{canvas.width=canvas.height=1;if(url)URL.revokeObjectURL(url);await doc?.destroy()}
}
