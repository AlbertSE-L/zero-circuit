import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,existsSync,writeFileSync,utimesSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {policy,watchRooms,makeLimiter} from '../limits.mjs';
import {createGateway} from '../gateway.mjs';

function temp(t){
  const dir=mkdtempSync(tmpdir()+'/hub-');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return pathToFileURL(dir+'/');
}

test('共用建房额度，超限仍能继续读取，其他网络不受影响',()=>{
  const allow=makeLimiter(),req={socket:{remoteAddress:'a'},headers:{}};
  const res={writeHead:n=>assert.equal(n,429),end(){}};
  for(let i=0;i<policy.createsPerMinute;i++)assert.ok(allow(req,res,true));
  assert.equal(allow(req,res,true),false);
  for(let i=0;i<policy.requestsPerMinute;i++)assert.ok(allow(req,res));
  assert.equal(allow(req,res),false);
  req.socket.remoteAddress='b';
  assert.ok(allow(req,res,true));
});

test('启动及运行时清理，兼容无时间的旧存档，保留活动房间和无关文件',t=>{
  const dir=temp(t),rooms=new Map(),sweeps=[];
  for(const code of ['100000','100001','100002','other']){
    const file=new URL(code+'.json',dir);
    writeFileSync(file,'{}');
    utimesSync(file,1,1);
    rooms.set(code,code==='100000'?{}:{updated:Date.now()});
  }
  watchRooms(rooms,dir,sweeps);
  assert.ok(!rooms.has('100000'));
  assert.ok(!existsSync(new URL('100000.json',dir)));
  const future=Date.now()+policy.retentionDays*86400000+100;
  rooms.get('100002').updated=future-1;
  sweeps[0](future);
  assert.deepEqual([...rooms.keys()],['100002','other']);
  assert.ok(!existsSync(new URL('100001.json',dir)));
  assert.ok(existsSync(new URL('other.json',dir)));
});

test('帮派达到上限不挤掉老房间，四款游戏共用建房限流',async t=>{
  const dataDir=temp(t);
  mkdirSync(new URL('gang/',dataDir));
  for(let i=0;i<policy.roomsPerGame;i++){
    const code=String(100000+i);
    writeFileSync(new URL('gang/'+code+'.json',dataDir),JSON.stringify({code,players:[{name:'A',token:'a'}],mods:[],phase:'lobby',v:1}));
  }
  const g=createGateway({dataDir,rosePort:1});
  await new Promise(r=>g.listen(0,'127.0.0.1',r));
  t.after(()=>g.close());
  const post=(path,body)=>fetch('http://127.0.0.1:'+g.address().port+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const first=await post('/gang/room',{cmd:'create',name:'X'});
  assert.match((await first.json()).error,/上限/);
  for(let i=1;i<policy.createsPerMinute;i++)await post(i%2?'/avalon/room':'/api/rooms',{cmd:'create'});
  assert.equal((await post('/new-room',{})).status,429);
  assert.equal((await post('/gang/room',{cmd:'read',code:'100000',token:'a'})).status,200);
});
