import test from 'node:test'
import assert from 'node:assert/strict'
import {move,view} from '../harbor/tb.mjs'
const room=deck=>({phase:'night',turn:0,players:deck.map(role=>({role,mail:[]})),night:2,queue:[1],deaths:[],log:[],audit:[],ballots:[]})
test('terminal attack never waits for an offline seat',()=>{
 const r=room([21,5,3])
 move(r,0,{cmd:'act',targets:[2]})
 assert.equal(r.phase,'done');assert.match(r.winner,/邪恶/);assert(!view(r,1).task)
})
test('no new execution clears yesterday before undertaker wakes',()=>{
 const r=room([21,6,11,3,4])
 r.players[3].dead=true;r.phase='nominate';r.executed=3
 move(r,0,{cmd:'endDay'})
 move(r,0,{cmd:'act',step:r.step,targets:[2]})
 assert.equal(r.phase,'day');assert(!r.players[1].mail.length)
})
