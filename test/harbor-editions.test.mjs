import test from 'node:test'
import assert from 'node:assert/strict'
import {initialize,engine,playerView} from '../harbor/engines.mjs'
import {editions} from '../harbor/editions.mjs'
test('edition registry rejects unknown and reference-only entries',()=>{
 assert.equal(new Set(editions.map(x=>x.id)).size,editions.length)
 for(const edition of ['trouble-brewing','__proto__',null,{},''])assert.throws(()=>initialize({},{edition}))
 for(const {id} of editions.filter(e=>e.active)){
  const r={}
  initialize(r,{edition:id})
  assert.equal(r.edition,id)
  for(const k of ['move','view','settle','configure','limit','status','announce'])assert.equal(typeof engine(r)[k],'function')
 }
})
test('legacy rooms and restored rooms keep their edition',()=>{
 const r={phase:'lobby',players:[{name:'a',mail:[]}]}
 assert.equal(playerView(r,0).edition,'harbor')
 initialize(r,{edition:'harbor'})
 assert.equal(playerView(JSON.parse(JSON.stringify(r)),0).edition,'harbor')
 assert.throws(()=>engine({...r,edition:'missing'}))
})
