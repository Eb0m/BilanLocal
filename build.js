import {build} from 'esbuild'
import {readFileSync as read, writeFileSync as save, mkdirSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {Resvg} from '@resvg/resvg-js'
const load=path=>read(path,'utf8')
const lib=path=>load('node_modules/'+path)
const compressed=str=>gzipSync(str,{level:9}).toString('base64')
const assets={
 pdf:compressed(lib('pdfjs-dist/legacy/build/pdf.min.mjs')),
 pdfWorker:compressed(lib('pdfjs-dist/legacy/build/pdf.worker.min.mjs')),
 // Tesseract.js 6.0.1 expects a string on initialize even when loadLanguage receives embedded bytes.
 ocr:compressed(`self.addEventListener('message',({data:m})=>{
 if(m.action==='initialize'&&Array.isArray(m.payload.langs))m.payload.langs=m.payload.langs.map(l=>l.code).join('+')
 });\n`+lib('tesseract.js-core/tesseract-core-lstm.wasm.js')+'\n;\n'+lib('tesseract.js/dist/worker.min.js')),
 fra:read('node_modules/@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz').toString('base64')
}
const licenses=['pdfjs-dist/LICENSE','tesseract.js/LICENSE.md','tesseract.js-core/LICENSE','tesseract.js/dist/tesseract.min.js.LICENSE.txt','tesseract.js/dist/worker.min.js.LICENSE.txt','fflate/LICENSE'].map(p=>p+'\n'+lib(p)).join('\n\n')
const code=await build({entryPoints:['src/app.js'],bundle:true,write:false,format:'iife',target:'es2022',minify:true,plugins:[{name:'embed',setup(b){
 b.onLoad({filter:/src\/read\.js$/},args=>({contents:load(args.path).replace('/*BINARY*/{}',()=>JSON.stringify(assets))}))
}}],define:{LICENSES:JSON.stringify(licenses)}})
const themeCode=await build({stdin:{contents:`import {browserAppearance} from './theme.js'; window.__bilanAppearance=browserAppearance()`,resolveDir:process.cwd()+'/src'},bundle:true,write:false,format:'iife',target:'es2022',minify:true})
const svg=load('src/icon.svg')
const page=load('src/index.html').replaceAll('ICONURL','data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64')).replace('/*THEME*/',()=>themeCode.outputFiles[0].text).replace('/*STYLE*/',()=>load('src/style.css')).replace('<!--ART-->',()=>load('src/art.svg')).replace('/*APP*/',()=>code.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
mkdirSync('docs',{recursive:true})
save('BilanLocal.html',page)
const web=page.replace('<!--INSTALL-->','<link rel="manifest" href="./app.webmanifest"><link rel="apple-touch-icon" href="./icon-192.png">')
save('docs/index.html',web)
save('docs/.nojekyll','')
const icons=[192,512].map(size=>{
 const src='icon-'+size+'.png'
 save('docs/'+src,new Resvg(svg,{fitTo:{mode:'width',value:size}}).render().asPng())
 return {src,type:'image/png',sizes:size+'x'+size}
})
const manifest=JSON.stringify({name:'BilanLocal',short_name:'BilanLocal',lang:'fr',start_url:'./',scope:'./',display:'standalone',background_color:'#f6f9ff',theme_color:'#2258e5',icons})
save('docs/app.webmanifest',manifest)
save('docs/sw.js',load('src/sw.js').replace('VERSION',createHash('sha256').update(web+manifest).digest('hex').slice(0,14)))
console.log('BilanLocal prêt · '+(web.length/1e6).toFixed(2)+' Mo')
