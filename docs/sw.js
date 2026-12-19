const prefix='bilanlocal-'+self.registration.scope+'-',name=prefix+'86ab03dcab97c5'
const paths=['./index.html','./app.webmanifest','./icon-192.png','./icon-512.png']
self.addEventListener('install',event=>event.waitUntil(caches.open(name).then(c=>c.addAll(paths)).then(()=>self.skipWaiting())))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==name)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const req=event.request
 const url=new URL(req.url)
 if(req.method!=='GET')return
 const clean=new URL(req.url);clean.search='';clean.hash=''
 const path=clean.href===self.registration.scope?'./index.html':paths.find(p=>new URL(p,self.registration.scope).href===clean.href)
 if(!path)return
 const cached=()=>caches.open(name).then(c=>c.match(path))
 // Navigations read the latest public release online, with a cached fallback offline.
 // A version query also bypasses static caches.
 if(req.mode==='navigate'||url.search)event.respondWith(fetch(req,{cache:'no-store'}).catch(()=>cached().then(r=>r||Response.error())))
 else event.respondWith(cached().then(r=>r||fetch(req)))
})
