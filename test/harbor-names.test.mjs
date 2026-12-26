import test from 'node:test'
import assert from 'node:assert/strict'
import {roles,view,move} from '../harbor/rules.mjs'
import {aliases,catalog,describe,display} from '../harbor/names.mjs'
test('all Harbor seats have unique labels, old records retain stored values',()=>{
 assert.deepEqual(catalog.map(([k])=>k),roles)
 assert.equal(new Set(roles.map(display)).size,21)
 assert.equal(Object.keys(aliases).length,9)
 assert.equal(roles.filter(k=>display(k).includes('变体')).length,7)
 assert.equal(describe('上日放逐身份 · 巡堤人'),'上日放逐身份 · 僧侣·巡堤人（变体）')
 assert.equal(display('听潮人'),'共情者·听潮人')
 assert.equal(display('锚卫'),'锚卫')
})
test('aliases use only the displayed mask before the game ends',()=>{
 const r={phase:'lobby',players:Array.from({length:8},(_,i)=>({name:String(i)}))}
 move(r,0,{cmd:'start'})
 const i=r.players.findIndex(p=>p.role===5)
 assert.equal(display(view(r,i).identity.name),display(roles[r.mask]))
 assert(!display(view(r,i).identity.name).includes('酒鬼'))
 r.phase='done'
 assert.equal(display(view(r,i).players[i].role),'酒鬼·雾中客（变体）')
})
