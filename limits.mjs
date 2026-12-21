import {statSync,unlinkSync} from 'node:fs';
import policy from './policy.json' with {type:'json'};
export {policy};

export function clientIp(req){
  const forwarded=process.env.RENDER_EXTERNAL_URL && req.headers['x-forwarded-for'];
  return (forwarded && forwarded.split(',').at(-1).trim()) || req.socket.remoteAddress;
}

export function makeLimiter(){
  const windows=new Map();
  let sweepAt=0;
  return (req,res,create=false)=>{
    const now=Date.now();
    if(now>=sweepAt){
      for(const [ip,w] of windows)if(now>=w.end)windows.delete(ip);
      sweepAt=now+60000;
    }
    const ip=clientIp(req);
    let w=windows.get(ip);
    if(!w||now>=w.end){
      w={end:now+60000,requests:0,creates:0};
      if(windows.size<10000||windows.has(ip))windows.set(ip,w);
      else w=null;
    }
    if(w && (create ? ++w.creates<=policy.createsPerMinute : ++w.requests<=policy.requestsPerMinute))return true;
    res.writeHead(429,{'Content-Type':'application/json; charset=utf-8','Retry-After':Math.ceil(((w?.end??sweepAt)-now)/1000)});
    res.end(JSON.stringify({error:'请求过于频繁，请稍后再试'}));
    return false;
  };
}

export function watchRooms(rooms,dir,sweeps){
  function sweep(now=Date.now()){
    for(const [code,room] of rooms){
      if(!/^\d{6}$/.test(code))continue;
      const file=new URL(code+'.json',dir);
      try {
        if(!Number.isFinite(room.updated))room.updated=statSync(file).mtimeMs;
        if(now-room.updated<policy.retentionDays*86400000)continue;
        unlinkSync(file);
        rooms.delete(code);
      }catch(error){
        if(error.code==='ENOENT')rooms.delete(code);
        else console.warn('无法清理过期存档',code,error.code);
      }
    }
  }
  sweep();
  sweeps.push(sweep);
}
