import test from 'node:test'
import assert from 'node:assert/strict'
import {letterboxBounds} from '../src/image-layout.js'
function raster(w=100,h=200,top=40,bottom=160){
 const data=new Uint8ClampedArray(w*h*4)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=(y*w+x)*4,v=y>=top&&y<bottom?248:0
   data[i]=data[i+1]=data[i+2]=v;data[i+3]=255
 }
 return {data,width:w,height:h}
}
test('Only large black bands on both edges are trimmed, with padding',()=>{
 assert.deepEqual(letterboxBounds(raster()),{top:38,bottom:162})
 assert.equal(letterboxBounds(raster(100,200,0,160)),null)
 assert.equal(letterboxBounds(raster(100,200,1,199)),null)
 assert.equal(letterboxBounds(raster(100,200,0,200)),null)
 assert.equal(letterboxBounds(raster(100,200,100,100)),null)
})
test('Keep any visible edge content and reject dark photos or transparent margins',()=>{
 const image=raster();image.data[0]=255
 assert.equal(letterboxBounds(image),null)
 const dark=raster()
 for(let i=0;i<dark.data.length;i+=4)if(dark.data[i]>0)dark.data[i]=dark.data[i+1]=dark.data[i+2]=100
 assert.equal(letterboxBounds(dark),null)
 const transparent=raster();transparent.data[3]=0
 assert.equal(letterboxBounds(transparent),null)
})
