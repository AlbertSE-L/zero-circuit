import test from 'node:test'
import assert from 'node:assert/strict'
import {move,view,settle} from '../harbor/tb.mjs'
const act=(r,targets)=>move(r,r.turn,{step:r.step,cmd:'act',targets})
test('G06 two poisoned nights, recovery, validation, privacy and sober refresh',()=>{
 let r={phase:'night',players:[17,18,4,11,21,14,0,1,2,3].map(role=>({role,mask:7,mail:[]})),
 night:1,turn:0,queue:[1],bluffs:[8,9,10],deaths:[],log:[],audit:[],online:true}
 act(r,[1]);assert.equal(r.job.kind,'book')
 assert.throws(()=>settle(r,['编辑快照'],'非法',{a:1,c:3,flag:'swap'}))
 assert(!r.audit.length)
 settle(r,['编辑快照'],'互换',{a:2,c:3,flag:'swap'})
 r=JSON.parse(JSON.stringify(r))
 assert.match(view(r,1).grimoire[2],/士兵/)
 assert.equal(r.players[2].role,4)
 for(let i=0;i<10;i++){
  const v=view(r,i)
  assert(!v.spyHistory&&!v.job&&!v.audit)
  if(i!==1)assert(!v.grimoire)
 }
 act(r,[]);assert(!view(r,1).grimoire)
 function next(x){
  Object.assign(r,{night:r.night+1,phase:'night',turn:0,queue:[1]})
  act(r,[x])
 }
 r.players[3].dead=true
 next(1);assert.match(r.job.data.preview[3],/共情者 已死亡/)
 settle(r,['沿用快照'],'保持')
 assert(!r.spyHistory[0].lines[3].includes('死亡'))
 act(r,[]);next(2);assert(!r.job)
 assert.match(view(r,1).grimoire[2],/共情者 中毒/)
 assert.equal(r.spyHistory.length,3)
 move(r,0,{cmd:'stop',step:r.step});assert(!r.spyHistory)
})
