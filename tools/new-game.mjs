import {mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
export function scaffold(root,id){
 if(typeof id!=='string'||!/^[a-z][a-z0-9-]{1,30}$/.test(id)||/^(api|games|healthz|rose|circuit|sample|aux|con|nul|prn|com\d|lpt\d)$/.test(id))throw Error('需要未使用的小写游戏标识')
 const dir=join(root,id)
 mkdirSync(dir)
 const source=new URL('../templates/game/',import.meta.url)
 for(const file of readdirSync(source)){
  const text=readFileSync(new URL(file,source),'utf8').replaceAll("from '../../","from '../").replace("game='sample'","game='"+id+"'")
  writeFileSync(join(dir,file),text,{flag:'wx'})
 }
 return dir
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const id=process.argv[2]
 console.log(scaffold(fileURLToPath(new URL('../',import.meta.url)),id))
 console.log('运行 node '+id+'/preview.mjs 或 node --test '+id+'/contract.test.mjs')
}
