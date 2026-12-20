// The OCR engine reports progress for each individual recognition, not the
// batch. Allocate each file/page a fixed share, and reserve room for optional
// passes whose number isn't known in advance. This is a work estimate, not
// a remaining-time estimate; no timer simulates activity.
export function createImportProgress(fileCount,emit){
 if(!Number.isInteger(fileCount)||fileCount<1)throw Error('Import vide.')
 let percent=10,file=0,page=0,total=1,fraction=0,passes=0,phase='Préparation de la lecture…',done=false
 function publish(next=percent){
  if(done)return
  percent=Math.max(percent,Math.min(99,Math.floor(next)))
  const context=[fileCount>1&&'Document '+(file+1)+'/'+fileCount,total>1&&page>0&&'Page '+page+'/'+total].filter(Boolean).join(' · ')
  emit({percent,phase,context})
 }
 function step(next){
  fraction=Math.max(fraction,Math.min(1,next))
  publish(10+86*(file+((Math.max(1,page)-1)+fraction)/total)/fileCount)
 }
 // First full-page recognition has the largest share. Later passes use
 // part of the remaining budget, never reaching the page's end themselves.
 const passEnd=n=>n===0 ? .12 : n===1 ? .60 : .60+.34*(n-1)/(n+2)
 const api={
  startFile(index){file=index;page=0;total=1;fraction=0;passes=0;phase='Préparation du document…';step(0)},
  startPage(number,count){page=number;total=count;fraction=0;passes=0;phase='Lecture du document…';step(.03)},
  message(label){phase=label;publish()},
  preparing(){step(.08)},
  beginOcr(){passes++;phase=passes===1?'Reconnaissance du document…':'Vérifications complémentaires…';step(passEnd(passes-1))},
  ocr(value){if(passes&&Number.isFinite(value))step(passEnd(passes-1)+(passEnd(passes)-passEnd(passes-1))*Math.max(0,Math.min(1,value)))},
  endOcr(){if(passes)step(passEnd(passes))},
  endPage(){step(1)},
  endFile(){publish(10+86*(file+1)/fileCount)},
  finalizing(){phase='Finalisation de la lecture…';publish(98)},
  complete(){if(done)return;done=true;emit({percent:100,phase:'Lecture terminée',context:''})}
 }
 publish()
 return api
}
