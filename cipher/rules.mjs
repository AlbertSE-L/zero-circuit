import {readiness} from '../shared/lobby.mjs'
import {randomInt} from '../shared/draw.mjs'
import {randomUUID} from 'node:crypto'
import words from './words.mjs'
export function check(ok,msg){if(!ok)throw Error(msg)}
function shuffle(list){
 for(let i=list.length-1;i>0;i--){
  const j=randomInt(i+1)
  ;[list[i],list[j]]=[list[j],list[i]]
 }
 return list
}
const team=(ps,t)=>ps.filter(p=>p.team===t)
export function initPlayer(ps){
 const t=Number(team(ps,0).length>team(ps,1).length)
 return {team:t,role:['spy','captain'][team(ps,t).length]||'agent',marks:[],rev:0}
}
function balance(ps){
 for(const t of [0,1]){
  const group=team(ps,t)
  for(const role of ['spy','captain'])if(!group.some(p=>p.role===role)){
   const p=group.find(p=>p.role==='agent')||group[0]
   if(p&&(p.role==='agent'||role==='spy'))p.role=role
  }
 }
}
function reset(r){
 r.step=randomUUID()
 for(const p of r.players){p.marks=[];p.rev++}
}
function next(r){
 r.turn=1-r.turn;r.phase='clue';r.guesses=0
}
function remaining(r){return [0,1].map(t=>r.key.filter((x,i)=>x===t&&!r.open[i]).length)}
function begin(r){
 const sizes=[0,1].map(t=>team(r.players,t).length)
 check(Math.min(...sizes)>=2&&Math.max(...sizes)<=8,'每队需要 2–8 人')
 balance(r.players)
 const first=r.first==null?randomInt(2):1-r.first
 Object.assign(r,{first,turn:first,phase:'clue',history:[],guesses:0,winner:null,
  words:shuffle([...words]).slice(0,25),open:Array(25).fill(false),
  key:shuffle([...Array(9).fill(first),...Array(8).fill(1-first),...Array(7).fill(2),3])})
}
export function move(r,i,b){
 const {cmd,k,j}=b,ps=r.players,p=ps[i],host=i===(r.host??0),lobby=r.phase==='lobby',done=r.phase==='done'
 check(b.step===r.step,'局面已变化，请重新选择')
 if(cmd==='leave'||cmd==='kick'){
  const target=cmd==='leave'?i:j
  check(cmd==='leave'||(host&&Number.isInteger(j)&&j!==i&&ps[j]),'无法移除')
  ps.splice(target,1);balance(ps);r.phase='lobby'
 }else if(host&&cmd==='stop'&&!lobby){
  r.phase='lobby'
 }else if(host&&((cmd==='start'&&lobby)||(cmd==='again'&&!lobby))){
  begin(r)
 }else if(lobby){
  if(cmd==='team'&&(host||i===j)&&Number.isInteger(j)&&ps[j]){
   check(team(ps,1-ps[j].team).length<8,'该队已满')
   ps[j].team=1-ps[j].team;ps[j].role='agent';balance(ps)
  }else if(host&&cmd==='shuffle'){
   shuffle([...ps]).forEach((q,n)=>Object.assign(q,{team:n%2,role:'agent'}))
   balance(ps)
  }else if(host&&cmd==='mode')r.free=!r.free
  else if(host&&cmd==='role'&&Number.isInteger(j)&&ps[j]&&['spy','captain'].includes(b.role)){
   const other=team(ps,ps[j].team).find(x=>x.role===b.role)
   check(other,'请先补齐队友');other.role=ps[j].role;ps[j].role=b.role
  }else throw Error('无权调整')
 }else if(cmd==='handoff'&&!done&&Number.isInteger(j)&&ps[j]?.role==='agent'&&(host||p.role==='captain'&&p.team===ps[j].team)){
  team(ps,ps[j].team).find(x=>x.role==='captain').role='agent';ps[j].role='captain'
 }else{
  check(!done&&p.team===r.turn,'请等待己方回合')
  if(r.phase==='clue'){
   check(cmd==='clue'&&p.role==='spy','请等待情报官')
   check(typeof b.word==='string'&&/^[一-鿿]{1,4}$/.test(b.word)&&!r.words.some(w=>w.includes(b.word)||b.word.includes(w)),'请用 1–4 个汉字，避开盘面原词及其片段')
   check(Number.isInteger(b.n)&&b.n>=1&&b.n<=remaining(r)[p.team],'数量超出剩余目标')
   r.history.push({team:p.team,word:b.word,n:b.n,hits:[]});r.phase='guess';r.guesses=b.n+1
  }else{
   check(p.role!=='spy','情报官不能操作词盘')
   const h=r.history.at(-1)
   if(cmd!=='pass')check(Number.isInteger(k)&&r.open[k]===false,'请选择未翻开的词')
   if(cmd==='mark'){
    check(p.rev===b.rev,'推荐已更新')
    if(p.marks.includes(k))p.marks.splice(p.marks.indexOf(k),1)
    else{check(p.marks.length<3,'最多推荐三个，请先撤回一个');p.marks.push(k)}
    p.rev++;return
   }
   check(r.free||p.role==='captain','请由队长执行')
   if(cmd==='pass'){
    check(h.hits.length,'至少翻开一张');next(r)
   }else{
    check(cmd==='flip','操作无效')
    const color=r.key[k]
    h.hits.push({k,by:p.name});r.open[k]=true;r.guesses--
    if(color===3||color<2&&!remaining(r)[color]){
     r.winner=color===3?1-p.team:color;r.phase='done'
    }else if(color!==p.team||!r.guesses)next(r)
   }
  }
 }
 reset(r)
}
export function view(r,i){
 const p=r.players[i],canMark=p.role!=='spy'&&p.team===r.turn&&r.phase==='guess'
 const players=r.players.map(({name,team,role,marks})=>({name,team,role,marks:canMark&&team===p.team?marks:[]}))
 const {code,v,step,phase,free,words,history,open,guesses,turn,winner}=r
 const base={...readiness(r),host:r.host??0,swap:r.swap,code,v,step,phase,free,me:i,players,rev:p.rev}
 if(phase==='lobby')return base
 return {...base,words,history,open,guesses,turn,winner,remaining:remaining(r),
  colors:r.key.map((c,k)=>open[k]||phase==='done'||p.role==='spy'?c:null)}
}
