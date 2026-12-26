import assert from 'node:assert/strict'
import {randomInt} from 'node:crypto'
import {performance} from 'node:perf_hooks'
import {move,view,settle} from '../harbor/rules.mjs'
import {announce,status} from '../harbor/events.mjs'
import {deal,dark,presets} from '../harbor/formation.mjs'

const pick=a=>a[randomInt(a.length)]
const hidden=['events','job','decoy','bluffs','mask','grant','invite','audit','anchor','escort','ban','poisonedOn']
function inspect(r,m){
 for(const [i,p] of r.players.entries()){
  const s=view(r,i)
  assert.ok(hidden.every(k=>!(k in s)))
  if(i!==0)assert.ok(!('review' in s||'online' in s))
  assert.equal(s.mail,p.mail)
  if(r.phase==='night')assert.ok(s.waiting.every(j=>j===i))
  if(i!==0)assert.ok(!s.invited)
  if(r.phase==='review')assert.equal(s.identity.side,dark(p.role)?'暗':'明')
  if(!dark(p.role))assert.ok(!s.identity.ally)
  if(p.role!==7)assert.equal(s.identity.bluffs,undefined)
  if(p.role===5)assert.notEqual(s.identity.name,'雾中客')
  if(r.phase!=='done'){
   assert.ok(!s.recap&&s.players.every(x=>!x.role))
   assert.deepEqual(s.players.map(x=>x.dead),r.players.map((x,j)=>r.phase==='review'?r.job.actions[j]===null:x.dead))
  }
  assert.equal(s.threshold,Math.ceil(s.players.filter(x=>!x.dead).length/2))
  assert.ok(s.players.every(x=>Object.keys(x).every(k=>['name','role','dead','spent'].includes(k))))
  assert.ok(!JSON.stringify(s).includes('PRIVATE_'))
  m.views++
 }
}
function simulate(n,mode,options,m,limit){
 const r={players:Array.from({length:n},(_,i)=>({name:'P'+i})),phase:'lobby'}
 const act=(i,cmd,b={})=>move(r,i,{cmd,step:r.step,...b})
 act(0,'mode',{mode,...options})
 act(0,'start')
 const living=()=>r.players.flatMap((p,i)=>p.dead?[]:[i])
 while(r.phase!=='done'&&r.night<=limit){
  assert.equal(r.phase,'night')
  assert.ok(r.players.every(p=>!status(p,r.night).poisoned))
  inspect(r,m)
  const live=living()
  for(const i of live){
   const pool=live.filter(j=>j!==i),targets=[]
   while(targets.length<view(r,i).task.count)targets.push(pool.splice(randomInt(pool.length),1)[0])
   act(i,'act',{targets})
   assert.throws(()=>act(i,'act',{targets}))
  }
  inspect(r,m)
  const j=r.job
  assert.ok(j.choices.every(q=>q.reason)&&j.fixed.every(q=>q.i!==j.poison&&r.players[q.i].role!==5))
  for(const x of j.choices){
   const p=r.players[x.i]
   assert.equal(x.reason,[p.role===5?'醉酒':'',x.i===j.poison?'中毒':''].filter(Boolean).join('+'))
   assert.ok(x.options.includes(x.auto)&&x.options.includes(x.truth))
   if(x.reason.includes('+'))m.both++
   if(x.reason.includes('醉酒'))m.drunk++
   if(x.reason.includes('中毒'))m.poison++
  }
  assert.ok(j.fixed.every(x=>!x.reason&&x.truth===x.given))
  r.online=!!randomInt(2)
  if(r.online){
   assert.throws(()=>settle(r,['invalid'],'x',j.started))
   settle(r,j.choices.map(x=>pick(x.options)),'PRIVATE_NOTE',j.started+10)
   m.manual++
  }else{settle(r,null,null,r.deadline);m.auto++}
  assert.throws(()=>settle(r,null,null))
  inspect(r,m)
  if(r.phase==='done')break
  const actor=pick(living()),target=pick(living().filter(i=>i!==actor))
  const b={actor,target,kind:'escort',step:r.step}
  announce(r,b);assert.throws(()=>announce(r,b))
  act(0,'vote');act(actor,'nominate',{j:target})
  inspect(r,m)
  const pass=randomInt(4)!==0
  const previous=r.players.map(p=>!!p.spent)
  while(r.ballot){
   const i=r.ballot.order[0]
   assert.ok(!previous[i])
   const yes=pass?(!r.players[i].dead||!!randomInt(2)):i===actor
   act(i,'cast',{yes})
   assert.equal(!!r.players[i].spent,r.players[i].dead&&yes)
  }
  act(0,'endDay')
  assert.equal(r.ban,pass?target:null)
 }
 inspect(r,m)
 m.nights+=r.audit.length
 if(!r.winner)m.capped++
 else if(r.winner.startsWith('明'))m.light++
 else m.dark++
 m.games++
}
export function run({size=0,mode='all',games=25,deals=250,limit=35}={}){
 const start=performance.now()
 assert.ok(Number.isInteger(size)&&(size===0||size>=5&&size<=15))
 assert.ok(mode==='all'||Object.hasOwn(presets,mode))
 assert.ok([games,deals,limit].every(x=>Number.isInteger(x)&&x>0&&x<=10000))
 const rows=[]
 for(let n=5;n<=15;n++)for(const id of Object.keys(presets)){
  if(size&&size!==n||mode!=='all'&&mode!==id||id==='classic'&&n!==8)continue
  const m={size:n,mode:id,games:0,deals:0,light:0,dark:0,capped:0,nights:0,manual:0,auto:0,views:0,drunk:0,poison:0,both:0}
  const options=i=>({drunk:n>=7&&i%2===0,powers:n>=6&&i%3!==0})
  for(let i=0;i<deals;i++){
   const {deck,mask,bluffs}=deal(n,id,options(i))
   const all=[...deck,...bluffs,...(mask==null?[]:[mask])]
   assert.equal(new Set(all).size,all.length)
   assert.equal(deck.filter(dark).length,n>=13?4:n>=10?3:2)
   m.deals++
  }
  for(let i=0;i<games;i++)simulate(n,id,options(i),m,limit)
  rows.push(m)
 }
 if(!rows.length)throw Error('经典版仅支持八人')
 const totals={}
 for(const key of Object.keys(rows[0]).slice(2))totals[key]=rows.reduce((a,x)=>a+x[key],0)
 return {rows,totals,ms:Math.round(performance.now()-start)}
}
if(process.argv[1]?.endsWith('harbor-lab.mjs'))console.log(JSON.stringify(run(JSON.parse(process.argv[2]||'{}'))))

