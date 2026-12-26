import test from 'node:test'
import assert from 'node:assert/strict'
import {simulate,batch} from '../lab/run.mjs'
import {adapters} from '../lab/adapters.mjs'
import {existsSync} from 'node:fs'
for(const [game,{range}] of Object.entries(adapters)){
 test('virtual seats, views and save roundtrip '+game,{skip:game==='rose'&&!existsSync(new URL('../rose-app/node_modules/tsx',import.meta.url))},()=>{
  for(const size of range){
   const r=simulate({game,size,restoreEvery:3})
   assert(r.steps>0&&r.views===size*(r.steps+1))
   assert.equal(r.restores,Math.floor(r.steps/3))
  }
 })
}
test('lab rejects invalid parameters and fails on stalled game',()=>{
 assert.throws(()=>batch({game:'constructor'}))
 assert.throws(()=>batch({games:0}))
 assert.throws(()=>batch({game:'tb',size:4}))
 assert.throws(()=>batch({game:'gang',limit:1}),/行动上限/)
})
