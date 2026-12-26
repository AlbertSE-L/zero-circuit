import {stamp} from '../shared/version.mjs'
import {lobby} from '../shared/lobby.mjs'
import {exchange} from '../shared/swap.mjs'
import {policy,watchRooms,makeLimiter} from '../limits.mjs';

import {randomBytes,randomInt,randomUUID} from 'node:crypto';
import {existsSync,unlinkSync,readFileSync, mkdirSync, readdirSync, writeFileSync, renameSync} from 'node:fs';
import {record} from '../analytics.mjs';
import {act,deal,view,mods} from './engine.mjs';
const html=readFileSync(new URL('./index.html',import.meta.url));
export function createGangHandler(dataDir=new URL('../.data/',import.meta.url),sweeps=[],allow=makeLimiter()){
const rooms=new Map(),saves=new URL('gang/',dataDir);
mkdirSync(saves,{recursive:true});
for (const file of readdirSync(saves)) {
  if (!/^[0-9]{6}[.]json$/.test(file)) continue;
  try{
    const room = JSON.parse(readFileSync(new URL(file,saves),'utf8'));
    if (room.code + '.json' !== file) throw Error('帮派存档房号错误');
    room.dealId??=randomUUID();room.chipEpoch??=0;room.chipVersions??=Array(room.players.length+1).fill(0);
    rooms.set(room.code, stamp(room,'gang'));
  }catch{console.warn('跳过无法读取的帮派存档：'+file)}
}
watchRooms(rooms,saves,sweeps);
function commit(room){
  stamp(room,'gang')
  room.updated=Date.now();
  const temp = new URL(room.code+'.tmp', saves);
  writeFileSync(temp, JSON.stringify(room), {mode:0o600});
  renameSync(temp,new URL(room.code+'.json',saves));
  rooms.set(room.code,room);
}
return async function handleGang(req,res,path){
 function json(obj,status=200){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj))}
 try{
 if(path==='/gang/'&&req.method==='GET'){record(req,res,'visit','gang');res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(html)}
 if(path==='/gang/mods')return json(mods);
 if(path!=='/gang/room'||req.method!=='POST')return json({error:'页面不存在'},404);
 if(req.headers.origin&&req.headers.origin!==(process.env.RENDER_EXTERNAL_URL || 'http://'+req.headers.host))throw Error('跨站请求');
 let raw='';for await(const part of req){raw+=part;if(raw.length>4096)throw Error('请求过大')}
 const b=JSON.parse(raw), player=()=>{const name=String(b.name||'').trim().slice(0,16);if(!name)throw Error('请输入昵称');return {name,token:randomBytes(24).toString('hex')}};
 let r=rooms.get(b.code),i=r?.players.findIndex(p=>p.token===b.token)??-1;
 if(r && b.cmd!=='read')r=structuredClone(r);
 if(b.cmd==='create'){
   if(!allow(req,res,true))return;
   if(rooms.size>=policy.roomsPerGame)throw Error('房间数已达上限');
   let code;do{code=String(randomInt(100000,1000000))}while(rooms.has(code)||existsSync(new URL(code+'.json',saves)));r={code,v:0,players:[player()],phase:'lobby',wins:0,losses:0,mods:[]};i=0}
 else if(!r)throw Error('房间不存在');
 else if(b.cmd==='join'){if(r.phase!=='lobby'||r.players.length>=6)throw Error('无法入座');const p=player();if(r.players.some(x=>x.name===p.name))throw Error('昵称重复');i=r.players.push(p)-1}
 else {if(i<0)throw Error('席位无效');if(b.cmd==='read'){if(b.v===r.v){res.writeHead(204,{'Cache-Control':'no-store'});return res.end()}return json(view(r,i))}
 const scoped=['chip','ready'].includes(b.cmd)&&b.requestId!==undefined;
 if(scoped){
   if(typeof b.requestId!=='string'||b.requestId.length>80||!b.requestId)throw Error('请求编号无效');
   const signature=JSON.stringify([b.cmd,b.value??null,b.dealId,b.stage,b.chipEpoch,b.expectedChip,b.expectedTargetVersion]);
   const previous=r.receipts?.find(x=>x.token===b.token&&x.id===b.requestId);
   if(previous){if(previous.signature!==signature)return json({error:'请求编号已使用'},409);return json(view(r,i))}
   if(r.phase!=='play'||b.dealId!==r.dealId||b.stage!==r.stage)return json({error:'阶段已变化，请查看桌面后重新操作'},409);
   if(b.cmd==='ready'?b.chipEpoch!==r.chipEpoch:b.expectedChip!==r.chips[i]||b.value&&b.expectedTargetVersion!==(r.chipVersions?.[b.value]||0))return json({error:'筹码已变化，请查看桌面后重新操作'},409);
   r.receipts??=[];r.receipts.push({token:b.token,id:b.requestId,signature});r.receipts=r.receipts.slice(-250);
 }else if(!['prepare','unprepare'].includes(b.cmd)&&b.v!==r.v||b.dealId!==undefined&&b.dealId!==r.dealId)return json({error:'桌面刚有变化，请查看后重试'},409);
 if(['start','next','mod','random','undo','again','abort'].includes(b.cmd)&&i!==(r.host??0))throw Error('需要房主操作');
 if(b.cmd==='leave'){
  if(r.phase!=='lobby'&&!(r.phase==='result'&&Math.max(r.wins,r.losses)===3))throw Error('局中请返回大厅')
  const host=r.players[r.host??0];r.players.splice(i,1);r.swap=null
  if(!r.players.length){unlinkSync(new URL(r.code+'.json',saves));rooms.delete(r.code)}
  else{
   if(r.phase!=='lobby'){r.mods=r.initialMods||[];Object.assign(r,{phase:'lobby',wins:0,losses:0,hands:null,board:null,events:[],history:[],chips:[],ready:[]})}
   r.host=Math.max(0,r.players.indexOf(host));r.v++;commit(r)
  }
  return json({left:true})
 }
 if(lobby(r,i,b.cmd,b.lobbyRev)||exchange(r,i,b.cmd,Number(b.value))){i=r.players.findIndex(p=>p.token===b.token)}
 else if(b.cmd==='undo'){if(r.phase!=='lobby'||!r.undo?.length)throw Error('没有可撤销修正');r.mods=r.undo.pop()}
 else if(['mod','random'].includes(b.cmd)){
 if(b.cmd==='random'){const pool=Object.keys(mods).filter(k=>mods[k][0]===b.value&&!r.mods.includes(k));if(!pool.length)throw Error('该组已选满');b.value=pool[randomInt(pool.length)]}
 if(r.phase!=='lobby'||!Object.hasOwn(mods,b.value))throw Error('配置无效');r.undo??=[];r.undo.push([...r.mods]);if(r.undo.length>100)r.undo.shift();r.mods=r.mods.includes(b.value)?r.mods.filter(k=>k!==b.value):[...r.mods,b.value]}
 else if(b.cmd==='start'){if(r.phase!=='lobby'||r.players.length<3)throw Error('需要 3–6 人');r.initialMods=[...r.mods];deal(r)}
 else if(b.cmd==='next'){if(r.phase!=='result'||Math.max(r.wins,r.losses)>=3)throw Error('无法继续');deal(r)}
 else if(b.cmd==='again'||b.cmd==='abort'){if(b.cmd==='again'&&(r.phase!=='result'||Math.max(r.wins,r.losses)!==3))throw Error('比赛未结束');if(b.cmd==='abort'&&r.phase==='lobby')throw Error('当前未开局');r.mods=[...(r.initialMods||r.mods)];r.undo=[];Object.assign(r,{phase:'lobby',dealId:randomUUID(),chipEpoch:0,wins:0,losses:0,hands:null,board:null,history:[],chips:[],ready:[],events:[],stage:0})}
 else act(r,i,b.cmd,b.value)}
 r.v++;commit(r);if(['create','join','start','abort','again'].includes(b.cmd))record(req,res,b.cmd,'gang',r.code,r.players[i].name);json({...view(r,i),...(['create','join'].includes(b.cmd)?{token:r.players[i].token}:{})})
 }catch(e){json({error:e.message},400)}
}
}
