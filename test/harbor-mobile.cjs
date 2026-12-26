// Run against a separate local gateway from the repository root.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const url='http://localhost:'+(process.env.PORT||8986)+'/harbor/'
const key=fs.readFileSync('.data/harbor/desk.key','utf8').trim()
const btn=(p,k)=>p.locator('[data-do="'+k+'"]')
const tap=(p,k)=>btn(p,k).tap()
const visible=(p,k)=>btn(p,k).waitFor()
const wait=(p,s)=>p.getByText(s,{exact:false}).first().waitFor()
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 const errors=[]
 try{
  const pages=await Promise.all(Array.from({length:8},async(_,i)=>{
   const p=await browser.newPage({viewport:i%2?{width:390,height:844}:{width:320,height:568},isMobile:true,hasTouch:true})
   p.setDefaultTimeout(20000)
   p.on('pageerror',e=>errors.push(e.message))
   p.on('dialog',d=>d.accept())
   await p.goto(url)
   await p.fill('#name','航员'+(i+1))
   return p
  }))
  const host=pages[0]
  await tap(host,'create');await visible(host,'start')
  const code=new URL(host.url()).searchParams.get('room')
  for(const p of pages.slice(1)){
   await p.fill('#code',code);await tap(p,'join');await visible(p,'share')
  }
  console.log('8 seats',code)
  const d=await browser.newPage({hasTouch:true})
  d.on('dialog',dialog=>dialog.accept())
  d.setDefaultTimeout(20000)
  await d.goto(url+'?desk&room='+code)
  await d.fill('#key',key);await tap(d,'attach');await wait(d,'已连接')
  await host.getByText(/候船厅.*8 \/ 15/).waitFor()
  await Promise.all(pages.map(p=>tap(p,'prepare')))
  await tap(host,'start')
  await Promise.all(pages.map(p=>visible(p,'secret')))
  await d.locator('.card').filter({hasText:'熄灯人'}).waitFor()
  const cards=await d.locator('.card').allTextContents()
  const order=['档案员','听潮人','测光员','巡堤人','记录员','雾中客','扰频者','熄灯人'].map(s=>cards.findIndex(x=>x.includes(s)))
  if(order[1]<0)order[1]=cards.findIndex((_,i)=>!order.includes(i))
  assert.equal(new Set(order).size,8)
  const page=k=>pages[order[k]]
  const shot=(p,n)=>p.screenshot({path:'../night-lab/'+n+'.png'})
  await tap(page(5),'secret');await wait(page(5),'· 明方')
  await page(5).reload();await visible(page(5),'secret');assert.equal(await btn(page(5),'act').count(),0)
  assert.equal(await page(5).getByText('· 明方').count(),0)
  console.log('hidden role refresh ok')
  for(let n=1;n<=4;n++){
   const living=order.map((_,i)=>i).filter(i=>n<3||i!==0&&(n===3||i!==4))
   await Promise.all(living.map(async i=>{const p=page(i);await wait(p,'第 '+n+' 轮　守夜');await tap(p,'secret');await visible(p,'act')}))
   if(n===2){await tap(d,'drop');await wait(d,'托管中');await wait(host,'自动托管')}
   if(n===4){await tap(d,'attach');await wait(d,'已连接');await wait(d,'第3夜 · 自动托管')}
   const actions={2:[1,7],3:[n===2?2:1],6:[[2],[5],[1],[2]][n-1],7:[[],[2],[4],[1]][n-1]}
   await Promise.all(living.map(async i=>{
    const p=page(i)
    for(const k of actions[i]||[])await tap(p,'seat'+order[k])
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   }))
   if(n===1){await shot(page(2),'harbor-player');await shot(pages[0],'harbor-small');await shot(pages[1],'harbor-tall')}
   await Promise.all(living.map(i=>tap(page(i),'act')))
   if(n===1||n===4){
    await visible(d,'judge')
    if(n===1)await shot(d,'harbor-desk')
    await d.fill('#why','联测 · 核对托管建议')
    await tap(d,'judge')
   }
   await visible(host,'vote')
   console.log('day',n)
   await tap(host,'vote')
   const target=[null,0,null,7][n-1]
   if(target!==null){
    const proposer=page(1)
    await tap(proposer,'seat'+order[target])
    for(let k=1;k<=8;k++)await tap(pages[(order[target]+k)%8],living.includes(order.indexOf((order[target]+k)%8))?'yes':'no')
   }
   await tap(host,'endDay')
   if(n<4)await wait(host,'第 '+(n+1)+' 轮')
  }
  await Promise.all(pages.map(p=>wait(p,'明方 · 小恶魔·熄灯人')))
  const r=JSON.parse(fs.readFileSync('.data/harbor/'+code+'.json'))
  assert.equal(r.audit.length,4)
  assert.deepEqual(r.audit.map(a=>a.reason==='自动托管'),[false,true,true,false])
  assert.equal(r.audit[1].results.filter(q=>q.reason==='醉酒+中毒').length,1)
  assert.equal(r.audit[3].results.find(q=>q.i===order[1]).reason,'')
  assert.equal(r.audit[1].blocked,true)
  assert.deepEqual(errors,[])
  console.log('PASS',r.audit.map(a=>[a.reason,a.duration]))
 }finally{await browser.close()}
})()
