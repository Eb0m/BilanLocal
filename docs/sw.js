const prefix='bilanlocal-'+self.registration.scope+'-',name=prefix+'b3b463196505b3'
const paths=['./index.html','./app.webmanifest','./icon-192.png','./icon-512.png']
self.addEventListener('install',event=>event.waitUntil(caches.open(name).then(c=>c.addAll(paths)).then(()=>self.skipWaiting())))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==name)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const req=event.request
 const url=new URL(req.url)
 if(req.method!=='GET'||url.search)return
 const path=req.url===self.registration.scope?'./index.html':paths.find(p=>new URL(p,self.registration.scope).href===req.url)
 if(path)event.respondWith(caches.open(name).then(c=>c.match(path)).then(r=>r||fetch(req)))
})
