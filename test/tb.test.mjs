import test from 'node:test'
import assert from 'node:assert/strict'
import {move,configure,settle,view,announce} from '../harbor/tb.mjs'
function game(deck){
 const r={phase:'lobby',hosting:'human',online:true,players:deck.map((_,i)=>({name:String(i),mail:[]}))}
 move(r,0,{cmd:'start'})
 if(deck.length===5)configure(r,{step:r.step,op:'edit',deck,bluffs:[],decoy:0,mask:null})
 configure(r,{step:r.step,op:'confirm'})
 return r
}
const send=(r,i,cmd,b={})=>move(r,i,{step:r.step,cmd,...b})
const act=(r,...targets)=>send(r,r.turn,'act',{targets})
const day=r=>{send(r,0,'vote');send(r,0,'endDay')}
test('night kill prevents fortune teller action and hides result before dawn',()=>{
 const r=game([5,4,7,17,21])
 act(r,0);act(r,0,1);settle(r,['否'],'复核')
 day(r);act(r,1);act(r,1);act(r,0)
 assert(r.players[0].dead);assert.equal(r.phase,'review')
 assert(!view(r,1).players[0].dead)
 settle(r,['1'],'复核')
 assert.equal(r.phase,'day');assert.equal(r.players[0].mail.length,1)
})
test('Ravenkeeper wakes on night death; self kill transfers to minion',()=>{
 const r=game([8,11,7,17,21])
 act(r,1);day(r);act(r,1);act(r,1);act(r,0)
 assert(view(r,0).task);act(r,4);assert.match(r.players[0].mail[0],/小恶魔/)
 day(r);act(r,1);act(r,1);act(r,4)
 settle(r,['4号'],'传位');assert.equal(r.players[3].role,21)
})
test('grimoire private and temporary',()=>{
 const r=game([11,10,9,18,21])
 assert(view(r,3).grimoire)
 for(const i of [0,1,2,4])assert(!view(r,i).grimoire)
 act(r);assert(!view(r,3).grimoire)
 send(r,0,'vote');send(r,1,'nominate',{j:2});assert(r.players[1].dead)
})
test('slayer readback is inert until confirmation',()=>{
 const r=game([10,11,9,17,21]);act(r,2)
 send(r,0,'declare',{actor:0,target:4,kind:'slay'})
 assert(!r.players[4].dead)
 const t=r.threads[0];t.waiting='confirm';send(r,0,'confirm',{id:t.id})
 assert.equal(r.phase,'done')
})
test('5–15 seat randomized nights complete and survive serialization',()=>{
 for(let n=5;n<=15;n++)for(let a=0;a<10;a++){
  let r=game(Array.from({length:n},(_,i)=>[4,7,11,17,21][i]))
  for(let j=0;j<36&&r.phase!=='day';j++){
   r=JSON.parse(JSON.stringify(r))
   if(r.job)settle(r,[r.job.choices[0].truth],'联测')
   else{
    const t=view(r,r.turn).task
    act(r,...r.players.map((_,i)=>i).filter(i=>i!==r.turn).slice(0,t.count))
   }
  }
  assert.equal(r.phase,'day')
 }
})

test('healthy first night clue cannot point at two false seats',()=>{
 const r=game([0,11,9,17,21]);act(r,1)
 const q=r.job.choices[0]
 assert(q.options.length>0)
 for(const v of q.options)assert(v.includes('2号')&&v.endsWith('士兵')||v.includes('3号')&&v.endsWith('贞洁者'))
})
test('Mayor and Saint resolve before another night',()=>{
 const r=game([12,11,9,17,21]);act(r,1)
 r.players[1].dead=r.players[2].dead=true
 day(r);assert.match(r.winner,/镇长/)
 const s=game([12,11,9,17,21]);act(s,1)
 s.players[2].role=16
 send(s,0,'vote');send(s,0,'nominate',{j:2})
 while(s.ballot)send(s,s.ballot.order[0],'cast',{yes:true})
 send(s,0,'endDay');assert.match(s.winner,/圣徒/)
})

test('five-seat Baron with sole Washerwoman offers a selectable truthful pair',()=>{
 const r=game([0,13,16,19,21])
 const q=r.job.choices[0]
 assert(q.options.includes(q.truth))
 assert(q.truth.includes('1号')&&q.truth.includes('洗衣妇'))
 settle(r,[q.truth],'唯一镇民')
 assert.equal(r.turn,1)
})
