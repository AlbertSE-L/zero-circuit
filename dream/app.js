function readyBar(r){
 const ok=r.readySeats[r.me],make=btn
 return '<section class="panel"><b>准备 '+(r.players.length-r.waitingNames.length)+' / '+r.players.length+'</b> '+make(ok?'unprepare':'prepare',ok?'取消准备':'我已准备')+(r.waitingNames.length?'<p>等待 '+r.waitingNames.map(esc).join('、')+'</p>':' · 全员已准备')+'</section>'
}
function swapPanel(r){
 const me=r.me,x=r.swap,button=(cmd,label,i=0)=>btn(cmd,label,'','data-n="'+i+'"')
 if(r.players.length<2)return ''
 const body=x?((x.from+1)+' 号申请与 '+(x.to+1)+' 号换座 '+(me===x.to?button('accept','同意换座'):'')+([x.from,x.to].includes(me)||r.host===me?button('cancel','取消申请'):'')):
 r.players.map((p,i)=>i===me?'<span> 我在 '+(i+1)+' 号 </span>':button('swap',(i+1)+' · '+esc(p.name),i)).join(' ')
 return '<div class="panel"><b>换座</b> '+body+'</div>'
}
import {transport,resources} from './connection.js'
const $=s=>document.querySelector(s),table=$('#table'),zoom=$('#zoom')
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const btn=(cmd,text,style='',extra='')=>`<button data-c="${cmd}" class="${style}" ${extra}>${text}</button>`
const img=n=>`<img draggable="false" alt="梦境插画" src="cards/${n}.webp">`
const invitation=new URLSearchParams(location.search).get('room')
const key='dream-seat',saved=JSON.parse(localStorage.getItem(key)||'null')
let seat=invitation&&invitation===saved?.code?saved:null,r,selected,pos,pinned,deck=[],draft='',ctx,noticeTimer
const name=i=>esc(r.players[i]?.name)
let sound=localStorage.getItem('dream-muted')!=='1'
function audio(){ $('#audio').textContent=sound?'音效开':'音效关' }
audio()
$('#audio').onclick=()=>{sound=!sound;localStorage.setItem('dream-muted',sound?'0':'1');audio()}
document.addEventListener('click',()=>{if(sound&&window.AudioContext){ctx??=new AudioContext();ctx.resume()}},true)
function chime(){
 if(!sound||!ctx)return
 ;[523,659,784,1047].forEach((hz,i)=>{
  const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+i*.14
  o.frequency.value=hz;o.connect(g);g.connect(ctx.destination)
  g.gain.setValueAtTime(.045,t);g.gain.exponentialRampToValueAtTime(.0001,t+.8);o.start(t);o.stop(t+.85)
 })
}
function note(s){clearTimeout(noticeTimer);$('#status').textContent=s;noticeTimer=setTimeout(()=>$('#status').textContent='',4000)}
let ready=false,repairPack,repairTimer,retries=0
const failed=new Set()
const priority=()=>[...new Set([...failed].map(pathOf).concat(deck.map(n=>'cards/'+n+'.webp')))]
const pathOf=i=>new URL(i.src).pathname.slice('/dream/'.length)
function checkImages(){
 for(const i of failed)if(!i.isConnected||(!zoom.open&&zoom.contains(i)))failed.delete(i)
 $('#missing').hidden=!failed.size
 $('#problem').textContent=navigator.onLine?'正在修复缺失卡面，其他牌仍可查看。':'部分卡面暂不可用，联网后自动补齐。'
}
function refreshImage(path){
 for(const i of failed){
  if(pathOf(i)!==path||!i.isConnected||!i.complete)continue
  const tries=Number(i.dataset.tries||0)
  if(tries>=3){$('#problem').textContent='部分卡面仍未显示，请点修复卡面。';continue}
  i.dataset.tries=tries+1
  i.src=path+'?repair='+Date.now()
 }
}
function repair(){
 clearTimeout(repairTimer)
 repairTimer=setTimeout(()=>{
  if(repairPack)repairPack()
  else resources($('#pack'),$('#tasks'),progress,priority).then(fn=>{repairPack=fn})
 },350)
}
function retryNow(){
 retries=0
 for(const image of failed)image.dataset.tries=0
 checkImages();repair()
}
$('#repair').onclick=$('#resume').onclick=retryNow
zoom.addEventListener('close',checkImages)
document.addEventListener('error',e=>{
 const i=e.target
 if(!(i instanceof HTMLImageElement)||!i.isConnected||!i.src.includes('/dream/cards/'))return
 failed.add(i);checkImages()
 if(navigator.onLine&&Number(i.dataset.tries||0)<3&&!$('#tasks').inert)repair()
},true)
document.addEventListener('load',e=>{
 if(failed.delete(e.target))checkImages()
},true)
addEventListener('online',retryNow)
addEventListener('offline',checkImages)
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&navigator.onLine&&(!ready||failed.size))retryNow()
})
function gate(){
 for(const b of table.querySelectorAll('[data-c=create],[data-c=join]'))b.disabled=!ready
}
function progress(stage,done,total){
 if(stage==='available'){refreshImage(done);return}
 ready=stage==='ready'
 const text=$('#loading')
 const retry=$('#resume')
 gate()
 retry.hidden=true
 text.hidden=ready||(!!seat&&stage==='busy')
 if(ready){
  clearTimeout(repairTimer);retries=0
  for(const path of new Set([...failed].map(pathOf)))refreshImage(path)
  return
 }
 if(stage==='unsupported'){
  text.textContent='正在预加载卡面，仅本次在线使用'
  preload().catch(()=>progress('failed'))
  return
 }
 if(stage==='busy'){
  text.textContent=total?'正在准备卡面 '+done+' / '+total:'正在准备 7.2 MB 卡面…'
  return
 }
 retry.hidden=false
 text.textContent=done!=null?'已准备 '+done+'/'+total+' 张，剩余卡面待续传。':'卡面未备齐，已下载的内容会保留。'
 if(!navigator.onLine)text.textContent+='联网后自动继续。'
 else if(stage==='failed'&&retries<3&&!$('#pack').textContent.includes('存储不足')){
  const seconds=[2,4,9][retries++]
  clearTimeout(repairTimer)
  repairTimer=setTimeout(repair,seconds*1000)
  text.textContent+=seconds+' 秒后自动重试。'
 }else if(stage==='failed'){
  text.textContent=$('#pack').textContent.includes('存储不足')?'请释放设备空间后继续下载。':'自动重试已暂停，请检查网络后继续下载。'
  if(failed.size)$('#problem').textContent='暂时无法补齐，网络恢复后将自动重试。'
 }
}
async function preload(){
 const cards=Array.from({length:78},(_,i)=>i)
 let done=0
 async function load(){
  while(cards.length){
   const image=new Image()
   image.src='cards/'+cards.shift()+'.webp'
   await image.decode()
   progress('busy',++done,78)
  }
 }
 const jobs=await Promise.allSettled([load(),load(),load()])
 if(jobs.some(j=>j.status==='rejected'))throw Error()
 progress('ready')
}
function home(){
 table.innerHTML=`<div class="intro"><small>D R E A M　 G A L L E R Y</small><h1>一幅画，几种梦？</h1><p>3–12 人　·　联想与共鸣</p></div>
 <div class="cover">${img(0)}${img(20)}${img(4)}</div>
 <div class="panel"><label>你的昵称<input id="nickname" maxlength="16" autocomplete="nickname" placeholder="输入昵称"></label>
 <label>房间号<input id="code" inputmode="numeric" maxlength="6" value="${esc(invitation||'')}" placeholder="加入时填写六位房间号"></label>
 ${invitation?btn('join','加入梦境','gold')+btn('create','另开房间'):btn('create','创建房间','gold')+btn('join','加入房间')}</div>`
 gate()
 $('#loading').hidden=ready
}
function receive(next){
 if(!next.code)return
 $('#loading').hidden=true
 const changed=next.step!==r?.step,phaseChange=next.phase!==r?.phase||next.round!==r?.round
 if(changed){zoom.close();selected=next.phase==='vote'?next.vote:next.own;draft=''}
 r=next
 if(phaseChange){scrollTo(0,0);if(['reveal','end'].includes(r.phase))chime()}
 render(phaseChange)
}
function action(){
 if(r.phase==='hint')return r.lead===r.me
 return ['pick','vote'].includes(r.phase)&&r.lead!==r.me&&!r.players[r.me].skip
}
function grid(){
 return `<div class="grid ${deck.length===4?'pair':''}">`+deck.map((n,i)=>{
 const own=r.phase==='vote'&&n===r.own
 return `<button class="card ${selected===n&&!own?'chosen':''}" data-c="open" data-n="${i}">${img(n)}<b>${i+1}</b>${own?'<em>我的牌</em>':selected===n?'<em>✓ 已选</em>':''}</button>`
 }).join('')+'</div>'
}
function results(fresh){
 const pic=r.gallery.findIndex(g=>g.owner===r.lead)
 const votes=r.players.filter(p=>p.vote!=null),hits=votes.filter(p=>p.vote===r.lead).length
 return `<div class="center"><button class="card hero ${fresh?'flip':''}" data-c="open" data-n="${pic}">${img(deck[pic])}</button>
 <h2>${pic+1} 号原画 · ${hits} / ${votes.length} 猜中</h2>本轮得分 +${r.players[r.me].gain}</div>
 <div class="panel ${fresh?'arrival':''}"><b>画作归属与投票</b>`+r.gallery.map(({owner,card},j)=>{
 const names=r.players.flatMap((p,i)=>p.vote===owner?[name(i)]:[])
 return `<div class="line row">${btn('open',img(card),'','data-n="'+j+'"')}<div class="grow">${j+1} · ${name(owner)}${owner===r.lead?' ☾':''}<p>${names.length?'收到 '+names.join('、')+' 的票':'无人投票'}</p></div><b>+${r.players[owner].gain}</b></div>`
 }).join('')+'</div>'
}
function render(fresh=false){
 queueMicrotask(checkImages)
 const {phase,players,me,lead,waiting}=r,host=me===r.host,lobby=phase==='lobby',end=phase==='end'
 const opened=[...document.querySelectorAll('#table details[open]')].map(d=>d.id)
 const cycles=$('#cycles')?.value||'1'
 const active=document.activeElement?.id
 const caret=$('#hint')?.selectionStart
 deck=['hint','pick'].includes(phase)?r.hand:r.gallery.map(g=>g.card)
 let html=`<div class="line row"><span>房间 <b>${r.code}</b>　${lobby?players.length+' 人':r.round+' / '+r.total+' 轮'}</span>${btn('share','分享房间')}</div>`
 if(lobby||end){
  html+=`<div class="intro"><h1>${end?'梦境终章':'等待入席'}</h1><p>${end?'同分并列 · 总分排名':'3–12 人 · 满 3 人即可开始'}</p></div>`
  if(lobby)html+='<div class="cover">'+img(8)+img(19)+img(3)+'</div>'
  html+='<div class="panel">'+players.map((p,i)=>({...p,i})).sort((a,b)=>b.score-a.score).map(({i,score})=>`<div class="line row"><span>${end&&score===Math.max(...players.map(q=>q.score))?'✦ ':''}${name(i)} ${i===me?'· 你':''} ${i===r.host?'· 房主':''}</span>${end?'<b>'+score+' 分</b>':host&&i!==me?btn('kick','移出','','data-n="'+i+'"'):''}</div>`).join('')+'</div>'
  if(lobby)html+=swapPanel(r)+readyBar(r)+'<p>每人织梦 '+r.cycles+' 次</p>'
  html+=host?`<select id="cycles" aria-label="轮数"><option value="1">每人织梦一次</option><option value="2">每人织梦两次</option></select>`+btn(end?'again':'start',end?'再来一局':'开始游戏','gold',players.length<3?'disabled':''):'等待房主开始'
 }else{
  const labels={hint:'织梦人选画',pick:'提交手牌',vote:'寻找原画',reveal:'梦境揭晓'}
  html+=`<div class="intro"><small>${labels[phase]} · ${players[me].score} 分</small><h1>${r.hint?'「'+esc(r.hint)+'」':action()?'用一句话描述你的画':'等待织梦人的提示'}</h1><p>织梦人 · ${name(lead)}</p></div>`
  if(phase==='reveal'){
   html+=results(fresh)+(host?btn('next',r.round===r.total?'查看最终排名':'下一轮','gold'):'等待房主继续')
  }else{
   if(phase==='hint'&&action())html+=`<input id="hint" placeholder="提示语，留空则现场口述" maxlength="60" value="${esc(draft)}">`
   if(phase!=='hint'||action())html+=`<div class="line"><h2>${phase==='vote'?'匿名画廊':'我的手牌'}</h2><small>点击放大 · 上下滑切牌</small></div>`+grid()
   html+=`<div class="dock"><small>等待 ${waiting.map(name).join('、')}</small>`
   if(action()){
    const sent=phase==='vote'?r.vote:r.own
    html+=btn(phase,sent!=null&&sent===selected?'已提交 · 截止前可改选':({hint:'发布提示',vote:'确认投票',pick:'确认交牌'}[phase])+(selected!=null?' · '+(deck.indexOf(selected)+1)+' 号':''),'gold',selected==null||sent===selected?'disabled':'')
   }
   html+='</div>'
  }
  html+='<details id="board"><summary>积分与座位</summary>'+players.map((p,i)=>`<div class="line row">${name(i)}${p.skip?' · 已跳过':''} <b>${p.score} 分</b></div>`).join('')+'</details>'
 }
 html+='<details id="options"><summary>房间管理 · 离开</summary><p>返回大厅保留座位。局中释放座位或移出玩家会结束当前对局。</p>'
 if(host&&!lobby){
  html+=btn('abort','回到等待室')
  players.forEach((p,i)=>{html+=`<div class="line row"><span>${name(i)}</span>${waiting.includes(i)?btn('skip',phase==='hint'?'换织梦人':'跳过','','data-n="'+i+'"'):''}${i!==me?btn('kick','移出','','data-n="'+i+'"'):''}</div>`})
 }
 table.innerHTML=html+(lobby||end?btn('leave','释放座位并离开'):'<a href="/">回大厅 · 保留座位</a>')+'</details>'
 if($('#cycles')){const el=$('#cycles');el.value=String(r.cycles||1);el.disabled=!lobby;el.onchange=()=>send('cycles',{cycles:Number(el.value)})}
 for(const id of opened)if($('#'+id))$('#'+id).open=true
 if(active==='hint'&&$('#hint')){$('#hint').focus();$('#hint').setSelectionRange(caret,caret)}
}
function paint(){
 $('#counter').textContent=pinned==null?(pos+1)+' / '+deck.length:(pinned+1)+' 对比 '+(pos+1)
 $('#stage').classList.toggle('two',pinned!=null)
 $('#stage').innerHTML=(pinned!=null?img(deck[pinned]):'')+img(deck[pos])
 $('#pin').textContent=pinned!=null?'取消对比':'固定对比'
 const own=r.phase==='vote'&&r.own===deck[pos]
 $('#choose').disabled=own&&action()
 $('#choose').textContent=!action()?'返回':own?'自己的画不能投':'选中 '+(pos+1)+' 号 · 返回确认'
}
function slide(d){
 do{pos=(pos+d+deck.length)%deck.length}while(pos===pinned)
 paint()
}
$('#pin').onclick=()=>{if(pinned==null){pinned=pos;slide(1)}else{pinned=null;paint()}}
$('#up').onclick=()=>slide(-1)
$('#down').onclick=()=>slide(1)
$('#close').onclick=()=>zoom.close()
$('#choose').onclick=()=>{zoom.close();if(action()){selected=deck[pos];net.persist();render();net.show()}}
let start
const stage=$('#stage')
stage.addEventListener('touchstart',e=>{start=e.touches.length===1?e.touches[0]:null},{passive:true})
stage.addEventListener('touchmove',e=>{if(start&&e.touches.length===1&&e.cancelable&&Math.abs(e.touches[0].clientY-start.clientY)>10)e.preventDefault()},{passive:false})
stage.addEventListener('touchcancel',()=>start=null)
stage.addEventListener('touchend',e=>{
 if(!start)return
 const t=e.changedTouches[0],dy=t.clientY-start.clientY,dx=t.clientX-start.clientX
 start=null
 if(Math.abs(dy)>42&&Math.abs(dy)>1.35*Math.abs(dx)){if(e.cancelable)e.preventDefault();slide(dy<0?1:-1)}
},{passive:false})
zoom.onkeydown=e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();slide(e.key==='ArrowUp'?-1:1)}}
table.oninput=e=>{if(e.target.id==='hint'){draft=e.target.value;net.persist()}}
async function share(){
 let base=location.origin
 if(['localhost','127.0.0.1'].includes(location.hostname)){
  try{const {addresses}=await (await fetch('/api/catalog')).json()
   base=(addresses.find(a=>/wi-?fi|无线/i.test(a.name))||addresses[0])?.url||base
  }catch{}
 }
 const url=base+'/dream/?room='+r.code
 try{if(navigator.share)await navigator.share({title:'梦境回廊',url})
 else{await navigator.clipboard.writeText(url);note('已复制邀请链接')}}
 catch(e){if(e.name!=='AbortError')prompt('复制邀请链接',url)}
}
table.onclick=e=>{
 const t=e.target.closest('button[data-c]')
 if(!t)return
 const cmd=t.dataset.c,n=Number(t.dataset.n)
 checkImages()
 if(['hint','pick','vote'].includes(cmd)&&[...failed].some(i=>table.contains(i))){note('请先修复本轮卡面');return}
 if(cmd==='open'){pos=n;pinned=null;paint();zoom.showModal();return}
 if(cmd==='share')return share()
 if(cmd==='join'&&saved?.code===$('#code').value.trim())return location.assign('?room='+saved.code)
 if(['create','join'].includes(cmd))return ready&&send(cmd,{name:$('#nickname').value,code:$('#code').value.trim()})
 if(['leave','kick','abort','skip'].includes(cmd)){
  const label={leave:'释放你的座位',kick:'移出 '+r.players[n]?.name,abort:'结束本局返回等待室',skip:'本轮跳过 '+r.players[n]?.name}
  if(!confirm(label[cmd]+(['kick','leave'].includes(cmd)&&!['lobby','end'].includes(r.phase)?'，并终止本局':'')+'？'))return
 }
 send(cmd,{target:n,card:selected,hint:draft,cycles:Number($('#cycles')?.value)})
}

const net=transport({
 onRecover:retryNow,
 read:()=>({seat,state:r,selection:{selected,draft}}),
 retryable:['pick','vote','hint'],notify:note,
 restore(state,local){
  receive(state);selected=local.selected;draft=local.draft;render()
 },
 apply(data){
  if(data.token){
   seat={code:data.code,token:data.token}
   localStorage.setItem(key,JSON.stringify(seat))
   history.replaceState(null,'','?room='+seat.code)
   delete data.token
  }
  receive(data)
 },
 expired(){
  if(JSON.parse(localStorage.getItem(key)||'null')?.token===seat?.token)localStorage.removeItem(key)
  seat=r=null;zoom.close();history.replaceState(null,'','./');home()
 },
 display({status,latency,last,pending,writing,storageOK,card,cancelable,incompatible}){
  $('#cancelPending').hidden=!cancelable||incompatible
  if(incompatible){
   table.inert=true;zoom.close()
   $('#outbox').textContent='游戏版本不兼容，请联网并关闭全部梦境回廊页面后重开。'
   return
  }
  $('#signal').textContent=(seat?status+' · ':'')+'离线准备'+(pending?' · 待确认':'')
  $('#health').textContent=(last?'上次同步 '+new Date(last).toLocaleTimeString()+' · '+latency+' ms':'尚未同步')+(storageOK?'':' · 本机存储不可用')
  const confirmButton=$('.dock .gold')
  if(confirmButton&&(pending||writing)){
   confirmButton.disabled=true
   confirmButton.textContent=writing?'正在提交…':'等待服务器确认'
   confirmButton.dataset.pending='1'
  }else if(confirmButton?.dataset.pending)render()
  $('#outbox').textContent=writing?'提交中…':pending?((deck.includes(card)?(deck.indexOf(card)+1)+' 号 · ':'')+(cancelable?'已暂存，联网后提交':'已发出，正在核对回执')):seat&&['离线','重连中'].includes(status)?'显示上次同步的内容 · 可继续选牌':''
 }
})
$('#cancelPending').onclick=net.cancel
const send=net.send
if(!seat)home()
if(location.hash==='#offline')$('#offline').open=true
$('#retry').onclick=()=>net.sync()
resources($('#pack'),$('#tasks'),progress,priority).then(fn=>{repairPack=fn})
net.start()
