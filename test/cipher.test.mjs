import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from '../server.mjs'
import {mkdtempSync,rmSync} from 'node:fs'
import {join,sep} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
test('密语档案 16人并发、密钥隔离、重启与重复翻牌',async ctx=>{
 const dir=mkdtempSync(join(tmpdir(),'cipher-'))
 let server
 async function start(){
  server=createServer({dataDir:pathToFileURL(dir+sep)})
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 }
 await start()
 ctx.after(()=>{server.close();rmSync(dir,{recursive:true,force:true})})
 const call=async body=>{
  const res=await fetch('http://127.0.0.1:'+server.address().port+'/cipher/room',{method:'POST',body:JSON.stringify({protocol:1,...body})})
  return res.json()
 }
 const seats=[]
 for(let n=0;n<16;n++){
  const {code,token}=await call({cmd:n?'join':'create',code:seats[0]?.code,name:'测试'+n})
  assert.ok(token);seats.push({code,token})
 }
 const send=(i,cmd,data={})=>call({...seats[i],cmd,...data})
 let {step}=await send(0,'sync')
 const prepare=async()=>{const state=await send(0,'sync');await Promise.all(seats.map((_,i)=>send(i,'prepare',{step:state.step,lobbyRev:state.lobbyRev})))}
 await prepare()
 const a=await send(0,'start',{step}),t=a.turn
 assert.equal(new Set(a.words).size,25)
 const clue=await send(t,'clue',{word:'远航',n:2,step:a.step})
 const ids=Array.from({length:7},(_,i)=>i*2+2+t)
 const states=await Promise.all(ids.map(i=>send(i,'sync')))
 assert.ok(states.every(s=>s.colors.every(c=>c===null)))
 const k=clue.colors.indexOf(t)
 await Promise.all(ids.map((i,n)=>send(i,'mark',{step:clue.step,k,rev:states[n].rev})))
 assert.equal((await send(ids[0],'sync')).players.filter(p=>p.marks.length).length,7)
 for(const i of [t,1-t,3-t])assert.ok((await send(i,'sync')).players.every(p=>!p.marks.length))
 const op='a'.repeat(32)
 const flip=()=>send(ids[0],'flip',{step:clue.step,k,op})
 const [one,two]=await Promise.all([flip(),flip()])
 assert.equal(one.v,two.v);assert.equal(one.guesses,2)
 assert.ok((await send(ids[0],'flip',{step:clue.step,k})).error)
 await new Promise(resolve=>server.close(resolve));await start()
 assert.equal((await send(ids[0],'sync',{checkOp:op})).confirmed,true)
 const done=await send(ids[0],'flip',{step:one.step,k:clue.colors.indexOf(3)})
 assert.equal(done.winner,1-t)
 const again=await send(0,'again',{step:done.step})
 assert.equal(again.phase,'lobby');await prepare();assert.equal((await send(0,'start',{step:again.step})).turn,1-t);again.step=(await send(0,'sync')).step
 const kick=await send(0,'kick',{j:1,step:again.step})
 assert.equal(kick.phase,'lobby');assert.ok((await send(1,'sync')).error)
 await prepare()
 assert.equal((await send(0,'start',{step:kick.step})).phase,'clue')
})

