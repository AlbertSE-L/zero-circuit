import {createServer} from 'node:http'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import {makeLimiter} from '../../limits.mjs'
delete process.env.D1_API_TOKEN
delete process.env.RENDER_EXTERNAL_URL
const {handler,game}=await import('./handler.mjs')
export function preview(){
 const dir=mkdtempSync(join(tmpdir(),'sample-room-'))
 const route=handler(pathToFileURL(dir+sep),[],makeLimiter())
 return createServer((req,res)=>{
  const path=new URL(req.url,'http://local').pathname
  if(!path.startsWith('/'+game+'/')){res.writeHead(302,{Location:'/'+game+'/'});res.end();return}
  return route(req,res,path)
 }).once('close',()=>rmSync(dir,{recursive:true,force:true}))
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const s=preview()
 s.listen(0,'127.0.0.1',()=>console.log('http://127.0.0.1:'+s.address().port+'/'+game+'/'))
 process.on('SIGINT',()=>s.close())
}
