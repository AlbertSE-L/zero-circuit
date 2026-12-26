import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from '../server.mjs'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
test('暮港：八人并发、私密视野、控制台失联、重启托管、旧裁决与房主重开',async t=>{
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
 await prepare()
 const first=await send(0,'start',{step})
 const states=await Promise.all(seats.map((_,i)=>send(i,'sync')))
 for(const s of states){
  assert.ok(!s.job&&!s.audit&&!s.decoy&&!s.recap)
  assert.ok(s.players.every(p=>!p.role&&!p.token&&!p.mail))
 }
 const actions=states.map((s,i)=>({step:s.step,targets:Array.from({length:s.task.count},(_,n)=>(i+n+1)%8),op:String(i).padStart(32,'0')}))
 await Promise.all(actions.map((a,i)=>send(i,'act',a)))
 assert.equal((await send(0,'act',actions[0])).phase,'review')
 const {job}=await desk('read')
 assert.ok((await desk('judge',{id:job.id,values:['!'],reason:'bad'})).error)
 await close()
 await start()
 await delay(700)
 const recovery=await send(0,'sync')
 assert.ok(recovery.disconnected&&recovery.review.deadline>Date.now()+100000)
 assert.ok((await send(1,'fallback',{step:recovery.step})).error)
 await send(0,'fallback',{step:recovery.step})
 const saved=JSON.parse(readFileSync(join(dir,'harbor',code+'.json')))
 assert.equal(saved.phase,'day')
 assert.equal(saved.audit.length,1)
 assert.equal(saved.online,false)
 assert.equal((await send(4,'sync')).review,undefined)
 await desk('attach')
 assert.ok((await desk('judge',{id:job.id,values:[],reason:'late'})).error)
 const lobby=await send(0,'again',{step:saved.step});assert.equal(lobby.phase,'lobby');await prepare();const again=await send(0,'start',{step:lobby.step})
 assert.equal(again.night,1);assert.notEqual(again.step,first.step)
 assert.ok((await send(1,'act',{step:first.step,targets:[]})).error)
 const kick=await send(0,'kick',{step:again.step,j:1})
 assert.equal(kick.players.length,7);assert.equal(kick.phase,'lobby')
 assert.ok((await send(1,'sync')).error)
})
