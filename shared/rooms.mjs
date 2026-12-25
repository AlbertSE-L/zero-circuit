import {randomInt,randomUUID} from 'node:crypto'
import {readFileSync,readdirSync,mkdirSync,writeFileSync,renameSync,unlinkSync} from 'node:fs'
import {policy,watchRooms} from '../limits.mjs'
import {record} from '../analytics.mjs'
export function roomsHandler(dataDir,sweeps,allow,{game,root,check,move,view,offline,count,limit,initPlayer,extension}){
 const dir=new URL(game+'/',dataDir),rooms=new Map()
 mkdirSync(dir,{recursive:true})
 for(const f of readdirSync(dir))if(/^\d{6}\.json$/.test(f)){
  try{const r=JSON.parse(readFileSync(new URL(f,dir)));if(r.code+'.json'===f)rooms.set(r.code,r)}catch{console.warn('房间存档无法读取',f)}
 }
 watchRooms(rooms,dir,sweeps)
 function save(r){
   const dest=new URL(r.code+'.json',dir),tmp=new URL(r.code+'.tmp',dir)
   r.v++;r.updated=Date.now()
   writeFileSync(tmp,JSON.stringify(r),{mode:0o600});renameSync(tmp,dest);rooms.set(r.code,r)
 }
 const extra=extension?.({rooms,save,dir})
 return async(req,res,path)=>{
  function json(data,status=200){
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
   if(b.protocol!==1)return json({error:'版本已更新，请关闭所有游戏页面后重开'},426)
   if(extra&&path.endsWith('/desk'))return json(extra.desk(req,b))
   extra?.tick(b.code)
   let r,i
   if(cmd==='create'){
    if(!allow(req,res,true))return
    check(rooms.size<policy.roomsPerGame,'房间已满')
    let code
    do{code=String(randomInt(100000,1000000))}while(rooms.has(code))
    r={code,players:[],phase:'lobby',v:0}
   }else{
    const original=rooms.get(b.code)
    if(!original)return json({error:'房间不存在或已过期'},404)
    i=original.players.findIndex(p=>p.token===b.token)
    if(i<0&&cmd!=='join')return json({error:'座位已释放，请重新加入'},403)
    if(extra?.invite&&i===0&&['invite','revoke'].includes(cmd))return json(extra.invite(original,b))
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
   }else move(r,i,b,count)
   if(!adding&&cmd!=='leave'&&typeof b.op==='string'&&/^[a-f0-9]{32}$/.test(b.op)){
    const p=r.players[i]
    p.receipts=[...(p.receipts||[]),b.op].slice(-64)
   }
   if(!r.players.length){unlinkSync(new URL(r.code+'.json',dir));rooms.delete(r.code);return json({left:true})}
   save(r)
   if(adding||cmd==='start'||cmd==='again')record(req,res,cmd==='again'?'start':cmd,game,r.code,r.players[i].name)
   json(cmd==='leave'?{left:true}:{...view(r,i),token:adding?r.players[i].token:undefined})
  }catch(e){json({error:e.code||e instanceof SyntaxError?'请求处理失败':e.message},400)}
 }
}
