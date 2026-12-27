import {randomUUID} from 'node:crypto'
import {announce} from './events.mjs'
const ensure=(x)=>{if(!x)throw Error('请核对当前待办及操作权限')}
const clean=x=>{ensure(typeof x==='string'&&x.trim()&&x.length<=240);return x.trim()}
const open=r=>(r.threads||[]).filter(t=>!t.closed)
export const blocked=r=>!!r.paused||open(r).some(t=>t.block)
function pendingSince(r){
 const work=open(r).filter(t=>!t.waiting)
 const times=work.map(t=>t.since)
 if(r.phase==='setup'||r.job&&r.deadline==null)times.push(r.job?.started??r.setupAt)
 const valid=times.filter(Number.isFinite)
 return valid.length?Math.min(...valid):null
}
export function monitor(r,now){
 const since=pendingSince(r)
 return since==null?0:now-since>=120000?2:now-since>=60000?1:0
}
export function visible(r,i){
 const host=i===(r.host??0)
 return {held:blocked(r),paused:!!r.paused,...(host?{delay:r.delay||0,...(r.edition==='trouble-brewing'?{pendingSince:pendingSince(r),inviteUntil:r.invite?r.expires:null}:{})}:{}),
  inbox:(r.threads||[]).filter(t=>t.owner===i).map(({id,messages,closed,waiting,claim})=>({id,messages,closed,waiting,claim}))}
}
export function contact(r,i,b,publish=announce){
 const host=i===(r.host??0)
 if(['pause','resume'].includes(b.cmd)){
  ensure(host&&!['done','lobby'].includes(r.phase))
  r.paused=b.cmd==='pause';return true
 }
 if(!['ask','declare','reply','confirm','withdraw'].includes(b.cmd))return false
 ensure(!['lobby','setup','done'].includes(r.phase)&&['human','ai'].includes(r.hosting))
 r.threads??=[]
 if(['ask','declare'].includes(b.cmd)){
  ensure(!open(r).some(t=>t.owner===i)&&r.threads.length<200)
  const t={id:randomUUID(),owner:i,block:true,messages:[],since:Date.now()}
  if(b.cmd==='declare'){
   const {actor,target,kind}=b
   ensure(i===actor||host)
   const copy=structuredClone(r)
   publish(copy,b)
   t.claim={actor,target,kind}
   t.messages.push({text:copy.log[r.log.length]})
  }else t.messages.push({text:clean(b.text)})
  r.threads.push(t)
 }else{
  const t=open(r).find(t=>t.id===b.id&&t.owner===i)
  ensure(t)
  if(b.cmd==='withdraw')t.closed=true
  else if(b.cmd==='confirm'){
   ensure(t.claim&&t.waiting==='confirm'&&!r.paused&&!open(r).some(x=>x!==t&&x.block&&!x.claim))
   publish(r,{...t.claim,step:r.step})
   t.closed=true
  }else{
   ensure(t.waiting==='player'&&t.messages.length<30)
   t.messages.push({text:clean(b.text)});t.waiting=null;t.since=Date.now()
  }
 }
 return true
}
export function respond(r,b){
 const t=open(r).find(t=>t.id===b.id)
 ensure(t&&b.index===t.messages.length&&!t.waiting)
 if(b.op==='release'){ensure(!t.claim);t.block=false;return}
 ensure(['ask','close','repeat'].includes(b.op))
 if(b.op==='repeat'){
  ensure(t.claim)
  t.messages.push({desk:true,text:'请确认公开发布 · '+t.messages[0].text})
  t.waiting='confirm'
 }else{
  ensure(b.op==='close'||t.messages.length<29)
  t.messages.push({desk:true,text:clean(b.text)})
  if(b.op==='close')t.closed=true
  else t.waiting='player'
 }
}
