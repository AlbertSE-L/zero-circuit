import {readiness} from '../shared/lobby.mjs'
import {randomInt} from '../shared/draw.mjs'
import {randomUUID} from 'node:crypto'
export function check(ok,msg='操作已过期，请刷新'){if(!ok)throw Error(msg)}
function mix(a){
 for(let i=a.length-1;i>0;i--){
  const j=randomInt(i+1)
  ;[a[i],a[j]]=[a[j],a[i]]
 }
 return a
}
export function waiting(r){
 return r.players.flatMap((p,i)=>{
  if(r.phase==='hint')return i===r.lead?[i]:[]
  if(i===r.lead||p.skip)return []
  return (r.phase==='pick'&&p.pick==null)||(r.phase==='vote'&&p.vote==null)?[i]:[]
 })
}
function round(r){
 r.phase='hint';r.hint='';r.gallery=[];r.round++
 for(const p of r.players){
  p.skip=false;p.pick=p.vote=null;p.gain=0
  while(p.hand.length<6){
   if(!r.deck.length){r.deck=mix(r.discard);r.discard=[]}
   check(r.deck.length,'牌库不足')
   p.hand.push(r.deck.pop())
  }
 }
}
function reset(r){
 r.phase='lobby';r.gallery=[];r.round=0;r.hint='';r.lead=null
 for(const p of r.players)Object.assign(p,{score:0,hand:[],pick:null,vote:null,skip:false,gain:0})
}
function advance(r){
 const ps=r.players
 if(waiting(r).length)return
 if(r.phase==='pick'){
  r.gallery=mix(ps.flatMap((p,i)=>p.pick==null?[]:[i]))
  r.phase='vote'
 }else if(r.phase==='vote'){
  const votes=ps.filter(p=>p.vote!=null)
  const hits=votes.filter(p=>p.vote===r.lead).length
  const partial=hits>0&&hits<votes.length
  for(const [i,p] of ps.entries()){
   const lure=Math.min(3,votes.filter(v=>v.vote===i).length)
   p.gain=i===r.lead?(partial?3+Number(Math.abs(2*hits-votes.length)<=1):0):
    p.skip?0:lure+(partial?(p.vote===r.lead?3:0):hits?1:2)
   p.score+=p.gain
  }
  r.phase='reveal'
 }
}
export function move(r,i,b,count){
 const ps=r.players,p=ps[i],host=i===(r.host??0),cmd=b.cmd
 check(b.step===r.step)
 if(['kick','abort','start','next','skip','again'].includes(cmd))check(host,'仅房主可操作')
 if(cmd==='abort')reset(r)
 else if(cmd==='kick'||cmd==='leave'){
  const j=cmd==='leave'?i:b.target
  check(Number.isInteger(j)&&ps[j]&&(cmd==='leave'||j!==i),'座位不正确')
  if(r.phase!=='lobby')reset(r)
  ps.splice(j,1)
 }else if(cmd==='start'||cmd==='again'){
  check(['lobby','end'].includes(r.phase)&&ps.length>=3,'至少需要 3 人')
  reset(r)
  const choices=ps.map((_,n)=>n).filter(n=>ps[n].id!==r.first)
  r.lead=choices[randomInt(choices.length)];r.first=ps[r.lead].id
  r.total=ps.length*(r.cycles===2?2:1)
  r.deck=mix(Array.from({length:count},(_,n)=>n));r.discard=[]
  round(r)
 }else if(cmd==='next'){
  check(r.phase==='reveal')
  if(r.round===r.total)r.phase='end'
  else{
   for(const q of ps)if(q.pick!=null){
    q.hand.splice(q.hand.indexOf(q.pick),1);r.discard.push(q.pick)
   }
   r.lead=(r.lead+1)%ps.length;round(r)
  }
 }else if(cmd==='skip'){
  const pending=waiting(r)
  check(pending.includes(b.target),'该玩家已经操作')
  if(r.phase==='hint')r.lead=(r.lead+1)%ps.length
  else{
   check(ps.filter((q,n)=>!q.skip&&n!==r.lead).length>2,'至少保留两名投票者')
   ps[b.target].skip=true;advance(r)
  }
 }else if(cmd==='hint'){
  check(r.phase==='hint'&&r.lead===i&&p.hand.includes(b.card))
  r.hint=String(b.hint||'').trim().slice(0,60)||'请听织梦人口述'
  p.pick=b.card;r.phase='pick'
 }else if(cmd==='pick'||cmd==='vote'){
  check(r.phase===cmd&&i!==r.lead&&!p.skip)
  if(cmd==='pick'){check(p.hand.includes(b.card));p.pick=b.card}
  else{
   const owner=r.gallery.find(j=>ps[j].pick===b.card)
   check(owner!=null&&owner!==i,'不能投给自己');p.vote=owner
  }
  const before=r.phase
  advance(r)
  if(before===r.phase)return
 }else throw Error('未知操作')
 r.step=randomUUID()
}
export function view(r,i){
 const reveal=['reveal','end'].includes(r.phase),p=r.players[i]
 return {...readiness(r),cycles:r.cycles||1,host:r.host??0,swap:r.swap,code:r.code,v:r.v,step:r.step,me:i,phase:r.phase,lead:r.lead,hint:r.hint,round:r.round,total:r.total,
  players:r.players.map(q=>({name:q.name,score:q.score,skip:q.skip,...(reveal?{gain:q.gain,vote:q.vote}:{})})),
  waiting:waiting(r),hand:['hint','pick'].includes(r.phase)?p.hand:[],own:p.pick,
  vote:p.vote==null?null:r.players[p.vote].pick,
  gallery:(r.gallery||[]).map(j=>({card:r.players[j].pick,...(reveal?{owner:j}:{})}))}
}
