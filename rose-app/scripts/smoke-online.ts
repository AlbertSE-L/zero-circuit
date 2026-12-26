import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {getBladesAndRose} from '../src/client/game';
const require=createRequire(import.meta.url);
const {Client}=require('boardgame.io/client');
const {SocketIO}=require('boardgame.io/multiplayer');
const base=process.env.SMOKE_ORIGIN||'http://127.0.0.1:8790';
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
async function post(path:string,body:unknown, session="" ){const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:base,"X-Rose-Session":session},body:JSON.stringify(body)});assert.equal(r.status,200,path);return r.json() as Promise<any>;}
async function until(fn:()=>boolean,label:string){for(let i=0;i<100;i++){if(fn())return;await sleep(75);}throw Error('Timeout: '+label);}
const html=await (await fetch(base+'/rose/')).text();
assert.match(html,/\/rose\/assets\//);
for(const path of [...html.matchAll(/(?:src|href)="(\/rose\/assets\/[^\"]+)"/g)].map(x=>x[1]!))assert.equal((await fetch(base+path)).status,200,path);
assert.equal((await fetch(base+'/avalon/')).status,200);
assert.equal((await fetch(base+'/circuit')).status,200);
assert.equal((await fetch(base+'/gang/')).status,200);
const sizes=process.env.SMOKE_PLAYERS?process.env.SMOKE_PLAYERS.split(',').map(Number):[5,10];
for(const count of sizes){
 const {roomID}=await post('/new-room',{name:'release-smoke'});
 const clients:any[]=[],credentials:string[]=[];
 try{
  const all=await Promise.all(Array.from({length:count},async (_,i)=>{
   const {uid,session}=await post('/account/guest',{});
   const claim=await post('/seat-claim',{matchID:roomID,playerID:'0',autoSeat:true,uid,playerName:'test-'+i,count,gameName:'blades-and-rose'},session);
   return {uid,session,claim};
  }));
  all.sort((a,b)=>Number(a.claim.playerID)-Number(b.claim.playerID));
  for(let seat=0;seat<count;seat++){
   const {uid,session,claim}=all[seat];
   assert.equal(claim.playerID,String(seat));
   if(seat===0){
    const body={matchID:roomID,playerID:'0',uid,playerName:'test-1'};
    const denied=await fetch(base+'/seat-claim',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify(body)});
    assert.equal(denied.status,401);
    const other=await fetch(base+'/seat-claim',{method:'POST',headers:{'Content-Type':'application/json',Origin:base,'X-Rose-Session':all[1].session},body:JSON.stringify(body)});
    assert.equal(other.status,401);
    assert.equal((await post('/seat-claim',body,session)).playerCredentials,claim.playerCredentials);
    assert.equal((await fetch(base+'/active-game?uid='+uid)).status,401);
   }
   credentials.push(claim.playerCredentials);
   const c=Client({game:getBladesAndRose(null),numPlayers:count,matchID:roomID,playerID:String(seat),credentials:claim.playerCredentials,multiplayer:SocketIO({server:base,socketOpts:{transports:['websocket']}})});
   clients.push(c);c.start();
  }
  await until(()=>clients.every(c=>c.getState()?.G?.players?.length===count),'connect all seats');
  await Promise.all(credentials.map((key,i)=>post('/room-start',{matchID:roomID,playerID:String(i),credentials:key,ready:true})));
  await post('/room-start',{matchID:roomID,playerID:'0',credentials:credentials[0]});
  const identity=all[0];
  const active=await fetch(base+'/active-game?uid='+identity.uid,{headers:{'X-Rose-Session':identity.session}});
  assert.equal(active.status,200);
  assert.equal((await active.json()).game.room,roomID);
  let steps=0;
  while(clients[0].getState().G.phase!=='finished'){
   assert.ok(steps++<200,'game should terminate');
   const shared=clients[0].getState();
   for(let seat=0;seat<count;seat++){
    const v=clients[seat].getState().G;
    for(const p of v.players){if(p.id===String(seat))assert.ok(p.hand&&p.role,'own private hand');else{assert.equal(p.hand,undefined,'opponent hand hidden');assert.equal(p.role,undefined,'opponent role hidden');}}
   }
   const actor=shared.G.currentActor;assert.ok(actor!==null);
   const c=clients[Number(actor)],view=c.getState().G,previous=c.getState()._stateID;
   if(view.phase==='magic')c.moves.passCoin(view.players.find((p:any)=>!p.crystalPlaced).id);
   else if(view.phase==='magicTargets')c.moves.resolveMagicTargets(view.pendingMagic.pool.slice(0,view.pendingMagic.needTargets));
   else if(view.phase==='redraw')c.moves.resolveRedraw();
   else if(view.phase==='prePick')c.moves.pickPreShuffleTarget(view.modifiers.pendingPick.pool[0]);
   else if(view.phase==='play'){
    const self=view.players.find((p:any)=>p.id===actor);
    if(view.pendingRedraw===actor||view.modifiers.mustPlay.includes(actor))c.moves.playCard(self.hand[0].id);
    else c.moves.passTurn();
   }else throw Error('Unexpected phase '+view.phase);
   await until(()=>clients.every(x=>(x.getState()?._stateID??-1)>previous),'broadcast next move');
  }
  for(const [i,c] of clients.entries()){
   assert.ok(!c.initialState?.G?.players?.some((p:any)=>p.id!==String(i)&&p.hand));
   const foreign=c.getState().log.filter((e:any)=>e.action.type==='MAKE_MOVE'&&e.action.payload.playerID!==String(i));
   assert.ok(foreign.length);
   for(const e of foreign)assert.equal(e.action.payload.args,null);
  }
  console.log(JSON.stringify({players:count,steps,winner:clients[0].getState().G.winner,websocket:true,privateViews:true}));
 }finally{
  for(const c of clients)c.stop();
  await post('/reset-room',{matchID:roomID,playerID:'0',credentials:credentials[0]});
 }
}
console.log('Static assets, legacy game routes, complete multiplayer games and privacy checks passed.');
process.exit(0);
