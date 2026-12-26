import {sample} from './tb-setup.mjs'
import {roles,group} from './tb-data.mjs'
const ids=roles.map((_,i)=>i)
const seat=i=>(i+1)+'号'
export const clear=(p,n)=>p.role!==14&&!(n>0&&p.poisonedOn===n)
// Registration is scoped to a single ability. Death alone does not disable it.
export function registered(p,n){
 const result=[p.role]
 if(clear(p,n)){
  if(p.role===18)result.push(...ids.filter(k=>k<17))
  if(p.role===15)result.push(...ids.filter(k=>k>=17))
 }
 return result
}
export function legalInfo(r,i,k,a=[]){
 const ps=r.players,all=ps.map((_,x)=>x),free=!clear(ps[i],r.night)
 const possible=ps.map(p=>registered(p,r.night))
 let label=roles[k],truth
 const out=new Set()
 if(k<3){
  const others=all.filter(x=>x!==i)
  const none='没有此类角色'
  const pair=(x,y,t)=>[x,y].sort((a,b)=>a-b).map(seat).join('、')+' 中有 '+roles[t]
  const real=others.filter(x=>group(ps[x].role)===k)
  if(!k&&!real.length&&ps[i].role===0)real.push(i)
  if(k&&(free||others.every(x=>possible[x].some(t=>group(t)!==k))))out.add(none)
  for(const x of all){
   if(x===i&&!real.includes(i))continue
   for(const t of free?ids:possible[x])if(group(t)===k)
    for(const y of others)if(y!==x)out.add(pair(x,y,t))
  }
  const x=real.length?sample(real)[0]:undefined
  truth=x==null?(k?none:[...out][0]):pair(x,sample(others.filter(y=>y!==x))[0],ps[x].role)
 }else if(k===3||k===4){
  const live=all.filter(x=>!ps[x].dead),j=live.indexOf(i)
  const near=[live.at(j-1),live[(j+1)%live.length]]
  const evil=ps.map(p=>p.role>=17)
  const count=()=>String(k===3?all.filter(x=>evil[x]&&evil[(x+1)%ps.length]).length:near.filter(x=>evil[x]).length)
  truth=count()
  function visit(x){
   if(x===ps.length){out.add(count());return}
   for(const value of new Set(possible[x].map(t=>t>=17))){evil[x]=value;visit(x+1)}
  }
  if(free)for(let v=0;v<=(k===3?ps.length:2);v++)out.add(String(v))
  else visit(0)
 }else if(k===5){
  label+=' '+a.map(seat).join('、')
  truth=a.some(x=>x===r.decoy||ps[x].role===21)?'是':'否'
  if(free||a.some(x=>x===r.decoy||possible[x].includes(21)))out.add('是')
  if(free||truth==='否')out.add('否')
 }else if(k===6||k===8){
  const x=k===6?r.executed:a[0]
  label+=' '+seat(x);truth=roles[ps[x].role]
  for(const t of free?ids:possible[x])out.add(roles[t])
 }else throw Error('未知信息技能')
 if(!out.has(truth))throw Error('身份判定缺少基准')
 return {label,truth,options:[truth,...[...out].filter(x=>x!==truth)]}
}
