function readyBar(r){
 const ok=r.readySeats[r.me],make=btn
 return '<section class="panel"><b>准备 '+(r.players.length-r.waitingNames.length)+' / '+r.players.length+'</b> '+make(ok?'unprepare':'prepare',ok?'取消准备':'我已准备')+(r.waitingNames.length?'<p>等待 '+r.waitingNames.map(esc).join('、')+'</p>':' · 全员已准备')+'</section>'
}
function swapPanel(r){
 const me=r.me,x=r.swap,button=btn
 if(r.players.length<2)return ''
 const body=x?((x.from+1)+' 号申请与 '+(x.to+1)+' 号换座 '+(me===x.to?button('accept','同意换座'):'')+([x.from,x.to].includes(me)||r.host===me?button('cancel','取消申请'):'')):
 r.players.map((p,i)=>i===me?'<span> 我在 '+(i+1)+' 号 </span>':button('swap',(i+1)+' · '+esc(p.name),i)).join(' ')
 return '<div class="panel"><b>换座</b> '+body+'</div>'
}
import {transport} from './connection.js'
const $=id=>document.getElementById(id),esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const btn=(cmd,text,arg='',cls='',off=false)=>`<button data-cmd="${cmd}" data-val="${arg}" class="${cls}" ${off?'disabled':''}>${text}</button>`
const teams=['红队','蓝队'],roles={spy:'◉ 情报官',captain:'♛ 执行队长',agent:'普通队员'}
const code=new URLSearchParams(location.search).get('room')||''
let seat=JSON.parse(localStorage.getItem('cipher-seat')||'null'),r,pick=-1,key=false,timer,down,holding
if(!code||seat&&seat.code!==code)seat=null
function notify(s){$('toast').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('toast').textContent='',2600)}
function apply(data){
 if(data.token){
  seat={token:data.token,code:data.code};delete data.token
  localStorage.setItem('cipher-seat',JSON.stringify(seat));history.replaceState(null,'','?room='+seat.code)
 }
 if(r?.step!==data.step){key=false;pick=-1}
 r=data;render()
}
const net=transport({read:()=>({seat,state:r,selection:pick}),apply,notify,retryable:['mark'],
 snapshot:s=>s.colors?{...s,v:-1,colors:s.colors.map((c,k)=>s.open[k]?c:null)}:s,
 restore(s,k){r=s;pick=k??-1;render()},
 expired(){seat=r=null;localStorage.removeItem('cipher-seat');history.replaceState(null,'',location.pathname);render()},
 display({status,writing,pending,cancelable,incompatible}){
  $('status').textContent=incompatible?'请刷新':writing?'发送中':cancelable?'取消暂存':pending?'待核对':status
  $('status').onclick=cancelable?net.cancel:()=>net.sync()
 }})
function roster(lobby){
 const host=r.me===r.host
 return teams.map((t,n)=>`<section><b class="tag c${n}">${t} · ${r.players.filter(p=>p.team===n).length}</b>`+
 r.players.map((p,j)=>p.team!==n?'':`<div class="row member"><span>${esc(p.name)}${j===r.me?' · 我':''}${j===r.host?' · 房主':''}<br><small class="badge">${roles[p.role]}</small></span>
 ${lobby&&host?btn('spy','情报',j)+btn('captain','队长',j):''}
 ${lobby&&(host||j===r.me)?btn('team','换队',j):''}
 ${!lobby&&p.role==='agent'&&(host||r.players[r.me].role==='captain'&&r.players[r.me].team===n)?btn('handoff','交棒',j):''}
 ${host&&j!==r.me?btn('kick','移出',j):''}</div>`).join('')+'</section>').join('')
}
function render(){
 const el=$('screen'),admin=$('manage')
 if(!r){
  admin.innerHTML=''
  el.innerHTML=seat?'<section>正在恢复座位…</section>':`<section class="entry"><svg viewBox="0 0 100 64"><path fill="#ffe879" d="M0 32Q50 -30 100 32Q50 94 0 32"/><circle cx="50" cy="32" r="24" fill="#281e73"/><path fill="#8befff" d="M50 10Q54 28 72 32Q54 36 50 54Q46 36 28 32Q46 28 50 10"/></svg>
 <div><small>秘密频道　 /　 04 — 16 人</small><h1>密语档案</h1>给一句暗号，找到同频的队友。</div>
 <input id="name" placeholder="你的昵称" maxlength="16">
 ${btn('create','创建房间','','main')}<div class="row"><input id="room" placeholder="六位房间号" inputmode="numeric" maxlength="6" value="${esc(code)}">${btn('join','加入房间')}</div></section>`
  return
 }
 const lobby=r.phase==='lobby',done=r.phase==='done',host=r.me===r.host,me=r.players[r.me]
 const room=`<div class="row"><b>房间 ${r.code}</b>${btn('share','分享房间')}</div>`
 admin.innerHTML=(lobby?'':'<details><summary>房间 '+r.code+' · 成员与管理</summary>'+room+roster(false)+(host?btn('stop','终止回房')+' '+btn('again','回准备室'):'')+'</details>')+
 '<div class="row"><a href="/">回大厅 · 保留座位</a>'+(lobby||done?btn('leave','退出房间'):'')+'</div>'
 if(lobby){
  el.innerHTML=room+swapPanel(r)+readyBar(r)+'<p>每队 2–8 人 · '+(r.free?'全员执行（情报官除外）':'仅队长执行')+'</p>'+
   (host?'<div class="bar">'+btn('shuffle','随机分队')+btn('mode','切换执行模式')+'</div>':'')+roster(true)+(host?'<div class="bar">'+btn('start','开始行动','','main')+'</div>':'等待房主开始')
  return
 }
 const spy=me.role==='spy',active=me.team===r.turn,guess=r.phase==='guess',play=active&&guess&&!spy
 const exec=play&&(r.free||me.role==='captain'),h=r.history.at(-1),prev=r.history.at(guess?-2:-1)
 const supporters=k=>r.players.filter(p=>p.marks.includes(k))
 const who=r.players.find(p=>p.team===r.turn&&p.role===(guess?'captain':'spy'))
 const clue=done?teams[r.winner]+'获胜':guess?h.word+' × '+h.n:'等待暗号'
 const tiles=r.words.map((w,k)=>{
  const c=r.open[k]||key||done?r.colors[k]:null,a=supporters(k).length
  const label=w.length===4?w.slice(0,2)+'<br>'+w.slice(2):w
  return btn('pick',(c!=null?'<em>'+['●','◆','○','✕'][c]+'</em>':'')+label+(a?'<i>'+(me.marks.includes(k)?'✓':'')+a+'</i>':''),k,
   'tile '+(w.length===4?'four':w.length===3?'long':'')+' c'+c+(r.open[k]?' open':'')+(pick===k?' chosen':''),!play||r.open[k])
 }).join('')
 let controls=''
 if(done)controls=host?'<div class="bar">'+btn('stop','回房调整')+btn('again','再来一局','','main')+'</div>':'等待房主重开'
 else if(spy){
  controls='<div class="row">'+btn('key',key?'隐藏密钥':'查看密钥')+'<small>● 红　◆ 蓝　○ 中立　✕ 危险</small></div>'
  if(active&&!guess)controls+=`<div class="row"><input id="word" placeholder="中文暗号" maxlength="4"><select id="num">${Array.from({length:r.remaining[me.team]},(_,i)=>'<option>'+(i+1)+'</option>').join('')}</select>${btn('clue','发暗号','','main')}</div>`
 }else if(play){
  const w=r.words[pick]||'',names=supporters(pick).map(x=>x.name)
  controls=`<div class="row"><strong>${w?'ABCDE'[pick%5]+(1+Math.floor(pick/5))+' · '+w:'点词预选'}</strong><small class="support">${names.length?esc(names.join('、')):'已推荐 '+me.marks.length+' / 3'}</small></div>
  <div class="bar">${btn('clear','取消','','',!w)}${btn('mark',me.marks.includes(pick)?'撤回':'推荐','',exec?'':'main',!w)}${exec?btn('flip',($('hold').checked?'长按翻开':'确认翻开')+w,'','main',!w):''}</div>`
 }else controls='等待'+(guess&&r.free?'队员':esc(who.name))+(guess?'翻牌':'发出暗号')
 el.innerHTML=`<div class="row score"><span class="tag c${me.team}">${teams[me.team]} · ${roles[me.role]}</span><b>● 红 ${r.remaining[0]}　◆ 蓝 ${r.remaining[1]}</b></div>
 <div class="hero row"><b>${clue}</b>${exec&&h.hits.length?btn('pass','收队'):''}<span>${done?'全盘揭晓':teams[r.turn]+(guess?' · 可翻 '+r.guesses:' · 出题')}</span></div>
 <div class="board">${tiles}</div><div class="dock">${controls}</div>
 <div class="past"><small>${prev?'上轮　'+teams[prev.team]+' · '+prev.word+' × '+prev.n:'第 1 轮'}　 /　房间 ${r.code}</small></div>
 <details><summary>行动记录 · ${r.history.length}</summary>${r.history.slice().reverse().map(x=>'<p>'+teams[x.team]+' · '+x.word+' × '+x.n+'<br>'+x.hits.map(y=>esc(y.by)+' 翻开 '+r.words[y.k]).join('、')+'</p>').join('')}</details>`
}

async function share(){
 let base=location.origin
 if(['localhost','127.0.0.1'].includes(location.hostname)){
  try{const addr=(await (await fetch('/api/catalog')).json()).addresses[0];if(addr){const lan=new URL(addr.url);lan.port=location.port;base=lan.origin}}catch{}
 }
 const url=base+'/cipher/?room='+r.code
 try{
  if(navigator.share)return await navigator.share({title:'密语档案',url})
  await navigator.clipboard.writeText(url);notify('房间链接已复制')
 }catch(e){if(e.name!=='AbortError')prompt('复制房间链接',url)}
}
function conceal(){
 if(key){key=false;renderDraft()}
}
function renderDraft(){
 const word=$('word')?.value,num=$('num')?.value
 render()
 if($('word')&&word!==undefined){$('word').value=word;$('num').value=num}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)conceal()})
addEventListener('pagehide',conceal)
$('large').onchange=()=>document.body.classList.toggle('big',$('large').checked)
$('hold').onchange=renderDraft
document.addEventListener('pointerdown',e=>{
 down={x:e.clientX,y:e.clientY,at:Date.now(),target:e.target.closest('button'),step:r?.step}
})
document.addEventListener('pointermove',e=>{
 if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>10)down.drag=true
})
document.addEventListener('pointercancel',()=>{down=null})
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-cmd]')
 if(!b||b.disabled)return
 if(e.detail&&(!down||down.drag||down.target!==b||down.step!==r?.step))return
 const cmd=b.dataset.cmd,j=Number(b.dataset.val)
 if(cmd==='join'&&JSON.parse(localStorage.getItem('cipher-seat')||'null')?.code===$('room').value.trim())return location.assign('?room='+$('room').value.trim())
 if(cmd==='create'||cmd==='join')return net.send(cmd,{name:$('name').value.trim(),code:$('room').value.trim()})
 if(cmd==='share')return share()
 if(cmd==='key'){key=!key;return renderDraft()}
 if(cmd==='pick'||cmd==='clear'){pick=cmd==='clear'||pick===j?-1:j;render();net.persist();return}
 if(cmd==='clue')return net.send(cmd,{word:$('word').value.trim(),n:Number($('num').value)})
 if(cmd==='mark')return net.send(cmd,{k:pick,rev:r.rev})
 if(cmd==='flip'){
  if($('hold').checked&&(!e.detail||!down||Date.now()-down.at<600))return notify('按住 0.6 秒后松开')
  return net.send(cmd,{k:pick})
 }
 if(cmd==='spy'||cmd==='captain')return net.send('role',{role:cmd,j})
 const warn={pass:'结束本轮并交给对方？',again:'作废并回准备室？',stop:'结束本局并回房？',kick:'移出该玩家？',leave:'释放座位并退出？',handoff:'转交执行权？'}
 if(warn[cmd]&&!confirm(warn[cmd]+(['kick','leave'].includes(cmd)&&!['done','lobby'].includes(r.phase)?' 这将终止本局。':'')))return
 net.send(cmd,{j})
})
render();net.start()
navigator.serviceWorker?.register('sw.js',{updateViaCache:'none'}).catch(()=>notify('离线刷新暂不可用'))

