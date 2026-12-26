import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {capture,save,replay} from '../lab/replay.mjs'
import {adapters} from '../lab/adapters.mjs'
import {randomInt,withDraws} from '../shared/draw.mjs'
for(const game of Object.keys(adapters))test('repeatable '+game,{skip:game==='rose'&&!existsSync(new URL('../rose-app/node_modules/tsx',import.meta.url))},()=>{
 const r=capture({game,size:Math.min(8,adapters[game].range[1]),restoreEvery:4},'test')
 assert(!r.failure,r.failure?.message)
 assert.deepEqual(replay(JSON.parse(JSON.stringify(r))),r.result)
})
test('failed step survives disk roundtrip, version and trace drift rejected',t=>{
 const dir=mkdtempSync(join(tmpdir(),'lab-replay-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const r=capture({game:'gang',size:5,limit:2},'demo')
 const old=JSON.parse(readFileSync(save(r,dir),'utf8'))
 assert.equal(replay(old).step,2)
 assert.throws(()=>replay({...old,build:'other'}))
 old.trace[0].cmd='bad'
 assert.throws(()=>replay(old))
})
test('concurrent simulations cannot change one another’s draws',async()=>{
 const run=x=>withDraws(()=>x,async()=>{await Promise.resolve();return randomInt(10)})
 assert.deepEqual(await Promise.all([run(0),run(.9)]),[0,9])
})
