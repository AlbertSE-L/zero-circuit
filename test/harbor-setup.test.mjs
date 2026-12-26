import test from 'node:test'
import assert from 'node:assert/strict'
import {move,configure,view} from '../harbor/rules.mjs'
for(let n=5;n<=15;n++)test('private saved draft '+n,()=>{
 let r={players:Array.from({length:n},(_,i)=>({name:String(i),mail:[]})),phase:'lobby',hosting:'ai'}
 move(r,0,{cmd:'start'})
 const apply=(op,o={})=>configure(r,{step:r.step,op,...o})
 const old=structuredClone(r.draft)
 for(let i=0;i<n;i++){
  const v=view(r,i)
  assert.equal(v.identity,null)
  assert(!v.draft&&!v.bluffs&&!v.players.some(p=>p.role))
 }
 apply('lock',{i:1});apply('roll')
 assert.equal(r.draft.deck[1],old.deck[1])
 apply('undo')
 assert.deepEqual(r.draft.deck,old.deck)
 assert.throws(()=>apply('edit',{...old,decoy:old.deck.indexOf(7)}))
 r=JSON.parse(JSON.stringify(r))
 const lost=structuredClone(r)
 move(lost,1,{cmd:'leave',step:lost.step})
 assert.equal(lost.draft,null)
 apply('confirm')
 assert.equal(r.phase,'night')
 assert.deepEqual(r.players.map(p=>p.role),old.deck)
 assert.throws(()=>apply('confirm'))
})
