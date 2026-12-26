import assert from 'node:assert/strict'
import {adapters} from './adapters.mjs'

export function simulate({game,size,limit=500,restoreEvery=0},random=Math.random,trace=[]){
 const a=Object.hasOwn(adapters,game)&&adapters[game]
 assert(a,'未知游戏')
 assert(Number.isInteger(size)&&size>=a.range[0]&&size<=a.range[1],'人数越界')
 for(const n of [limit,restoreEvery])assert(Number.isInteger(n)&&n>=0&&n<=5000)
 const ctx={random,pick:xs=>{assert(xs.length,'无可选目标');return xs[Math.floor(random()*xs.length)]}}
 const players=Array.from({length:size},(_,i)=>({id:String(i),name:'P'+i,token:'PRIVATE_TOKEN_'+i,mail:[]}))
 let r=a.start(players,ctx),views=0,restores=0
 for(let step=0;step<=limit;step++){
  if(step&&restoreEvery&&step%restoreEvery===0){
   const copy=JSON.parse(JSON.stringify(r))
   for(let i=0;i<size;i++){
    const project=s=>JSON.stringify(a.view(s,i),(k,v)=>k==='now'?0:v)
    assert.equal(project(copy),project(r),'存档恢复后视角不一致')
   }
   r=copy;restores++
  }
  for(let i=0;i<size;i++){
   const v=a.view(r,i)
   assert(!JSON.stringify(v).includes('PRIVATE_TOKEN_'),'凭据泄露')
   a.inspect(r,v,i);views++
  }
  const result=a.result(r)
  if(result)return {game,size,result,steps:step,views,restores,rounds:r.night??r.round??r.game?.round??(game==='cipher'?r.history.length:r.wins+r.losses||1)}
  assert(step<limit,'达到行动上限')
  const action=a.choose(r,ctx)
  assert(action&&Number.isInteger(action.i)&&r.players[action.i],'无法推进')
  trace.push({phase:r.game?.status??r.phase,...structuredClone(action)})
  a.apply(r,action)
 }
}
export function batch({game='all',size,games=1,restoreEvery=0,limit=500}={},run=opts=>simulate(opts)){
 assert(Number.isInteger(games)&&games>0&&games<=1000,'局数应为 1–1000')
 const list=game==='all'?Object.keys(adapters):[game]
 const rows=[]
 for(const id of list){
  assert(Object.hasOwn(adapters,id),'未知游戏')
  const [min,max]=adapters[id].range
  if(game==='all'&&size!==undefined&&(size<min||size>max))continue
  const seats=size??Math.min(8,max)
  const row={game:id,size:seats,games,steps:0,views:0,restores:0,rounds:0,results:{}}
  for(let i=0;i<games;i++){
   const s=run({game:id,size:seats,limit,restoreEvery},i)
   for(const k of ['steps','views','restores','rounds'])row[k]+=s[k]
   row.results[s.result]=(row.results[s.result]||0)+1
  }
  row.avgRounds=+(row.rounds/games).toFixed(2)
  rows.push(row)
 }
 assert(rows.length,'没有支持该人数的版型')
 return rows
}
