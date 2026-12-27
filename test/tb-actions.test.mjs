import test from 'node:test'
import assert from 'node:assert/strict'
import {announce,move,settle,setPolicy} from '../harbor/tb.mjs'
const room=(...deck)=>({night:2,players:deck.map(role=>({role,mail:[]})),phase:'day',audit:[],online:true,events:[],deaths:[],queue:[],log:[],ballots:[]})
const shoot=r=>announce(r,{kind:'slay',actor:0,target:1})
test('G03 valid shot only, default spare, no illicit double use',()=>{
 for(const value of ['否','是']){
  const r=room(10,15,17,4,21)
  if(value==='是')setPolicy(r,{shot:true,virgin:false})
  shoot(r);assert(!r.job);assert.equal(!!r.players[1].dead,value==='是')
  assert(r.players[0].used)
 }
 for(const i of [0,1]){
  const r=room(10,15,17,4,21);r.players[i].poisonedOn=2
  shoot(r);assert(!r.job&&!r.players[1].dead)
 }
})
test('Virgin registration subject to both seats and first nomination',()=>{
 for(const poisoned of [-1,0,1]){
  const r=room(18,9,4,11,21);r.phase='nominate';setPolicy(r,{shot:false,virgin:true})
  if(poisoned>=0)r.players[poisoned].poisonedOn=2
  move(r,0,{cmd:'nominate',j:1})
  assert(r.players[1].used)
  if(poisoned<0){assert(!r.job);assert(r.players[0].dead)}
  else assert.equal(r.phase,'vote')
 }
})
test('G05 real heirs only, scarlet priority, inherited spy skips its old turn',()=>{
 const die=r=>{r.phase='night';r.turn=0;move(r,0,{cmd:'act',targets:[0]})}
 const r=room(21,15,18,11);r.queue=[2];die(r)
 assert.equal(r.players[2].role,21);assert.equal(r.phase,'day')
 const s=room(21,15,18,20,11);die(s);assert.equal(s.players[3].role,21)
 const t=room(21,15,18,20,11);t.players[3].poisonedOn=2;die(t)
 assert.deepEqual(t.job.choices[0].options,['3号','4号'])
 settle(t,['3号'],'传位');assert.equal(t.players[2].role,21)
 const u=room(21,15,11,4);die(u);assert.match(u.winner,/善良/)
})
