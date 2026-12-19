// PDF.js text fragments use font baselines, not visual row centers.
// Smaller units, references and accreditation superscripts can have a
// different baseline on the very same printed line. Align their centers
// using the font heights while keeping the tolerance below half a line.
export function pdfTextLines(items){
 const groups=[]
 const fragments=items.filter(x=>x.str?.trim()&&Array.isArray(x.transform)).map(item=>{
   const h=Math.abs(item.height||item.transform[3]||item.transform[0]||9)
   return {item,h,center:item.transform[5]+h*.45}
 }).sort((a,b)=>b.center-a.center)
 for(const fragment of fragments){
   const group=groups.find(g=>Math.abs(g.center-fragment.center)<=Math.max(1.5,Math.min(3.5,Math.min(g.height,fragment.h)*.42)))
   if(group)group.items.push(fragment.item)
   else groups.push({center:fragment.center,height:fragment.h,items:[fragment.item]})
 }
 return groups.map(g=>g.items.sort((a,b)=>a.transform[4]-b.transform[4]).map(x=>x.str.trim()).join(' ')).join('\n')
}
