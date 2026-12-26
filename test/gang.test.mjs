import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {createServer} from '../server.mjs';
import {deal,act,view} from '../gang/engine.mjs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';

test('帮派：3–6 人发牌不重复、无声筹码不会泄漏持有人',()=>{
  for(let count=3;count<=6;count++)for(let n=0;n<20;n++){
    const room={players:Array.from({length:count},(_,i)=>({name:'玩家'+i})),mods:['mute'],wins:0,losses:0};
    deal(room);const cards=[...room.hands.flat(),...room.board];assert.equal(new Set(cards).size,count*2+5);
    act(room,1,'chip',2);const seen=view(room,0);assert.equal(seen.players[1].chip,null);
    assert.equal(seen.chipVersions[2],1);assert.equal(seen.chipEpoch,1);
    assert.equal(seen.players[1].hand.length,0);
  }
});

test('帮派前端：轮询中点击仍提交，保留点击阶段并兼容局域网 HTTP',async()=>{
  const html=readFileSync(new URL('../gang/index.html',import.meta.url),'utf8');
  const source=html.slice(html.indexOf('function send(cmd'),html.indexOf('table.onclick='));
  let resolveRead;const gate=new Promise(resolve=>resolveRead=resolve),requests=[];
  const initial={code:'123456',v:1,phase:'play',stage:0,dealId:'deal-1',chipEpoch:0,ready:[],players:[{chip:0}],me:0,chipVersions:[0,0]};
  const context={state:initial,session:{code:initial.code,token:'seat'},busy:false,reading:false,readPromise:null,show:false,
    err:{dataset:{},textContent:''},render(){},home(){},noticeSound(){},
    sessionStorage:{setItem(){},removeItem(){}},localStorage:{setItem(){},removeItem(){}},
    crypto:{getRandomValues:a=>webcrypto.getRandomValues(a)},AbortSignal,JSON,Error,TypeError,
    fetch:async(_url,options)=>{const b=JSON.parse(options.body);requests.push(b);if(b.cmd==='read')await gate;
      return {status:200,json:async()=>({...initial,v:b.cmd==='read'?2:3})}}};
  vm.createContext(context);
  vm.runInContext(html.slice(html.indexOf('function requestId()'),html.indexOf('function home()'))+source,context);
  const polling=context.send('read'),writing=context.send('chip',1);
  assert.equal(requests.length,1);resolveRead();await Promise.all([polling,writing]);
  assert.equal(requests.length,2);assert.equal(requests[1].cmd,'chip');assert.equal(requests[1].v,2);
  assert.equal(requests[1].dealId,'deal-1');assert.equal(requests[1].expectedChip,0);
  assert.match(requests[1].requestId,/^[a-f0-9]{32}$/);assert.equal(context.busy,false);
});

test('帮派 API：六人同时操作、抢筹冲突、确认失效、幂等重试、重启和房主中止',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'gang-concurrency-'));let server,base;
  t.after(async()=>{if(server?.listening)await new Promise(r=>server.close(r));rmSync(dir,{recursive:true,force:true})});
  async function boot(){server=createServer({dataDir:pathToFileURL(dir+'/')});await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port}
  await boot();
  async function request(body){const response=await fetch(base+'/gang/room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:response.status,data:await response.json()}}
  const created=await request({cmd:'create',name:'QA-host'});assert.equal(created.status,200);
  const code=created.data.code,seats=[{code,token:created.data.token}];let state=created.data;
  for(let i=1;i<6;i++){const result=await request({code,cmd:'join',name:'QA-'+i});seats.push({code,token:result.data.token});state=result.data}
  async function read(i=0){return (await request({...seats[i],cmd:'read'})).data}
  function action(i,cmd,value,s){return {...seats[i],cmd,value,v:s.v,requestId:randomUUID(),dealId:s.dealId,stage:s.stage,chipEpoch:s.chipEpoch,expectedChip:s.players[i].chip,expectedTargetVersion:s.chipVersions[value]||0}}
  await Promise.all(seats.map(seat=>request({...seat,cmd:'prepare',lobbyRev:state.lobbyRev})));state=await read()
  state=(await request({...seats[0],cmd:'start',v:state.v})).data;
  assert.ok(state.dealId);
  // Everyone sees the same table version. Disjoint chips must all succeed.
  let chosen=await Promise.all(seats.map((_,i)=>request(action(i,'chip',i+1,state))));
  assert.deepEqual(chosen.map(x=>x.status),Array(6).fill(200));
  state=await read();const oldReady=action(1,'ready',undefined,state);
  assert.equal((await request(action(0,'chip',2,state))).status,200);
  assert.equal((await request(oldReady)).status,409);
  state=await read();assert.equal(state.players[1].chip,0);assert.deepEqual(state.ready,[]);
  assert.equal((await request(action(1,'chip',1,state))).status,200);
  // Two people target one chip: only the first request may change its owner.
  state=await read();const collision=await Promise.all([0,1].map(i=>request(action(i,'chip',3,state))));
  assert.deepEqual(collision.map(x=>x.status).sort(),[200,409]);
  // Abort keeps seats and resets the match; non-host cannot abort.
  state=await read();assert.equal((await request({...seats[1],cmd:'abort',v:state.v})).status,400);
  state=(await request({...seats[0],cmd:'abort',v:state.v})).data;assert.equal(state.phase,'lobby');
  await Promise.all(seats.map(seat=>request({...seat,cmd:'prepare',lobbyRev:state.lobbyRev})));state=await read()
  state=(await request({...seats[0],cmd:'start',v:state.v})).data;
  assert.equal((await request(oldReady)).status,409);
  for(let stage=0;stage<4;stage++){
    assert.equal(state.stage,stage);
    chosen=await Promise.all(seats.map((_,i)=>request(action(i,'chip',i+1,state))));
    assert.ok(chosen.every(x=>x.status===200));
    state=await read();const packets=seats.map((_,i)=>action(i,'ready',undefined,state));
    const confirmed=await Promise.all(packets.map(request));assert.ok(confirmed.every(x=>x.status===200));
    state=await read();assert.equal(state.stage,Math.min(stage+1,3));
    // Retrying after the phase advanced must not confirm the next phase.
    assert.equal((await request(packets[0])).status,200);
    assert.deepEqual((await read()).ready,[]);
  }
  assert.equal(state.phase,'result');assert.equal(state.wins+state.losses,1);
  const persisted=readFileSync(join(dir,'gang',code+'.json'),'utf8');
  assert.ok(!JSON.stringify(state).includes(seats[1].token));
  await new Promise(r=>server.close(r));await boot();
  assert.deepEqual(await read(),state);assert.equal(readFileSync(join(dir,'gang',code+'.json'),'utf8'),persisted);
  state=(await request({...seats[0],cmd:'abort',v:state.v})).data;
  assert.equal(state.players.length,6);assert.equal(state.phase,'lobby');assert.equal(state.wins,0);
});
