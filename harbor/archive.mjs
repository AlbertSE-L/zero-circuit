import {stamp} from '../shared/version.mjs'
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto'
import {readFileSync,writeFileSync,renameSync,unlinkSync,existsSync} from 'node:fs'

const day=86400000
const expiry=r=>r.updated+(r.phase==='done'?1:7)*day
export function configuredArchive(env=process.env){
 if(env.HARBOR_D1!=='1')return null
 const {D1_ACCOUNT_ID:a,D1_DATABASE_ID:d,D1_API_TOKEN:token,HARBOR_SAVE_KEY:key}=env
 if(!a||!d||!token)throw Error('缺少暮港存档配置')
 return archive(async(sql,params=[])=>{
  const res=await fetch('https://api.cloudflare.com/client/v4/accounts/'+a+'/d1/database/'+d+'/query',{
   method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify({sql,params}),signal:AbortSignal.timeout(6000)})
  const data=await res.json()
  if(!res.ok||!data.success||!data.result?.[0]?.success)throw Error('存档服务不可用')
  return data.result[0].results
 },key)
}
export function archive(query,key){
 if(!/^[0-9a-f]{64}$/i.test(key||''))throw Error('HARBOR_SAVE_KEY 需要固定的 32 字节十六进制密钥')
 const secret=Buffer.from(key,'hex')
 function pack(r){
  const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',secret,iv)
  const data=Buffer.concat([c.update(JSON.stringify(r)),c.final()])
  return Buffer.concat([iv,c.getAuthTag(),data]).toString('base64')
 }
 function unpack(row){
  const b=Buffer.from(row.body,'base64'),c=createDecipheriv('aes-256-gcm',secret,b.subarray(0,12))
  c.setAuthTag(b.subarray(12,28))
  const r=JSON.parse(Buffer.concat([c.update(b.subarray(28)),c.final()]))
  if(!/^\d{6}$/.test(r.code)||r.code!==row.code||r.v!==row.version)throw Error('存档校验失败')
  return r
 }
 return {
  async load(){
   await query('CREATE TABLE IF NOT EXISTS harbor_snapshots(code TEXT PRIMARY KEY,version INTEGER NOT NULL,updated INTEGER NOT NULL,expires INTEGER NOT NULL,body TEXT NOT NULL)')
   await this.clean()
   const rows=await query('SELECT code,version FROM harbor_snapshots')
   const result=[]
   for(const {code} of rows){
    const [row]=await query('SELECT * FROM harbor_snapshots WHERE code=?',[code])
    if(row)result.push(unpack(row))
   }
   return result
  },
  clean:()=>query('DELETE FROM harbor_snapshots WHERE expires<=?',[Date.now()]),
  write:r=>query('INSERT INTO harbor_snapshots VALUES(?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET version=excluded.version,updated=excluded.updated,expires=excluded.expires,body=excluded.body WHERE excluded.updated>harbor_snapshots.updated OR (excluded.updated=harbor_snapshots.updated AND excluded.version>=harbor_snapshots.version)',[r.code,r.v,r.updated,expiry(r),pack(r)])
 }
}

// Flush the latest local revision before acknowledging a room action.
export function snapshots(store,rooms,dir){
 const dirty=new Map(),pending=new Map()
 let startup,ready=false
 const file=code=>new URL(code+'.json',dir)
 function mark(r){if(store)dirty.set(r.code,r)}
 function clean(){
  for(const [code,r] of rooms)if(expiry(r)<=Date.now()){
   if(existsSync(file(code)))unlinkSync(file(code))
   rooms.delete(code);dirty.delete(code)
  }
 }
 async function load(){
  clean()
  if(store){
   const saved=await store.load()
   for(const r of saved){
    stamp(r,'harbor')
    const local=rooms.get(r.code)
    if(local&&(local.updated>r.updated||local.updated===r.updated&&local.v>=r.v))continue
    const tmp=new URL(r.code+'.tmp',dir)
    writeFileSync(tmp,JSON.stringify(r),{mode:0o600});renameSync(tmp,file(r.code))
    rooms.set(r.code,r)
   }
   for(const r of rooms.values()){
    if(!saved.some(x=>x.code===r.code&&x.v===r.v&&x.updated===r.updated))mark(r)
    if(!r.players.length)rooms.delete(r.code)
   }
  }
  ready=true
 }
 function init(){return startup??=load().catch(e=>{startup=null;throw e})}
 async function flush(code){
  while(dirty.has(code)){
   let work=pending.get(code)
   if(!work){
    const r=dirty.get(code)
    work=store.write(r).then(()=>{if(dirty.get(code)===r)dirty.delete(code)}).finally(()=>pending.delete(code))
    pending.set(code,work)
   }
   await work
  }
 }
 return {init,mark,flush,clean,get ready(){return ready},retry(){for(const code of dirty.keys())flush(code).catch(()=>{})}}
}
