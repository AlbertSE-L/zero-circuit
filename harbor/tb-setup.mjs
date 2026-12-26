import {roles,counts,group} from './tb-data.mjs'
import {randomInt} from '../shared/draw.mjs'
const ids=roles.map((_,i)=>i)
export function sample(a,n=1){
 const pool=[...a],out=[]
 while(out.length<n){
  if(!pool.length)throw Error('可用角色不足')
  out.push(pool.splice(randomInt(pool.length),1)[0])
 }
 return out
}
export function validate(d,n){
 const {deck,mask,bluffs,decoy}=d
 if(!Array.isArray(deck)||deck.length!==n||!Array.isArray(bluffs)||bluffs.length!==(n>=7?3:0))throw Error('人数或伪装数不符')
 const all=[...deck,...bluffs,...(mask===null?[]:[mask])]
 if(!all.every(k=>ids.includes(k))||new Set(all).size!==all.length)throw Error('角色、酒鬼身份与伪装不得重复')
 if(counts(n,deck.includes(19)).some((v,g)=>deck.filter(k=>group(k)===g).length!==v))throw Error('请核对人数配比及男爵调整')
 if((deck.includes(14)?mask===null||group(mask)!==0:mask!==null)||bluffs.some(k=>k>=17))throw Error('请核对酒鬼身份或伪装')
 if(!Number.isInteger(decoy)||!(deck[decoy]<17))throw Error('干扰项必须是善良座位')
 return d
}
export function draft(n){
 const minions=sample([17,18,19,20],counts(n)[2])
 const [t,o]=counts(n,minions.includes(19))
 const deck=sample([...sample(ids.slice(0,13),t),...sample([13,14,15,16],o),...minions,21],n)
 const pool=ids.filter(k=>k<17&&!deck.includes(k))
 const mask=deck.includes(14)?sample(pool.filter(k=>k<13))[0]:null
 const bluffs=sample(pool.filter(k=>k!==mask),n>=7?3:0)
 const decoy=sample(deck.flatMap((k,i)=>k<17?[i]:[]))[0]
 return validate({deck,mask,bluffs,decoy,locks:[],warnings:[]},n)
}
