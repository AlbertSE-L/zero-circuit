import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import * as gang from '../gang/engine.mjs'
import * as avalon from '../avalon/engine.mjs'
import {configure,playerRules,roles} from '../avalon/config.mjs'
import * as circuit from '../modules/rules.mjs'
import challenges from '../modules/challenges.mjs'
import * as dream from '../dream/rules.mjs'
import * as cipher from '../cipher/rules.mjs'
import * as harbor from '../harbor/rules.mjs'
import * as tb from '../harbor/tb.mjs'

const cmd=(i,cmd,params={})=>({i,cmd,...params})
const indices=r=>r.players.map((_,i)=>i)
const room=players=>({players,hostId:'0',phase:'lobby',host:0})
const stepped=engine=>({
 start(players){
  const r=room(players)
  if(engine.initPlayer)players.forEach((p,i)=>Object.assign(p,engine.initPlayer(players.slice(0,i))))
  if(engine===tb)Object.assign(r,{hosting:'human',online:true})
  engine.move(r,0,{cmd:'start'},96)
  return r
 },
 view:engine.view,
 apply(r,a){engine.move(r,a.i,{...a,step:r.step},96)}
})
const nightGame=engine=>({
 ...stepped(engine),range:[5,15],
 result:r=>r.winner?.split(' · ')[0],
 choose(r,{pick}){
  const alive=indices(r).filter(i=>!r.players[i].dead)
  switch(r.phase){
   case 'setup':return cmd(0,'deal')
   case 'review':return cmd(0,'judge')
   case 'day':return cmd(0,'vote')
   case 'nominate':return r.ballots.length?cmd(0,'endDay'):cmd(pick(alive),'nominate',{j:pick(alive)})
   case 'vote':return cmd(r.ballot.order[0],'cast',{yes:true})
   case 'night':{
    const i=engine===tb?r.turn:pick(alive.filter(i=>engine.view(r,i).task))
    const t=engine.view(r,i).task
    const pool=alive.filter(x=>t.self||x!==i)
    const targets=[]
    while(targets.length<t.count)targets.push(pool.splice(pick(pool.map((_,j)=>j)),1)[0])
    return cmd(i,'act',{targets})
   }
  }
 },
 apply(r,a){
  if(a.cmd==='deal')engine.configure(r,{step:r.step,op:'confirm'})
  else if(a.cmd==='judge')engine.settle(r,engine===tb?r.job.choices.map(x=>x.truth):null,'模拟复核')
  else engine.move(r,a.i,{...a,step:r.step})
 },
 inspect(r,v,i){
  assert(!v.job&&!v.draft&&!v.audit&&!v.grant&&!v.threads)
  if(r.phase!=='done')assert(v.players.every(p=>!p.role))
  if(v.grimoire)assert(r.turn===i&&r.players[i].role===18)
  if(r.phase==='setup')assert(!v.identity)
  assert.deepEqual(v.mail,r.players[i].mail)
 }
})
let rose
function roseEngine(){
 const path=fileURLToPath(new URL('../rose-app/package.json',import.meta.url))
 return rose??=createRequire(path)('tsx/cjs/api').require('./src/engine/index.ts',path)
}
export const adapters={
 circuit:{
  range:[2,5],
  start(players){return {...room(players),game:circuit.startGame(players,challenges[0],'0')}},
  result:r=>r.game.status==='playing'?null:r.game.status,
  view:(r,i)=>circuit.playerView(r,String(i)),
  inspect(r,v,i){assert(v.players.every((p,j)=>i===j||p.hand.every(t=>t.removed||t.value===undefined)))},
  choose(r,{pick}){
   const i=r.game.turn,tiles=circuit.tilesOf(r.players).filter(t=>!t.removed)
   const mine=tiles.filter(t=>t.owner===String(i))
   if(!mine.length)return cmd(i,'pass')
   const own=pick(mine),other=tiles.filter(t=>t.owner!==own.owner&&t.value===own.value)
   return cmd(i,other.length?'pair':'solo',{own:own.slot,target:other.length?((t)=>[t.owner,t.slot])(pick(other)):null})
  },
  apply(r,a){circuit.applyAction(r.game,r.players,String(a.i),{type:a.cmd,ownId:r.players[a.i].hand[a.own-1]?.id,targetId:a.target?r.players[a.target[0]].hand[a.target[1]-1].id:undefined})}
 },
 gang:{
  range:[3,6],
  start(players){const r={players,mods:[],wins:0,losses:0};gang.deal(r);return r},
  result:r=>r.wins===3?'vault':r.losses===3?'alarm':null,
  view:gang.view,
  inspect(r,v,i){if(r.phase==='play')assert(v.players.every((p,j)=>j===i||!p.hand.length))},
  choose(r,{pick}){
   if(r.phase==='result')return cmd(0,'next')
   const free=indices(r).filter(i=>!r.chips[i])
   if(free.length)return cmd(pick(free),'chip',{value:pick(indices(r).map(x=>x+1).filter(x=>!r.chips.includes(x)))})
   return cmd(pick(indices(r).filter(i=>!r.ready.includes(i))),'ready')
  },
  apply(r,a){if(a.cmd==='next')gang.deal(r);else gang.act(r,a.i,a.cmd,a.value)}
 },
 avalon:{
  range:[5,10],
  start(players){const r={...room(players),config:configure(players.length,'classic')};avalon.start(r);return r},
  result:r=>r.game.winner,
  view:(r,i)=>avalon.view(r,String(i)),
  inspect(r,v,i){if(r.phase!=='finished')assert(v.players.every((p,j)=>i===j||!p.role));assert(!v.game.missionVotes)},
  choose(r,{pick}){
   const g=r.game,ps=r.players,ids=ps.map(p=>p.id)
   if(r.phase==='reveal')return cmd(+pick(ids.filter(x=>!g.revealed.includes(x))),'reveal')
   if(r.phase==='proposal'){
    const value=[]
    while(value.length<playerRules[ps.length].missions[g.round-1])value.push(pick(ids.filter(x=>!value.includes(x))))
    return cmd(g.leader,'propose',{value})
   }
   if(r.phase==='teamVote')return cmd(+pick(ids.filter(x=>!(x in g.teamVotes))),'vote',{value:pick(['approve','approve','reject'])})
   if(r.phase==='mission'){
    const i=+pick(g.team.filter(x=>!(x in g.missionVotes)))
    return cmd(i,'mission',{value:roles[ps[i].role].side==='GOOD'?'success':'fail'})
   }
   const i=ps.findIndex(p=>p.role==='ASSASSIN')
   return cmd(i,'assassinate',{value:pick(ids.filter(x=>+x!==i))})
  },
  apply:(r,a)=>avalon.act(r,String(a.i),a.cmd,a.value)
 },
 dream:{
  ...stepped(dream),range:[3,12],
  result:r=>r.phase==='end'?'finished':null,
  inspect(r,v){if(r.phase==='vote')assert(v.gallery.every(c=>c.owner===undefined));assert(v.players.every(p=>!p.hand))},
  choose(r,{pick}){
   if(r.phase==='reveal')return cmd(0,'next')
   const i=pick(dream.waiting(r)),p=r.players[i]
   return cmd(i,r.phase,{hint:'梦',card:r.phase==='vote'?r.players[pick(r.gallery.filter(j=>j!==i))].pick:pick(p.hand)})
  }
 },
 cipher:{
  ...stepped(cipher),range:[4,16],result:r=>r.phase==='done'?'team'+r.winner:null,
  inspect(r,v,i){if(r.phase!=='done'&&r.players[i].role!=='spy')assert(v.colors.every((c,k)=>r.open[k]||c===null))},
  choose(r,{pick}){
   const clue=r.phase==='clue',i=r.players.findIndex(p=>p.team===r.turn&&p.role===(clue?'spy':'captain'))
   return clue?cmd(i,'clue',{word:'璀璨星河',n:1}):cmd(i,'flip',{k:pick(r.open.flatMap((o,j)=>o?[]:[j]))})
  }
 },
 harbor:nightGame(harbor),tb:nightGame(tb),
 rose:{
  range:[5,10],
  start:(players,{random})=>roseEngine().createGame(players.map(p=>p.name),{seed:Math.floor(random()*2147483647)}),
  result:r=>r.winner,
  view:(r,i)=>roseEngine().playerView(r,r.players[i].id),
  inspect(r,v,i){assert(v.players.every((p,j)=>i===j||!p.hand&&!p.role))},
  choose(r,{random}){
   for(const [i,p] of r.players.entries()){
    const move=roseEngine().autoMoveFor(r,p.id,random)
    if(move){
     if(move.cardId){move.index=p.hand.findIndex(c=>c.id===move.cardId);delete move.cardId}
     return cmd(i,move.type,{move})
    }
   }
  },
  apply(r,a){
   const {index,...move}=a.move
   if(index!=null)move.cardId=r.players[a.i].hand[index].id
   roseEngine().applyMoveInPlace(r,move)
  }
 }
}
