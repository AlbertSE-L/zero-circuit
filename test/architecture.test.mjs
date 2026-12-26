import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,sep} from 'node:path'
import {pathToFileURL} from 'node:url'
test('six internal entry points share the main service and expose no server modules',async t=>{
 delete process.env.D1_API_TOKEN
 const {createServer}=await import('../server.mjs')
 const dir=mkdtempSync(join(tmpdir(),'hub-audit-'))
 const server=createServer({dataDir:pathToFileURL(dir+sep)})
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
 t.after(async()=>{await new Promise(ok=>server.close(ok));rmSync(dir,{recursive:true,force:true})})
 const get=path=>fetch('http://127.0.0.1:'+server.address().port+path)
 const version=await (await get('/api/version')).json()
 assert.equal(version.version,JSON.parse(readFileSync(new URL('../package.json',import.meta.url))).version)
 const created=await (await fetch('http://127.0.0.1:'+server.address().port+'/dream/room',{method:'POST',body:JSON.stringify({protocol:1,cmd:'create',name:'测试'})})).json()
 const saved=JSON.parse(readFileSync(join(dir,'dream',created.code+'.json')))
 assert.equal(saved.format.save,version.save)
 assert.equal(saved.format.game,'dream')
 for(const path of ['/circuit','/gang/','/avalon/','/dream/','/cipher/','/harbor/']){
  const res=await get(path);assert.equal(res.status,200,path);assert.match(res.headers.get('content-type'),/html/)
  await res.text()
 }
 for(const path of ['/harbor/handler.mjs','/shared/rooms.mjs','/rose/','/server.mjs'])assert.equal((await get(path)).status,404,path)
 for(const [,p] of readFileSync(new URL('../docs/architecture.md',import.meta.url),'utf8').matchAll(/\]\((.*?)\)/g))readFileSync(new URL(p,import.meta.url))
})
