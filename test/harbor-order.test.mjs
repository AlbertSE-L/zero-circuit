import test from 'node:test'
import assert from 'node:assert/strict'
import {move,settle} from '../harbor/rules.mjs'
function play(poison){
 const r={players:Array.from({length:8},(_,i)=>({name:String(i)})),phase:'lobby'}
 move(r,0,{cmd:'start'})
 r.hosting='ai';r.night=2
 r.players.forEach((p,i)=>{p.role=i;p.mask=i===5?1:null})
 for(const i of [2,3,7,1,0,5,4,6])move(r,i,{cmd:'act',step:r.step,targets:({2:[0,1],3:[2],7:[2],6:[poison]})[i]||[]})
 return r
}
test('poison suppresses protection before attack; deceased reader gets no result',()=>{
 const r=play(3)
 assert(r.players[2].dead)
 assert(![...r.job.fixed,...r.job.choices].some(q=>q.i===2))
 assert.equal(r.deadline,null)
 const saved=JSON.parse(JSON.stringify(r))
 saved.online=true
 settle(saved,saved.job.choices.map(q=>q.auto),'校对',Date.now()+200000)
 assert.equal(saved.players[2].mail.length,0)
 assert.throws(()=>settle(saved,null,null))
 assert.equal(saved.events.filter(e=>e.type==='death').length,1)
})
test('active guard blocks attack and poisoned reader goes to review',()=>{
 const r=play(2)
 assert(!r.players[2].dead&&r.job.blocked)
 assert(r.job.choices.some(q=>q.i===2&&q.reason==='中毒'))
})
