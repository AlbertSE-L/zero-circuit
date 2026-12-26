function readyBar(r){
 const ok=r.readySeats[r.players.findIndex(p=>p.id===r.me)],make=button
 return '<section class="panel"><b>准备 '+(r.players.length-r.waitingNames.length)+' / '+r.players.length+'</b> '+make(ok?'unprepare':'prepare',ok?'取消准备':'我已准备')+(r.waitingNames.length?'<p>等待 '+r.waitingNames.map(esc).join('、')+'</p>':' · 全员已准备')+'</section>'
}
function swapPanel(r){
 const me=r.players.findIndex(p=>p.id===r.me),x=r.swap
 if(r.players.length<2)return ''
 const body=x?((x.from+1)+' 号申请与 '+(x.to+1)+' 号换座 '+(me===x.to?button('accept','同意换座'):'')+([x.from,x.to].includes(me)||r.hostId===r.me?button('cancel','取消申请'):'')):
 r.players.map((p,i)=>i===me?'<span> 我在 '+(i+1)+' 号 </span>':button('swap',(i+1)+' · '+String(p.name),i)).join(' ')
 return '<div class="panel"><b>换座</b> '+body+'</div>'
}
const app=document.querySelector('#app'),notice=document.querySelector('#notice');
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const button=(cmd,label,value='',disabled=false)=>`<button type="button" data-cmd="${cmd}" data-value="${esc(value)}" ${disabled?'disabled':''}>${esc(label)}</button>`;
function saved(storage,key){try{return JSON.parse(storage.getItem(key)||'null')}catch{return null}}
let catalog,state,seat=saved(sessionStorage,'avalon-seat'),busy=false,readPromise=null,pendingRequest=null,showRole=false,selected=[],selectionKey='',draft=null;
const invitation=new URLSearchParams(location.search).get('room');
seat=saved(localStorage,'avalon-last-seat');if(!invitation||seat?.code!==invitation)seat=null;
const phases={lobby:'准备室',reveal:'确认身份',proposal:'队长组队',teamVote:'全员投票',mission:'秘密任务',assassination:'刺杀梅林',finished:'最终揭晓'};
const name=id=>state.players.find(p=>p.id===id)?.name||'未知玩家';
const seatName=id=>{const i=state.players.findIndex(p=>p.id===id);return `${i+1}号 ${name(id)}`};
function setup(capacity=5,preset='classic',pool=[]){
  const rule=catalog.playerRules[capacity];
  return `<div class="setup">
    <div><label for="capacity">人数</label><select id="capacity">${Object.keys(catalog.playerRules).map(n=>`<option value="${n}" ${Number(n)===capacity?'selected':''}>${n} 人</option>`).join('')}</select></div>
    <div><label for="preset">版型</label><select id="preset">${catalog.presets.filter(p=>p.min<=capacity).map(p=>`<option value="${p.id}" ${p.id===preset?'selected':''}>${esc(p.name)}</option>`).join('')}</select></div>
    <p class="wide">${capacity-rule.evil} 位正义 / ${rule.evil} 位邪恶 · 任务人数 ${rule.missions.join(' / ')}<br>${esc(catalog.presets.find(p=>p.id===preset)?.description)}</p>
    ${preset==='custom'?`<div class="role-grid wide">${Object.entries(catalog.roles).map(([key,role])=>`<label>${esc(role.name)} · ${role.side==='GOOD'?'正义':'邪恶'}<input type="number" min="0" max="${['MINION','LOYAL_SERVANT'].includes(key)?capacity:1}" data-role="${key}" value="${pool.filter(r=>r===key).length}" aria-label="${esc(role.name)}人数"></label>`).join('')}</div>`:''}
  </div>`;
}
function configValues(){
  const capacity=Number(document.querySelector('#capacity').value),preset=document.querySelector('#preset').value,roles=[];
  for(const input of document.querySelectorAll('[data-role]')){
    const count=Number(input.value);
    if(!Number.isInteger(count)||count<0||count>capacity)throw Error('角色数量无效');
    roles.push(...Array(count).fill(input.dataset.role));
  }
  return {capacity,preset,roles};
}
function home(){
  app.innerHTML=`<div class="intro"><div class="eyebrow">✧　THE ROUND TABLE　✧</div><h1>阿瓦隆 · 圆桌行动</h1><p>身份、组队、投票、任务和刺杀，全程由网页法官主持。</p></div>
    <section class="panel"><label class="label" for="nickname">你的昵称</label><input id="nickname" maxlength="16" autocomplete="nickname">
    <h2>召集圆桌</h2><div id="setup">${setup()}</div>${button('create','创建房间')}
    <details ${invitation?'open':''}><summary>加入朋友的房间</summary><label class="label" for="room-code">六位房间号</label><input id="room-code" inputmode="numeric" maxlength="6" value="${esc(/^\d{6}$/.test(invitation)?invitation:'')}">${button('join','加入房间')}</details>
    </section>`;
}
function renderPrivate(){
  const me=state.players.find(p=>p.id===state.me),role=catalog.roles[me.role];
  return `<section class="panel"><div class="split-line"><h2>我的私密身份</h2>${button('show',showRole?'盖住身份':'查看身份与视野')}</div>${showRole?`<div class="private-card ${role.side==='GOOD'?'good':'evil'}"><h3>${esc(role.name)} · ${role.side==='GOOD'?'正义':'邪恶'}</h3><p>${esc(role.description)}</p><h3>你的视野</h3>${state.vision.length?state.vision.map(v=>`<p>${esc(seatName(v.id))} · ${esc(v.cue)}</p>`).join(''):'<p>没有额外身份信息。</p>'}${me.role==='ASSASSIN'?(state.phase==='assassination'?assassinControls():'<p>三次任务成功后，可在此选择目标并执行刺杀。</p>'):''}</div>`:'<p class="privacy">仅在自己的手机上查看。切到后台时自动盖住。</p>'}</section>`;
}
function assassinControls(){
  return `<h3>刺杀梅林</h3><div class="choices">${state.players.filter(p=>p.id!==state.me).map(p=>`<button type="button" data-cmd="target" data-value="${p.id}" class="${selected[0]===p.id?'selected':''}" aria-pressed="${selected[0]===p.id}">${esc(seatName(p.id))}</button>`).join('')}</div><div class="actions">${button('assassinate','确认刺杀','',!selected.length)}</div>`;
}
function waitingStatus(){
  const r=state,g=r.game;
  if(!g)return `已入座 ${r.players.length} / ${r.config.capacity} 人 · 还缺 ${r.config.capacity-r.players.length} 人`;
  if(r.phase==='proposal')return '等待队长 '+esc(seatName(r.players[g.leader].id))+' 组队';
  if(r.phase==='assassination')return '等待刺客执行刺杀';
  if(r.phase==='finished')return '本局已结束';
  const eligible=r.phase==='mission'?g.team:r.players.map(p=>p.id);
  const submitted=r.phase==='reveal'?g.revealed:g.submitted;
  const missing=eligible.filter(id=>!submitted.includes(id));
  return `${submitted.length} / ${eligible.length} 人已${r.phase==='reveal'?'确认':'提交'} · ${missing.length?'等待 '+missing.map(id=>esc(seatName(id))).join('、'):'全员已提交'}`;
}
function render(){
  const r=state,g=r.game,host=r.hostId===r.me;
  const key=r.code+'-'+g?.id+'-'+g?.actionId+'-'+r.phase;
  if(key!==selectionKey){selected=[];selectionKey=key}
  let html=`<div class="room-head"><div><div class="eyebrow">${esc(phases[r.phase])}</div><h1>圆桌 <span class="room-code">${r.code}</span></h1></div><div class="actions">${button('share','分享房间')}${button('home','回大厅 · 保留座位')}</div></div>
    <div id="submit-status" role="status" aria-live="polite"></div>
    ${pendingRequest?`<section class="panel">上一操作未收到确认，可安全重试。${button('retry','重试上一操作')}</section>`:''}
    ${r.message?`<p class="status-line">${esc(r.message)}</p>`:''}
    <p class="status-line">${waitingStatus()}</p>
`;
  const roster=`<section class="panel"><p>${r.config.capacity} 人 · ${esc(catalog.presets.find(p=>p.id===r.config.preset)?.name)} · 房主 ${esc(name(r.hostId))}</p><div class="seats ${g&&r.players.length<=7&&r.players.every(p=>Array.from(p.name).length<=6)?'round seats-'+r.players.length:''}">${r.players.map((p,i)=>`<span class="seat ${p.id===r.me?'me':''} ${g?.leader===i?'captain':''}">${esc(seatName(p.id))}${p.id===r.me?'（我）':''}</span>`).join('')}</div>
    ${g?.firstLeaderId?`<p>本局首发队长 ${esc(seatName(g.firstLeaderId))} · 每局随机且默认避开上一局首发</p>`:''}
    <details><summary>本桌公开角色配置</summary><p>${Object.entries(catalog.roles).filter(([key])=>r.config.pool.includes(key)).map(([key,role])=>esc(role.name)+' × '+r.config.pool.filter(v=>v===key).length).join(' · ')}</p></details></section>`;
  if(r.phase==='lobby'){
    html+=roster+swapPanel(r)+readyBar(r);
    html+=`<section class="panel"><h2>人数与版型</h2>${host?`<div id="setup">${setup(draft?.capacity||r.config.capacity,draft?.preset||r.config.preset,draft?.roles||r.config.pool)}</div>${button('configure','保存版型')}`:'<p>等待房主设置人数与版型。</p>'}<p>已加入 ${r.players.length} / ${r.config.capacity} 人</p>${host?button('start','开始发身份','',r.players.length!==r.config.capacity):'<p>等待房主开局。</p>'}</section>`;
  }else{
    const rule=catalog.playerRules[r.config.capacity];
    const track=`<section class="panel"><div class="mission-track">${rule.missions.map((size,i)=>{const done=g.history[i];return `<div class="mission-stop ${done?(done.passed?'passed':'failed'):i===g.round-1?'current':''}"><b>第 ${i+1} 轮</b><strong>${size} 人</strong>${done?(done.passed?'成功':'失败')+' / '+done.fails+' 张失败票':r.config.capacity>=7&&i===3?'需两败票':'一票即败'}</div>`}).join('')}</div><p>正义成功 ${g.history.filter(h=>h.passed).length} / 3 · 任务失败 ${g.history.filter(h=>!h.passed).length} / 3 · 连续否决 ${g.rejects} / 5</p></section>`;
    if(r.phase==='reveal'||r.phase==='assassination')html+=renderPrivate();
    html+=`<section class="panel"><h2>${esc(phases[r.phase])}</h2>`;
    if(r.phase==='reveal'){
      html+=`<p>查看并记住自己的身份和视野，${g.revealed.length} / ${r.players.length} 人已确认。</p>${button('reveal',g.revealed.includes(r.me)?'已确认，等待队友':'我已记住身份与视野','',g.revealed.includes(r.me))}`;
    }else if(r.phase==='proposal'){
      const need=rule.missions[g.round-1];
      html+=`<p class="status-line">队长 ${esc(seatName(r.players[g.leader].id))}，本次需要 ${need} 人。</p>`;
      if(r.players[g.leader].id===r.me)html+=`<div class="choices">${r.players.map(p=>`<button type="button" data-cmd="select" data-value="${p.id}" class="${selected.includes(p.id)?'selected':''}" aria-pressed="${selected.includes(p.id)}">${esc(seatName(p.id))}</button>`).join('')}</div><p>已选 ${selected.length} / ${need} 人</p>${button('propose','提交队伍','',selected.length!==need)}`;
      else html+='<p>等待队长选择队员。</p>';
    }else if(['teamVote','mission'].includes(r.phase)){
      html+=`<p>本次队伍：${g.team.map(id=>esc(seatName(id))).join('、')}</p>`;
      const participating=r.phase==='teamVote'||g.team.includes(r.me),submitted=g.submitted.includes(r.me),total=r.phase==='teamVote'?r.players.length:g.team.length;
      html+=`<p class="status-line">已提交 ${g.submitted.length} / ${total} 票${submitted?' · 你的票已锁定':''}</p>`;
      if(!participating)html+='<p>你未入队，等待队员秘密提交任务票。</p>';
      else if(!submitted && r.phase==='teamVote')html+=`<div class="actions">${button('vote','赞成队伍','approve')}${button('vote','反对队伍','reject')}</div><p>收齐后公开每位玩家的组队票。</p>`;
      else if(!submitted)html+=`<div class="actions">${button('mission','任务成功','success')}${catalog.roles[r.players.find(p=>p.id===r.me).role].side==='EVIL'?button('mission','任务失败','fail'):''}</div><p>个人任务票保密，提交后不可修改。</p>`;
      else html+='<p>等待其他玩家提交。</p>';
    }else if(r.phase==='assassination'){
      html+='<p>三次任务成功。等待刺客选择梅林。</p>';
      if(r.players.find(p=>p.id===r.me).role==='ASSASSIN')html+=showRole?'<p>请在上方私密身份面板中选择目标。</p>':button('show','查看身份并选择刺杀目标');
    }else if(r.phase==='finished'){
      html+=`<h2 class="${g.winner==='GOOD'?'success-text':'failure-text'}">${g.winner==='GOOD'?'正义阵营获胜':'邪恶阵营获胜'}</h2><p>${esc(g.reason)}</p>${g.assassinated?`<p>刺杀目标 ${esc(seatName(g.assassinated))}</p>`:''}${r.players.map(p=>`<p>${esc(seatName(p.id))} · ${esc(catalog.roles[p.role].name)}</p>`).join('')}${host?button('reset','返回准备室再开一局'):'<p>等待房主返回准备室。</p>'}`;
    }
    html+='</section>';
    if(r.phase!=='reveal'&&r.phase!=='assassination')html+=renderPrivate();
    html+=track+roster;
    html+=`<details class="panel"><summary>组队票与任务记录（${g.proposals.length} 次提案）</summary><ol class="log-list">${g.proposals.map(p=>`<li>任务 ${p.round} · 队长 ${esc(seatName(r.players[p.leader].id))} · ${p.passed?'通过':'否决'}<br>队员 ${p.team.map(id=>esc(seatName(id))).join('、')}<br>${Object.entries(p.votes).map(([id,v])=>esc(seatName(id))+' '+(v==='approve'?'赞成':'反对')).join(' / ')}</li>`).join('')}</ol>${g.history.map(h=>`<p>任务 ${h.round} ${h.passed?'成功':'失败'} · ${h.fails} 张失败票</p>`).join('')}</details>`;
  }
  if(host)html+=`<details class="panel"><summary>房主管理</summary>${r.players.length>1?`<div class="seat-controls"><label for="host-target">选择玩家</label><select id="host-target">${r.players.filter(p=>p.id!==r.me).map(p=>`<option value="${p.id}">${esc(seatName(p.id))}</option>`).join('')}</select>${button('transfer','转交房主')}${button('kick','踢出所选玩家')}</div>`:''}<div class="actions">${g&&r.phase!=='finished'?button('abort','终止本局，返回准备室'):''}${button('rebuild','重建房间，更换房号')}</div><p>局中踢人会终止本局。重建保留当前玩家和版型，并通知所有人切换新房号。</p></details>`;
  if(!g||r.phase==='finished')html+=`<section class="panel">${button('leave','离开房间，释放座位')}</section>`;
  const detailsKey=d=>d.querySelector('summary')?.textContent.split('（')[0];
  const opened=new Map([...app.querySelectorAll('details')].map(d=>[detailsKey(d),d.open]));
  const hostTarget=document.querySelector('#host-target')?.value;
  app.innerHTML=html;
  app.querySelectorAll('details').forEach(d=>d.open=opened.get(detailsKey(d))||false);
  const hostSelect=document.querySelector('#host-target');
  if(hostSelect&&[...hostSelect.options].some(option=>option.value===hostTarget))hostSelect.value=hostTarget;
  paintBusy();
}
function paintBusy(){
  const status=document.querySelector('#submit-status');if(status)status.textContent=busy?'正在提交，请稍候…':'';
  for(const target of app.querySelectorAll('[data-cmd]')){
    if(['show','share'].includes(target.dataset.cmd))continue;
    if(busy){target.dataset.busyDisabled??=String(target.disabled);target.disabled=true}
    else if(target.dataset.busyDisabled!==undefined){target.disabled=target.dataset.busyDisabled==='true';delete target.dataset.busyDisabled}
  }
}
function rememberSeat(){history.replaceState(null,'','?room='+seat.code);sessionStorage.setItem('avalon-seat',JSON.stringify(seat));localStorage.setItem('avalon-last-seat',JSON.stringify(seat));history.replaceState(null,'','?room='+seat.code)}
function clearSeat(forget=false){
  if(forget&&saved(localStorage,'avalon-last-seat')?.token===seat?.token)localStorage.removeItem('avalon-last-seat');
  seat=null;state=null;pendingRequest=null;showRole=false;sessionStorage.removeItem('avalon-seat');
}
function returnToHall(){if(busy)return;clearSeat();location.assign('/')}
async function perform(payload){
  const response=await fetch('/avalon/room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(15000)});
  if(response.status===204)return;
  const result=await response.json();
  if(!response.ok){
    if((response.status===403&&payload.cmd==='read')||result.error==='房间不存在'){
      clearSeat(true);history.replaceState(null,'','/avalon/');home();
    }else if(response.status===409){pendingRequest=null;await perform({...seat,cmd:'read'})}
    throw Error(result.error==='席位无效'?'你已离开或被房主移出房间，请重新加入':result.error||'请求失败');
  }
  if(result.left){clearSeat(true);history.replaceState(null,'','/avalon/');home();return}
  if(result.token){seat={code:result.code,token:result.token};draft=null;rememberSeat()}
  else if(seat&&seat.code!==result.code){seat.code=result.code;rememberSeat()}
  if(payload.cmd==='configure')draft=null;
  if(!state||result.v>=state.v){
    if(state?.phase!==result.phase||state?.game?.id!==result.game?.id)showRole=false;
    if(state?.config&&JSON.stringify(state.config)!==JSON.stringify(result.config))draft=null;
    state=result;render();
  }
}
async function send(cmd,extra={}){
  if(cmd==='read'){
    if(busy||!seat)return;
    if(readPromise)return readPromise;
    readPromise=perform({...seat,cmd,v:state?.v}).catch(error=>{notice.textContent=error.message}).finally(()=>{readPromise=null});
    return readPromise;
  }
  if(busy){notice.textContent='正在提交上一步操作，请稍候';return false}
  if(pendingRequest&&cmd!=='retry'){notice.textContent='请先重试上一操作以确认结果';return false}
  const requestId=crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  const payload=cmd==='retry'?pendingRequest:{...seat,cmd,lobbyRev:state?.lobbyRev,v:state?.v,gameId:state?.game?.id??null,actionId:state?.game?.actionId,requestId,...extra};
  busy=true;paintBusy();
  try{
    await readPromise;
    if(cmd!=='retry')payload.v=state?.v;
    await perform(payload);pendingRequest=null;notice.textContent='操作已提交';return true;
  }catch(error){
    const network=error.name==='TimeoutError'||error instanceof TypeError;
    if(network&&payload.actionId)pendingRequest=payload;
    notice.textContent=network?'连接中断，尚未收到操作确认。可重试上一操作。':error.message;
    return false;
  }finally{busy=false;if(state)render();else paintBusy()}
}
app.addEventListener('change',event=>{
  if(!['capacity','preset'].includes(event.target.id) && !event.target.dataset.role)return;
  const values=configValues();
  if(!catalog.presets.some(p=>p.id===values.preset&&p.min<=values.capacity))values.preset='classic';
  if(values.preset==='custom'&&!values.roles.length)values.roles=state?.config.pool||['MERLIN','PERCIVAL','ASSASSIN','MORGANA',...Array(values.capacity-4).fill('LOYAL_SERVANT')];
  draft=values;
  if(!event.target.dataset.role)document.querySelector('#setup').innerHTML=setup(values.capacity,values.preset,values.roles);
});
app.addEventListener('click',async event=>{
  const target=event.target.closest('[data-cmd]');if(!target||target.disabled)return;
  const cmd=target.dataset.cmd,value=target.dataset.value;
  try{
    if(cmd==='show'){showRole=!showRole;render();return}
    if(cmd==='select'){selected=selected.includes(value)?selected.filter(id=>id!==value):[...selected,value];render();return}
    if(cmd==='target'){selected=[value];render();return}
    if(cmd==='home'){returnToHall();return}
    if(cmd==='retry'){await send('retry');return}
    if(cmd==='share'){
      const url=location.origin+'/avalon/?room='+state.code;
      if(navigator.share){try{await navigator.share({title:'阿瓦隆 · 圆桌 '+state.code,url});return}catch(error){if(error.name==='AbortError')return}}
      if(navigator.clipboard?.writeText){try{await navigator.clipboard.writeText(url);notice.textContent='房间链接已复制';return}catch{}}
      notice.textContent='邀请链接 '+url;return;
    }
    if(cmd==='resume'){seat=saved(localStorage,'avalon-last-seat');if(seat)rememberSeat();await send('read');return}
    if(cmd==='create'||cmd==='join'){
      if(cmd==='join'&&saved(localStorage,'avalon-last-seat')?.code===document.querySelector('#room-code').value.trim())return location.assign('?room='+document.querySelector('#room-code').value.trim())
      const name=document.querySelector('#nickname').value.trim();
      if(!name)throw Error('请先填写昵称');
      const extra=cmd==='create'?configValues():{code:document.querySelector('#room-code').value.trim()};
      await send(cmd,{...extra,name});return;
    }
    if(cmd==='configure'){if(await send(cmd,configValues()))draft=null;return}
    if(cmd==='start' && draft)throw Error('请先保存人数和版型');
    const actionValue=['transfer','kick'].includes(cmd)?document.querySelector('#host-target').value:cmd==='propose'?[...selected]:cmd==='assassinate'?selected[0]:value;
    const confirmations={abort:'终止本局并返回准备室？所有玩家和版型将保留。',kick:'将 '+name(actionValue)+' 踢出房间？若正在对局，本局也会终止。',rebuild:'更换房号并重建房间？当前对局会终止，所有玩家和版型保留。',leave:'释放你的座位并离开房间？返回时需要重新加入。',assassinate:'确认刺杀 '+name(actionValue)+'？此操作将决定本局胜负。'};
    if(confirmations[cmd]&&!confirm(confirmations[cmd]))return;
    await send(cmd,{value:actionValue});
  }catch(error){notice.textContent=error.message}
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){if(showRole){showRole=false;render()}}
  else if(seat)send('read');
});
document.querySelector('#hall-link').addEventListener('click',event=>{if(seat){event.preventDefault();returnToHall()}});
try{
  const response=await fetch('/avalon/catalog');
  if(!response.ok)throw Error('无法读取版型，请刷新重试');
  catalog=await response.json();home();if(seat)await send('read');
  setInterval(()=>{if(seat&&!document.hidden)send('read')},2000);
}catch(error){notice.textContent=error.message}
