import test from 'node:test'
import assert from 'node:assert/strict'
import {move,view,settle} from '../harbor/rules.mjs'
test('顺位投票、遗票保留与消耗、同票无放逐、9人存活需5票',()=>{
 const r={phase:'day',players:Array.from({length:10},(_,i)=>({role:i,dead:i===0})),signals:3,log:[],night:2}
 const send=(i,cmd,b={})=>move(r,i,{cmd,step:r.step,...b})
 send(0,'vote')
 assert.equal(view(r,1).threshold,5)
 assert.throws(()=>send(0,'nominate',{j:2}))
 send(1,'nominate',{j:8})
 assert.deepEqual(r.ballot.order,[9,0,1,2,3,4,5,6,7,8])
 assert.throws(()=>send(1,'cast',{yes:true}))
 while(r.ballot){const i=r.ballot.order[0];send(i,'cast',{yes:i>=1&&i<=5})}
 assert.ok(!r.players[0].spent)
 assert.throws(()=>send(1,'nominate',{j:9}))
 assert.throws(()=>send(2,'nominate',{j:8}))
 send(2,'nominate',{j:9})
 while(r.ballot){const i=r.ballot.order[0];send(i,'cast',{yes:i<=4})}
 assert.ok(r.players[0].spent)
 send(3,'nominate',{j:4})
 assert.ok(!r.ballot.order.includes(0))
 while(r.ballot)send(r.ballot.order[0],'cast',{yes:false})
 send(0,'endDay')
 assert.equal(r.ban,null);assert.equal(r.signals,3)
 assert.equal(r.players[0].spent,true)
})

test('港灯熄灭后继续守夜，重复空票不会变负数，放逐熄灯人仍获胜',()=>{
 const r={phase:'day',players:[1,2,3,6,7].map(role=>({role,mail:[],dead:false})),signals:1,log:[],audit:[],night:1}
 const send=(i,cmd,b={})=>move(r,i,{cmd,step:r.step,...b})
 for(let n=0;n<2;n++){
  send(0,'vote');send(0,'endDay')
  assert.equal(r.signals,0);assert.equal(r.phase,'night')
  const targets=[[],[0,2],[1],[4],[0]]
  targets.forEach((targets,i)=>send(i,'act',{targets}))
  settle(r,null,null,r.deadline)
  assert.equal(r.phase,'day');assert.equal(r.signals,0)
 }
 send(0,'vote');send(0,'nominate',{j:4})
 while(r.ballot)send(r.ballot.order[0],'cast',{yes:true})
 send(0,'endDay');assert.match(r.winner,/明方/)
})
