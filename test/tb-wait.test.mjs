import test from 'node:test'
import assert from 'node:assert/strict'
import {visible,monitor} from '../harbor/dialogue.mjs'
test('host only sees oldest desk wait, independent of lease and player response',()=>{
 const r={edition:'trouble-brewing',phase:'review',job:{started:5000},threads:[{owner:2,since:1000,waiting:'confirm'},{owner:1,since:2000}],invite:'secret',expires:100000}
 for(const online of [true,false]){
  r.online=online
  assert.deepEqual([61999,62000,122000].map(t=>monitor(r,t)),[0,1,2])
  assert.equal(visible(r,0).pendingSince,2000)
  assert.equal(visible(r,0).inviteUntil,100000)
  assert(!('pendingSince' in visible(r,2)))
  assert(!('inviteUntil' in visible(r,1)))
 }
 r.threads[1].closed=true
 assert.equal(visible(r,0).pendingSince,5000)
 r.job=null;assert.equal(monitor(r,999999),0)
})
