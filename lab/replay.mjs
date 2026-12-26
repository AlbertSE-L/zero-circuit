import {createHash} from 'node:crypto'
import {readFileSync,mkdirSync,writeFileSync,readdirSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {withDraws} from '../shared/draw.mjs'
import {simulate} from './run.mjs'
import assert from 'node:assert/strict'

// Fingerprint tracked rule sources, not ephemeral UUIDs, randomized card IDs, or timestamps.
let build
function fingerprint(){
 if(build)return build
 const hash=createHash('sha256')
 for(const dir of ['lab','shared','avalon','gang','modules','dream','cipher','harbor','rose-app/src/engine']){
  const root=new URL('../'+dir+'/',import.meta.url)
  for(const file of readdirSync(root).filter(f=>/\.(mjs|ts)$/.test(f)).sort())
   hash.update(dir+'/'+file).update(readFileSync(new URL(file,root),'utf8').replaceAll('\r\n','\n'))
 }
 return build=hash.digest('hex')
}
function stream(key){
 let x=createHash('sha256').update(key).digest().readUInt32LE()
 return ()=>{
  x=(x+0x6d2b79f5)|0
  let y=Math.imul(x^(x>>>15),x|1)
  y^=y+Math.imul(y^(y>>>7),y|61)
  return ((y^(y>>>14))>>>0)/4294967296
 }
}
export function capture(options,seed){
 const trace=[],record={format:1,build:fingerprint(),options,seed,trace}
 const key=JSON.stringify([options.game,options.size,seed])
 try{
  record.result=withDraws(stream('deck'+key),()=>simulate(options,stream('bot'+key),trace))
 }catch(e){record.failure={step:trace.length,message:e.message.slice(0,300)}}
 return record
}
export function save(record,dir='.data/lab'){
 mkdirSync(dir,{recursive:true})
 const file=join(dir,Date.now()+'-'+process.hrtime.bigint()+'.json')
 writeFileSync(file,JSON.stringify(record,null,2),{flag:'wx',mode:0o600})
 return file
}
export function replay(old){
 assert(old.format===1&&old.build===fingerprint(),'规则或模拟器版本不同，请切回对应提交再回放')
 const next=capture(old.options,old.seed)
 assert.deepEqual(JSON.parse(JSON.stringify(next)),old,'回放与原记录不一致')
 return next.failure||next.result
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const old=JSON.parse(readFileSync(process.argv[2],'utf8'))
 console.log(old.failure?'已复现失败':'已复现对局',replay(old))
}
