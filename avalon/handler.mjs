import {stamp} from '../shared/version.mjs'
import {lobby} from '../shared/lobby.mjs'
import {exchange} from '../shared/swap.mjs'
import {policy,watchRooms,makeLimiter} from '../limits.mjs';
import {randomBytes,randomInt,randomUUID} from 'node:crypto';
import {existsSync,mkdirSync,readdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {record} from '../analytics.mjs';
import {catalog,configure} from './config.mjs';
import {start,act,view} from './engine.mjs';

export function createAvalonHandler(dataDir,sweeps=[],allow=makeLimiter()){
  const saves=new URL('./avalon/',dataDir),rooms=new Map();
  mkdirSync(saves,{recursive:true});
  for(const file of readdirSync(saves)){
    if(!/^\d{6}\.json$/.test(file))continue;
    try{
      const room=JSON.parse(readFileSync(new URL(file,saves),'utf8'));
      const storageCode=room.storageCode||room.code;
      if(storageCode+'.json'===file){
        if(room.game){
          room.game.id??=randomUUID();room.game.actionId??=randomUUID();
          // Old saves lack firstLeaderId. The first recorded proposal is reliable;
          // a never-proposed first round can use its current leader.
          const firstIndex=room.game.proposals?.[0]?.leader;
          room.lastFirstLeaderId??=room.game.firstLeaderId||room.players[firstIndex]?.id;
          if(!room.lastFirstLeaderId && room.game.round===1 && room.game.rejects===0)room.lastFirstLeaderId=room.players[room.game.leader]?.id;
          room.game.firstLeaderId??=room.lastFirstLeaderId;
        }
        rooms.set(storageCode,stamp(room,'avalon'));
      }
    }catch{console.warn('跳过无法读取的阿瓦隆存档')}
  }
watchRooms(rooms,saves,sweeps);
function commit(room){
  stamp(room,'avalon')
    room.updated=Date.now();
    const storageCode=room.storageCode||room.code;
    const temporary=new URL(storageCode+'.tmp',saves);
    writeFileSync(temporary,JSON.stringify(room),{mode:0o600});
    renameSync(temporary,new URL(storageCode+'.json',saves));
    rooms.set(storageCode,room);
  }
  const findRoom=code=>[...rooms.values()].find(room=>room.code===code||room.previousCodes?.includes(code));
  function newCode(){let code;do{code=String(randomInt(100000,1000000))}while(findRoom(code)||existsSync(new URL(code+'.json',saves)));return code}
  function reset(room,message){room.phase='lobby';room.game=null;room.receipts=[];room.message=message;room.players.forEach(p=>p.role=null)}
  return async function handleAvalon(req,res,path){
    function json(status,value){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value))}
    try{
      const assets={'/avalon/':['index.html','text/html'],'/avalon/app.js':['app.js','text/javascript'],'/avalon/style.css':['style.css','text/css'],'/avalon/license':['LICENSE.indie-avalon','text/plain']};
      if(req.method==='GET' && assets[path]){
        const [file,type]=assets[path];
        if(file==='index.html')record(req,res,'visit','avalon');
        res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'"});
        return res.end(readFileSync(new URL(file,import.meta.url)));
      }
      if(path==='/avalon/catalog' && req.method==='GET')return json(200,catalog);
      if(path!=='/avalon/room' || req.method!=='POST')return json(404,{error:'页面不存在'});
      if(req.headers.origin && req.headers.origin!==(process.env.RENDER_EXTERNAL_URL||'http://'+req.headers.host))return json(403,{error:'拒绝跨站请求'});
      let raw='';for await(const part of req){raw+=part;if(raw.length>8192)throw Error('请求过大')}
      const body=JSON.parse(raw);
      if(!body || typeof body!=='object' || Array.isArray(body))throw Error('请求格式错误');
      const newPlayer=()=>{
        const name=typeof body.name==='string'?body.name.trim():'';
        if(!name || name.length>16)throw Error('昵称需要 1–16 个字符');
        return {id:randomBytes(8).toString('hex'),token:randomBytes(24).toString('hex'),name,role:null};
      };
      let room,player;
      if(body.cmd==='create'){
        if(!allow(req,res,true))return;
        if(rooms.size>=policy.roomsPerGame)throw Error('房间数已达上限');
        const code=newCode();
        player=newPlayer();
        room={code,v:0,phase:'lobby',players:[player],hostId:player.id,game:null,config:configure(body.capacity,body.preset,body.roles)};
      }else{
        const stored=findRoom(body.code);
        if(!stored)throw Error('房间不存在');
        if(body.cmd==='join'){
          if(body.code!==stored.code)throw Error('旧房号已更换，请使用新的邀请链接');
          if(stored.phase!=='lobby' || stored.players.length>=stored.config.capacity)throw Error('本桌已满或已经开局');
          room=structuredClone(stored);player=newPlayer();
          if(room.players.some(p=>p.name===player.name))throw Error('昵称重复');
          room.players.push(player);
          if(!room.hostId)room.hostId=player.id;
        }else{
          player=stored.players.find(p=>p.token===body.token);
          if(!player)return json(403,{error:'席位无效'});
          if(body.cmd==='read'){
            if(body.v===stored.v&&body.code===stored.code){res.writeHead(204,{'Cache-Control':'no-store'});return res.end()}
            return json(200,view(stored,player.id));
          }
          const gameplay=['reveal','propose','vote','mission','assassinate'].includes(body.cmd);
          const scoped=gameplay && typeof body.gameId==='string' && typeof body.actionId==='string';
          const signature=JSON.stringify([body.cmd,body.gameId,body.actionId,body.value??null]);
          if(scoped){
            if(typeof body.requestId!=='string'||body.requestId.length>100||!body.requestId)throw Error('提交编号无效');
            const receipt=stored.receipts?.find(r=>r.playerId===player.id&&r.id===body.requestId);
            if(receipt){
              if(receipt.signature!==signature)return json(409,{error:'提交编号已用于其他操作'});
              return json(200,view(stored,player.id));
            }
            if(body.gameId!==stored.game?.id||body.actionId!==stored.game?.actionId)return json(409,{error:'本轮已结束，请查看最新状态后再操作'});
          }else if(!['prepare','unprepare'].includes(body.cmd)&&body.v!==stored.v || body.gameId!==undefined && body.gameId!==(stored.game?.id??null))return json(409,{error:'桌面刚有变化，请查看最新状态后再操作'});
          room=structuredClone(stored);
          if(['configure','start','reset','transfer','abort','kick','rebuild'].includes(body.cmd) && player.id!==room.hostId)return json(403,{error:'只有房主可以操作'});
          if(lobby(room,room.players.findIndex(p=>p.id===player.id),body.cmd,body.lobbyRev)||exchange(room,room.players.findIndex(p=>p.id===player.id),body.cmd,Number(body.value))){}
          else if(body.cmd==='configure'){
            if(room.phase!=='lobby')throw Error('请先结束当前对局');
            const config=configure(body.capacity,body.preset,body.roles);
            if(config.capacity<room.players.length)throw Error('人数不能少于已加入玩家');
            room.config=config;
          }else if(body.cmd==='start'){start(room);room.message='本局身份已重新分配，首发队长已重新抽取'}
          else if(body.cmd==='reset'){
            if(room.phase!=='finished')throw Error('请等待当前对局结束');
            reset(room,'上一局已结束，等待房主重新开局');
          }else if(body.cmd==='abort'){
            if(!room.game||room.phase==='finished')throw Error('当前没有进行中的对局');
            reset(room,'房主已终止本局，返回准备室');
          }else if(body.cmd==='kick'){
            const target=room.players.find(p=>p.id===body.value);
            if(!target||target.id===room.hostId)throw Error('请选择其他玩家');
            reset(room,'房主已移除 '+target.name+'，返回准备室');
            room.players=room.players.filter(p=>p.id!==target.id);
          }else if(body.cmd==='rebuild'){
            room.storageCode??=room.code;
            const oldCode=room.code;
            room.code=newCode();room.previousCodes=[...(room.previousCodes||[]),oldCode];
            reset(room,'房主已重建房间，原玩家和版型已保留，请使用新房号 '+room.code);
          }else if(body.cmd==='leave'){
            if(room.game&&room.phase!=='finished')throw Error('对局中请使用“返回大厅，保留座位”');
            if(room.game)reset(room,'玩家离开，返回准备室');
            room.players=room.players.filter(p=>p.id!==player.id);
            if(room.hostId===player.id)room.hostId=room.players[0]?.id||null;
            room.message=player.name+' 已离开房间';
          }else if(body.cmd==='transfer'){
            if(!room.players.some(p=>p.id===body.value))throw Error('玩家不存在');
            room.hostId=body.value;
          }else act(room,player.id,body.cmd,body.value);
          if(scoped){room.receipts??=[];room.receipts.push({playerId:player.id,id:body.requestId,signature});room.receipts=room.receipts.slice(-250)}
        }
      }
      room.v++;commit(room);
      if(['create','join','start','abort','reset','kick','leave','rebuild'].includes(body.cmd))record(req,res,body.cmd,'avalon',room.code,player.name);
      if(body.cmd==='start')record(req,res,'first_leader','avalon',room.code,room.players[room.game.leader].name);
      if(body.cmd==='leave')return json(200,{left:true,code:room.code});
      return json(200,{...view(room,player.id),...(['create','join'].includes(body.cmd)?{token:player.token}:{})});
    }catch(error){return json(error.code?500:400,{error:error.code?'房间保存失败，操作未提交':error.message})}
  };
}
