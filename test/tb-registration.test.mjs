import test from 'node:test'
import assert from 'node:assert/strict'
import {registered,legalInfo} from '../harbor/registration.mjs'
const table=(...deck)=>({players:deck.map(role=>({role})),night:2,decoy:2})
const opts=(r,k,...a)=>legalInfo(r,0,k,a).options
test('dead flexible registrations remain scoped and poisoning suppresses both',()=>{
 for(const role of [15,18]){
  const p={role,dead:true,poisonedOn:1}
  assert.equal(registered(p,2).length,role===15?6:18)
  assert.deepEqual(registered(p,1),[role])
 }
})
test('fortune teller guaranteed positives, unrelated spy and dead target',()=>{
 const r=table(5,15,7,18,21)
 assert.deepEqual(opts(r,5,1,2),['是'])
 assert.deepEqual(opts(r,5,1,4),['是'])
 assert.deepEqual(opts(r,5,0,3),['否'])
 assert.deepEqual(opts(r,5,1,3),['否','是'])
 r.players[1].dead=true;r.executed=1
 assert.equal(opts(r,6).length,6)
 assert.deepEqual(opts(r,8,4),['小恶魔'])
 r.players[0].poisonedOn=2
 assert.equal(opts(r,8,4).length,22)
})
test('chef wrap and empath skip dead, drunken information may be true',()=>{
 const r=table(4,7,15,18,21,11)
 assert.deepEqual(opts(r,4),['0'])
 r.players[1].dead=true
 assert.deepEqual(opts(r,4),['0','1'])
 assert.deepEqual(new Set(opts(r,3)),new Set(['0','1','2']))
 assert.deepEqual(opts(table(17,7,11,4,21),3),['1'])
 r.players[0].role=14
 assert.equal(opts(r,4).length,3)
})
test('first-night evidence excludes impossible pairs and respects mandatory roles',()=>{
 const r=table(2,18,15,11,21)
 assert(opts(r,2).includes('没有此类角色'))
 assert(!opts(r,2).includes('4号、5号 中有 间谍'))
 assert(opts(r,2).includes('3号、5号 中有 男爵'))
 r.players[1].poisonedOn=2
 assert(!opts(r,2).includes('没有此类角色'))
 r.players[3].role=14
 assert(!opts(r,1).includes('没有此类角色'))
})
