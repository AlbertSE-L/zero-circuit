import {blocked,respond,monitor} from './dialogue.mjs'
import {engine,initialize,playerView} from './engines.mjs'
import {edition} from './editions.mjs'
import {configuredArchive} from './archive.mjs'
import {roomsHandler} from '../shared/rooms.mjs'
import {offlineRoutes} from '../shared/offline.mjs'
import {check} from './rules.mjs'
import {randomBytes,createHash} from 'node:crypto'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
export function harborHandler(dataDir,sweeps,allow,store=configuredArchive()){
 const root=import.meta.url
 const offline=offlineRoutes('/harbor/',new URL('./',root),['index.html','app.js','editions.mjs','tb-data.mjs','names.mjs','style.css','connection.js'],[])
 let timer
 function extension({rooms,save,dir,backup}){
  let retry=0,cleanup=0
  backup.init().catch(()=>console.warn('暮港存档恢复待重试'))
  const file=new URL('desk.key',dir)
  if(!existsSync(file))writeFileSync(file,randomBytes(18).toString('hex'),{mode:0o600,flag:'wx'})
  const key=readFileSync(file,'utf8').trim(),leases=new Map()
  function tick(code){
   const original=rooms.get(code),now=Date.now()
   if(!original)return
   const lost=original.online&&!(leases.get(code)?.until>now)
   const delay=monitor(original,now)
   const due=!blocked(original)&&original.phase==='review'&&original.deadline!=null&&original.deadline<=now
   if(!lost&&!due&&delay===(original.delay||0))return
   const r=structuredClone(original)
   r.delay=delay
   if(lost){
    r.online=false;r.disconnected=true;leases.delete(code)
    if(r.job&&r.deadline!=null&&!due&&!r.job.grace){r.deadline=Math.max(r.deadline,now+120000);r.job.grace=true}
   }
   if(due)engine(r).settle(r,null,null,now)
   save(r)
   backup.flush(code).catch(()=>{})
  }
  timer=setInterval(()=>{
   if(!backup.ready)return
   if(Date.now()>retry){retry=Date.now()+10000;backup.retry()}
   if(Date.now()>cleanup){
    cleanup=Date.now()+3600000
    try{backup.clean();store?.clean().catch(()=>{})}catch{console.warn('暮港过期清理待重试')}
   }
   for(const code of rooms.keys())try{tick(code)}catch(e){console.error('暮港结算失败',e.message)}
   for(const code of leases.keys())if(!rooms.get(code)?.online)leases.delete(code)
  },500);timer.unref()
  const hash=x=>createHash('sha256').update(String(x)).digest('hex')
  function invite(original,b){
   check(original.step===b.step)
   const r=structuredClone(original),ticket=b.cmd==='invite'?randomBytes(24).toString('hex'):null
   delete r.lastEnd;r.grant=null;r.invite=ticket?hash(ticket):null;r.expires=Date.now()+30*60000
   r.online=false;leases.delete(r.code)
   r.disconnected=!!ticket&&!!(original.online||original.disconnected||original.job)
   if(!blocked(r)&&r.job&&r.deadline!=null){
    if(ticket)r.deadline=Math.max(r.deadline,Date.now()+120000)
    else engine(r).settle(r,null,null)
   }
   save(r)
   return {ticket}
  }
  function desk(req,b){
   const local=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)&&!process.env.RENDER_EXTERNAL_URL&&key&&b.key===key
   tick(b.code)
   const r=structuredClone(rooms.get(b.code))
   check(r,'房间不存在')
   const {roles,status,configure,announce}=engine(r)
   const claiming=b.cmd==='claim'
   if(claiming){
    check(r.invite&&r.invite===hash(b.ticket)&&r.expires>Date.now(),'邀请已领取、撤销或过期')
    const grant=randomBytes(24).toString('hex')
    r.invite=null;r.grant=hash(grant);save(r);return {grant}
   }
   check(local||r.grant&&r.grant===hash(b.grant),'主持凭证无效，请联系房主重新邀请')
   const old=leases.get(b.code)
   check(typeof b.session==='string'&&b.session.length>=16,'控制会话无效')
   if(b.cmd==='attach'){
    check(!old||old.id===b.session||b.replace===true,'另一控制台在线，请确认接管')
    r.online=true;r.requested=false;r.disconnected=false
    if(r.job&&r.deadline!=null&&!r.job.reconnected){r.deadline=Math.max(r.deadline,Date.now()+90000);r.job.reconnected=true}
    save(r)
   }else{
    check(old?.id===b.session,'连接失效，请重新接管')
    if(b.cmd==='drop'){
     leases.delete(b.code);r.online=false;r.disconnected=false
     if(!blocked(r)&&r.job&&r.deadline!=null)engine(r).settle(r,null,null)
     save(r);return {closed:true}
    }
    if(b.cmd==='policy'){
     check(r.edition==='trouble-brewing')
     engine(r).setPolicy(r,b);save(r)
    }else if(b.cmd==='respond'){respond(r,b);save(r)}else if(b.cmd==='setup'){configure(r,b);save(r)}else if(b.cmd==='announce'){check(!blocked(r)&&!['human','ai'].includes(r.hosting),'请由玩家发起');announce(r,b);save(r)}else if(b.cmd==='judge'){
     check(r.job&&r.job.id===b.id,'过期裁决，已拒绝')
     engine(r).settle(r,b.values,b.reason,r.edition==='trouble-brewing'?b.book:undefined);save(r)
    }else check(b.cmd==='read')
   }
   leases.set(b.code,{id:b.session,until:Date.now()+15000})
   const {phase,night,log,audit,job,deadline,decoy,code,requested}=r
   return {lastEnd:r.lastEnd,gameNo:r.gameNo,policy:r.policy,policyVersion:['day','nominate'].includes(r.phase)?r.v:undefined,spyHistory:r.spyHistory?.map(({night,i,lines})=>({night,i,lines})),turn:r.turn,edition:edition(r.edition).id,threads:r.threads||[],paused:r.paused,hosting:r.hosting,draft:r.draft?{...r.draft,roles,undo:!!r.undoDraft}:null,step:r.step,events:r.events||[],mask:roles[r.mask],bluffs:r.bluffs?.map(k=>roles[k]),phase,night,log,audit,job,deadline,decoy,code,requested,now:Date.now(),
    players:r.players.map(p=>({state:status(p,night),used:!!p.used,name:p.name,role:roles[p.role],dead:p.dead,action:p.action,mail:p.mail}))}
  }
  return {tick,desk,invite}
 }
 const route=roomsHandler(dataDir,sweeps,allow,{game:'harbor',store,root,offline,check,initialize,move:(r,i,b)=>engine(r).move(r,i,b),view:playerView,limit:r=>engine(r).limit(r),initPlayer:()=>({dead:false,mail:[],action:null}),extension})
 function handle(req,res,path){
  // Only this public, room-independent guide. Never expose a general file route.
  if(req.method==='GET'&&path==='/harbor/storyteller.txt'){
   const skill=readFileSync(new URL('../skills/harbor-storyteller/SKILL.md',root),'utf8')
   res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
   res.end(skill.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/,'').trim());return
  }
  if(req.method==='GET'&&['/harbor/tb-data.mjs','/harbor/names.mjs','/harbor/editions.mjs'].includes(path)){
   res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-cache'})
   res.end(readFileSync(new URL(path.slice(8),root)));return
  }
  return route(req,res,path)
 }
 return {handle,close:()=>clearInterval(timer)}
}
