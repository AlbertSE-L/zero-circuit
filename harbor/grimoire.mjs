import {roles} from './tb-data.mjs'
import {check} from './rules.mjs'
export function book(r){
 return {rows:r.players.map((p,j)=>({
  role:p.role,mask:p.mask,dead:!!p.dead,used:!!p.used,
  poisoned:p.poisonedOn===r.night,decoy:r.decoy===j
 })),bluffs:[...r.bluffs]}
}
export function render(b){
 return b.rows.map((p,j)=>(j+1)+'号 '+roles[p.role]+(p.dead?' 已死亡':'')+
  (p.role===14?' 梦中'+roles[p.mask]:'')+(p.poisoned?' 中毒':'')+
  (p.decoy?' 干扰项':'')+(p.used?' 已用':'')).concat('伪装 '+b.bluffs.map(x=>roles[x]).join('、'))
}
export function previous(r,i){
 const last=r.spyHistory?.findLast(x=>x.i===i)
 const b=last?structuredClone(last.book):book(r)
 b.rows.forEach((row,j)=>{row.dead=!!r.players[j].dead&&!r.deaths.includes(j)})
 return b
}
export function choose(r,i,value,edit){
 if(value==='真实魔典')return book(r)
 const b=previous(r,i)
 if(value==='沿用快照')return b
 const {a,c,flag}=edit||{}
 const valid=x=>Number.isInteger(x)&&x!==i&&!!b.rows[x]
 check(valid(a)&&['swap','used','poisoned'].includes(flag),'请选择有效调整')
 if(flag==='swap'){
  check(valid(c)&&c!==a,'请选择两名不同玩家')
  for(const k of ['role','mask','decoy','used']){
   const tmp=b.rows[a][k];b.rows[a][k]=b.rows[c][k];b.rows[c][k]=tmp
  }
 }else b.rows[a][flag]=!b.rows[a][flag]
 return b
}
export function record(r,i,b){
 r.spyBook=render(b)
 ;(r.spyHistory??=[]).push({night:r.night,i,book:b,lines:r.spyBook})
}
