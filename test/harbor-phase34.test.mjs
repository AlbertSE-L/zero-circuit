import test from 'node:test'
import assert from 'node:assert/strict'
import {move,view,settle} from '../harbor/rules.mjs'
import {announce,status} from '../harbor/events.mjs'
import {validate,deal} from '../harbor/formation.mjs'
import {run} from './harbor-lab.mjs'
function room(){
 const r={phase:'lobby',players:Array.from({length:8},(_,i)=>({name:'p'+i}))}
 const act=(i,cmd,b={})=>move(r,i,{cmd,step:r.step,...b})
 act(0,'mode',{mode:'storm'});act(0,'start')
 const roles=[2,3,6,7,5,19,20,4]
 r.players.sort((a,b)=>roles.indexOf(a.role)-roles.indexOf(b.role))
 r.players.forEach((p,i)=>{p.role=roles[i];p.mask=i===4?1:null})
 const night=(poison,attack=0)=>{
  const actions=[[1,2],[2],[poison],r.night>1?[attack]:[],[],[],[],[]]
  for(const [i,p] of r.players.entries())if(!p.dead)act(i,'act',{targets:actions[i]})
 }
 return {r,act,night}
}
test('拒绝错误人数、身份冲突、不可用的版型组合',()=>{
 assert.throws(()=>deal(9,'classic'))
 assert.throws(()=>deal(5,'custom',{drunk:true,powers:true}))
 assert.throws(()=>validate(8,[2,3,6,7,5,19,20,4],1,[1,15,16]))
 assert.throws(()=>validate(8,[2,3,6,7,5,19,20,4],2,[1,15,16]))
 assert.throws(()=>validate(8,[2,3,6,7,5,19,20,4],1,[4,15,16]))
 assert.throws(()=>validate(8,[2,3,6,7,5,19,20,4],1,[13,15,16]))
})
test('醉毒可叠加，能力结束按夜更新，备注不进入复盘',()=>{
 const {r,act,night}=room()
 night(4)
 assert.equal(r.job.choices[0].reason,'醉酒+中毒')
 r.online=true
 assert.throws(()=>settle(r,['非法'],'test'))
 settle(r,[r.job.choices[0].truth],'PRIVATE_NOTE')
 assert.ok(status(r.players[4],1).poisoned)
 act(0,'vote');act(0,'endDay')
 assert.deepEqual(status(r.players[4],2),{drunk:true,poisoned:false,active:false})
 night(3);assert.equal(r.job.attack,null)
 settle(r,null,null)
 act(0,'vote');act(0,'nominate',{j:3})
 while(r.ballot)act(r.ballot.order[0],'cast',{yes:true})
 act(0,'endDay');assert.equal(r.phase,'done')
 assert.ok(!JSON.stringify(view(r,0)).includes('PRIVATE_NOTE'))
})
test('公开声明不验证真假，重复请求无效，受扰仍消耗一次机会',()=>{
 for(const poison of [4,5]){
  const {r,act,night}=room()
  night(poison);settle(r,null,null)
  const b={actor:5,target:0,kind:'escort',step:r.step}
  assert.throws(()=>announce(r,{...b,kind:'death'}))
  announce(r,b)
  assert.throws(()=>announce(r,b))
  assert.throws(()=>announce(r,{...b,step:r.step}))
  assert.equal(r.log.at(-1),'第1轮 · 6号声明为1号点亮引航灯')
  assert.ok(r.players[5].used)
  announce(r,{...b,actor:1,step:r.step})
  assert.equal(r.players[1].used,false)
  act(0,'vote');act(0,'endDay')
  night(4)
  assert.equal(r.job.blocked,poison!==5)
  assert.equal(view(r,0).players[0].dead,false)
  assert.equal(view(r,0).threshold,4)
  settle(r,null,null)
  assert.equal(r.players[0].dead,poison===5)
 }
})
test('被动保护只持续次夜，放逐死者不发记录员消息',()=>{
 const {r,act,night}=room()
 night(4);settle(r,null,null)
 act(0,'vote');act(0,'nominate',{j:6})
 while(r.ballot)act(r.ballot.order[0],'cast',{yes:r.ballot.order[0]===0})
 act(0,'endDay');night(4,6)
 assert.equal(r.job.blocked,true);settle(r,null,null)
 act(0,'vote');act(0,'endDay');night(4,6)
 assert.equal(r.job.blocked,false);settle(r,null,null)
 act(0,'vote');act(0,'nominate',{j:6})
 while(r.ballot)act(r.ballot.order[0],'cast',{yes:true})
 act(0,'endDay');night(4)
 assert.equal(r.executedDeath,null)
 assert.ok(!r.job.fixed.some(x=>x.i===7))
 assert.equal(r.events.filter(x=>x.type==='death'&&x.seat===6).length,1)
})
test('所有合法版型与人数烟测',()=>assert.equal(run({games:1,deals:2}).rows.length,45))

