import {randomInt} from '../shared/draw.mjs'
// Original harbor crews. Keep the original eight-seat crew at eight.
export const extra=['望楼员','巡岸员','报时员','夜航员','逐浪客','雾笛手','暗礁客']
export const tips=['每夜知道存活暗方人数。','每夜知道最近的顺时针存活邻座是否属于暗方。','每夜知道上一日是否有暗方投给被放逐者。','每夜知道暗方是否相邻（仅看存活座位）。','明方。无夜间技能。','暗方。你在场时，测光员也会把你读作亮。','暗方。每夜获知巡堤人是否仍在场。']
export function crew(n){
 if(n<5||n>15||!Number.isInteger(n))throw Error('需要 5–15 位玩家')
 const deck=[1,2,3,6,7]
 if(n>=6)deck.push(5)
 if(n>=7)deck.push(0)
 if(n>=8)deck.push(4)
 if(n>=9)deck.push(8)
 if(n>=10)deck.push(13)
 if(n>=11)deck.push(9)
 if(n>=12)deck.push(12)
 if(n>=13)deck.push(14)
 if(n>=14)deck.push(10)
 if(n>=15)deck.push(11)
 return deck
}
export const presets={tide:'潮汐',classic:'经典八人',calm:'晴港',storm:'风暴',custom:'自选'}
export const dark=k=>[6,7,13,14].includes(k)
export const darkCount=n=>n>=13?4:n>=10?3:2
const take=a=>a.splice(randomInt(a.length),1)[0]
const readers=[1,15,16,17,18]
const signals=[...readers,0,4,8,9,10,11]
export function validate(n,deck,mask,bluffs){
 const errors=[],warnings=[]
 if(!Number.isInteger(n)||n<5||n>15||deck.length!==n)errors.push('人数与身份数不符')
 const all=[...deck,...bluffs,...(mask==null?[]:[mask])]
 if(!all.every(k=>Number.isInteger(k)&&k>=0&&k<=20)||new Set(all).size!==all.length)errors.push('身份无效或存在重复')
 if(![2,3,6,7].every(k=>deck.includes(k))||deck.filter(dark).length!==darkCount(n))errors.push('核心岗位缺失或阵营人数错误')
 if(deck.includes(5)?!signals.includes(mask):mask!=null)errors.push('梦中身份无效')
 if(bluffs.length!==(n>=7?3:0)||bluffs.some(k=>dark(k)||k===5))errors.push('伪装无效')
 if(deck.includes(5)&&n<=6)warnings.push('小桌双重干扰，适合熟手')
 if(deck.includes(19)&&deck.includes(20))warnings.push('两种额外保护可能延长对局')
 if(errors.length)throw Error(errors.join('；'))
 return warnings
}
export function deal(n,mode='tide',options={}){
 if(!Object.hasOwn(presets,mode)||mode==='classic'&&n!==8)throw Error('版型与人数不兼容')
 let deck=crew(n)
 const standard=mode==='tide'||mode==='classic'
 if(standard){
  if(deck.includes(5))deck[0]=take([...readers])
 }else{
  const custom=mode==='custom'
  const drunk=custom?options.drunk:mode==='storm'
  const powers=custom?options.powers:mode==='storm'&&n>=7
  if(typeof drunk!=='boolean'||typeof powers!=='boolean')throw Error('需明确选择干扰与额外保护')
  deck=[2,3,6,7,...(n>=10?[13]:[]),...(n>=13?[14]:[])]
  if(drunk)deck.push(5)
  if(powers)deck.push(19,20)
  if(deck.length>n)throw Error('额外保护占两席，请增加人数或调整版型')
  const pool=[...signals,12]
  while(deck.length<n)deck.push(take(pool))
 }
 const reserve=(standard?readers:signals).filter(k=>!deck.includes(k))
 const mask=deck.includes(5)?take(reserve):null
 if(!standard&&!deck.includes(12))reserve.push(12)
 const bluffs=n>=7?[take(reserve),take(reserve),take(reserve)]:[]
 const warnings=validate(n,deck,mask,bluffs)
 return {deck,mask,bluffs,warnings}
}
