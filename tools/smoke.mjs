import {spawn} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import {once} from 'node:events'
import {createServer} from 'node:net'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'
delete process.env.D1_API_TOKEN
delete process.env.RENDER_EXTERNAL_URL
process.env.HARBOR_D1='0'
const {createGateway}=await import('../gateway.mjs')
const dir=mkdtempSync(join(tmpdir(),'hub-smoke-'))
const probe=createServer()
probe.listen(0,'127.0.0.1')
await once(probe,'listening')
const rosePort=probe.address().port
await new Promise(resolve=>probe.close(resolve))
const cwd=new URL('../rose-app/',import.meta.url)
const child=spawn(process.execPath,['release/server.cjs'],{cwd,windowsHide:true,stdio:'inherit',
 env:{...process.env,PORT:String(rosePort),BLADES_ACCOUNTS_FILE:join(dir,'accounts.json')}})
let gateway
try{
 for(let i=0;i<80;i++){
  assert.equal(child.exitCode,null,'白蔷薇服务启动失败')
  const s=await fetch('http://127.0.0.1:'+rosePort+'/games',{signal:AbortSignal.timeout(1000)}).catch(()=>null)
  if(s?.ok)break
  await sleep(200)
 }
 gateway=createGateway({rosePort,dataDir:pathToFileURL(dir+sep)})
 gateway.listen(0,'127.0.0.1')
 await once(gateway,'listening')
 const base='http://127.0.0.1:'+gateway.address().port
 for(const path of ['/healthz','/api/version','/games','/rose/','/dream/','/cipher/','/harbor/']){
  const res=await fetch(base+path,{signal:AbortSignal.timeout(5000)})
  assert.equal(res.status,200,path)
  await res.arrayBuffer()
 }
 const test=spawn(process.execPath,['--import','tsx','scripts/smoke-online.ts'],{cwd,windowsHide:true,stdio:'inherit',timeout:90000,
  env:{...process.env,SMOKE_ORIGIN:base,SMOKE_PLAYERS:'5,10'}})
 assert.equal((await once(test,'exit'))[0],0,'白蔷薇联机验证失败')
}finally{
 gateway?.closeAllConnections();gateway?.close()
 if(child.exitCode===null&&child.signalCode===null){const closed=once(child,'exit');child.kill();await closed}
 rmSync(dir,{recursive:true,force:true,maxRetries:3})
}
