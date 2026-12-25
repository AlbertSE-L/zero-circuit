import {roomsHandler} from '../shared/rooms.mjs'
import {offlineRoutes} from '../shared/offline.mjs'
import {check,move,view,roles,settle} from './rules.mjs'
import {randomBytes,createHash} from 'node:crypto'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
export function harborHandler(dataDir,sweeps,allow){
 const root=import.meta.url
 const offline=offlineRoutes('/harbor/',new URL('./',root),['index.html','app.js','style.css','connection.js'],[])
 let timer
 function extension({rooms,save,dir}){
  const file=new URL('desk.key',dir)
  if(!existsSync(file))writeFileSync(file,randomBytes(18).toString('hex'),{mode:0o600,flag:'wx'})
  const key=readFileSync(file,'utf8').trim(),leases=new Map()
  function tick(code){
   const original=rooms.get(code),now=Date.now()
   if(!original)return
   const lost=original.online&&!(leases.get(code)?.until>now)
   const due=original.phase==='review'&&original.deadline<=now
   if(!lost&&!due)return
   const r=structuredClone(original)
   if(lost){r.online=false;leases.delete(code);if(r.job)r.deadline=Math.min(r.deadline,now+5000)}
   if(due)settle(r,null,null,now)
   save(r)
  }
  timer=setInterval(()=>{
   for(const code of rooms.keys())try{tick(code)}catch(e){console.error('暮港结算失败',e.message)}
   for(const code of leases.keys())if(!rooms.get(code)?.online)leases.delete(code)
  },500);timer.unref()
  const hash=x=>createHash('sha256').update(String(x)).digest('hex')
  function invite(original,b){
   check(original.step===b.step)
   const r=structuredClone(original),ticket=b.cmd==='invite'?randomBytes(24).toString('hex'):null
   r.grant=null;r.invite=ticket?hash(ticket):null;r.expires=Date.now()+30*60000
   r.online=false;leases.delete(r.code)
   if(r.job)r.deadline=Math.min(r.deadline,Date.now()+5000)
   save(r)
   return {ticket}
  }
  function desk(req,b){
   const local=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)&&!process.env.RENDER_EXTERNAL_URL&&key&&b.key===key
   tick(b.code)
   const r=structuredClone(rooms.get(b.code))
   check(r,'房间不存在')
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
    r.online=true;r.requested=false
    if(r.job)r.deadline=Math.min(r.job.started+45000,Date.now()+45000)
    save(r)
   }else{
    check(old?.id===b.session,'连接失效，请重新接管')
    if(b.cmd==='drop'){
     leases.delete(b.code);tick(b.code);return {closed:true}
    }
    if(b.cmd==='judge'){
     check(r.job&&r.job.id===b.id,'过期裁决，已拒绝')
     settle(r,b.values,b.reason);save(r)
    }else check(b.cmd==='read')
   }
   leases.set(b.code,{id:b.session,until:Date.now()+15000})
   const {phase,night,log,audit,job,signals,deadline,decoy,code,requested}=r
   return {phase,night,log,audit,job,signals,deadline,decoy,code,requested,now:Date.now(),
    players:r.players.map(p=>({name:p.name,role:roles[p.role],dead:p.dead,action:p.action,mail:p.mail}))}
  }
  return {tick,desk,invite}
 }
 const handle=roomsHandler(dataDir,sweeps,allow,{game:'harbor',root,offline,check,move,view,limit:r=>r.fixed?8:15,initPlayer:()=>({dead:false,mail:[],action:null}),extension})
 return {handle,close:()=>clearInterval(timer)}
}
