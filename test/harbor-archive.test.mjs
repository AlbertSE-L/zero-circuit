import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes} from 'node:crypto'
import {archive,snapshots} from '../harbor/archive.mjs'

test('暮港存档：写入异常可重试、乱序保护、错误密钥拒读、终局过期',async t=>{
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 let offline=false
 const query=async(sql,args=[])=>{
  if(offline)throw Error('模拟中断')
  return db.prepare(sql).all(...args)
 }
 const store=archive(query,randomBytes(32).toString('hex'))
 const backup=snapshots(store,new Map())
 await backup.init()
 const r={code:'900001',updated:Date.now(),v:3,players:[{name:'测试'}],phase:'day'}
 offline=true
 backup.mark(r)
 await assert.rejects(backup.flush(r.code))
 offline=false
 await backup.flush(r.code)
 await store.write({...r,updated:r.updated-10,v:2})
 assert.deepEqual(await store.load(),[r])
 await assert.rejects(archive(query,randomBytes(32).toString('hex')).load())
 await store.write({...r,code:'900002',updated:r.updated-90000000,phase:'done'})
 assert.deepEqual(await store.load(),[r])
})
