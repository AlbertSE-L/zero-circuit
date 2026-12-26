import {blocked,contact,visible} from './dialogue.mjs'
import {draft,revise} from './setup.mjs'
import {readiness} from '../shared/lobby.mjs'
import {exchange} from '../shared/swap.mjs'
import {status,death,event} from './events.mjs'
import {deal,dark,presets,extra,tips as extraTips} from './formation.mjs'
import {randomInt} from '../shared/draw.mjs'
import {randomUUID} from 'node:crypto'
export const roles=['档案员','听潮人','测光员','巡堤人','记录员','雾中客','扰频者','熄灯人',...extra,'西岸哨','双桅哨','东岸哨','远灯哨','引航员','锚卫']
const tips=['首夜获得一对座位，其中一人是巡堤人。','每夜获知左右最近两个存活邻座中的暗方人数。','每夜选两人，检测是否含熄灯人或固定假信标。','每夜守护一名其他玩家，抵挡夜袭。','每夜得知上日因放逐死亡者的身份。','你收到的邻座读数可能失真。','每夜选一名其他玩家，使其能力失效或信息受扰。','从第二夜起选择一名其他玩家发动夜袭。',...extraTips,'每夜获知逆时针最近存活者是否为暗方。','每夜获知最近两名存活邻座是否同阵营。','每夜获知顺时针第二位存活者是否为暗方。','每夜获知逆时针第二位存活者是否为暗方。','限一次，白天请主持登记引航，为另一人抵挡次夜夜袭。受扰时仍消耗机会。','当日有人获票提名你但无人被放逐时，次夜可抵挡一次夜袭。']
export function check(ok,msg='操作已失效，请同步'){if(!ok)throw Error(msg)}
const indices=r=>r.players.map((_,i)=>i)
const live=r=>indices(r).filter(i=>!r.players[i].dead)
const evil=(r,i)=>dark(r.players[i].role)
const seat=i=>(i+1)+'号'
const random=a=>a[randomInt(a.length)]
const phase=(r,name)=>{r.phase=name;r.step=randomUUID()}
const note=(r,msg)=>r.log.push('第'+r.night+'轮 · '+msg)
const tell=(r,i,msg)=>r.players[i].mail.push('第'+r.night+'夜 · '+msg)
const drawn=p=>p.role===5?(p.mask??1):p.role
function start(r){
 check(!r.swap,'请先处理换座申请')
 check(!r.fixed||r.players.length===8,'固定版需要八人')
 r.setupAt=Date.now();r.draft=draft(r)
 r.log=[];r.audit=[];r.night=0
 phase(r,'setup')
 if(!r.hosting||r.hosting==='auto')dealDraft(r)
}
export function configure(r,b){
 check(!r.paused&&r.phase==='setup'&&r.step===b.step&&r.draft,'开局配置已失效')
 if(b.op==='confirm')dealDraft(r)
 else revise(r,b)
}
function dealDraft(r){
 const {deck,mask,bluffs,decoy}=r.draft
 r.draft=r.undoDraft=null
 Object.assign(r,{mask,bluffs,events:[],escort:null,anchor:null,executedDeath:null})
 r.swap=null
 for(const p of r.players)Object.assign(p,{role:deck.shift(),poisonedOn:null,used:false,dead:false,spent:false,mail:[],action:null})
 Object.assign(r,{night:0,log:[],audit:[],job:null,requested:false,winner:null,ban:null,deadline:null,previous:null})
 for(const p of r.players)p.mask=p.role===5?r.mask:null
 r.decoy=decoy
 night(r)
}
function night(r){
 r.ballots=[];r.ballot=null;r.night++
 phase(r,'night')
 for(const p of r.players){p.action=null;p.poisonedOn=null}
 event(r,'night')
 note(r,'雾潮到港，存活者请确认夜间行动')
}
function task(r,i){
 const p=r.players[i]
 if(p.dead||p.action!==null)return null
 if(r.phase!=='night')return null
 const count=p.role===2?2:[3,6].includes(p.role)||p.role===7&&r.night>1?1:0
 return {label:count?['','','选择两座信标','选择保护目标','','','选择干扰目标','选择夜袭目标'][p.role]:'确认守夜',count}
}
function finish(r){
 const living=live(r)
 const result=!living.some(i=>r.players[i].role===7)?'明方 · 熄灯人已被放逐或出局':
  living.length<=2||living.every(i=>evil(r,i))?'暗方 · 港口失守':null
 if(result){phase(r,'done');r.winner=result;note(r,result);return true}
 return false
}

function quota(r){return Math.ceil(live(r).length/2)}
export function nominate(r,i,j){
 check(!r.players[i].dead&&!r.ballots.some(x=>x.by===i),'只能由存活者每天提名一次')
 check(Number.isInteger(j)&&r.players[j]&&!r.ballots.some(x=>x.target===j),'该座位今日已被提名')
 const order=indices(r).map(k=>(j+1+k)%r.players.length).filter(k=>!r.players[k].spent)
 r.ballot={by:i,target:j,order,yes:[]}
 phase(r,'vote')
 note(r,seat(i)+'提名'+seat(j))
}
export function cast(r,i,yes){
 const b=r.ballot
 check(b&&b.order[0]===i&&typeof yes==='boolean','请按座次表决')
 if(yes){b.yes.push(i);if(r.players[i].dead)r.players[i].spent=true}
 b.order.shift()
 if(!b.order.length){
  note(r,seat(b.target)+' · '+b.yes.length+'票，赞成 '+(b.yes.map(seat).join('、')||'无'))
  r.ballots.push(b);r.ballot=null;phase(r,'nominate')
 }else r.step=randomUUID()
}
function vote(r){
 const max=Math.max(0,...r.ballots.map(b=>b.yes.length))
 const tied=r.ballots.filter(b=>b.yes.length===max)
 const top=tied.length===1&&max>=quota(r)?tied[0]:null
 r.ban=top?.target??null
 r.darkVote=!!top?.yes.some(i=>evil(r,i))
 r.executedDeath=null
 r.anchor=r.ban===null?r.ballots.find(b=>b.yes.length&&r.players[b.target].role===20&&status(r.players[b.target],r.night).active)?.target??null:null
 if(r.ban!==null){
  event(r,'execution',{seat:r.ban})
  if(r.players[r.ban].dead){note(r,'放逐已出局者，无人新增出局')}
  if(death(r,r.ban,'execution'))r.executedDeath=r.ban
  note(r,seat(r.ban)+'被放逐')
 }else if(tied.length>1&&max>=quota(r))note(r,'最高票并列，不放逐')
 else{note(r,'无人达到门槛，不放逐')}
 if(!finish(r))night(r)
}
function suggest(r,q){
 const past=r.audit.flatMap(a=>a.results).filter(x=>x.i===q.i)
 const last=past.at(-1),same=last&&last.pair.join()===q.pair.join()
 if(same&&last.truth===q.truth&&q.reason.includes('醉酒')&&q.options.includes(last.given)&&randomInt(3))return [last.given,'相同条件下优先保持读数连贯']
 return [random(q.options),'仅在合法反馈中抽取，保留真实反馈的可能']
}
function resolve(r,now){
 const ps=r.players,by=k=>live(r).find(i=>ps[i].role===k)
 const pick=k=>ps[by(k)]?.action?.[0]??null
 const poison=pick(6)
 if(poison!==null)ps[poison].poisonedOn=r.night
 const enabled=k=>by(k)!=null&&status(ps[by(k)],r.night).active
 const guard=enabled(3)?pick(3):null,attack=enabled(7)?pick(7):null
 const escort=r.escort?.night===r.night?r.escort.target:null
 const anchor=enabled(20)?r.anchor:null
 const blocked=attack!==null&&[guard,escort,anchor].includes(attack)
 event(r,'nightEffects',{poison,guard,attack,escort,anchor,blocked})
 r.anchor=null;r.escort=null
 if(attack!==null&&!blocked)death(r,attack,'attack')
 // Rebuild eligibility after deaths. Submitted targets are intents only.
 const living=live(r),fixed=[],choices=[]
 for(const i of living){
  const p=ps[i],role=drawn(p),n=living.indexOf(i)
  const state=status(p,r.night)
  const reason=[state.drunk?'醉酒':'',state.poisoned?'中毒':''].filter(Boolean).join('+')
  let pair=[],truth,options,label
  if(role===1){
   pair=[living.at(n-1),living[(n+1)%living.length]]
   truth=String(pair.filter(j=>evil(r,j)).length);options=['0','1','2'];label='最近两邻座的暗方人数'
  }else if(role===2){
   pair=p.action;truth=pair.some(j=>j===r.decoy||[7,13].includes(ps[j].role))?'亮':'暗';options=['亮','暗'];label=pair.map(seat).join('、')+' 的信标'
  }else if(role===0&&r.night===1){
   const k=by(3),other=random(indices(r).filter(j=>j!==i&&j!==k))
   pair=[k,other].sort((a,b)=>a-b);label='巡堤人位于以下座位之一'
   truth=pair.map(seat).join('、')
   options=[truth,[other,indices(r).find(j=>![i,k,other].includes(j))].sort((a,b)=>a-b).map(seat).join('、')]
  }else if(role===4&&r.ban!=null&&r.executedDeath===r.ban){
   pair=[r.ban];label='上日放逐身份';truth=roles[ps[r.ban].role];options=[...roles]
  }else if(role===8){
   truth=String(living.filter(j=>evil(r,j)).length);options=['0','1','2','3','4'];label='在场暗方人数'
  }else if(role===9&&(ps.length!==12||r.night%2===1)){
   pair=[living[(n+1)%living.length]];truth=evil(r,pair[0])?'是':'否';options=['是','否'];label='顺时针邻座是否暗方'
  }else if(role===10&&r.ban!==null){
   truth=r.darkVote?'是':'否';options=['是','否'];label='暗方是否参与放逐'
  }else if(role===11){
   truth=living.some((j,k)=>evil(r,j)&&evil(r,living[(k+1)%living.length]))?'是':'否';options=['是','否'];label='是否有相邻暗方'
  }else if(role>=15&&role<=18){
   const before=living.at(n-1),after=living[(n+1)%living.length]
   pair=role===16?[before,after]:[living[(n+living.length+({15:-1,17:2,18:-2})[role])%living.length]]
   label=role===16?'两邻座是否同阵营':seat(pair[0])+'是否为暗方'
   truth=(role===16?evil(r,before)===evil(r,after):evil(r,pair[0]))?'是':'否';options=['是','否']
  }else if(role===14){
   truth=by(3)!==undefined?'是':'否';options=['是','否'];label='巡堤人是否在场'
  }else continue
  const q={i,label,pair,truth,options,reason}
  if(reason){[q.auto,q.basis]=suggest(r,q);choices.push(q)}
  else fixed.push({...q,given:truth})
 }
 r.job={id:randomUUID(),night:r.night,poison,guard,attack,blocked,choices,fixed,started:now,
  actions:ps.map(p=>p.action)}
 phase(r,'review')
 if(['ai','human'].includes(r.hosting)){
  r.deadline=null
  if(!choices.length)settle(r,null,null,now)
  return
 }
 r.deadline=now+(r.online?90000:r.disconnected?120000:3000)
}
export function settle(r,values,reason,now=Date.now()){
 const job=r.job
 check(!blocked(r)&&r.phase==='review'&&job)
 const manual=values!==null
 if(manual){
  check((r.deadline==null||now<r.deadline)&&r.online,'裁决已过期')
  check(Array.isArray(values)&&values.length===job.choices.length&&job.choices.every((q,i)=>q.options.includes(values[i])),'裁决超出合法范围')
  check(typeof reason==='string'&&reason.trim()&&reason.length<=160,'请填写裁决理由')
 }
 const results=[...job.fixed,...job.choices.map((q,i)=>({...q,given:manual?values[i]:q.auto}))]
 for(const q of results)if(!r.players[q.i].dead)tell(r,q.i,q.label+' · '+q.given)
 const {choices,fixed,...record}=job
 r.audit.push({...record,results,manual,reason:manual?reason:'自动托管',duration:now-job.started})
 r.job=null;r.deadline=null
 note(r,job.attack===null||job.blocked?'平安天亮':seat(job.attack)+'于夜间出局')
 if(!finish(r))phase(r,'day')
}
export function move(r,i,b){
 check(b.step===r.step)
 const {cmd,j}=b,ps=r.players,host=i===(r.host??0)
 if(contact(r,i,b))return
 if(blocked(r)&&!['stop','kick','leave'].includes(cmd))throw Error('请等待主持处理或恢复')
 if(exchange(r,i,cmd,j))return
 if(host&&r.phase==='lobby'&&cmd==='hosting'){
  check(['auto','human','ai'].includes(b.hosting))
  r.hosting=b.hosting;phase(r,'lobby');return
 }
 if(host&&r.phase==='setup'&&cmd==='autoDeal'){dealDraft(r);return}
 if(host&&r.phase==='lobby'&&cmd==='mode'){
  const mode=b.mode??(b.fixed?'classic':'tide')
  check(Object.hasOwn(presets,mode)&&typeof mode==='string','未知版型')
  check(mode!=='classic'||ps.length<=8,'人数已超过八位')
  r.fixed=mode==='classic';r.mode=mode;r.options=mode==='custom'?{drunk:!!b.drunk,powers:!!b.powers}:{}
  phase(r,'lobby');return
 }
 if(cmd==='leave'||cmd==='kick'){
  check(cmd==='leave'||host&&Number.isInteger(j)&&j!==i&&ps[j])
  if(cmd==='leave'&&host){delete r.invite;delete r.grant;r.online=false;r.disconnected=false}
  const h=ps[r.host??0]
  ps.splice(cmd==='leave'?i:j,1)
  r.host=Math.max(0,ps.indexOf(h))
  reset(r);return
 }
 if(host&&cmd==='stop'){reset(r);return}
 if(host&&((cmd==='start'&&r.phase==='lobby')||(cmd==='again'&&r.phase!=='lobby'))){start(r);return}
 if(host&&r.phase==='review'&&r.deadline!=null&&cmd==='extend'){r.deadline+=60000;return}
 if(host&&r.phase==='review'&&cmd==='fallback'){settle(r,null,null);return}
 if(host&&cmd==='vote'&&r.phase==='day'){
  r.ballots=[];r.ballot=null;phase(r,'nominate');for(const p of ps)p.action=null;return
 }
 if(r.phase==='nominate'&&cmd==='nominate')return nominate(r,i,j)
 if(r.phase==='nominate'&&host&&cmd==='endDay')return vote(r)
 if(r.phase==='vote'&&cmd==='cast')return cast(r,i,b.yes)
 const t=task(r,i),a=b.targets
 check(cmd==='act'&&t&&Array.isArray(a),'已提交或无需行动')
 check((a.length===t.count||t.skip&&!a.length)&&new Set(a).size===a.length&&a.every(j=>live(r).includes(j)&&j!==i),'请选择正确数量的其他存活座位')
 ps[i].action=a
 if(live(r).every(j=>ps[j].action!==null)){
  resolve(r,Date.now())
 }
}
function reset(r){
 r.paused=false;r.threads=[];r.delay=0
 r.draft=r.undoDraft=null
 r.events=[];r.escort=null;r.anchor=null;r.decoy=null;r.swap=null;r.mask=null;r.bluffs=[];phase(r,'lobby');r.ballots=[];r.ballot=null;r.job=null;r.deadline=null;r.requested=false;r.log=[];r.audit=[];r.night=0;r.winner=null
 for(const p of r.players){delete p.role;delete p.mask;delete p.poisonedOn;delete p.used;p.dead=false;p.spent=false;p.mail=[];p.action=null}
}
export function view(r,i){
 const {code,phase,step,v,night,online,requested,winner,log}=r
 const p=r.players[i],done=phase==='done',playing=!['lobby','setup'].includes(phase)
 const players=r.players.map((x,j)=>({name:x.name,dead:phase==='review'?(r.job.actions[j]===null):!!x.dead,
   spent:!!x.spent,role:done?roles[x.role]:undefined}))
 const waiting=phase==='vote'&&r.ballot?[r.ballot.order[0]]:phase==='night'?live(r).filter(j=>r.players[j].action===null):[]
 const role=playing?drawn(p):null
 const mode=r.fixed?'classic':r.mode||'tide'
 let issue='',warnings=[]
 if(!playing&&r.players.length>=5)try{warnings=deal(r.players.length,mode,r.options).warnings}catch(e){issue=e.message}
 return {...visible(r,i),...readiness(r),hosting:r.hosting||"auto",mode,options:r.options,issue,warnings,host:r.host??0,swap:r.swap,ballot:r.ballot,ballots:r.ballots||[],threshold:Math.ceil(players.filter(x=>!x.dead).length/2),fixed:!!r.fixed,invited:i===(r.host??0)&&!!(r.invite||r.grant),code,phase,step,v,night,...(i===(r.host??0)?{online:!!online,disconnected:!!r.disconnected,
   lastManual:!!r.audit?.at(-1)?.manual,
   review:r.job?{started:r.job.started,deadline:r.deadline,now:Date.now()}:null}:{} ),winner,log,me:i,players,waiting:phase==='night'?waiting.filter(j=>j===i):waiting,waitingCount:waiting.length,
  task:task(r,i),mail:p.mail,identity:playing?{name:roles[role],tip:role===9&&r.players.length===12?'奇数夜获知顺时针最近存活邻座是否属于暗方。':tips[role],side:evil(r,i)?'暗':'明',
   bluffs:p.role===7?r.bluffs?.map(k=>roles[k]):undefined,ally:evil(r,i)&&r.players.length>=7?indices(r).filter(j=>j!==i&&evil(r,j)).map(seat).join('、'):null}:null,
  recap:done?r.audit.map(a=>({night:a.night,reason:'已结算',results:a.results.map(x=>({i:x.i,label:x.label,given:x.given,truth:x.truth,reason:x.reason}))})):undefined}
}
