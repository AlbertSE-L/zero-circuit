import test from 'node:test'
import assert from 'node:assert/strict'
import {move,view,setPolicy} from '../harbor/tb.mjs'
import {respond} from '../harbor/dialogue.mjs'
const game=(...roles)=>({players:roles.map(role=>({role,mail:[]})),phase:'day',v:3,hosting:'ai',night:1,events:[],audit:[],ballots:[],log:[],threads:[]})
const send=(r,i,cmd,data)=>move(r,i,{cmd,...data,step:r.step})
test('only actor confirms; ordinary vs Recluse miss and Spy nomination do not expose adjudication',()=>{
 function run(role){
  const r=game(3,10,role,21,18,9)
  const b={actor:1,target:2,kind:'slay'}
  assert.throws(()=>send(r,0,'declare',b))
  assert(!r.threads.length)
  send(r,1,'declare',b)
  const id=r.threads[0].id
  assert.throws(()=>send(r,1,'confirm',{id}))
  respond(r,{id,index:1,op:'repeat'})
  assert.throws(()=>send(r,0,'confirm',{id}))
  send(r,1,'confirm',{id,target:3})
  assert.throws(()=>send(r,1,'confirm',{id}))
  assert(r.players[1].used&&!r.players[3].dead&&!r.job)
  assert.throws(()=>setPolicy(r,{version:2,step:r.step,shot:true,virgin:true}))
  send(r,0,'vote');send(r,4,'nominate',{j:5})
  assert.equal(r.phase,'vote')
  const {step,...publicState}=view(r,0)
  return publicState
 }
 assert.deepEqual(run(15),run(11))
})
test('three requests can yield two effective votes only under controlled Butler condition',()=>{
 for(const blocked of [true,false])for(const masterFirst of [true,false])for(const role of [13,3]){
  const r=game(role,11,4,17,21)
  r.master=1;send(r,0,'vote');send(r,0,'nominate',{j:masterFirst?0:4})
  while(r.ballot){
   const i=r.ballot.order[0],yes=i===0||i===2||i===3||i===1&&!blocked
   if(i===0&&role===13&&masterFirst&&blocked){
    assert.throws(()=>send(r,i,'cast',{yes:true}))
    send(r,i,'cast',{yes:false})
   }else send(r,i,'cast',{yes})
  }
  assert.equal(r.ballots[0].yes.length,!blocked?4:role===13?2:3)
 }
})
