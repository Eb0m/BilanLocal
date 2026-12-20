import {createWorker} from 'tesseract.js'
import {gunzipSync} from 'fflate'
import {needsOpticalRead,combinePageReadings,reconcilePdfPage,parse,metricKey,match,reference,analysisGroups,isDifferentialPercent,isReadableReference,readingCandidate} from './core.js'
import {needsVaccineOptical,combineVaccineReadings} from './vaccines.js'
import {pdfTextLines as lines} from './pdf-layout.js'
import {letterboxBounds} from './image-layout.js'
const data=/*BINARY*/{}
const bytes=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0))
const jsURL=name=>URL.createObjectURL(new Blob([gunzipSync(bytes(data[name]))],{type:'text/javascript'}))
let pdfModule

// For images with table borders, make a second, temporary raster with only
// long horizontal/vertical grid strokes removed. Never alter the original.
function withoutGrid(canvas){
 const {width:w,height:h}=canvas
 const data=canvas.getContext('2d').getImageData(0,0,w,h),a=data.data,mask=new Uint8Array(w*h)
 const dark=i=>a[i*4]+a[i*4+1]+a[i*4+2]<615
 let horizontal=0,vertical=0
 for(let y=0;y<h;y++){
  let start=-1
  for(let x=0;x<=w;x++){
   if(x<w&&dark(y*w+x)){if(start<0)start=x}
   else if(start>=0){if(x-start>Math.max(100,w*.09)){horizontal++;for(let j=start;j<x;j++)mask[y*w+j]=1}start=-1}
  }
 }
 for(let x=0;x<w;x++){
  let start=-1
  for(let y=0;y<=h;y++){
   if(y<h&&dark(y*w+x)){if(start<0)start=y}
   else if(start>=0){if(y-start>Math.max(65,h*.045)){vertical++;for(let j=start;j<y;j++)mask[j*w+x]=1}start=-1}
  }
 }
 if(horizontal<2||vertical<2)return null
 for(let i=0;i<mask.length;i++)if(mask[i])a[i*4]=a[i*4+1]=a[i*4+2]=255
 const copy=document.createElement('canvas');copy.width=w;copy.height=h
 copy.getContext('2d').putImageData(data,0,0)
 return copy
}

function visualText(tsv){
 const groups=[]
 for(const line of String(tsv||'').split('\n').slice(1)){
  const p=line.split('\t')
  if(p[0]!=='5'||!p[11]?.trim())continue
  const w={x:+p[6],y:+p[7],w:+p[8],h:+p[9],text:p.slice(11).join('\t').trim()}
  if(w.w>0&&w.h>0)groups.push(w)
 }
 const rows=[]
 for(const w of groups.sort((a,b)=>(a.y+a.h/2)-(b.y+b.h/2))){
  const middle=w.y+w.h/2
  const row=rows.find(r=>Math.abs(middle-r.middle)<=Math.max(3,Math.min(w.h,r.height)*.48))
  if(row)row.words.push(w)
  else rows.push({middle,height:w.h,words:[w]})
 }
 return rows.map(r=>r.words.sort((a,b)=>a.x-b.x).map(w=>w.text).join(' ')).join('\n')
}
const incompleteCBC=text=>{
 const p=parse(text)
 if(p.conflict)return false
 const named=p.rows.filter(r=>['Hémogramme','Formule leucocytaire'].includes(match(r.name,r.unit)?.group))
 return (named.length>=4&&/\b(?:i[ .]*d[ .]*r|l[ .]*d[ .]*r|rdw)(?:[ .-]|$)/i.test(text)&&!named.some(r=>match(r.name,r.unit)?.code==='788-0'))||analysisGroups(p.rows).missingAbsolute.length>0||named.some(r=>!isDifferentialPercent(r)&&(!r.ref||!isReadableReference(r.ref)))||named.length>=2&&/h[ée]mogramme|formule leucocytaire|num[ée]ration plaquettaire/i.test(text)&&(named.length<8||needsOpticalRead(text))
}

export async function readFiles(files,progress,force,vaccine=false){
 const needs=vaccine?needsVaccineOptical:needsOpticalRead
 const combine=vaccine?combineVaccineReadings:combinePageReadings
 let worker,workerPath,doc
 const results=[],notes=[],pages=[]
 let hasPdf=false
 const notify=label=>progress.message(label)
 async function recognize(...args){
   progress.beginOcr()
   const result=await worker.recognize(...args)
   progress.endOcr()
   return result
 }
 async function scan(canvas,image=null){
   notify('Reconnaissance du document…')
   if(!worker){
     notify('Chargement du moteur de lecture…')
     workerPath=jsURL('ocr')
     worker=await createWorker([{code:'fra',data:bytes(data.fra)}],1,{workerPath,workerBlobURL:false,cacheMethod:'none',errorHandler:()=>{},logger:m=>{if(m.status==='recognizing text')progress.ocr(m.progress)}})
     await worker.setParameters({tessedit_pageseg_mode:'6'})
   }
   let result=await recognize(canvas,{}, {text:true,tsv:!vaccine})
   let text=result.data.text
   const notes=[],issues=[],agreements=[]
   let rereadGrid=false,localized=[]
   if(!vaccine){
     const first=parse(text)
     if(!first.conflict&&first.rows.filter(r=>match(r.name,r.unit)?.code).length<3&&!/liquide\s+(?:pleural|de ponction)|origine de la ponction/i.test(text)){
       const grid=withoutGrid(canvas)
       if(grid){
         try{
           notify('Deuxième lecture locale des tableaux…')
           const second=await recognize(grid,{}, {text:true,tsv:true})
           const proposed=parse(second.data.text)
           if(!proposed.conflict&&proposed.rows.filter(r=>match(r.name,r.unit)?.code).length>first.rows.filter(r=>match(r.name,r.unit)?.code).length){
             // The primary reading is never replaced when it already holds
             // results. Add only unambiguous named rows from the second read.
             if(!first.rows.length){result=second;text=second.data.text}
             else{const merged=combinePageReadings(text,second.data.text);text=merged.text;issues.push(...(merged.issues||[]));agreements.push(...(merged.agreements||[]));notes.push(...merged.notes)}
             rereadGrid=true;notes.push('Deuxième lecture optique des tableaux utilisée : vérifiez les lignes récupérées sur l’original.')
           }
         }finally{grid.width=grid.height=1}
       }
     }
   }
   if(!vaccine&&result.data.tsv){
     // If the first optical read loses a decimal in a paired differential,
     // re-read the actual printed percentage in isolation, using word boxes.
     // Arithmetic only detects a suspect read; it never creates a value.
     const before=parse(text)
     const lineGroups=new Map()
     for(const line of result.data.tsv.split('\n').slice(1)){
       const p=line.split('\t')
       if(p[0]!=='5'||!p[11]?.trim())continue
       const key=p.slice(1,5).join(':')
       if(!lineGroups.has(key))lineGroups.set(key,[])
       lineGroups.get(key).push({x:+p[6],y:+p[7],w:+p[8],h:+p[9],text:p.slice(11).join('\t').trim()})
     }
     const compact=s=>s.replace(/\s/g,'')
     const comparableText=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9%]/g,'')
     // Some engines split one visual line into several TSV blocks. Use a
     // second geometric grouping if the literal OCR line cannot be found.
     const visualRows=[]
     for(const word of [...lineGroups.values()].flat().sort((a,b)=>(a.y+a.h/2)-(b.y+b.h/2))){
       const center=word.y+word.h/2
       const group=visualRows.find(g=>Math.abs(center-g.center)<=Math.max(3,Math.min(word.h,g.height)*0.45))
       if(group)group.words.push(word)
       else visualRows.push({center,height:word.h,words:[word]})
     }
     const geometrical=visualRows.map(g=>g.words.sort((a,b)=>a.x-b.x))
     const locate=line=>{
       const groups=[...lineGroups.values()]
       for(const candidates of [groups,geometrical]){
         const exact=candidates.filter(words=>compact(words.map(w=>w.text).join(' '))===compact(line))
         if(exact.length===1)return exact[0]
         const normalized=candidates.filter(words=>comparableText(words.map(w=>w.text).join(' '))===comparableText(line))
         if(normalized.length===1)return normalized[0]
       }
       return undefined
     }
     const incomplete=analysisGroups(before.rows).missingAbsolute.map(g=>before.rows[g.index])
     const missingRefs=before.rows.filter(r=>['Hémogramme','Formule leucocytaire'].includes(match(r.name,r.unit)?.group)&&!isDifferentialPercent(r)&&(!r.ref||!isReadableReference(r.ref)))
     for(const row of [...incomplete,...missingRefs].slice(0,12)){
       const words=locate(row.original.split('\n')[0])
       if(!words?.length)continue
       const h=Math.max(...words.map(w=>w.h)),pad=Math.max(3,Math.round(h*.25))
       const y=Math.max(0,Math.min(...words.map(w=>w.y))-pad)
       const bottom=Math.min(canvas.height,Math.max(...words.map(w=>w.y+w.h))+pad)
       const x=Math.max(0,Math.min(...words.map(w=>w.x))-pad)
       if(bottom>y&&bottom-y<h*2.2)localized.push({row,x,y,right:canvas.width,bottom})
     }
     const lines=text.split('\n')
     const unitSuspects=before.rows.filter(r=>r.suggestion?.field==='unit').slice(0,8)
     if(unitSuspects.length||rereadGrid){
       notify('Vérification optique des valeurs et unités…')
       try{
         // Re-read the actual result and unit together when the unit resembles
         // a known OCR ambiguity. Do not invent a unit from the catalogue.
         if(unitSuspects.length){
           await worker.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz/%µ'})
           for(const row of unitSuspects){
             const idx=lines.indexOf(row.original),words=locate(row.original)
             if(idx<0||!words)continue
             const j=words.findIndex((w,k)=>w.text===row.unit&&k>0&&words[k-1].text===row.value)
             if(j<1)continue
             const value=words[j-1],unit=words[j],pad=Math.max(8,Math.round(unit.h*.65))
             const x=Math.max(0,value.x-pad,words[j-2]?words[j-2].x+words[j-2].w+2:0),y=Math.max(0,Math.min(value.y,unit.y)-pad)
             const right=Math.min(canvas.width,unit.x+unit.w+pad,words[j+1]?words[j+1].x-2:canvas.width),bottom=Math.min(canvas.height,Math.max(value.y+value.h,unit.y+unit.h)+pad)
             if(right<=x||bottom<=y)continue
             const crop=document.createElement('canvas')
             try{
               for(const [scale,threshold] of [[2,150],[2,130],[2,170],[3,150],[3,0]]){
                 const margin=20,w=Math.ceil((right-x)*scale),h=Math.ceil((bottom-y)*scale)
                 crop.width=w+2*margin;crop.height=h+2*margin
                 const ctx=crop.getContext('2d',{willReadFrequently:true})
                 ctx.fillStyle='#fff';ctx.fillRect(0,0,crop.width,crop.height)
                 ctx.imageSmoothingQuality='high'
                 ctx.drawImage(canvas,x,y,right-x,bottom-y,margin,margin,w,h)
                 if(threshold){
                   const data=ctx.getImageData(0,0,crop.width,crop.height)
                   for(let k=0;k<data.data.length;k+=4){
                     const gray=(data.data[k]*.299+data.data[k+1]*.587+data.data[k+2]*.114)<threshold?0:255
                     data.data[k]=data.data[k+1]=data.data[k+2]=gray
                   }
                   ctx.putImageData(data,0,0)
                 }
                 const reread=(await recognize(crop)).data.text.replace(/\s/g,'')
                 if(reread.toLowerCase()!==(row.value+row.suggestion.value).toLowerCase())continue
                 const at=lines[idx].indexOf(row.value+' '+row.unit)
                 if(at<0)continue
                 const replacement=lines[idx].slice(0,at)+row.value+' '+row.suggestion.value+lines[idx].slice(at+row.value.length+1+row.unit.length)
                 const checked=parse(replacement).rows.find(r=>r.value===row.value&&r.unit===row.suggestion.value&&match(r.name,r.unit)?.code)
                 if(checked){lines[idx]=replacement;issues.push({key:metricKey(checked),message:'Unité relue optiquement : vérifiez-la sur l’original.'});break}
               }
             }finally{crop.width=crop.height=1}
           }
         }
         if(rereadGrid){
           // OCR on a table grid can lose a leading digit or decimal. Compare
           // each explicit numeric cell with an isolated re-read. In case of
           // disagreement keep it for manual review rather than silently
           // promoting either transcription as a confirmed measurement.
           await worker.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789.,<>-+'})
           for(const row of parse(lines.join('\n')).rows.slice(0,40)){
             if(!/^\d+(?:[.,]\d+)?$/.test(row.value)||!match(row.name,row.unit)?.code)continue
             const words=[...lineGroups.values()].find(words=>compact(words.map(w=>w.text).join(' '))===compact(row.original))
             if(!words)continue
             const j=words.findIndex(w=>w.text===row.value)
             if(j<1)continue
             const word=words[j],prev=words[j-1],next=words[j+1]
             const pad=Math.max(8,word.h*1.4)
             const x=Math.max(0,word.x-pad,prev.x+prev.w+4),y=Math.max(0,word.y-6)
             const right=Math.min(canvas.width,word.x+word.w+pad,next?next.x-4:canvas.width),bottom=Math.min(canvas.height,word.y+word.h+6)
             if(right<=x||bottom<=y)continue
             const crop=document.createElement('canvas'),scale=Math.min(4,Math.max(1.5,110/(bottom-y)))
             crop.width=Math.ceil((right-x)*scale);crop.height=Math.ceil((bottom-y)*scale)
             try{
               crop.getContext('2d').drawImage(canvas,x,y,right-x,bottom-y,0,0,crop.width,crop.height)
               const v=(await recognize(crop)).data.text.replace(/\s/g,'')
               if(/^\d+(?:[.,]\d+)?$/.test(v)&&Number(v.replace(',','.'))!==Number(row.value.replace(',','.'))){
                 const i=lines.indexOf(row.original)
                 // A row that disagrees is withheld; original text remains
                 // in the repair area, not as an exportable observation.
                 if(i>=0)lines[i]='À confirmer (lectures '+row.value+' / '+v+') : '+lines[i]
                 notes.push('Lecture numérique divergente pour '+row.name+' : saisissez la valeur exacte depuis l’original.')
               }
             }finally{crop.width=crop.height=1}
           }
         }
       }finally{await worker.setParameters({tessedit_pageseg_mode:'6',tessedit_char_whitelist:''})}
       text=lines.join('\n')
     }
   }
   if(!vaccine){
     // First use the same OCR's word coordinates to reunite separately
     // detected columns; then, for an incomplete CBC, perform another
     // independent page segmentation. Preserve existing explicit results.
     const augment=(secondary,independent=true)=>{
       if(!secondary.trim()||secondary===text)return
       const old=parse(text),merged=combinePageReadings(text,secondary,{independent})
       const next=parse(merged.text)
       if(next.conflict)return
       const score=p=>p.rows.filter(r=>match(r.name,r.unit)?.code&&!isDifferentialPercent(r)).length*4+p.rows.filter(r=>!isDifferentialPercent(r)&&r.ref&&isReadableReference(r.ref)).length+p.rows.reduce((n,r)=>n+(r.labDetails?.length||0)*0.1,0)
       // Divergent reads are surfaced even when they add no observations.
       issues.push(...(merged.issues||[]));agreements.push(...(merged.agreements||[]))
       if(score(next)>score(old)){
         text=merged.text;notes.push('Lecture complémentaire des colonnes : vérifiez les données retrouvées sur l’original.')
       }
     }
     if(incompleteCBC(text)){
       augment(visualText(result.data.tsv),false)
       // Low-resolution images benefit from another raster size. Keep the
       // original image intact and the larger temporary bitmap bounded.
       if(image&&Math.max(canvas.width,canvas.height)<2400){
         const larger=document.createElement('canvas'),s=Math.min(3.5,2400/Math.max(image.width,image.height))
         larger.width=Math.round(image.width*s);larger.height=Math.round(image.height*s)
         try{
           const ctx=larger.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,larger.width,larger.height);ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,larger.width,larger.height)
           const alt=await recognize(larger,{}, {text:true,tsv:true})
           augment(alt.data.text);augment(visualText(alt.data.tsv),false)
         }finally{larger.width=larger.height=1}
       }
       for(const mode of ['4','11']){
         if(!incompleteCBC(text))break
         notify('IA locale · Deuxième lecture des colonnes…')
         try{
           await worker.setParameters({tessedit_pageseg_mode:mode,tessedit_char_whitelist:''})
           const alternate=await recognize(canvas,{}, {text:true,tsv:true})
           augment(alternate.data.text)
           if(incompleteCBC(text))augment(visualText(alternate.data.tsv),false)
         }finally{await worker.setParameters({tessedit_pageseg_mode:'6',tessedit_char_whitelist:''})}
       }
       if(incompleteCBC(text)&&localized.length){
         await worker.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:''})
         try{
           for(const {row,x,y,right,bottom} of localized){
             const now=parse(text),relative=isDifferentialPercent(row)
             const expected=relative?match(row.name,'G/L')?.code:match(row.name,row.unit)?.code
             const actual=now.rows.find(r=>match(r.name,r.unit)?.code===expected)
             if(!expected||actual&&(relative||actual.ref&&isReadableReference(actual.ref)))continue
             const crop=document.createElement('canvas'),scale=Math.min(2.2,3600/(right-x)),pad=15
             try{
               crop.width=Math.ceil((right-x)*scale)+pad*2;crop.height=Math.ceil((bottom-y)*scale)+pad*2
               const ctx=crop.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,crop.width,crop.height);ctx.imageSmoothingQuality='high'
               ctx.drawImage(canvas,x,y,right-x,bottom-y,pad,pad,crop.width-pad*2,crop.height-pad*2)
               const reread=await recognize(crop)
               const candidate=parse(reread.data.text).rows
               if(candidate.some(r=>match(r.name,r.unit)?.code===expected&&(relative||r.ref&&isReadableReference(r.ref)))&&candidate.every(r=>match(r.name,r.unit)?.code===expected||relative&&isDifferentialPercent(r))){
                 augment(reread.data.text)
               }
             }finally{crop.width=crop.height=1}
           }
         }finally{await worker.setParameters({tessedit_pageseg_mode:'6',tessedit_char_whitelist:''})}
       }
     }
     // A number far outside its explicitly printed bounds can be genuine,
     // or an OCR digit/decimal error. Do not infer the right value or hide a
     // genuine abnormal result; send the line to manual verification.
     const r=parse(text),suspicious=r.rows.filter(row=>{
       const {low,high}=reference(row),n=Number(row.value.replace(',','.'))
       return Number.isFinite(n)&&n>=0&&((low>0&&n<low/10)||(high>0&&n>high*5))
     })
     if(suspicious.length){
       for(const row of suspicious){
         issues.push({key:metricKey(row),kind:'candidate',candidate:readingCandidate(row),message:'Valeur très éloignée de la référence imprimée : vérifiez les chiffres sur l’original.'})
       }
     }
   }
   return {text,notes,issues,agreements,confidence:Number.isFinite(result.data.confidence)?result.data.confidence:null}
 }
 try{
   for(const [fileIndex,file] of files.entries()){
     if(file.size>35*1024*1024)throw Error('Fichier trop volumineux. Utilisez des fichiers de moins de 35 Mo.')
     progress.startFile(fileIndex)
     if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){
       hasPdf=true
       if(!pdfModule){
         pdfModule=await import(jsURL('pdf'))
         pdfModule.GlobalWorkerOptions.workerSrc=jsURL('pdfWorker')
       }
       doc=await pdfModule.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true,useWasm:false,enableXfa:false}).promise
       for(let n=1;n<=doc.numPages;n++){
         progress.startPage(n,doc.numPages)
         const page=await doc.getPage(n)
         notify('Lecture du texte PDF…');progress.preparing()
         let text='',confidence=null,method='pdf',pageNotes=[],issues=[],agreements=[]
         try{text=lines((await page.getTextContent()).items)}catch{pageNotes.push('Le texte de cette page est illisible. Lecture optique utilisée.')}
         let largeImage=false
         if(!vaccine||!force&&!needs(text)){
           try{
             const ops=await page.getOperatorList(),O=pdfModule.OPS
             largeImage=ops.fnArray.some((op,i)=>{
               const args=ops.argsArray[i]||[]
               const size=op===O.paintImageXObject?[args[1],args[2]]:op===O.paintInlineImageXObject?[args[0]?.width,args[0]?.height]:[0,0]
               return size[0]>=300&&size[1]>=250&&size[0]*size[1]>=250000
             })
           }catch{/* optional image detection; native reading remains usable */}
         }
         if(!vaccine||force||needs(text,largeImage)){
           const v=page.getViewport({scale:1}),viewport=page.getViewport({scale:Math.min(4,(vaccine?2400:2800)/Math.max(v.width,v.height))})
           const canvas=document.createElement('canvas')
           canvas.width=viewport.width;canvas.height=viewport.height
           try{
             notify('Vérification visuelle du document…')
             await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise
             let recognized=await scan(canvas)
             if(!vaccine&&!parse(text).rows.some(r=>match(r.name,r.unit)?.code==='788-0')&&!parse(recognized.text).rows.some(r=>match(r.name,r.unit)?.code==='788-0')&&
               /(?:h[ée]mogramme|h[ée]matocrite|h[ée]moglobine)/i.test(text+'\n'+recognized.text)){
               // A different segmentation can recover an abbreviated row missed in both reads.
               // Only add a complete printed result, never use a number after a bare %.
               notify('Vérifications complémentaires…')
               try{
                 await worker.setParameters({tessedit_pageseg_mode:'11',tessedit_char_whitelist:''})
                 const alternate=await recognize(canvas,{}, {text:true,tsv:true})
                 for(const alt of [visualText(alternate.data.tsv),alternate.data.text]){
                   if(!parse(alt).rows.some(r=>match(r.name,r.unit)?.code==='788-0'))continue
                   const m=combinePageReadings(recognized.text,alt,{force:true})
                   recognized={...recognized,text:m.text,notes:[...recognized.notes,...m.notes],issues:[...recognized.issues,...(m.issues||[])],agreements:[...(recognized.agreements||[]),...(m.agreements||[])]};break
                 }
               }finally{await worker.setParameters({tessedit_pageseg_mode:'6',tessedit_char_whitelist:''})}
             }
             confidence=recognized.confidence;method='mixte'
             const combined=vaccine?combine(text,recognized.text,{force}):reconcilePdfPage(text,recognized.text,{largeImage,force})
             text=combined.text
             pageNotes.push(...combined.notes,...(recognized.notes||[]));issues.push(...(combined.issues||[]),...(recognized.issues||[]));agreements.push(...(combined.agreements||[]),...(recognized.agreements||[]))
           }catch(e){
             if(!text.trim())throw e
             pageNotes.push('La lecture optique a échoué. Le texte du PDF a été conservé.')
           }finally{canvas.width=canvas.height=1}
         }
         if(confidence!==null&&confidence<85)pageNotes.push('Reconnaissance optique incertaine sur cette page : vérifiez particulièrement les caractères et les chiffres.')
         if(!vaccine&&/ant[ée]riorit[ée]|r[ée]sultats? ant[ée]rieurs?|historique des r[ée]sultats/i.test(text))pageNotes.push('Des résultats antérieurs sont mentionnés : vérifiez la colonne du prélèvement actuel.')
         notes.push(...pageNotes.map(note=>'Document '+(fileIndex+1)+' · page '+n+' · '+note))
         pages.push({file,page:n,total:doc.numPages,text,method,confidence,notes:pageNotes,issues,agreements})
         results.push(text)
         page.cleanup();progress.endPage()
       }
       await doc.destroy();doc=null
     }else{
       progress.startPage(1,1)
       const img=new Image(),url=URL.createObjectURL(file)
       try{
         img.src=url;await img.decode();progress.preparing()
         // Phone screenshots often place an entire small document between
         // black bands. Crop only confirmed uniform letterbox margins before
         // resizing for OCR; keep the original file for review. Vaccines
         // retain their existing image pipeline.
         let top=0,height=img.height
         if(!vaccine){
           const thumb=document.createElement('canvas')
           try{
             const scale=Math.min(1,320/img.width,800/img.height)
             thumb.width=Math.max(1,Math.round(img.width*scale));thumb.height=Math.max(1,Math.round(img.height*scale))
             const ctx=thumb.getContext('2d',{willReadFrequently:true})
             ctx.drawImage(img,0,0,thumb.width,thumb.height)
             const bounds=letterboxBounds(ctx.getImageData(0,0,thumb.width,thumb.height))
             if(bounds){top=Math.floor(bounds.top*img.height/thumb.height);height=Math.min(img.height,Math.ceil(bounds.bottom*img.height/thumb.height))-top}
           }finally{thumb.width=thumb.height=1}
         }
         const trimmed=height!==img.height
         const c=document.createElement('canvas'),s=Math.min(force||trimmed?2.5:2,(force||trimmed?2800:2400)/Math.max(img.width,height))
         c.width=Math.max(1,trimmed?Math.round(img.width*s):Math.floor(img.width*s));c.height=Math.max(1,trimmed?Math.round(height*s):Math.floor(height*s))
         const ctx=c.getContext('2d')
         ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);if(trimmed)ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,top,img.width,height,0,0,c.width,c.height)
         try{
          let recognized=await scan(c,trimmed?null:img)
          // A second independent raster size can recover a character or
          // column lost at the first scale. Compare results, don't overwrite.
          if(trimmed&&needsOpticalRead(recognized.text)){
            const alt=document.createElement('canvas'),ratio=Math.min(2,2400/Math.max(img.width,height))
            alt.width=Math.round(img.width*ratio);alt.height=Math.round(height*ratio)
            try{
              const ctx=alt.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,alt.width,alt.height);ctx.imageSmoothingQuality='high'
              ctx.drawImage(img,0,top,img.width,height,0,0,alt.width,alt.height)
              const second=await scan(alt),mixed=combinePageReadings(recognized.text,second.text)
              recognized={...recognized,text:mixed.text,notes:[...recognized.notes,...mixed.notes],issues:[...recognized.issues,...second.issues,...(mixed.issues||[])],agreements:[...(recognized.agreements||[]),...(second.agreements||[]),...(mixed.agreements||[])]}
            }finally{alt.width=alt.height=1}
          }
          const pageNotes=[...(recognized.notes||[])]
          if(recognized.confidence!==null&&recognized.confidence<85)pageNotes.push('Reconnaissance optique incertaine sur cette photo : vérifiez particulièrement les caractères et les chiffres.')
          if(!vaccine&&/ant[ée]riorit[ée]|r[ée]sultats? ant[ée]rieurs?|historique des r[ée]sultats/i.test(recognized.text))pageNotes.push('Des résultats antérieurs sont mentionnés : vérifiez la colonne du prélèvement actuel.')
          notes.push(...pageNotes.map(note=>'Document '+(fileIndex+1)+' · '+note))
          pages.push({file,page:1,total:1,text:recognized.text,method:'ocr',confidence:recognized.confidence,notes:pageNotes,issues:recognized.issues||[],agreements:recognized.agreements||[]})
          results.push(recognized.text);progress.endPage()
         }finally{c.width=c.height=1}
       }finally{URL.revokeObjectURL(url)}
     }
     progress.endFile()
   }
   progress.finalizing()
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
