import test from 'node:test'
import assert from 'node:assert/strict'
import {move,configure,view,settle} from '../harbor/tb.mjs'
function play(){
 const r={phase:'lobby',players:Array.from({length:5},(_,i)=>({name:'p'+i})),online:true,hosting:'human'}
 const send=(i,cmd,data={})=>move(r,i,{step:r.step,cmd,...data})
 send(0,'start')
 configure(r,{step:r.step,op:'edit',deck:[3,4,11,17,21],bluffs:[],mask:null,decoy:0})
 configure(r,{step:r.step,op:'confirm'})
 send(3,'act',{targets:[1]})
 settle(r,['0'],'SECRET_REASON')
 return {r,send}
}
test('recap is terminal only, includes automatic and chosen information and effective vote, never private notes',()=>{
 const {r,send}=play()
 assert.equal(view(r,0).recap,undefined)
 send(0,'vote');send(0,'nominate',{j:4})
 while(r.ballot)send(r.ballot.order[0],'cast',{yes:true})
 send(0,'endDay')
 assert.equal(r.phase,'done')
 const rows=view(r,0).recap
 assert.deepEqual(rows.filter(x=>x.kind==='info').map(x=>x.i),[0,1])
 assert.equal(rows.find(x=>x.kind==='vote').count,5)
 assert(!/SECRET|truth|reason|options|poison|mail|spyBook/.test(JSON.stringify(rows)))
 for(let i=1;i<5;i++)assert.deepEqual(view(JSON.parse(JSON.stringify(r)),i).recap,rows)
 send(0,'stop');assert(!view(r,0).recap&&!r.timeline)
})
test('legacy and stopped games never reconstruct private history',()=>{
 const {r,send}=play()
 delete r.timeline
 assert.deepEqual(view({...r,phase:'done'},0).recap,[])
 send(0,'stop');assert.equal(view(r,0).recap,undefined)
})
