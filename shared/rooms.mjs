import {stamp,release} from '../shared/version.mjs'
import {lobby} from '../shared/lobby.mjs'
import {snapshots} from '../harbor/archive.mjs'
import {exchange} from './swap.mjs'
import {randomInt,randomUUID} from 'node:crypto'
import {existsSync,readFileSync,readdirSync,mkdirSync,writeFileSync,renameSync,unlinkSync} from 'node:fs'
import {policy,watchRooms} from '../limits.mjs'
import {record} from '../analytics.mjs'
export function roomsHandler(dataDir,sweeps,allow,{game,root,check,move,view,offline,count,limit,initPlayer,initialize,extension,store,ruleVersion}){
 const dir=new URL(game+'/',dataDir),rooms=new Map()
 mkdirSync(dir,{recursive:true})
 for(const f of readdirSync(dir))if(/^\d{6}\.json$/.test(f)){
  try{const r=JSON.parse(readFileSync(new URL(f,dir)));if(r.code+'.json'===f)rooms.set(r.code,stamp(r,game,ruleVersion))}catch{console.warn('房间存档无法读取',f)}
 }
 watchRooms(rooms,dir,sweeps)
 const backup=game==='harbor'?snapshots(store,rooms,dir):null
 function save(r){
   stamp(r,game,ruleVersion)
   const dest=new URL(r.code+'.json',dir),tmp=new URL(r.code+'.tmp',dir)
   r.v++;r.updated=Math.max(Date.now(),(r.updated||0)+1)
   writeFileSync(tmp,JSON.stringify(r),{mode:0o600});renameSync(tmp,dest);rooms.set(r.code,r);backup?.mark(r)
 }
 const extra=extension?.({rooms,save,dir,backup})
 return async(req,res,path)=>{
  let changed
  async function json(data,status=200){
   if(backup&&changed&&status<400){
    try{await backup.flush(changed)}
    catch{
     if(data.token||data.ticket||data.grant)data.pendingBackup=true
     else {status=503;data={error:'存档待同步，请重连核对'}}
    }
   }
   res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'})
   res.end(JSON.stringify(data))
  }
  try{
   if(req.method==='GET'){
    const file=path.slice(game.length+2)||'index.html'
    if(offline(file,res))return
    const pic=game==='dream'&&/^cards\/\d{1,3}\.webp$/.test(file)
    if(!pic&&!['index.html','app.js','style.css','manifest.webmanifest','icon.svg'].includes(file))return json({},404)
    if(file==='index.html')record(req,res,'visit',game)
    const data=readFileSync(new URL(file,root))
    res.writeHead(200,{'Content-Type':file==='manifest.webmanifest'?'application/manifest+json':file==='icon.svg'?'image/svg+xml':pic?'image/webp':file==='app.js'?'text/javascript':file==='style.css'?'text/css':'text/html; charset=utf-8','Cache-Control':pic?'public,max-age=86400':'no-cache','Content-Security-Policy':"default-src 'self'; base-uri 'none'; frame-ancestors 'none'"})
    return res.end(data)
   }
   check(req.method==='POST'&&(path==='/'+game+'/room'||extra&&path==='/'+game+'/desk'),'请求无效')
   check(!req.headers.origin||req.headers.origin===(process.env.RENDER_EXTERNAL_URL||'http://'+req.headers.host),'跨站请求')
   let raw='';req.setEncoding('utf8')
   for await(const part of req){raw+=part;check(raw.length<4096,'请求太大')}
   const b=JSON.parse(raw),cmd=b.cmd
   if(b.protocol!==release.protocol)return json({error:'版本已更新，请关闭所有游戏页面后重开'},426)
   if(backup){
    try{await backup.init()}catch{return json({error:'正在恢复存档，请重试'},503)}
    changed=b.code
   }
   if(extra&&path.endsWith('/desk'))return json(extra.desk(req,b))
   extra?.tick(b.code)
   let r,i
   if(cmd==='create'){
    if(!allow(req,res,true))return
    check(rooms.size<policy.roomsPerGame,'房间已满')
    let code
    do{code=String(randomInt(100000,1000000))}while(rooms.has(code)||existsSync(new URL(code+'.json',dir)))
    r={code,players:[],phase:'lobby',v:0}
    initialize?.(r,b)
   }else{
    const original=rooms.get(b.code)
    if(!original)return json({error:'房间不存在或已过期'},404)
    i=original.players.findIndex(p=>p.token===b.token)
    if(i<0&&cmd!=='join')return json({error:'座位已释放，请重新加入'},403)
    if(extra?.invite&&i===(original.host??0)&&['invite','revoke'].includes(cmd))return json(extra.invite(original,b))
    if(cmd==='sync'){
     const data=b.v===original.v?{}:view(original,i)
     if(b.checkOp)data.confirmed=!!original.players[i].receipts?.includes(b.checkOp)
     return json(data)
    }
    if(i>=0&&b.op&&original.players[i].receipts?.includes(b.op))return json(view(original,i))
    r=structuredClone(original)
   }
   const adding=cmd==='create'||cmd==='join'
   if(adding){
    const name=String(b.name||'').trim().slice(0,16)
    check(name&&!r.players.some(p=>p.name===name),'请填写未被占用的昵称')
    check(r.phase==='lobby'&&r.players.length<(typeof limit==='function'?limit(r):limit),'已开局或满员')
    i=r.players.length
    r.players.push({id:randomUUID(),name,token:randomUUID(),...initPlayer(r.players)})
    r.step=randomUUID()
   }else{
    const actor=r.players[i]
    if(cmd==='leave'&&!['lobby','done','end','setup'].includes(r.phase))throw Error('局中请返回大厅，座位会保留')
    // Joining changes step, but does not invalidate the other seats’ readiness.
    if(cmd==='again')b.cmd=game==='dream'?'abort':'stop'
    if(lobby(r,i,cmd,b.lobbyRev??0)){}
    else if(game==='dream'&&cmd==='cycles'){
     check(i===(r.host??0)&&r.phase==='lobby'&&b.step===r.step&&[1,2].includes(b.cycles))
     r.cycles=b.cycles;r.step=randomUUID()
    }
    else if(game==='harbor')move(r,i,b,count)
    else{
     if(['swap','accept','cancel'].includes(cmd))check(r.step===b.step,'换座申请已过期')
     const h=r.players[r.host??0]
     if(!exchange(r,i,cmd,b.j??b.target))move(r,i,b,count)
     if(cmd==='leave'||cmd==='kick')r.host=Math.max(0,r.players.indexOf(h))
    }
    if(cmd!=='leave')i=r.players.indexOf(actor)
   }
   if(!adding&&cmd!=='leave'&&typeof b.op==='string'&&/^[a-f0-9]{32}$/.test(b.op)){
    const p=r.players[i]
    p.receipts=[...(p.receipts||[]),b.op].slice(-64)
   }
   if(!r.players.length){if(store)save(r);else unlinkSync(new URL(r.code+'.json',dir));rooms.delete(r.code);return json({left:true})}
   changed=r.code
   save(r)
   if(adding||cmd==='start')record(req,res,cmd,game,r.code,r.players[i].name)
   return json(cmd==='leave'?{left:true}:{...view(r,i),token:adding?r.players[i].token:undefined})
  }catch(e){json({error:e.code||e instanceof SyntaxError?'请求处理失败':e.message},400)}
 }
}
