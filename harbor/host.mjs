// Local private operator. Never include the key in URLs, logs or room invitations.
import {readFileSync} from 'node:fs'
const [code,cmd='read',id,raw,reason]=process.argv.slice(2)
if(!/^\d{6}$/.test(code)||!['attach','read','drop','judge'].includes(cmd))throw Error('node harbor/host.mjs 房间号 attach | read | drop | judge 请求编号 读数1,读数2 理由')
const key=readFileSync(new URL('../.data/harbor/desk.key',import.meta.url),'utf8').trim()
const data=await fetch('http://127.0.0.1:'+Number(process.env.PORT||8966)+'/harbor/desk',{
 method:'POST',body:JSON.stringify({key,session:'local-operator-'+code,protocol:1,code,cmd,id,values:raw?.split(','),reason})
})
const s=await data.json()
if(s.error){console.error(s.error);process.exitCode=1}
else console.log(JSON.stringify(s,null,2))
