// Detect only large, nearly uniform black letterboxing on BOTH horizontal
// edges. Keep a margin on either side of the document and do not trim
// images with text/graphics extending into those bands. All coordinates
// refer to the temporary thumbnail, not the original file.
export function letterboxBounds({data,width:w,height:h}){
 if(w<32||h<64)return null
 const dark=y=>{
  for(let x=0;x<w;x++){
   const i=(y*w+x)*4
   if(data[i+3]<250||Math.max(data[i],data[i+1],data[i+2])>28)return false
  }
  return true
 }
 let top=0,bottom=h
 while(top<h&&dark(top))top++
 while(bottom>top&&dark(bottom-1))bottom--
 if(top<h*.08||h-bottom<h*.08||bottom-top<h*.24)return null
 // Require a bright document interior, not just a dark photograph with
 // letterboxing. Test the central region of several interior rows.
 const bright=y=>{
  let count=0,total=0
  for(let x=Math.floor(w*.12);x<Math.ceil(w*.88);x++){
   const i=(y*w+x)*4;total++
   if(data[i+3]>=250&&Math.min(data[i],data[i+1],data[i+2])>=185)count++
  }
  return count/total>=.65
 }
 if([.06,.25,.5,.75,.94].filter(f=>bright(Math.min(bottom-1,Math.floor(top+(bottom-top)*f)))).length<4)return null
 const pad=Math.max(2,Math.ceil(h*.008))
 return {top:Math.max(0,top-pad),bottom:Math.min(h,bottom+pad)}
}
