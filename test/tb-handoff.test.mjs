import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from '../server.mjs'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
test('standard desk lease loss, handoff, restart, reset and stale receipts',async t=>{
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
  const p=await call({cmd:i?'join':'create',edition:'trouble-brewing',name:'QA'+i})
  code=p.code;seats.push(p.token)
 }
 const send=(i,cmd,data)=>call({token:seats[i],cmd,...data})
 const sync=()=>send(0,'sync')
 const joinDesk=async session=>{
  const {ticket}=await send(0,'invite',{step:(await sync()).step})
  const {grant}=await call({cmd:'claim',ticket},'desk')
  const desk=(cmd,data={})=>call({grant,session,cmd,...data},'desk')
  assert(!(await desk('attach')).error)
  return desk
 }
 const first=await joinDesk('first-desk-session')
 const startGame=async()=>{
  const {step,lobbyRev}=await sync()
  for(let i=0;i<seats.length;i++)assert(!(await send(i,'prepare',{step,lobbyRev})).error)
  return send(0,'start',{step})
 }
 let state=await startGame()
 await first('setup',{step:state.step,op:'edit',deck:[3,4,11,10,9,16,17,21],bluffs:[5,6,7],mask:null,decoy:0})
 const night=await first('setup',{step:(await first('read')).step,op:'confirm'})
 const op='a'.repeat(32)
 await send(6,'act',{step:night.step,targets:[1],op})
 const before=await first('read')
 assert(before.audit.length&&before.job)
 await send(2,'ask',{step:before.step,text:'private-test'})
 let thread=(await first('read')).threads[0]
 await first('respond',{id:thread.id,index:1,op:'close',text:'private-reply'})
 await delay(15600)
 assert((await sync()).disconnected)
 const second=await joinDesk('replacement-session')
 assert((await first('read')).error)
 await close();await start()
 const after=await second('attach')
 assert.equal(after.job.id,before.job.id)
 assert.deepEqual(after.audit,before.audit)
 assert.equal(after.threads[0].messages.length,2)
 const choice={id:after.job.id,values:['0'],reason:'desk-only'}
 const day=await second('judge',choice)
 assert.equal(day.phase,'day')
 assert((await second('judge',choice)).error)
 const updated=await second('policy',{version:day.policyVersion,step:day.step,shot:true,virgin:false})
 assert(updated.policy.shot)
 assert((await send(0,'declare',{actor:3,target:7,kind:'slay',step:day.step})).error)
 const n=await send(0,'vote',{step:day.step})
 const vote=await send(1,'nominate',{j:0,step:n.step})
 assert(vote.ballot)
 const lobby=await send(0,'stop',{step:vote.step})
 assert.equal(lobby.phase,'lobby')
 const clean=await second('read')
 assert(!clean.policy&&!clean.job&&!clean.audit.length&&!clean.threads.length&&!clean.lastEnd.completed)
 assert(!JSON.stringify(clean).includes('private-test'))
 const swap=await send(1,'swap',{j:2,step:lobby.step})
 assert.equal((await send(2,'accept',{step:swap.step})).me,1)
 state=await startGame()
 assert.equal(state.gameNo,2)
 assert((await send(0,'vote',{step:day.step})).error)
 assert.equal((await send(6,'act',{step:night.step,targets:[1],op})).phase,'setup')
 assert.equal((await sync()).step,state.step)
})
