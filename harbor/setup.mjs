import {randomInt} from '../shared/draw.mjs'
import {randomUUID} from 'node:crypto'
import {deal,validate,dark} from './formation.mjs'
function verify(d,n){
 d.warnings=validate(n,d.deck,d.mask,d.bluffs)
 if(!Number.isInteger(d.decoy)||d.deck[d.decoy]==null||dark(d.deck[d.decoy]))throw Error('假信标须指定明方座位')
 return d
}
function roll(d){
 const open=d.deck.map((_,i)=>i).filter(i=>!d.locks.includes(i))
 const pool=open.map(i=>d.deck[i])
 for(const i of open)d.deck[i]=pool.splice(randomInt(pool.length),1)[0]
 const seats=d.deck.flatMap((k,i)=>dark(k)?[]:[i])
 d.decoy=seats[randomInt(seats.length)]
}
export function draft(r){
 const d={...deal(r.players.length,r.fixed?'classic':r.mode,r.options),locks:[]}
 roll(d)
 return verify(d,r.players.length)
}
export function revise(r,b){
 if(r.phase!=='setup'||!r.draft||b.step!==r.step)throw Error('配置已更新')
 const n=r.players.length,d=structuredClone(r.draft)
 const seat=i=>Number.isInteger(i)&&i>=0&&i<n
 if(b.op==='undo'){
  if(!r.undoDraft)throw Error('没有可撤销的修改')
  r.draft=r.undoDraft;r.undoDraft=null
 }else{
  if(b.op==='lock'&&seat(b.i))d.locks=d.locks.includes(b.i)?d.locks.filter(k=>k!==b.i):[...d.locks,b.i]
  else if(b.op==='roll')roll(d)
  else if(b.op==='edit'&&Array.isArray(b.deck)&&Array.isArray(b.bluffs)){
   if(d.locks.some(i=>b.deck[i]!==d.deck[i])||d.deck.slice().sort().join()!==b.deck.slice().sort().join())throw Error('请保留锁定席及版型')
   Object.assign(d,{deck:b.deck,bluffs:b.bluffs,mask:b.mask,decoy:b.decoy})
  }else throw Error('未知配置操作')
  verify(d,n)
  r.undoDraft=r.draft;r.draft=d
 }
 r.step=randomUUID()
}
