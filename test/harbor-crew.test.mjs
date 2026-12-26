import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from '../server.mjs'
import {mkdtempSync,rmSync} from 'node:fs'
import {join,sep} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {view,move,settle} from '../harbor/rules.mjs'
for(let n=5;n<=15;n++)test('潮汐 '+n+' 人三轮托管',()=>{
 const r={phase:'lobby',players:Array.from({length:n},(_,i)=>({name:String(i)}))}
 const act=(i,cmd,targets=[])=>move(r,i,{step:r.step,cmd,targets})
 act(0,'start')
 assert.equal(new Set(r.players.map(x=>x.role)).size,n)
 for(let day=1;day<=3;day++){
  for(const [i,p] of r.players.entries()){
   const t=view(r,i).task
   const others=r.players.map((_,j)=>j).filter(j=>j!==i)
   const target=r.players.findIndex(p=>p.role===7?false:p.role!==3&&p.role!==6)
   act(i,'act',[3,7].includes(p.role)&&t.count?[target]:p.role===6?[r.players.findIndex(p=>p.role===2)]:others.slice(0,t.count))
  }
  assert.equal(r.phase,'review')
  settle(r,null,null,r.deadline)
  assert.equal(r.phase,'day')
  act(0,'vote')
  const villain=r.players.findIndex(p=>p.role===7)
  move(r,0,{step:r.step,cmd:'nominate',j:villain})
  while(r.ballot)move(r,r.ballot.order[0],{step:r.step,cmd:'cast',yes:day===3})
  act(0,'endDay')
 }
 assert.match(r.winner,/明方/)
})
for(let size=5;size<=15;size++)test(size+' 人并发联机与一次性主持授权',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'crew-'))
 const s=createServer({dataDir:pathToFileURL(dir+sep)})
 await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve))
 t.after(()=>{s.close();rmSync(dir,{recursive:true,force:true})})
 let code
 const call=async(data,path='room')=>(await fetch('http://127.0.0.1:'+s.address().port+'/harbor/'+path,{method:'POST',body:JSON.stringify({protocol:1,code,...data})})).json()
 const a=await call({cmd:'create',name:'房主'})
 code=a.code
 const host=(cmd,step,extra)=>call({token:a.token,cmd,step,...extra})
 const b=await host('mode',a.step,{fixed:true})
 assert.ok((await host('start',b.step)).error)
 const c=await host('mode',b.step,{fixed:false})
 const {ticket}=await host('invite',c.step)
 const desk=(cmd,extra)=>call({cmd,session:'trial-session-0001',...extra},'desk')
 const {grant}=await desk('claim',{ticket})
 assert.ok(grant)
 assert.ok((await desk('claim',{ticket})).error)
 const others=await Promise.all(Array.from({length:size-1},(_,i)=>call({cmd:'join',name:'测试'+i})))
 assert.ok(others.every(x=>x.token))
 if(size===15)assert.ok((await call({cmd:'join',name:'超员'})).error)
 let current=await host('sync')
 await Promise.all([a,...others].map(x=>call({cmd:'prepare',token:x.token,step:current.step,lobbyRev:current.lobbyRev})))
 await host('start',current.step)
 const state=await desk('attach',{grant})
 assert.equal(state.players.length,size)
 const tokens=[a,...others].map(x=>x.token)
 const states=await Promise.all(tokens.map(token=>call({cmd:'sync',token})))
 assert.ok(states.every(x=>!x.grant&&!x.invite&&!x.players.some(p=>p.role)))
 await Promise.all(states.map((x,i)=>call({cmd:'act',step:x.step,token:tokens[i],targets:tokens.map((_,j)=>j).filter(j=>j!==x.me).slice(0,x.task.count)})))
 const {job}=await desk('read',{grant})
 assert.ok(job)
 await desk('judge',{grant,id:job.id,values:job.choices.map(q=>q.auto),reason:'接管'})
 current=await host('sync')
 assert.equal(current.phase,'day')
 const replacement=await host('invite',current.step)
 assert.ok((await desk('read',{grant})).error)
 const fresh=await desk('claim',replacement)
 assert.ok(fresh.grant)
 await host('revoke',current.step)
 assert.ok((await desk('attach',fresh)).error)
})

test('5–15 人共 2200 次发牌互斥',()=>{
 for(let n=5;n<=15;n++)for(let k=0;k<200;k++){
  const r={phase:'lobby',players:Array.from({length:n},(_,i)=>({name:String(i)}))}
  move(r,0,{cmd:'start',step:r.step})
  const all=[...r.players.map(p=>p.role),...r.bluffs,...(n>=6?[r.mask]:[])]
  assert.ok(all.every(Number.isInteger))
  assert.equal(new Set(all).size,all.length)
  assert.equal(r.bluffs.length,n>=7?3:0)
  r.players.forEach((p,i)=>{if(p.role!==7)assert.equal(view(r,i).identity.bluffs,undefined)})
 }
})
