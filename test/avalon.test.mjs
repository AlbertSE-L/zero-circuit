import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {configure,roles,playerRules,presets} from '../avalon/config.mjs';
import {act,start,view,isMissionFailed} from '../avalon/engine.mjs';
import {createServer} from '../server.mjs';
import {randomUUID,webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function room(count=5){
  const r={code:'123456',v:1,phase:'lobby',hostId:'0',players:Array.from({length:count},(_,i)=>({id:String(i),name:'玩家'+i,token:'secret-'+i,role:null})),config:configure(count,'classic')};
  start(r);
  for(const p of r.players)act(r,p.id,'reveal');
  return r;
}
test('阿瓦隆：5–10 人版型、阵营数量、自定义角色、第四任务门槛',()=>{
  for(let n=5;n<=10;n++)for(const preset of presets.filter(p=>p.id!=='custom'&&p.min<=n)){
    const c=configure(n,preset.id);
    assert.equal(c.pool.length,n);
    assert.equal(c.pool.filter(key=>roles[key].side==='EVIL').length,playerRules[n].evil);
    assert.equal(c.pool.filter(key=>key==='ASSASSIN').length,1);
    assert.equal(c.pool.filter(key=>key==='MERLIN').length,1);
    assert.equal(isMissionFailed(n,4,1),n<7);
    assert.equal(isMissionFailed(n,4,2),true);
  }
  const c=configure(7,'oberon');assert.deepEqual(configure(7,'custom',c.pool).pool,c.pool);
  assert.throws(()=>configure(5,'mordred'));
  assert.throws(()=>configure(5,'custom',Array(5).fill('MERLIN')));
  assert.throws(()=>configure(11,'classic'));
});
test('阿瓦隆：角色视野、身份令牌及秘密任务票隔离',()=>{
  const r=room(10);
  r.players.forEach((p,i)=>p.role=['MERLIN','PERCIVAL','LOYAL_SERVANT','LOYAL_SERVANT','LOYAL_SERVANT','LOYAL_SERVANT','ASSASSIN','MORGANA','MORDRED','OBERON'][i]);
  const seen=id=>view(r,id).vision.map(v=>v.id);
  assert.deepEqual(seen('0'),['6','7','9']);assert.deepEqual(seen('1'),['0','7']);
  assert.deepEqual(seen('6'),['7','8']);assert.deepEqual(seen('9'),[]);assert.deepEqual(seen('2'),[]);
  r.game.teamVotes={'0':'approve'};r.game.missionVotes={'6':'fail'};
  for(const p of r.players){
    const v=view(r,p.id);
    assert.ok(!JSON.stringify(v).includes('secret-'));
    assert.equal(v.game.teamVotes,undefined);assert.equal(v.game.missionVotes,undefined);
    assert.ok(v.players.filter(x=>x.id!==p.id).every(x=>x.role===null));
  }
  r.phase='finished';assert.ok(view(r,'0').players.every(p=>p.role));assert.equal(view(r,'0').game.missionVotes,undefined);
});
test('阿瓦隆：五次否决、三胜刺杀、刺客权限及好人任务票校验',()=>{
  let r=room();
  for(let attempt=0;attempt<5;attempt++){
    assert.throws(()=>act(r,String((r.game.leader+1)%5),'propose',['0','1']));
    act(r,String(r.game.leader),'propose',['0','1']);
    assert.throws(()=>act(r,'0','vote','invalid'));
    for(const p of r.players)act(r,p.id,'vote','reject');
  }
  assert.equal(r.game.winner,'EVIL');assert.equal(r.phase,'finished');
  for(const hit of [true,false]){
    r=room();
    for(let round=0;round<3;round++){
      const team=r.players.slice(0,playerRules[5].missions[round]).map(p=>p.id);
      act(r,String(r.game.leader),'propose',team);
      for(const p of r.players)act(r,p.id,'vote','approve');
      const good=r.players.find(p=>team.includes(p.id)&&roles[p.role].side==='GOOD');
      // A random 2-player team can contain both evil players.
      if(good)assert.throws(()=>act(r,good.id,'mission','fail'));
      for(const id of team)act(r,id,'mission','success');
    }
    assert.equal(r.phase,'assassination');
    const assassin=r.players.find(p=>p.role==='ASSASSIN'),merlin=r.players.find(p=>p.role==='MERLIN');
    assert.throws(()=>act(r,merlin.id,'assassinate',assassin.id));
    act(r,assassin.id,'assassinate',hit?merlin.id:r.players.find(p=>p.id!==assassin.id&&p.id!==merlin.id).id);
    assert.equal(r.game.winner,hit?'EVIL':'GOOD');
  }
});
test('阿瓦隆 API：多人、版本冲突、重启恢复、非法操作和身份隔离',async t=>{
  const directory=mkdtempSync(join(tmpdir(),'avalon-test-')),dataDir=pathToFileURL(directory+'/');
  let server,base;
  async function boot(){server=createServer({dataDir});await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port}
  t.after(async()=>{if(server?.listening)await new Promise(r=>server.close(r));rmSync(directory,{recursive:true,force:true})});
  await boot();
  async function request(cmd,extra={}){
    const response=await fetch(base+'/avalon/room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({cmd,...extra})});
    return {status:response.status,data:response.status===204?null:await response.json()};
  }
  assert.equal((await fetch(base+'/avalon/')).status,200);
  assert.equal((await fetch(base+'/avalon/app.js')).status,200);
  let result=await request('create',{name:'Host',capacity:5,preset:'classic'});
  const code=result.data.code,seats=[result.data.token];
  for(let i=1;i<5;i++){result=await request('join',{code,name:'Guest'+i});seats.push(result.data.token)}
  assert.equal((await request('start',{code,token:seats[1],v:result.data.v})).status,403);
  assert.equal((await request('start',{code,token:seats[0],v:1})).status,409);
  await Promise.all(seats.map(token=>request('prepare',{token,code,lobbyRev:0})))
  result=await request('read',{token:seats[0],code})
  result=await request('start',{code,token:seats[0],v:result.data.v});assert.equal(result.data.phase,'reveal');
  for(const token of seats){
    const read=await request('read',{code,token});assert.equal(read.status,200);
    assert.equal(read.data.players.filter(p=>p.role).length,1);
    result=await request('reveal',{code,token,v:read.data.v});assert.equal(result.status,200);
  }
  assert.equal(result.data.phase,'proposal');
  const v=result.data.v,leaderSeat=seats[result.data.game.leader],team=result.data.players.slice(0,2).map(p=>p.id);
  assert.equal((await request('propose',{code,token:leaderSeat,v,value:[team[0],team[0]]})).status,400);
  result=await request('propose',{code,token:leaderSeat,v,value:team});assert.equal(result.status,200);
  result=await request('vote',{code,token:seats[0],v:result.data.v,value:'approve'});assert.equal(result.status,200);
  assert.equal(JSON.stringify(result.data).includes('approve'),false);
  assert.equal((await request('vote',{code,token:seats[0],v:result.data.v,value:'reject'})).status,400);
  const version=result.data.v;
  await new Promise(r=>server.close(r));await boot();
  const restored=await request('read',{code,token:seats[0]});assert.equal(restored.data.v,version);assert.equal(restored.data.game.submitted.length,1);
  const other=await request('read',{code,token:seats[1]});assert.ok(other.data.players.filter(p=>p.id!==other.data.me).every(p=>p.role===null));
  assert.equal((await request('read',{code,token:'bad'})).status,403);
  const cross=await fetch(base+'/avalon/room',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://evil.test'},body:JSON.stringify({cmd:'read',code,token:seats[0]})});assert.equal(cross.status,403);
});

test('阿瓦隆：连续重开首发不重复，按玩家身份排除而非按旧座位',()=>{
  const r=room(7);
  for(let i=0;i<120;i++){
    const previous=r.lastFirstLeaderId;
    // Rotate seating: last game's first leader need not occupy the same index.
    r.players.push(r.players.shift());r.phase='lobby';r.game=null;
    start(r);
    assert.notEqual(r.game.firstLeaderId,previous);
    assert.equal(r.players[r.game.leader].id,r.game.firstLeaderId);
    assert.ok(r.game.id&&r.game.actionId);
  }
});

async function harness(t){
  const directory=mkdtempSync(join(tmpdir(),'avalon-concurrent-')),dataDir=pathToFileURL(directory+'/');
  let server,base;
  async function boot(){server=createServer({dataDir});await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port}
  t.after(async()=>{if(server?.listening)await new Promise(r=>server.close(r));rmSync(directory,{recursive:true,force:true})});
  await boot();
  async function request(cmd,body={}){
    const response=await fetch(base+'/avalon/room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({cmd,...body})});
    return {status:response.status,data:response.status===204?null:await response.json()};
  }
  async function setup(n=5){
    let result=await request('create',{capacity:n,preset:'classic',name:'Host'});
    const seats=[{code:result.data.code,token:result.data.token,id:result.data.me}];
    for(let i=1;i<n;i++){result=await request('join',{code:seats[0].code,name:'P'+i});seats.push({code:result.data.code,token:result.data.token,id:result.data.me})}
    return seats;
  }
  async function read(seat){const result=await request('read',seat);assert.equal(result.status,200);return result.data}
  async function admin(seat,cmd,value){const state=await read(seat);return request(cmd,{...seat,v:state.v,gameId:state.game?.id??null,value})}
  function action(seat,cmd,state,value,id=randomUUID()){
    return request(cmd,{...seat,v:state.v,gameId:state.game.id,actionId:state.game.actionId,requestId:id,value});
  }
  return {request,setup,read,admin,action,restart:async()=>{await new Promise(r=>server.close(r));await boot()}};
}

test('阿瓦隆 API：5–10 人同时确认和投票，幂等重试，隔离旧轮和旧局请求',async t=>{
  const h=await harness(t);
  for(let count=5;count<=10;count++){
    const seats=await h.setup(count),host=seats[0];
    await prepare(h,seats);const started=await h.admin(host,'start');assert.equal(started.status,200);
    const state=started.data;
    const results=await Promise.all(seats.map(seat=>h.action(seat,'reveal',state)));
    assert.ok(results.every(r=>r.status===200),JSON.stringify(results));
    let current=await h.read(host);assert.equal(current.phase,'proposal');
    const team=seats.slice(0,playerRules[count].missions[0]);
    const proposed=await h.action(seats[current.game.leader],'propose',current,team.map(p=>p.id));
    assert.equal(proposed.status,200);current=proposed.data;
    const duplicate=randomUUID();
    const votes=await Promise.all(seats.map((seat,i)=>h.action(seat,'vote',current,'approve',i===0?duplicate:randomUUID())));
    assert.ok(votes.every(r=>r.status===200));
    const repeated=await h.action(host,'vote',current,'approve',duplicate);
    assert.equal(repeated.status,200);assert.equal(repeated.data.game.proposals.length,1);
    assert.equal((await h.action(host,'vote',current,'reject',duplicate)).status,409);
    assert.equal((await h.action(host,'vote',current,'approve')).status,409);
    current=await h.read(host);assert.equal(current.phase,'mission');
    const mission=await Promise.all(team.map(seat=>h.action(seat,'mission',current,'success')));
    assert.ok(mission.every(r=>r.status===200));
    const firstId=state.game.firstLeaderId;
    assert.equal((await h.admin(host,'abort')).status,200);
    await prepare(h,seats);const restarted=await h.admin(host,'start');assert.notEqual(restarted.data.game.firstLeaderId,firstId);
    assert.equal((await h.action(host,'reveal',state)).status,409);
    await h.restart();
    assert.equal((await h.read(host)).game.firstLeaderId,restarted.data.game.firstLeaderId);
  }
});

test('阿瓦隆 API：局中踢人、重建跟随新房号、退出释放与房主权限',async t=>{
  const h=await harness(t),seats=await h.setup(),host=seats[0],guest=seats[1];
  await prepare(h,seats);const started=await h.admin(host,'start');
  assert.equal((await h.admin(guest,'abort')).status,403);
  assert.equal((await h.admin(guest,'kick',seats[2].id)).status,403);
  assert.equal((await h.admin(guest,'rebuild')).status,403);
  assert.equal((await h.admin(guest,'leave')).status,400);
  const kicked=await h.admin(host,'kick',seats[4].id);assert.equal(kicked.status,200);
  assert.equal(kicked.data.phase,'lobby');assert.equal(kicked.data.players.length,4);assert.equal(kicked.data.game,null);
  assert.equal((await h.request('read',seats[4])).status,403);
  const rebuilt=await h.admin(host,'rebuild');assert.equal(rebuilt.status,200);
  assert.notEqual(rebuilt.data.code,host.code);assert.equal(rebuilt.data.players.length,4);
  assert.equal(rebuilt.data.lastFirstLeaderId,started.data.game.firstLeaderId);
  assert.equal((await h.read(guest)).code,rebuilt.data.code);
  assert.equal((await h.request('join',{code:host.code,name:'OldLink'})).status,400);
  await h.restart();assert.equal((await h.read(guest)).code,rebuilt.data.code);
  assert.equal((await h.admin(guest,'leave')).data.left,true);
  assert.equal((await h.request('read',guest)).status,403);
  assert.equal((await h.admin(host,'leave')).data.left,true);
  const next=await h.read(seats[2]);assert.equal(next.hostId,seats[2].id);
});

test('阿瓦隆前端：轮询进行时点击不会丢失，提交沿用点击时的轮次',async()=>{
  const source=readFileSync(new URL('../avalon/app.js',import.meta.url),'utf8');
  const transport=source.slice(source.indexOf('function paintBusy'),source.indexOf("app.addEventListener('change'"));
  let resolveRead;
  const readGate=new Promise(resolve=>{resolveRead=resolve});
  const requests=[],state={code:'123456',v:1,game:{id:'game',actionId:'round'}};
  const context={state,seat:{code:state.code,token:'test'},busy:false,readPromise:null,pendingRequest:null,draft:null,showRole:false,
    app:{querySelectorAll:()=>[]},document:{querySelector:()=>null},notice:{textContent:''},render(){},home(){},
    crypto:{getRandomValues:a=>webcrypto.getRandomValues(a)},AbortSignal,JSON,Error,TypeError,
    fetch:async(_url,options)=>{
      const body=JSON.parse(options.body);requests.push(body);
      if(body.cmd==='read')await readGate;
      return {ok:true,status:200,json:async()=>({...state,v:body.cmd==='read'?2:3})};
    }};
  vm.createContext(context);vm.runInContext(transport,context);
  const reading=context.send('read'),writing=context.send('vote',{value:'approve'});
  assert.equal(requests.length,1);assert.equal(context.busy,true);
  resolveRead();await Promise.all([reading,writing]);
  assert.equal(requests.length,2);assert.equal(requests[1].cmd,'vote');assert.equal(requests[1].value,'approve');
  assert.equal(requests[1].gameId,'game');assert.equal(requests[1].actionId,'round');assert.ok(requests[1].requestId);
  assert.equal(context.busy,false);
});

async function prepare(h,seats){
 const {lobbyRev}=await h.read(seats[0])
 const responses=await Promise.all(seats.map(s=>h.request('prepare',{...s,lobbyRev})))
 assert.ok(responses.every(x=>x.status===200))
}
