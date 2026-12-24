import {makeLimiter,clientIp} from './limits.mjs';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createServer} from './server.mjs';

// Keep existing game routes intact. White Rose shares the same origin for Socket.IO.
const roseApi = /^\/(?:games|socket\.io|new-room|room-info|room-name|room-skills|room-start|room-host|spectate|account|seat-claim|active-game|reset-room)(?:\/|$)/;
export function createGateway({rosePort=8791,dataDir}={}){
  const allow=makeLimiter();
  const legacy=createServer({dataDir,allow});
  const proxy=(req,res)=>{
    if(!allow(req,res))return;
    if(new URL(req.url,'http://local').pathname==='/new-room'&&!allow(req,res,true))return;
    req.headers['x-forwarded-for']=clientIp(req);
    const upstream=http.request({hostname:'127.0.0.1',port:rosePort,path:req.url,method:req.method,headers:req.headers},reply=>{
      res.writeHead(reply.statusCode,reply.headers);reply.pipe(res);
    });
    upstream.on('error',()=>{if(!res.headersSent)res.writeHead(503,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify({error:'白蔷薇服务暂不可用，请稍后重试'}));});
    req.on('aborted',()=>upstream.destroy());res.on('close',()=>upstream.destroy());req.pipe(upstream);
  };
  let readyMs=0;
  const gateway=http.createServer((req,res)=>{
    const path=new URL(req.url,'http://local').pathname;
    if(path==='/healthz')res.setHeader('Server-Timing','startup;dur='+readyMs+', uptime;dur='+Math.round(process.uptime()*1000));
    if(path==='/rose'){res.writeHead(302,{Location:'/rose/'});return res.end();}
    if(path.startsWith('/rose/')){req.url=req.url.slice(5)||'/';return proxy(req,res);}
    if(roseApi.test(path))return proxy(req,res);
    legacy.emit('request',req,res);
  });
  gateway.on('upgrade',(req,socket,head)=>{
    if(!req.url.startsWith('/socket.io/'))return socket.destroy();
    const upstream=http.request({hostname:'127.0.0.1',port:rosePort,path:req.url,headers:req.headers});
    upstream.on('upgrade',(reply,remote,upstreamHead)=>{
      socket.write(`HTTP/1.1 ${reply.statusCode} ${reply.statusMessage}\r\n`+Object.entries(reply.headers).map(([k,v])=>`${k}: ${v}`).join('\r\n')+'\r\n\r\n');
      if(upstreamHead.length)socket.write(upstreamHead);if(head.length)remote.write(head);
      socket.pipe(remote);remote.pipe(socket);
      remote.on('error',()=>socket.destroy());socket.on('error',()=>remote.destroy());socket.on('close',()=>remote.destroy());
    });
    upstream.on('error',()=>socket.destroy());upstream.end();
  });
  gateway.once('listening',()=>{readyMs=Math.round(process.uptime()*1000);console.log('[startup] gateway ready ms',readyMs)});
  gateway.on('close',()=>legacy.emit('close'));
  gateway.requestTimeout=15000;gateway.headersTimeout=10000;
  return gateway;
}

export async function startGateway(){
  const rosePort=Number(process.env.ROSE_PORT||8791);
  const child=spawn(process.execPath,['release/server.cjs'],{
    cwd:new URL('./rose-app/',import.meta.url),stdio:'inherit',
    env:{...process.env,PORT:String(rosePort),BLADES_ACCOUNTS_FILE:fileURLToPath(new URL('./.data/rose-accounts.json',import.meta.url))},
    windowsHide:true,
  });
  const gateway=createGateway({rosePort});let stopping=false;
  function stop(){if(stopping)return;stopping=true;gateway.close();child.kill();}
  child.on('error',error=>{console.error(error.message);process.exitCode=1;stop();});
  child.on('exit',code=>{if(!stopping){process.exitCode=code||1;stop();}});
  process.on('SIGTERM',stop);process.on('SIGINT',stop);process.on('exit',()=>child.kill());
  let ready=false;
  for(let attempt=0;attempt<80&&!stopping;attempt++){
    try{const response=await fetch(`http://127.0.0.1:${rosePort}/games`,{signal:AbortSignal.timeout(1000)});if(response.ok){ready=true;break;}}catch{}
    await new Promise(resolve=>setTimeout(resolve,250));
  }
  if(ready){gateway.on('error',error=>{console.error(error.message);process.exitCode=1;stop();});gateway.listen(Number(process.env.PORT||8790),'0.0.0.0',()=>console.log(`桌边行动台 · http://localhost:${process.env.PORT||8790}/rose/`));}
  else {console.error('White Rose service failed to start.');process.exitCode=1;stop();}
}
if(process.argv[1]===fileURLToPath(import.meta.url))await startGateway();
