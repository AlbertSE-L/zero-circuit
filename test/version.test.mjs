import test from 'node:test'
import assert from 'node:assert/strict'
import {stamp,release} from '../shared/version.mjs'
test('legacy saves adopt version, edition mismatch and future schema are rejected',()=>{
 for(const game of Object.keys(release.rules)){
  const r=stamp({edition:game},game==='trouble-brewing'?'harbor':game)
  assert.equal(r.format.app,release.version)
  assert.throws(()=>stamp(r,'other'))
  assert.throws(()=>stamp(r,game==='gang'?'dream':'gang'))
  r.format.save++
  assert.throws(()=>stamp(r,game))
 }
})
