import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from '../server.mjs'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
test('辅助主持跨服务重启恢复私密草稿和待办',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'harbor-'))
 let server,base
 async function start(){
  server=createServer({dataDir:pathToFileURL(dir+sep)})
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  base='http://127.0.0.1:'+server.address().port+'/harbor/'
 }
 const close=()=>new Promise(ok=>server.close(ok))
 await start()
 t.after(async()=>{await close();rmSync(dir,{recursive:true,force:true})})
 let code
 const call=async(body,path='room')=>(await fetch(base+path,{method:'POST',body:JSON.stringify({protocol:1,code,...body})})).json()
 const seats=[]
 for(let i=0;i<8;i++){
  const p=await call({cmd:i?'join':'create',name:'玩家'+i})
  code=p.code;seats.push(p.token)
 }
 const send=(i,cmd,data)=>call({token:seats[i],cmd,...data})
 const key=readFileSync(join(dir,'harbor','desk.key'),'utf8').trim()
 const session='testing-session-01'
 const desk=(cmd,extra)=>call({key,session,cmd,...extra},'desk')
 assert.ok((await desk('attach',{key:seats[0]})).error)
 await desk('attach')
 assert.ok((await desk('attach',{session:'another-session-01'})).error)
 const {step}=await send(0,'sync')
 const prepare=async()=>{const r=await send(0,'sync');await Promise.all(seats.map((_,i)=>send(i,'prepare',{step:r.step,lobbyRev:r.lobbyRev})))}

 const mode=await send(0,'hosting',{step,hosting:'ai'})
 await prepare()
 await send(0,'start',{step:mode.step})
 const original=await desk('read')
 assert(original.draft)
 await close();await start()
 const restored=await desk('attach')
 assert.deepEqual(restored.draft,original.draft)
 const night=await desk('setup',{step:restored.step,op:'confirm'})
 assert.equal(night.phase,'night')
 await send(1,'ask',{step:night.step,text:'测试内容'})
 await close();await start()
 const pending=await desk('attach')
 assert.equal(pending.threads[0].messages[0].text,'测试内容')
 assert.equal((await send(0,'sync')).inbox.length,0)
 const answer=await desk('respond',{id:pending.threads[0].id,index:1,op:'close',text:'收到'})
 assert(answer.threads[0].closed)
 assert.equal((await send(1,'sync')).inbox[0].messages[1].text,'收到')
})
