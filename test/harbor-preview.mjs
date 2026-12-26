// Local preview only. Use a separate data directory and no remote services.
import {DatabaseSync} from 'node:sqlite'
import {randomBytes} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
delete process.env.D1_API_TOKEN
delete process.env.RENDER_EXTERNAL_URL
const {archive}=await import('../harbor/archive.mjs')
const {createServer}=await import('../server.mjs')
const dir=new URL('../.data/recovery-preview/',import.meta.url)
mkdirSync(dir,{recursive:true})
const key=new URL('local.key',dir)
if(!existsSync(key))writeFileSync(key,randomBytes(32).toString('hex'),{mode:0o600,flag:'wx'})
const db=new DatabaseSync(new URL('backup.sqlite',dir))
const harborStore=archive(async(sql,args=[])=>db.prepare(sql).all(...args),readFileSync(key,'utf8'))
const server=createServer({dataDir:dir,harborStore})
const [handler]=server.listeners('request')
server.off('request',handler)
server.on('request',(req,res)=>req.url==='/api/catalog'?res.end(JSON.stringify({addresses:[]})):handler(req,res))
server.listen(9026,'127.0.0.1')
