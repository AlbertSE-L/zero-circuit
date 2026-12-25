import {transport} from './connection.js'
const $=id=>document.getElementById(id),app=$('app'),manage=$('manage')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const btn=(id,label,cls='',off=false)=>'<button data-do="'+id+'" class="'+cls+'" '+(off?'disabled':'')+'>'+label+'</button>'
const phases={lobby:'候船厅',night:'守夜',review:'校准信号',day:'天亮 · 讨论',nominate:'开放提名',vote:'依次表决',done:'航行结束'}
const seat=i=>(i+1)+'号',names=a=>a.map(seat).join('、')
const params=new URLSearchParams(location.search),room=params.get('room')||''
let timer
function toast(s){$('toast').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('toast').textContent='',2600)}
const art=`<svg viewBox="0 0 320 176" aria-hidden="true">
<defs><linearGradient id="ray"><stop stop-color="#ffdf9a" stop-opacity="0"/><stop offset="1" stop-color="#ffdf9a" stop-opacity=".6"/></linearGradient></defs>
<circle cx="160" cy="88" r="80" fill="#17374e" stroke="#74b8c5" stroke-dasharray="1 6"/>
<circle cx="192" cy="60" r="36" fill="#ffc989"/><path d="M49 145L104 110 119 122 173 87 231 128 246 115 281 145" fill="#305269"/>
<path d="M130 140L143 62H162L174 140Z" fill="#ebdfc2"/><path d="M139 85L166 77 169 97 135 108Z" fill="#bd6553"/>
<path d="M135 62H170V68H135ZM134 45L152 31 171 45Z" fill="#e68c66"/><path d="M141 47H164V60H141Z" fill="#ffe8ac"/>
<path class="beacon" d="M141 50L6 20V89L141 58Z" fill="url(#ray)"/>
<path d="M14 137Q45 122 77 137T141 137T205 137T269 137L312 134V176H14" fill="#0d2337"/>
<path d="M30 141H90M95 148H213M191 141H291M138 157H178M150 164H168M102 42H106M104 40V44M234 87H240M237 84V90" stroke="#7addcd" stroke-linecap="round" stroke-width="2"/></svg>`
const lines=a=>(a||[]).slice().reverse().map(x=>'<div class="log">'+esc(x)+'</div>').join('')
async function share(code,ticket){
 let base=location.origin
 if(['localhost','127.0.0.1'].includes(location.hostname)){
  try{const a=(await (await fetch('/api/catalog')).json()).addresses[0];if(a){const u=new URL(a.url);u.port=location.port;base=u.origin}}catch{}
 }
 const url=base+'/harbor/?room='+code+(ticket?'&desk#invite='+ticket:'')
 try{if(navigator.share)return await navigator.share({title:'暮港信标',url});await navigator.clipboard.writeText(url);toast(ticket?'一次性说书人链接已复制':'玩家链接已复制')}
 catch(e){if(e.name!=='AbortError')prompt('复制邀请链接',url)}
}
function players(){
 let auth=JSON.parse(localStorage.getItem('harbor-seat')||'null'),r,picks=[],shown=false
 if(room&&room!==auth?.code)auth=null
 const net=transport({read:()=>({seat:auth,state:r,selection:picks}),retryable:['act','request','cast'],notify:toast,
  snapshot:s=>({...s,identity:null,mail:[],recap:null,v:-1}),
  restore(s,a){r=s;picks=a||[];render()},
  expired(){auth=r=null;shown=false;picks=[];localStorage.removeItem('harbor-seat');history.replaceState(null,'',location.pathname);render()},
  apply(data){
   if(data.token){
    auth={code:data.code,token:data.token};delete data.token
    localStorage.setItem('harbor-seat',JSON.stringify(auth));history.replaceState(null,'','?room='+auth.code)
   }
   if(data.step!==r?.step){picks=[];shown=false}
   r=data;render()
  },
  display({status,writing,pending,cancelable,incompatible}){
   $('sync').textContent=incompatible?'请更新':writing?'发送中':cancelable?'取消暂存':pending?'待核对':status
   $('sync').onclick=cancelable?net.cancel:()=>net.sync()
  }})
 function render(){
  const opened=[...document.querySelectorAll('details[open]')].map(x=>x.id)
  manage.innerHTML=''
  if(!r){
   app.innerHTML=auth?'<section>恢复座位中…</section>':'<section class="entry">'+art+'<div><div class="tag">BETA　/　05–15</div><h1>暮港信标</h1><p>三盏港灯，一群守夜人。谁在传递假信号？</p></div><input id="name" placeholder="你的昵称" maxlength="16">'+btn('create','创建房间','primary')+'<div class="row"><input placeholder="六位房间号" id="code" inputmode="numeric" maxlength="6" value="'+esc(room)+'">'+btn('join','加入房间')+'</div></section>'
   return
  }
  const {players:ps,phase,me,identity:id,waiting}=r,task=phase==='night'&&!shown?null:r.task,host=me===0,lobby=phase==='lobby',done=phase==='done'
  const invite='<div class="row"><span class="tag">房间 '+r.code+'</span>'+btn('share','邀请好友')+'</div>'
  const min=r.fixed?8:5,max=r.fixed?8:15
  let out=lobby?invite+(host?'<div class="bar">'+btn('auto','潮汐 · 5–15人',!r.fixed?'primary':'')+btn('fixed','经典 · 8人',r.fixed?'primary':'',ps.length>8)+'</div>':'')+'<h2>候船厅　'+ps.length+' / '+max+'</h2><small>按入座顺序围坐 · '+min+' 人起可开局，随机发放身份</small>':
   '<div class="row"><span class="tag">第 '+r.night+' 轮　'+phases[phase]+'</span><b>港灯 '+('◆'.repeat(r.signals)+'◇'.repeat(3-r.signals))+'</b></div>'
  if(!lobby&&!done){
   out+='<div class="row"><small>'+seat(me)+' · '+esc(ps[me].name)+(ps[me].dead?' · 已出局':'')+'</small>'+btn('secret',shown?'收起情报':phase==='night'?'查看身份与行动':'查看身份与情报')+'</div>'
   if(shown&&id)out+='<section><h2>'+id.name+' · '+id.side+'方</h2>'+id.tip+(id.ally?'<p>同伴 '+id.ally+'</p>':'')+lines(r.mail)+'</section>'
  }
  if(done)out+='<h2>'+esc(r.winner)+'</h2>'
  if(phase==='night'&&!shown)out+='<p class="muted">'+(r.task?'请私下展开身份，完成守夜。':'本夜无需操作，请等待天亮。')+'</p>'
  if(task)out+='<p>'+task.label+(phase==='vote'?' · 至少 '+r.threshold+' 票':'')+'</p>'
  out+='<div class="grid">'+Array.from({length:lobby?Math.min(max,Math.max(min,ps.length+1)):ps.length},(_,i)=>{
   const p=ps[i],can=phase==='nominate'?!ps[me].dead&&!r.ballots.some(x=>x.by===me||x.target===i):task?.count&&!p?.dead&&i!==me
   const inner='<span class="num">0'+(i+1)+'</span><span>'+esc(p?.name||'空位')+'<small>'+(p?.role||((i===me?'我 · ':'')+(p?.dead?(p.spent?'遗票已用':'遗票 ×1'):i===0?'房主':p?'在座':'等待登船')))+'</small></span>'
   const cls='seat '+(p?.dead?'dead ':'')+(i===me?'mine ':'')+(task&&picks.includes(i)?'chosen':'')
   return can?btn('seat'+i,inner,cls):'<div class="'+cls+'">'+inner+'</div>'
  }).join('')+'</div>'
  if(lobby)out+=host?btn('start','点亮信标 · 开局','full primary',ps.length<min||ps.length>max):'<p>等待房主开局</p>'
  if(task)out+='<div class="foot"><small>'+(picks.length?'已选 '+names(picks):task.count?'点选座位后确认':'无须选择目标')+'</small><div class="bar">'+(task.skip?btn('skip','弃权'):'')+btn('act',phase==='vote'?'确认投票':'确认守夜','primary',picks.length!==task.count)+'</div></div>'
  if(['nominate','vote'].includes(phase)){
   const b=r.ballot,turn=b?.order[0]
   out+='<div class="foot">门槛 '+r.threshold+' 票 · '+(r.ballots.map(x=>seat(x.target)+' '+x.yes.length+'票').join(' / ')||'暂无已完成提名')
   if(b){
    out+='<p>'+seat(b.by)+'提名'+seat(b.target)+' · 当前 '+b.yes.length+' 票</p><em>轮到 '+seat(turn)+' · '+esc(ps[turn].name)+'</em>'
    if(turn===me)out+='<div class="bar">'+btn('no','不投')+btn('yes',ps[me].dead?'使用遗票':'赞成','primary')+'</div>'
   }else{
    out+='<p>存活者可点座位提名，每人每天一次。</p>'
    if(host)out+=btn('endDay','结束提名并结算','full primary')
   }
   out+='</div>'
  }
  if(phase==='day')out+='<section>'+esc(r.log.at(-1))+'<p>请自由讨论，房主在讨论结束后开启投票。</p>'+(host?btn('vote','开放提名','primary full'):'')+'</section>'
  if(phase==='review')out+='<section>信标校准中，请等待天亮。</section>'
  if(waiting.length)out+='<p class="muted">待确认 · '+names(waiting)+'</p>'
  if(done)out+='<section><h2>信号复盘</h2>'+(r.recap||[]).map(a=>'<p><b>第'+a.night+'夜</b>　'+esc(a.reason)+'</p>'+a.results.map(x=>seat(x.i)+' '+esc(x.label)+' · '+esc(x.given)+(x.reason?'（'+x.reason+'，基准 '+esc(x.truth)+'）':'')).join('<br>')).join('')+'</section>'
  if(!lobby)out+='<details id="log" '+(done?'open':'')+'><summary>行动记录 · '+r.log.length+'</summary>'+lines(r.log)+'</details>'
  app.innerHTML=out
  manage.innerHTML=(host?'<section><b>说书人 · 不占座</b><p class="muted">只交给一位可信主持。领取后可查看全局，重开仍有效。</p><div class="bar">'+btn('invite',r.invited?'换发主持链接':'邀请说书人')+(r.invited?btn('revoke','撤销','danger'):'')+'</div></section>':'')+'<div class="row"><em>'+(r.online?'● 说书人在线':'◇ 自动托管')+'</em>'+(!r.online&&!done?btn('request',r.requested?'已申请恢复':'请求恢复主持','',r.requested):'')+'</div>'+
   '<details id="admin"><summary>房间 '+r.code+' · 座位管理</summary>'+(lobby?'':invite)+(host&&!lobby?'<div class="bar">'+btn('stop','终止回房','danger')+btn('again','重新发牌')+'</div>':'')+
   (host?ps.slice(1).map((p,i)=>'<div class="row log"><span>'+seat(i+1)+' '+esc(p.name)+'</span>'+btn('kick'+(i+1),'移出')+'</div>').join(''):'')+'</details><div class="row"><a href="/">回大厅 · 保留座位</a>'+btn('leave','退出房间','danger')+'</div>'
  for(const id of opened)if($(id))$(id).open=true
 }
 document.addEventListener('click',e=>{
  const cmd=e.target.closest('[data-do]')?.dataset.do
  if(!cmd)return
  if(['create','join'].includes(cmd))return net.send(cmd,{name:$('name').value.trim(),code:$('code').value.trim()})
  if(cmd==='secret'){shown=!shown;render();return}
  if(cmd==='fixed'||cmd==='auto')return net.send('mode',{fixed:cmd==='fixed'})
  if(['invite','revoke'].includes(cmd)){
   if((r.invited||r.online)&&!confirm('现有说书人会断开，原链接立即失效。继续？'))return
   return fetch('room',{method:'POST',body:JSON.stringify({...auth,protocol:1,step:r.step,cmd})}).then(x=>x.json()).then(data=>{
    if(data.error)return toast(data.error)
    net.sync()
    if(data.ticket)return share(r.code,data.ticket)
    toast('主持授权已撤销')
   }).catch(()=>toast('请检查网络后重新换发'))
  }
  if(cmd==='share')return share(r.code)
  if(cmd.startsWith('seat')){
   const i=Number(cmd.slice(4))
   if(r.phase==='nominate'){if(confirm('提名'+seat(i)+'？'))net.send('nominate',{j:i});return}
   if(picks.includes(i))picks=picks.filter(x=>x!==i)
   else picks=[...picks,i].slice(-r.task.count)
   render();net.persist();return
  }
  if(cmd==='endDay'&&!confirm('确定结束今天的全部提名？'))return
  if(cmd==='yes'||cmd==='no'){
   if(cmd==='yes'&&r.players[r.me].dead&&!confirm('确认使用唯一的遗票？'))return
   return net.send('cast',{yes:cmd==='yes'})
  }
  if(cmd==='act'||cmd==='skip')return net.send('act',{targets:cmd==='skip'?[]:picks})
  if(/^(kick|leave|again|stop)/.test(cmd)&&!confirm(({leave:'释放你的座位',again:'重新发牌',stop:'终止回房'})[cmd]||'移出该成员'))return
  if((cmd.startsWith('kick')||cmd==='leave')&&!['lobby','done'].includes(r.phase)&&!confirm('此操作将结束全桌游戏，确认？'))return
  if(cmd.startsWith('kick'))return net.send('kick',{j:Number(cmd.slice(4))})
  net.send(cmd)
 })
 function hide(){if(shown){shown=false;render()}}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)hide()})
 addEventListener('pagehide',hide)
 render();net.start()
}

function desk(){
 document.body.className='desk';$('guide').hidden=true
 $('sync').textContent='未连接'
 const session=Array.from(crypto.getRandomValues(new Uint32Array(6))).join('-')
 const ticket=new URLSearchParams(location.hash.slice(1)).get('invite')
 if(ticket)history.replaceState(null,'',location.pathname+location.search)
 let active=false,auth={},busy=false,deadline=0,signature='',job
 app.innerHTML='<section><div class="tag">灯塔值班室　/　私密席位</div><h2>说书人控制台</h2><input id="code" placeholder="房间号" maxlength="6" value="'+esc(room)+'"><input id="key" type="password" placeholder="本机控制密钥" autocomplete="off"><div class="bar">'+btn('attach','连接并恢复','primary')+btn('drop','交还托管')+'</div></section><div id="view"></div>'
 if(ticket||sessionStorage.getItem('desk:'+room)){
  $('code').readOnly=true;$('key').hidden=true
  app.querySelector('[data-do=attach]').textContent=ticket?'领取邀请并主持':'恢复主持'
 }
 async function call(cmd,data={}){
  if(busy)return
  busy=true
  try{
   if(cmd==='attach'&&ticket&&!auth.grant){
    const result=await (await fetch('desk',{method:'POST',body:JSON.stringify({protocol:1,cmd:'claim',code:room,ticket})})).json()
    if(!result.grant)return toast(result.error||'邀请不可用')
    sessionStorage.setItem('desk:'+room,result.grant);auth.grant=result.grant
   }
   const res=await fetch('desk',{method:'POST',body:JSON.stringify({...auth,...data,session,protocol:1,cmd}),signal:AbortSignal.timeout(6000)})
   const r=await res.json()
   if(r.error){
    if(r.error.includes('另一控制台')&&confirm(r.error)){busy=false;return call('attach',{replace:true})}
    if(cmd==='read'){active=false;signature='';$('view').innerHTML='';$('sync').textContent='需重连'}
    return toast(r.error)
   }
   if(r.closed){active=false;$('view').innerHTML='';signature='';$('sync').textContent='托管中';return}
   active=true;$('sync').textContent='已连接'
   if(cmd==='attach')$('key').value=''
   deadline=r.deadline?Date.now()+r.deadline-r.now:0
   const sig=JSON.stringify({...r,now:0})
   if(signature===sig)return
   signature=sig;job=r.job
   $('view').innerHTML='<h2>'+r.code+' · '+phases[r.phase]+'　'+(r.night?'第'+r.night+'轮':'')+'</h2>'+
    '<p>存活 '+r.players.filter(p=>!p.dead).length+' 人　'+(r.decoy!=null?'假信标 '+seat(r.decoy):'')+'</p>'+
    (job?'<section class="current"><div class="row"><b>本夜裁决</b><em id="timer"></em></div>'+
    job.choices.map((q,i)=>'<p>'+seat(q.i)+' · '+q.reason+' · '+esc(q.label)+'　基准 '+esc(q.truth)+'</p><select id="q'+i+'">'+q.options.map(x=>'<option '+(x===q.auto?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select><small>托管建议 '+esc(q.auto)+' · '+q.basis+'</small>').join('')+
    lines(job.fixed.map(x=>seat(x.i)+' '+x.label+' · '+x.given+'（锁定）'))+'<input id="why" placeholder="裁决理由（终局公开）" maxlength="160">'+btn('judge','提交本夜裁决','full primary')+'</section>':'')+
    '<div class="grid">'+r.players.map((p,i)=>'<div class="card"><b>'+seat(i)+' '+esc(p.name)+'</b><p>'+esc(p.role||'等待开局')+' · '+(p.dead?'出局':'在场')+'</p><small>'+(p.action?'选择 '+(names(p.action)||'确认'):'')+'</small></div>').join('')+'</div><h2>航行日志</h2>'+lines(r.log)+
    '<h2>值班交接</h2>'+(r.audit||[]).slice().reverse().map(a=>'<section><b>第'+a.night+'夜 · '+esc(a.reason)+'</b><p>干扰 / 保护 / 夜袭　'+[a.poison,a.guard,a.attack].map(x=>x===null?'无':seat(x)).join(' / ')+'</p>'+
    lines(a.results.map(x=>seat(x.i)+' '+x.label+' · '+x.given+' '+(x.reason?x.reason+'，基准 '+x.truth:'')))+'</section>').join('')
  }catch{$('sync').textContent='网络异常';toast('连接失败，核对主持状态')}
  finally{busy=false}
 }
 app.onclick=e=>{
  const cmd=e.target.dataset.do
  if(cmd==='attach'){
   auth={code:$('code').value.trim(),grant:auth.grant||(!ticket?sessionStorage.getItem('desk:'+room):null),key:$('key').value.trim()||auth.key}
   signature='';call(cmd)
  }
  if(cmd==='drop'&&active)call(cmd)
  if(cmd==='judge'&&job)call(cmd,{id:job.id,values:job.choices.map((_,i)=>$('q'+i).value),reason:$('why').value})
 }
 setInterval(()=>{if(active)call('read')},2500)
 setInterval(()=>{if($('timer'))$('timer').textContent=Math.max(0,Math.ceil((deadline-Date.now())/1000))+' 秒'},250)
 $('sync').onclick=()=>active&&call('read')
}
if(params.has('desk'))desk();else players()
