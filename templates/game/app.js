import {transport} from './connection.js'
const app=document.querySelector('#app'),key='seat:'+location.pathname
const room=new URL(location.href).searchParams.get('room')
let seat,state
function saved(code){
 try{return JSON.parse(localStorage.getItem(key+code))}catch{return null}
}
if(room)seat=saved(room)
const notify=text=>document.querySelector('#message').textContent=text
const net=transport({
 read:()=>({seat,state}),notify,retryable:['choose'],
 display:x=>document.querySelector('#state').textContent=x.status,
 snapshot:r=>({...r,own:null,v:-1}),restore:()=>{},
 expired(){localStorage.removeItem(key+seat.code);location.replace(location.pathname)},
 apply(data){
  if(data.token){
   seat={token:data.token,code:data.code};delete data.token
   localStorage.setItem(key+data.code,JSON.stringify(seat))
   history.replaceState(null,'','?room='+data.code)
  }
  state=data;render()
 }
})
function button(text,click,disabled=false){
 const b=document.createElement('button')
 b.textContent=text;b.onclick=click;b.disabled=disabled;app.append(b)
}
function render(){
 const r=state
 app.replaceChildren()
 if(!r){
  if(seat){app.textContent='正在恢复座位';return}
  const name=document.createElement('input'),code=document.createElement('input')
  name.placeholder='昵称';name.maxLength=16;code.placeholder='六位房号';code.inputMode='numeric';code.value=room||''
  app.append(name)
  button('创建房间',()=>net.send('create',{name:name.value}))
  app.append(code)
  button('加入',()=>{
   const id=code.value.trim()
   if(!/^\d{6}$/.test(id))return notify('请输入六位房号')
   if(saved(id))location.search='?room='+id
   else net.send('join',{name:name.value,code:id})
  })
  return
 }
 const host=r.me===r.host,lobby=r.phase==='lobby'
 app.append('房间 '+r.code+' · 我在 '+(r.me+1)+' 号')
 button('分享房间',()=>navigator.clipboard?.writeText(location.href).then(()=>notify('链接已复制')).catch(()=>prompt('复制链接',location.href))??prompt('复制链接',location.href))
 r.players.forEach((p,i)=>{
  const row=document.createElement('div')
  row.textContent=(i+1)+' · '+p.name+(lobby?r.readySeats[i]?' 已准备':' 待准备':p.submitted?' 已提交':' 等待中')
  app.append(row)
  if(lobby&&i!==r.me&&!r.swap)button('申请换到 '+(i+1)+' 号',()=>net.send('swap',{j:i}))
  if(host&&i!==r.me)button('移出 '+p.name,()=>confirm('移出并重置房间？')&&net.send('kick',{j:i}))
 })
 if(lobby){
  if(r.swap?.to===r.me)button('接受换座',()=>net.send('accept'))
  if(r.swap&&(host||[r.swap.from,r.swap.to].includes(r.me)))button('取消换座',()=>net.send('cancel'))
  const ready=r.readySeats[r.me]
  button(ready?'取消准备':'我已准备',()=>net.send(ready?'unprepare':'prepare'))
  if(host)button('开始',()=>net.send('start'),!!r.waitingNames.length||!!r.swap||r.players.length<2)
 }else{
  if(r.phase==='done')app.append('选择日的有 '+r.total+' 人')
  else if(r.own==null)['日','月'].forEach((s,i)=>button(s,()=>confirm('确认选'+s+'？')&&net.send('choose',{value:1-i})))
  if(host)button('返回准备室',()=>confirm('作废本局？')&&net.send('stop'))
 }
 if(r.phase!=='choose')button('释放座位',()=>confirm('确定离座？')&&net.send('leave'))
}
render();net.start()
