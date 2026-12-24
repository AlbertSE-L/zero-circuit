import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const hash=b=>createHash('sha256').update(b).digest('hex')
export function offlineRoutes(scope,root,files,images){
 const entry=f=>{const bytes=readFileSync(f==='connection.js'?new URL(f,import.meta.url):new URL(f,root));return {path:f,hash:hash(bytes),size:bytes.length}}
 const shell=files.map(entry),cards=images.map(entry)
 const version=hash(JSON.stringify([shell,cards])).slice(0,16)
 const routes=new Map([
  ['sw.js',['text/javascript', 'const pack='+JSON.stringify({scope,shell,cards,version})+';\n'+readFileSync(new URL('worker.js',import.meta.url),'utf8')]],
  ['connection.js',['text/javascript',readFileSync(new URL('connection.js',import.meta.url))]]
 ])
 return (path,res)=>{
  if(!routes.has(path))return false
  const [type,data]=routes.get(path)
  res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'})
  res.end(data);return true
 }
}
