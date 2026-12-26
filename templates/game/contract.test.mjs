import test from 'node:test'
import assert from 'node:assert/strict'
import {preview} from './preview.mjs'
import {game} from './handler.mjs'
test(game+' seats, concurrency, private choices and reset',async t=>{
 const server=preview()
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
 t.after(()=>new Promise(ok=>server.close(ok)))
 const base='http://127.0.0.1:'+server.address().port+'/'+game+'/'
 for(const path of ['','app.js','style.css','connection.js'])assert.equal((await fetch(base+path)).status,200)
 let code
 const call=async(cmd,b={})=>(await fetch(base+'room',{method:'POST',body:JSON.stringify({protocol:1,code,cmd,...b})})).json()
 const a=await call('create',{name:'甲'});code=a.code
 const b=await call('join',{name:'乙'})
 const send=(p,c,data={})=>call(c,{token:p.token,step:p.step,...data})
 assert((await send(a,'start')).error)
 await Promise.all([a,b].map(p=>send(p,'prepare',{lobbyRev:0})))
 const ready=await send(a,'sync')
 assert.deepEqual(ready.readySeats,[true,true])
 assert((await send(b,'start',{step:ready.step})).error)
 const {step}=await send(a,'start',{step:ready.step})
 const op='a'.repeat(32)
 const first=await send(a,'choose',{step,value:1,op})
 assert.equal(first.phase,'choose')
 assert.equal((await send(a,'choose',{step,value:1,op})).v,first.v)
 const other=await send(b,'sync')
 assert.equal(other.own,null)
 assert(!other.players.some(p=>'choice' in p||'token' in p))
 assert((await send(b,'stop',{step})).error)
 const end=await send(b,'choose',{step,value:0})
 assert.equal(end.total,1)
 const reset=await send(a,'again',{step:end.step})
 assert.equal(reset.phase,'lobby')
 assert.deepEqual(reset.readySeats,[false,false])
 assert((await send(a,'choose',{step,value:0})).error)
 assert((await send(b,'leave',{step:reset.step})).left)
 assert.equal((await send(a,'sync')).players.length,1)
})
