import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from '../server.mjs'
import {mkdtempSync,rmSync} from 'node:fs'
import {join,sep} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
test('梦境回廊 12人并发、重连、隐藏投票与全局轮换',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'dream-'))
 let server
 async function start(){
  server=createServer({dataDir:pathToFileURL(dir+sep)})
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 }
 await start()
 t.after(()=>{server.close();rmSync(dir,{recursive:true,force:true})})
 const call=async body=>{
  const res=await fetch('http://127.0.0.1:'+server.address().port+'/dream/room',{method:'POST',body:JSON.stringify({protocol:1,...body})})
  return res.json()
 }
 const a=await call({cmd:'create',name:'测试0'})
 const seats=[a]
 for(let i=1;i<12;i++)seats.push(await call({cmd:'join',code:a.code,name:'测试'+i}))
 const ask=(i,cmd,step,card)=>call({cmd,step,card,code:a.code,token:seats[i].token})
 const all=()=>Promise.all(seats.map((_,i)=>ask(i,'sync')))
 const prepare=async()=>{const state=await ask(0,'sync');await Promise.all(seats.map(x=>call({cmd:'prepare',token:x.token,code:a.code,lobbyRev:state.lobbyRev,step:state.step})))}
 await prepare()
 let state=await ask(0,'start',(await ask(0,'sync')).step)
 const first=state.lead,leads=new Set()
 for(let n=0;n<12;n++){
  const ps=await all(),l=state.lead
  leads.add(l)
  assert.equal(new Set(ps.flatMap(p=>p.hand)).size,72)
  const others=ps.filter(p=>p.me!==l)
  const h=await ask(l,'hint',state.step,ps[l].hand[0])
  assert.equal(h.phase,'pick')
  const results=await Promise.all(others.map(p=>ask(p.me,'pick',h.step,p.hand[0])))
  assert(results.every(p=>!p.error))
  if(!n){await new Promise(resolve=>server.close(resolve));await start()}
  const v=await ask(l,'sync')
  assert.equal(v.phase,'vote')
  assert(v.gallery.every(g=>!('owner' in g)))
  assert(v.players.every(p=>!('vote' in p)))
  assert((await ask(others[0].me,'vote',v.step,others[0].hand[0])).error)
  const votes=await Promise.all(others.map((p,j)=>ask(p.me,'vote',v.step,j<5?v.own:others[0].hand[0])))
  assert(votes.every(p=>!p.error))
  const s=await ask(l,'sync')
  assert.equal(s.phase,'reveal')
  assert.equal(s.players[l].gain,4)
  assert.equal(s.players[others[0].me].gain,6)
  state=await ask(0,'next',s.step)
 }
 assert.equal(state.phase,'end')
 assert.equal(leads.size,12)
 const lobby=await ask(0,'again',state.step);assert.equal(lobby.phase,'lobby');await prepare();assert.notEqual((await ask(0,'start',lobby.step)).lead,first)
})

test('梦境回廊 6 人：回执丢失、重复操作、跨阶段拒绝',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'dream-'))
 const server=createServer({dataDir:pathToFileURL(dir+sep)})
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 t.after(()=>{server.close();rmSync(dir,{recursive:true,force:true})})
 const url='http://127.0.0.1:'+server.address().port+'/dream/room'
 let code
 const send=async(cmd,player={},data={})=>(await fetch(url,{method:'POST',body:JSON.stringify({protocol:1,code,cmd,token:player.token,...data})})).json()
 const a=await send('create',{},{name:'房主'});code=a.code
 const seats=[a]
 for(let i=1;i<6;i++)seats.push(await send('join',{},{name:'座位'+i}))
 await Promise.all(seats.map(p=>send('prepare',p,{step:seats.at(-1).step})))
 const s=await send('start',a,{step:seats.at(-1).step})
 const lead=seats[s.lead],hand=(await send('sync',lead)).hand
 const op='1'.repeat(32),payload={op,step:s.step,card:hand[0]}
 const h=await send('hint',lead,payload)
 assert.equal(h.phase,'pick')
 assert.equal((await send('sync',lead,{checkOp:op})).confirmed,true)
 assert.equal((await send('hint',lead,payload)).v,h.v)
 const old=await send('sync',seats[(s.lead+1)%6])
 await send('abort',a,{step:h.step})
 assert.match((await send('pick',seats[old.me],{step:h.step,card:old.hand[0]})).error,/过期/)
 assert.equal((await send('sync',a)).phase,'lobby')
})
