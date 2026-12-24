const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
const b=await chromium.launch({channel:'chrome'})
try{
 const ctx=await b.newContext({viewport:{width:375,height:820},hasTouch:true,isMobile:true})
 const p=await ctx.newPage(),base=process.env.DREAM_TEST_URL||'http://localhost:8886/dream/'
 assert(['localhost','127.0.0.1'].includes(new URL(base).hostname))
 p.on('pageerror',e=>console.log('error',e.message))
 p.setDefaultTimeout(12000)
 const call=async body=>{const x=await (await fetch(base+'room',{method:'POST',body:JSON.stringify({protocol:1,...body})})).json();if(x.error)throw Error(x.error);return x}
 const host=await call({cmd:'create',name:'测试1'}),code=host.code
 const other=await call({cmd:'join',code,name:'测试2'})
 await p.goto(base+'?room='+code+'#offline')
 const pack=p.locator('#pack')
 await p.waitForFunction(()=>document.querySelector('#pack').innerText.includes('/78'))
 await p.waitForFunction(()=>!document.querySelector('[data-c=create]').disabled,null,{timeout:60000})
 await p.waitForFunction(()=>document.querySelector('#pack').innerText.includes('已备齐'),null,{timeout:45000})
 console.log(await pack.innerText())
 await p.click('[data-task=verify]')
 await p.waitForFunction(()=>!document.querySelector('#tasks').inert)
 assert.match(await pack.innerText(),/已备齐/)
 await p.evaluate(async()=>{const cache=await caches.open((await caches.keys()).find(n=>n.endsWith(':cards')));await cache.delete((await cache.keys())[0])})
 await p.click('[data-task=verify]')
 await p.waitForFunction(()=>document.querySelector('#pack').innerText.includes('77/78'))
 await p.click('[data-task=download]')
 await p.waitForFunction(()=>document.querySelector('#pack').innerText.includes('已备齐'))
 console.log('repaired 77->78')
 await p.click('#signal')
 await p.fill('#nickname','测试3');await p.click('[data-c=join]');await p.waitForSelector('[data-c=share]')
 const act=(s,cmd,data={})=>call({code,token:s.token,cmd,...data})
 const a=await act(host,'sync')
 let state=await act(host,'start',{step:a.step})
 if(state.lead===2){
 const lobby=await act(host,'abort',{step:state.step})
 state=await act(host,'start',{step:lobby.step})
 }
 if(state.lead===2){
 await p.waitForSelector('#hint');await p.fill('#hint','大海');await p.click('.card');await p.click('#choose');await p.click('[data-c=hint]')
 await p.waitForTimeout(500);state=await act(host,'sync')
 }else{
 const l=[host,other][state.lead],ls=await act(l,'sync')
 state=await act(l,'hint',{step:ls.step,card:ls.hand[0],hint:'大海'})
 }
 await p.waitForSelector('[data-c=pick]')
 for(const s of [host,other]){
 const t=await act(s,'sync')
 if(t.me!==t.lead)await act(s,'pick',{step:t.step,card:t.hand[0]})
 }
 if(state.lead!==2){await p.click('.card');await p.click('#choose');await p.click('[data-c=pick]')}
 await p.waitForSelector('[data-c=vote]')
 if(state.lead===2){throw Error('首发重复')}
 await ctx.setOffline(true)
 await p.reload({waitUntil:'domcontentloaded'})
 await p.waitForSelector('[data-c=vote]')
 await p.locator('.card:not(:has(em))').first().click();await p.click('#choose');await p.click('[data-c=vote]')
 await p.waitForTimeout(300);await p.reload({waitUntil:'domcontentloaded'})
 await p.waitForSelector('.chosen')
 await p.click('#cancelPending')
 assert.equal(await p.locator('#cancelPending').isVisible(),false)
 await p.locator('.card:not(:has(em))').first().click()
 await p.click('#choose')
 await p.click('[data-c=vote]')
 await p.waitForSelector('#cancelPending')
 console.log('offline',await p.locator('#outbox').innerText(),await p.evaluate(()=>[...document.querySelectorAll('.card img')].map(x=>x.naturalWidth)))
 assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('.card img')].map(x=>x.naturalWidth)),[410,410,410])
 await p.evaluate(async()=>{
  const c=await caches.open((await caches.keys()).find(n=>n.endsWith(':cards')))
  const i=document.querySelector('.card img')
  const k=(await c.keys()).find(x=>x.url.split('?')[0]===i.src)
  await c.delete(k)
  i.src=i.getAttribute('src')+'?missing'
 })
 await p.waitForSelector('#missing',{timeout:10000})
 const cdp=await ctx.newCDPSession(p)
 await cdp.send('Network.enable')
 await ctx.setOffline(false)
 await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:2400,downloadThroughput:16000,uploadThroughput:8000})
 await p.waitForFunction(()=>document.querySelector('[data-c=vote]')?.innerText.includes('已提交'),null,{timeout:25000})
 await p.waitForFunction(()=>document.querySelector('.card img').naturalWidth===410&&document.querySelector('#missing').hidden&&document.querySelector('#pack').textContent.includes('78/78'),null,{timeout:60000})
 console.log('restored',await p.locator('#signal').innerText(),(await act(host,'sync')).waiting)
assert(!(await act(host,'sync')).waiting.includes(2))
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
