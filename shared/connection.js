// Game adapter supplies current seat, snapshot, and phase-specific retry policy.
export function transport({read,apply,expired,notify,display,retryable,restore,onRecover,snapshot=s=>s,privateActions=false,endpoint='room'}){
 const localHost=/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname)
 let incompatible=false,timer,failures=0,last=0,latency=0,writing=false,reading=false,pending=null,storageOK=true
 const storage='snapshot:'+location.pathname
 const persist=()=>{
  const {seat,state,selection}=read()
  try{
   if(state&&seat)localStorage.setItem(storage,JSON.stringify({schema:1,token:seat.token,state:snapshot(state),selection:privateActions?[]:selection,pending:privateActions&&pending?{op:pending.op,checkOnly:true}:pending,last}))
  }catch{storageOK=false}
 }
 function show(){
  const status=!navigator.onLine?'离线':failures?'重连中':!last?'待连接':latency>1600?'弱网':'在线'
  display({status,latency,last,incompatible,pending:!!pending,card:pending?.card,cancelable:pending?.unsent===true,writing,storageOK})
 }
 function schedule(ms){
  clearTimeout(timer)
  const {seat,state}=read()
  if(!seat||incompatible)return
  const delay=failures?Math.min(30000,2500*2**Math.min(4,failures-1))*(1+Math.random()*.18):
   document.hidden?15000:Math.min(9000,Math.max(1500,latency*1.5,state?.waiting?.includes(state.me)?3200:0))
  timer=setTimeout(sync,ms??delay)
 }
 async function request(payload){
  const t=performance.now()
  const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,protocol:1}),signal:AbortSignal.timeout(14000)})
  if(res.status===426){
   incompatible=true
   navigator.serviceWorker?.getRegistration().then(reg=>reg?.update()).catch(()=>{})
   return false
  }
  if(res.status>=500||res.status===429)throw Error('网络繁忙')
  const data=await res.json()
  if(!res.ok&&!data.error)throw Error('服务暂不可用')
  if(failures&&res.ok)onRecover?.()
  failures=0;latency=Math.round(performance.now()-t);last=Date.now()
  if(payload.token&&read().seat?.token!==payload.token)return false
  if(data.left||([403,404].includes(res.status)&&payload.token)){
   pending=null;localStorage.removeItem(storage);expired();if(data.error)notify(data.error)
   return false
  }
  if(data.error){notify(data.error);return false}
  if(data.confirmed&&pending?.op===payload.checkOp){pending=null;notify('服务器已确认，无需重发')}
  if(data.code&&(!read().state||data.v>read().state.v))apply(data)
  return true
 }
 async function sync(){
  const {seat,state}=read()
  if(incompatible||!seat||writing||reading)return
  if(!navigator.onLine&&!localHost){show();schedule(15000);return}
  reading=true
  const checking=pending
  let repeat=false
  try{
   const ok=await request({...seat,cmd:'sync',v:state?.v,checkOp:pending?.op})
   if(ok&&pending&&pending===checking&&!writing){
    if(pending.checkOnly){pending=null;notify('未找到操作回执，请核对当前任务后重新选择')}
    else if(pending.step!==read().state?.step){pending=null;notify('阶段已变化，未重发上轮操作')}
    else repeat=true
   }
  }catch{failures++}
  finally{reading=false;persist();show();schedule()}
  if(repeat)await submit(pending)
 }
 async function submit(payload){
  if(writing||incompatible)return
  const safe=retryable.includes(payload.cmd)
  if(pending&&pending!==payload){notify('上一笔提交尚未确认，请先同步');return}
  if(safe){
   pending=payload
   if(!navigator.onLine){
    if(!pending.sent)pending.unsent=true
    persist();show();schedule(5000);return
   }
   pending.sent=true;pending.unsent=false
  }
  writing=true;show();persist()
  try{
   if(!navigator.onLine&&!localHost)throw Error()
   const ok=await request(payload)
   pending=null
   if(ok&&safe)notify('服务器已确认')
  }catch{
   failures++
   notify(safe?'已暂存，重连后核对本轮再提交':'未确认，请联网核对后再操作')
  }finally{writing=false;persist();show();schedule()}
 }
 function send(cmd,data={}){
  const {seat,state}=read()
  const id=Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16).padStart(8,'0')).join('')
  return submit({...seat,...data,cmd,lobbyRev:state?.lobbyRev,step:state?.step,op:id})
 }
 function start(){
  const {seat}=read()
  try{
   const saved=JSON.parse(localStorage.getItem(storage))
   if(saved&&(!saved.last||Date.now()-saved.last>7*86400000||saved.schema!==1))localStorage.removeItem(storage)
   else if(seat&&saved?.token===seat.token&&saved.state.code===seat.code){
    pending=privateActions&&saved.pending?{op:saved.pending.op,checkOnly:true}:saved.pending;last=saved.last
    restore(privateActions?snapshot(saved.state):saved.state,privateActions?[]:saved.selection)
    if(privateActions)persist()
   }
  }catch{localStorage.removeItem(storage)}
  addEventListener('online',sync)
  addEventListener('offline',show)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})
  show();sync()
 }
 function cancel(){
  if(!pending?.unsent||writing)return
  pending=null;persist();show();notify('已取消暂存，可重新选择')
 }
 return {send,start,sync,persist,cancel,show}
}

export async function resources(output,buttons,onPack,priority){
 if(!isSecureContext||!navigator.serviceWorker){
  output.textContent='当前地址仅支持在线使用。离线刷新需 HTTPS 或本机 localhost。'
  buttons.hidden=true;onPack?.('unsupported');return
 }
 try{
  const reg=await navigator.serviceWorker.register('sw.js',{updateViaCache:'none'})
  await Promise.race([navigator.serviceWorker.ready,new Promise((_,fail)=>setTimeout(fail,20000))])
  buttons.hidden=false
  const announce=()=>{
   if(!reg.waiting)return
   output.textContent='有新版资源，结束本局后关闭所有梦境页面再打开'
   output.closest('details').open=true
  }
  reg.addEventListener('updatefound',()=>reg.installing?.addEventListener('statechange',announce))
  announce()
  let queued=false
  const run=cmd=>{
   if(buttons.inert){queued=true;return}
   if(cmd==='clear'&&!confirm('清除已下载的卡面？离线时将无法看牌。'))return
   onPack?.('busy')
   const channel=new MessageChannel()
   buttons.inert=true
   let timer
   function finish(){buttons.inert=false;clearTimeout(timer);channel.port1.close();if(queued){queued=false;queueMicrotask(()=>run("download"))}}
   function reset(){clearTimeout(timer);timer=setTimeout(()=>{finish();output.textContent='检查超时，请重试';onPack?.('failed')},45000)}
   reset()
   channel.port1.onmessage=e=>{
    reset()
    if(e.data.available){onPack?.('available',e.data.available);return}
    const {done,total,version,finished,error,bytes}=e.data
    output.textContent=error||[(done===total&&finished?'已备齐':'卡面')+' '+done+'/'+total,(bytes/1e6).toFixed(1)+' MB',version.slice(0,6),reg.waiting?'有更新，关闭所有本游戏页面后重开':''].join(' · ').replace(/ · $/,'')
    if(finished||error)finish()
    onPack?.(error?'failed':finished?(done===total?'ready':'missing'):'busy',done,total)
   }
   reg.active.postMessage(priority?{cmd,priority:priority()}:cmd,[channel.port2])
  }
  buttons.onclick=e=>{if(e.target.dataset.task)run(e.target.dataset.task)}
  run(onPack?'download':'status')
  return ()=>run('download')
 }catch{output.textContent='离线组件未就绪，请联网重试';buttons.hidden=true;onPack?.('failed')}
}
