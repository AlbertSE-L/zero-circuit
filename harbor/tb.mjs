import {randomUUID} from 'node:crypto'
import {roles,tips,group} from './tb-data.mjs'
import {draft,sample,validate} from './tb-setup.mjs'
import {blocked,contact,visible} from './dialogue.mjs'
import {readiness} from '../shared/lobby.mjs'
import {exchange} from '../shared/swap.mjs'
import {check,nominate,cast} from './rules.mjs'
export {roles}
export const limit=()=>15
const ids=r=>r.players.map((p,i)=>i)
const live=r=>ids(r).filter(i=>!r.players[i].dead)
const seat=i=>(i+1)+'号'
const phase=(r,p)=>{r.step=randomUUID();r.phase=p}
const log=(r,s)=>r.log.push('第'+r.night+'天 · '+s)
const tell=(r,i,s)=>r.players[i].mail.push('第'+r.night+'夜 · '+s)
const mask=p=>p.role===14?p.mask:p.role
export function status(p,n){
 const poisoned=p.poisonedOn===n&&n>0,drunk=p.role===14
 return {poisoned,drunk,active:!p.dead&&!poisoned&&!drunk}
}
const active=(r,i)=>status(r.players[i],r.night).active
const healthy=(r,i)=>r.players[i].poisonedOn!==r.night&&r.players[i].role!==14
const by=(r,k)=>live(r).find(i=>r.players[i].role===k)
const win=(r,s)=>{r.winner=s;phase(r,'done');log(r,s)}
function finish(r){
 if(by(r,21)==null)win(r,'善良获胜 · 恶魔出局')
 else if(live(r).length<=2)win(r,'邪恶获胜 · 只剩两人')
 return r.phase==='done'
}
function inherit(r,j){
 r.players[j].role=21
 r.players[j].lateAlly=null
 tell(r,j,'你现在是小恶魔')
}
function kill(r,i,cause,heir){
 const p=r.players[i],before=live(r).length
 if(p.dead)return
 p.dead=true
 if(cause==='处决'){
  r.executed=i
  if(p.role===16&&healthy(r,i))return win(r,'邪恶获胜 · 圣徒死于处决')
 }
 if(p.role===21){
  const scarlet=by(r,20)
  if(before>=5&&scarlet!=null&&active(r,scarlet))inherit(r,scarlet)
  else if(heir!=null)inherit(r,heir)
 }
 if(cause==='夜袭'){
  r.deaths.push(i)
  if(mask(p)===8)r.queue.unshift(i)
 }
}
function night(r){
 r.night++;r.spyBook=null;r.deaths=[];r.guard=null;r.master=null;r.ballot=null;r.ballots=[]
 r.players.forEach(p=>{p.action=null;p.poisonedOn=null})
 const order=r.night===1?[17,0,1,2,3,4,5,13,18]:[17,7,21,4,5,6,13,18]
 r.queue=order.flatMap(k=>live(r).filter(i=>mask(r.players[i])===k))
 phase(r,'night');advance(r)
}
export function configure(r,b){
 check(r.phase==='setup'&&b.step===r.step&&!blocked(r))
 const d=structuredClone(r.draft),n=r.players.length
 if(b.op==='confirm'){
  validate(d,n)
  Object.assign(r,{bluffs:d.bluffs,mask:d.mask,decoy:d.decoy,draft:null,undoDraft:null,night:0,log:[],audit:[],executed:null,events:[]})
  r.players.forEach((p,i)=>Object.assign(p,{lateAlly:null,role:d.deck[i],mask:d.deck[i]===14?d.mask:null,used:false,dead:false,spent:false,mail:[]}))
  for(const [i,p] of r.players.entries())if(n>=7&&p.role>=17)p.lateAlly=ids(r).filter(j=>j!==i&&r.players[j].role>=17).map(j=>seat(j)+(p.role!==21&&r.players[j].role===21?'（恶魔）':'')).join('、')
  night(r);return
 }
 if(b.op==='undo'){
  check(r.undoDraft);r.draft=r.undoDraft;r.undoDraft=null
 }else{
  if(b.op==='lock'){
   check(Number.isInteger(b.i)&&r.players[b.i])
   d.locks=d.locks.includes(b.i)?d.locks.filter(i=>i!==b.i):[...d.locks,b.i]
  }else if(b.op==='roll'){
   const open=ids(r).filter(i=>!d.locks.includes(i))
   const pool=sample(open.map(i=>d.deck[i]),open.length)
   for(const i of open)d.deck[i]=pool.pop()
   d.decoy=sample(ids(r).filter(i=>d.deck[i]<17))[0]
  }else if(b.op==='edit'){
   check(Array.isArray(b.deck)&&d.locks.every(i=>b.deck[i]===d.deck[i]),'锁定席位不可修改')
   Object.assign(d,{deck:b.deck,mask:b.mask,bluffs:b.bluffs,decoy:b.decoy})
  }else throw Error('操作无效')
  r.undoDraft=r.draft;r.draft=validate(d,n)
 }
 r.step=randomUUID()
}
function review(r,i,label,truth,options,kind='info',data={}){
 const reason=!healthy(r,i)?'醉酒或中毒':'说书人复核'
 r.job={id:randomUUID(),started:Date.now(),kind,data,night:r.night,choices:[{i,label,truth,options,auto:truth,basis:'按当时状态核对',reason}],fixed:[],poison:null,guard:r.guard??null,attack:null}
 r.deadline=null;phase(r,'review')
}
function information(r,i,k,a){
 const ps=r.players,L=live(r),n=L.length,j=L.indexOf(i),all=ids(r)
 const evil=x=>ps[x].role>=17
 let truth,options,label=roles[k]
 if(k<3){
  const candidates=all.filter(x=>x!==i&&group(ps[x].role)===k)
  // A five-seat Baron game can leave the Washerwoman as the sole Townsfolk.
  if(k===0&&!candidates.length&&ps[i].role===0)candidates.push(i)
  const names=roles.filter((_,x)=>group(x)===k)
  options=k?['没有此类角色']:[]
  const pair=(x,y,name)=>[x,y].sort((a,b)=>a-b).map(seat).join('、')+' 中有 '+name
  for(const x of all)for(const y of all)if(x<y&&x!==i&&y!==i)for(const name of names)options.push(pair(x,y,name))
  if(candidates.length){
   const x=sample(candidates)[0],y=sample(all.filter(z=>z!==i&&z!==x))[0]
   truth=pair(x,y,roles[ps[x].role])
  }else truth=options[0]
  options=[truth,...options.filter(x=>x!==truth)]
 }else if(k===3||k===4){
  truth=String(k===3?all.filter(x=>evil(x)&&evil((x+1)%ps.length)).length:[L.at(j-1),L[(j+1)%n]].filter(evil).length)
  options=Array.from({length:k===3?ps.length+1:3},(_,i)=>String(i))
 }else if(k===5){
  label+=' '+a.map(seat).join('、')
  truth=a.some(x=>x===r.decoy||ps[x].role===21)?'是':'否';options=['是','否']
 }else if(k===6||k===8){
  const target=k===6?r.executed:a[0]
  label+=' '+seat(target);truth=roles[ps[target].role];options=roles
 }else return
 const affected=!healthy(r,i)
 const flexible=ps.some(p=>[15,18].includes(p.role)&&p.poisonedOn!==r.night)
 if(!affected&&!flexible&&k<3){
  options=options.filter(text=>text==='没有此类角色'?truth===text:all.some(x=>group(ps[x].role)===k&&text.endsWith(' '+roles[ps[x].role])&&text.split(' ')[0].split('、').includes(seat(x))))
 }
 if(affected||k<3||flexible)review(r,i,label,truth,options)
 else tell(r,i,label+' · '+truth)
}
function advance(r){
 r.turn=null
 while(r.queue.length){
  const i=r.queue.shift(),p=r.players[i],k=mask(p)
  if(p.dead&&k!==8||k===6&&r.executed==null)continue
  if([17,7,21,5,8,13,18].includes(k)){
   if(k===18&&!active(r,i)){
    const fake=draft(r.players.length)
    const j=fake.deck.indexOf(18)
    if(j>=0)[fake.deck[i],fake.deck[j]]=[18,fake.deck[i]]
    else fake.deck[i]=18
    r.spyBook=fake.deck.map((role,x)=>seat(x)+' '+roles[role]+(r.players[x].dead?' 已死亡':'')).concat('伪装 '+fake.bluffs.map(x=>roles[x]).join('、'))
   }
   r.turn=i;phase(r,'night');return
  }
  information(r,i,k)
  if(r.job)return
 }
 log(r,r.deaths.length?r.deaths.map(seat).join('、')+'夜间死亡':'平安夜')
 if(!finish(r))phase(r,'day')
}
function task(r,i){
 if(r.phase!=='night'||r.turn!==i)return null
 const k=mask(r.players[i])
 return {label:roles[k]+' · '+tips[k],count:k===18?0:k===5?2:1,self:![7,13].includes(k),any:true}
}
function attack(r,i,x){
 const p=r.players[x]
 if(p.dead||r.guard===x||p.role===11&&active(r,x))return
 if(p.role===12&&active(r,x)){
  const options=live(r).map(seat)
  return review(r,i,'镇长夜袭 · 选择死亡者',seat(x),options,'mayor')
 }
 const heirs=live(r).filter(j=>group(r.players[j].role)===2)
 if(x===i&&heirs.length&&!(live(r).length>=5&&heirs.some(j=>r.players[j].role===20&&active(r,j))))
  return review(r,i,'小恶魔自刀 · 选择继任者',seat(heirs[0]),heirs.map(seat),'heir')
 kill(r,x,'夜袭')
}
function act(r,i,a){
 const t=task(r,i),p=r.players[i],k=mask(p)
 check(t&&Array.isArray(a)&&a.length===t.count&&new Set(a).size===a.length&&a.every(x=>Number.isInteger(x)&&r.players[x]&&(t.self||x!==i)))
 const x=a[0];p.action=a
 if(k===17)r.players[x].poisonedOn=r.night
 if(k===7&&active(r,i))r.guard=x
 if(k===13&&active(r,i))r.master=x
 if(k===21&&active(r,i))attack(r,i,x)
 if(k===5||k===8)information(r,i,k,a)
 if(!r.job)advance(r)
}
function execute(r,i){
 if(i!=null){
  log(r,seat(i)+'被处决')
  kill(r,i,'处决')
 }else{
  const m=by(r,12)
  if(live(r).length===3&&m!=null&&active(r,m))return win(r,'善良获胜 · 镇长')
  log(r,'无人被处决')
 }
 if(r.phase!=='done'&&!finish(r))night(r)
}
function virgin(r,i){
 r.ballot=null
 execute(r,i)
}
function shot(r,i,x,hit){
 if(hit&&!r.players[x].dead){
  kill(r,x,'猎手');log(r,seat(x)+'死亡');finish(r)
 }else log(r,'无人死亡')
}
export function announce(r,{actor,target,kind,step}){
 check(step===r.step&&['day','nominate'].includes(r.phase)&&kind==='slay')
 const p=r.players[actor],q=r.players[target]
 check(Number.isInteger(actor)&&Number.isInteger(target)&&p&&q&&!p.dead&&!q.dead)
 check(!r.events.some(e=>e.actor===actor&&e.night===r.night),'今日已声明')
 r.events.push({actor,target,night:r.night})
 log(r,seat(actor)+'声明猎手，目标'+seat(target))
 const valid=p.role===10&&active(r,actor)&&!p.used
 if(p.role===10)p.used=true
 r.step=randomUUID()
 if(valid&&q.role===15&&active(r,target))return review(r,actor,'陌客是否被视为恶魔','否',['否','是'],'shot',{target,phase:r.phase})
 shot(r,actor,target,valid&&q.role===21)
}
export function settle(r,values,reason){
 const job=r.job
 check(job&&r.phase==='review'&&r.online&&!blocked(r))
 const q=job.choices[0],i=q.i,v=values?.[0]
 check(Array.isArray(values)&&values.length===1&&q.options.includes(v)&&typeof reason==='string'&&reason.trim()&&reason.length<=160)
 r.audit.push({night:r.night,reason,manual:true,results:[{...q,options:undefined,given:v}],poison:null,guard:r.guard??null,attack:null})
 r.job=null
 const x=parseInt(v,10)-1
 if(job.kind==='virgin'){
  phase(r,'vote')
  if(v==='是')virgin(r,i)
  return
 }
 if(job.kind==='shot'){
  phase(r,job.data.phase);shot(r,i,job.data.target,v==='是');return
 }
 if(job.kind==='heir')kill(r,i,'夜袭',x)
 else if(job.kind==='mayor'){
  if(x!==r.guard&&!(r.players[x].role===11&&active(r,x)))kill(r,x,'夜袭')
 }else tell(r,i,q.label+' · '+v)
 advance(r)
}
function reset(r){
 for(const p of r.players){
  for(const k of ['role','mask','poisonedOn','used','action','lateAlly'])delete p[k]
  Object.assign(p,{dead:false,spent:false,mail:[],prepared:false})
 }
 for(const k of ['spyBook','draft','undoDraft','bluffs','decoy','mask','queue','master','guard','turn','job','deadline','winner','ballot','executed','deaths','setupAt'])delete r[k]
 Object.assign(r,{log:[],ballots:[],audit:[],threads:[],events:[],night:0,paused:false,delay:0,swap:null})
 phase(r,'lobby')
}
export function move(r,i,b){
 const {cmd,j}=b,host=i===(r.host??0),ps=r.players
 check(b.step===r.step)
 if(contact(r,i,b,announce))return
 if(cmd==='leave'||cmd==='kick'){
  check(cmd==='leave'||host&&Number.isInteger(j)&&j!==i&&ps[j])
  const h=ps[r.host??0]
  if(cmd==='leave'&&host){delete r.invite;delete r.grant;r.online=false}
  ps.splice(cmd==='leave'?i:j,1);r.host=Math.max(0,ps.indexOf(h));reset(r);return
 }
 if(host&&cmd==='stop')return reset(r)
 check(!blocked(r),'等待主持处理')
 if(exchange(r,i,cmd,j))return
 if(r.phase==='lobby'&&host){
  if(cmd==='hosting'){
   check(['human','ai'].includes(b.hosting));r.hosting=b.hosting;phase(r,'lobby');return
  }
  check(cmd==='start')
  r.draft=draft(ps.length);r.setupAt=Date.now();r.log=[];r.audit=[];r.night=0;phase(r,'setup');return
 }
 if(cmd==='act')return act(r,i,b.targets)
 if(host&&cmd==='vote'&&r.phase==='day'){phase(r,'nominate');return}
 if(cmd==='nominate'&&r.phase==='nominate'){
  nominate(r,i,j)
  const v=ps[j]
  if(v.role===9&&!v.used){
   v.used=true
   if(active(r,j)){
    if(group(ps[i].role)===0)return virgin(r,i)
    if(ps[i].role===18&&active(r,i))review(r,i,'间谍是否视为镇民触发贞洁者','否',['否','是'],'virgin')
   }
  }
  return
 }
 if(cmd==='cast'&&r.phase==='vote'){
  const ballot=r.ballot
  if(b.yes&&ps[i].role===13&&active(r,i)&&r.master!=null)check(ballot.yes.includes(r.master)||ballot.order.includes(r.master),'主人未投票')
  if(ballot.order.length===1){
   const butler=by(r,13)
   if(butler!=null&&active(r,butler)&&r.master!=null&&!ballot.yes.includes(r.master)&&!(i===r.master&&b.yes))
    ballot.yes=ballot.yes.filter(x=>x!==butler)
  }
  cast(r,i,b.yes);return
 }
 if(host&&cmd==='endDay'&&r.phase==='nominate'){
  const max=Math.max(0,...r.ballots.map(x=>x.yes.length))
  const top=r.ballots.filter(x=>x.yes.length===max)
  execute(r,max>=Math.ceil(live(r).length/2)&&top.length===1?top[0].target:null);return
 }
 throw Error('当前无法执行')
}
export function view(r,i){
 const p=r.players[i],host=r.host??0,done=r.phase==='done',k=mask(p),evil=p.role>=17
 const taskNow=task(r,i),night=['night','review'].includes(r.phase)
 const players=r.players.map((q,j)=>({name:q.name,dead:!!q.dead&&!(night&&r.deaths?.includes(j)),spent:!!q.spent,role:done?roles[q.role]:undefined}))
 const identity=k==null?null:{name:roles[k],tip:tips[k],side:evil?'邪恶':'善良',
  ally:p.lateAlly,
  bluffs:p.role===21?r.bluffs.map(x=>roles[x]):undefined}
 const grimoire=taskNow&&k===18&&!active(r,i)?r.spyBook:taskNow&&k===18&&active(r,i)?r.players.map((q,j)=>seat(j)+' '+roles[q.role]+(q.dead?' 已死亡':'')+(q.role===14?' 梦中'+roles[q.mask]:'')+(q.poisonedOn===r.night?' 中毒':'')+(r.decoy===j?' 干扰项':'')+(q.used?' 已用':'')).concat('伪装 '+r.bluffs.map(x=>roles[x]).join('、')):undefined
 return {...readiness(r),...visible(r,i),host,me:i,players,identity,task:taskNow,grimoire,mail:p.mail,
  code:r.code,step:r.step,v:r.v,phase:r.phase,night:r.night,hosting:r.hosting,swap:r.swap,
  ballot:r.ballot,ballots:r.ballots||[],threshold:Math.ceil(players.filter(p=>!p.dead).length/2),
  waiting:[],waitingCount:0,winner:r.winner,log:r.log||[],recap:done?[]:undefined,
  ...(i===host?{invited:!!(r.grant||r.invite),online:!!r.online,disconnected:!!r.disconnected}:{} )}
}
