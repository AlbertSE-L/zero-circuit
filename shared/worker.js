// The server injects the current resource list. Never cache requests for room state.
const prefix='offline:'+pack.scope+':',shellName=prefix+pack.version,artName=prefix+'cards'
const full=p=>new URL(p,self.registration.scope).href
const key=f=>full(f.path)+'?revision='+f.hash
async function valid(res,f){
 if(!res?.ok)return false
 const digest=await crypto.subtle.digest('SHA-256',await res.clone().arrayBuffer())
 return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')===f.hash
}
async function fetchFile(cache,f){
 const res=await fetch(full(f.path),{cache:'no-store',signal:AbortSignal.timeout(30000)})
 if(!await valid(res,f))throw Error('资源版本不一致，请刷新')
 await cache.put(key(f),res.clone())
 return res
}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(shellName)
 for(const f of pack.shell){
  const hit=await caches.match(key(f))
  if(await valid(hit,f))await cache.put(key(f),hit)
  else await fetchFile(cache,f)
 }
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const n of await caches.keys())if(n.startsWith(prefix)&&n!==shellName&&n!==artName)await caches.delete(n)
 const art=await caches.open(artName),keep=new Set(pack.cards.map(key))
 for(const req of await art.keys())if(!keep.has(req.url))await art.delete(req)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url)
 if(e.request.method!=='GET'||url.origin!==location.origin)return
 const path=url.pathname.slice(new URL(self.registration.scope).pathname.length)
 if(!url.href.startsWith(self.registration.scope))return
 const shell=pack.shell.find(f=>f.path===(path||'index.html'))
 const file=shell||pack.cards.find(f=>f.path===path)
 if(!file)return
 e.respondWith((async()=>{
  const cache=await caches.open(shell?shellName:artName)
  const hit=await cache.match(key(file))
  if(hit)return hit
  try{return await fetchFile(cache,file)}catch{return fetch(e.request)}
 })())
})
self.addEventListener('message',e=>{
 const port=e.ports[0],cmd=e.data
 if(!port)return
 e.waitUntil((async()=>{
  if(cmd==='clear')await caches.delete(artName)
  const art=await caches.open(artName),shell=await caches.open(shellName)
  let done=0
  const report=finished=>port.postMessage({done,total:pack.cards.length,finished,version:pack.version,bytes:pack.cards.reduce((a,f)=>a+f.size,0)})
  if(cmd==='download'||cmd==='verify'){
   for(const f of pack.shell)if(!await valid(await shell.match(key(f)),f))await fetchFile(shell,f)
  }
  const todo=pack.cards.slice()
  async function run(){
   while(todo.length){
    const f=todo.shift()
    const hit=await art.match(key(f))
    if(hit&&(cmd==='status'||await valid(hit,f)))done++
    else if(cmd==='download'){await fetchFile(art,f);done++}
    if(cmd==='download')report(false)
   }
  }
  await Promise.all([run(),run(),run()])
  report(true)
 })().catch(()=>port.postMessage({error:'未完成，请检查网络或存储空间后续传'})))
})
