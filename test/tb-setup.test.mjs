import test from 'node:test'
import assert from 'node:assert/strict'
import {draft,validate} from '../harbor/tb-setup.mjs'
import {counts,roles,tips} from '../harbor/tb-data.mjs'
test('supplied seating table including Baron, masks and bluffs',()=>{
 assert.equal(roles.length,22);assert.equal(tips.length,22)
 for(let n=5;n<=15;n++){
  assert.equal(counts(n).join(''),['3011','3111','5011','5111','5211','7021','7121','7221','9031','9131','9231'][n-5])
  for(let i=0;i<100;i++){
   const d=draft(n)
   assert.equal(d.deck.filter(k=>k<13).length,counts(n)[0]-(d.deck.includes(19)?2:0))
   assert.throws(()=>validate({...d,decoy:d.deck.indexOf(21)},n))
   assert.throws(()=>validate({...d,mask:d.deck[0]},n))
  }
 }
})
