import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
test('private action reload checks op but never stores or resends targets',async()=>{
 const src=readFileSync('shared/connection.js','utf8').replaceAll('export ','')
 let stored,requests=[]
 const env={location:{hostname:'example.org'},document:{addEventListener(){}},navigator:{onLine:false},
  crypto,AbortSignal,performance,setTimeout(){},clearTimeout(){},addEventListener(){},
  localStorage:{setItem(k,v){stored=v},getItem(){return stored}},
  fetch:async(_,req)=>{requests.push(JSON.parse(req.body));return {ok:true,status:200,json:async()=>({})}}}
 const transport=runInNewContext(src+';transport',env)
 const options={privateActions:true,read:()=>({seat:{token:'seat',code:'QA'},state:{code:'QA',step:'A'},selection:['SECRET']}),retryable:['act'],notify(){},display(){},restore(){}}
 await transport(options).send('act',{targets:['SECRET']})
 assert(!stored.includes('SECRET'))
 const saved=JSON.parse(stored);saved.last=Date.now();stored=JSON.stringify(saved)
 env.navigator.onLine=true
 transport(options).start()
 await new Promise(ok=>setImmediate(ok))
 assert.deepEqual(requests.map(x=>x.cmd),['sync'])
 assert.equal(requests[0].checkOp,saved.pending.op)
 assert.equal(JSON.parse(stored).pending,null)
})
