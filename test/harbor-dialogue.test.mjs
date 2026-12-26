import test from 'node:test'
import assert from 'node:assert/strict'
import {move,view} from '../harbor/rules.mjs'
import {monitor,respond} from '../harbor/dialogue.mjs'
function room(){
 const r={phase:'lobby',players:Array.from({length:8},(_,i)=>({name:String(i)}))}
 move(r,0,{cmd:'start'});r.phase='day';r.hosting='ai';return r
}
test('private request, independent release, timeout, pause and recovery',()=>{
 const r=room(),send=(i,cmd,b)=>move(r,i,{step:r.step,cmd,...b})
 send(2,'ask',{text:'private-content'})
 const [{id,since}]=r.threads
 assert(!JSON.stringify(view(r,0)).includes('private-content'))
 assert.equal(monitor(r,since+59999),0)
 assert.equal(monitor(r,since+60000),1)
 assert.equal(monitor(r,since+120000),2)
 assert.throws(()=>send(0,'vote'))
 respond(r,{op:'ask',text:'补充问题',id,index:1})
 assert.equal(monitor(r,since+120000),0)
 assert.throws(()=>send(0,'reply',{text:'x',id}))
 send(2,'reply',{text:'ok',id})
 respond(r,{op:'release',id,index:3})
 send(0,'pause');assert.throws(()=>send(0,'vote'))
 send(0,'resume');send(0,'vote')
 respond(r,{op:'close',text:'ok',id,index:3})
 assert(view(r,2).inbox[0].closed)
})
test('claim, mandatory readback, requester confirmation, replay rejection',()=>{
 const r=room(),send=(i,cmd,b)=>move(r,i,{step:r.step,cmd,...b})
 const b={actor:2,target:4,kind:'escort'}
 assert.throws(()=>send(1,'declare',b))
 send(0,'declare',b)
 const {id}=r.threads[0]
 assert.throws(()=>send(0,'confirm',{id}))
 respond(r,{op:'repeat',index:1,id})
 assert.throws(()=>send(2,'confirm',{id}))
 send(0,'confirm',{id})
 assert.throws(()=>send(0,'confirm',{id}))
 assert.equal(r.events.filter(e=>e.type==='public').length,1)
})
