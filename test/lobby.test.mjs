import test from 'node:test'
import assert from 'node:assert/strict'
import {lobby,readiness} from '../shared/lobby.mjs'
test('parallel readiness, config epochs and swap consent',()=>{
 const r={phase:'lobby',players:['a','b','c'].map(name=>({name}))}
 for(const i of [2,0,1])lobby(r,i,'prepare',0)
 lobby(r,1,'unprepare',0)
 assert.throws(()=>lobby(r,0,'start'))
 assert.deepEqual(readiness(r).waitingNames,['b'])
 lobby(r,1,'prepare',0)
 r.swap={from:0,to:2}
 lobby(r,2,'accept')
 assert.deepEqual(readiness(r).readySeats,[false,true,false])
 assert.throws(()=>lobby(r,0,'prepare',0))
 lobby(r,0,'mode')
 assert.equal(readiness(r).waitingNames.length,3)
})
