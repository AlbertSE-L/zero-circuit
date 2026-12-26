import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'
// Local preview only. Use a separate data directory and no remote services.
import {DatabaseSync} from 'node:sqlite'
import {randomBytes} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
delete process.env.D1_API_TOKEN
delete process.env.RENDER_EXTERNAL_URL
const {archive}=await import('../harbor/archive.mjs')
const {createServer}=await import('../server.mjs')
const dir=new URL('../.data/lab-preview/',import.meta.url)
mkdirSync(dir,{recursive:true})
const key=new URL('local.key',dir)
if(!existsSync(key))writeFileSync(key,randomBytes(32).toString('hex'),{mode:0o600,flag:'wx'})
const db=new DatabaseSync(new URL('backup.sqlite',dir))
const harborStore=archive(async(sql,args=[])=>db.prepare(sql).all(...args),readFileSync(key,'utf8'))
const server=createServer({dataDir:dir,harborStore})
const [handler]=server.listeners('request')
server.off('request',handler)
let running=false
server.on('request',(req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1')
 if(url.pathname==='/api/catalog')return res.end(JSON.stringify({addresses:[]}))
 if(url.pathname==='/lab'){
  res.setHeader('Content-Type','text/html;charset=utf-8')
  return res.end(readFileSync(new URL('harbor-lab.html',import.meta.url)))
 }
 if(url.pathname!=='/lab/run')return handler(req,res)
 const fail=error=>res.end(JSON.stringify({error}))
 if(req.method!=='POST'||req.headers.origin!=='http://127.0.0.1:9036')return fail('仅限本机页面')
 if(running)return fail('已有测试运行中')
 const {size,mode,games}=Object.fromEntries(url.searchParams)
 if(!['1','25','100'].includes(games))return fail('局数无效')
 if(+size&&+size!==8&&mode==='classic')return fail('经典仅支持八人')
 running=true
 execFile(process.execPath,[fileURLToPath(new URL('harbor-lab.mjs',import.meta.url)),JSON.stringify({size:+size,mode,games:+games})],{timeout:90000,windowsHide:true},(err,out)=>{
  running=false
  if(err)return fail('模拟失败，请通过命令行检查断言')
  res.end(out)
 })
})
server.listen(9036,'127.0.0.1')
