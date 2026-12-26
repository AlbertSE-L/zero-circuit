const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const {preview}=await import('../templates/game/preview.mjs')
 const server=preview()
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
 let browser
 try{
  browser=await chromium.launch({channel:'chrome'})
  const errors=[]
  const url='http://127.0.0.1:'+server.address().port+'/sample/'
  const pages=[]
  for(const width of [320,390,430]){
   const p=await browser.newPage({viewport:{width,height:740},isMobile:true,hasTouch:true})
   p.on('dialog',d=>d.accept());p.on('pageerror',e=>errors.push(e.message))
   p.setDefaultTimeout(12000)
   await p.goto(pages[0]?.url()||url)
   await p.getByPlaceholder('昵称').fill('玩家'+width)
   await p.getByText(pages.length?'加入':'创建房间',{exact:true}).click()
   await p.getByText('我已准备',{exact:true}).waitFor()
   pages.push(p)
  }
  const click=(p,s)=>p.getByText(s,{exact:true}).click()
  const host=pages[0]
  await Promise.all(pages.map(p=>click(p,'我已准备')))
  await click(host,'开始')
  await Promise.all(pages.map(p=>click(p,'日')))
  await host.reload()
  for(const p of pages){
   await p.getByText(/选择日的有 3 人/).first().waitFor()
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  await click(host,'返回准备室')
  await Promise.all(pages.map(p=>p.getByText('我已准备',{exact:true}).waitFor()))
  assert.deepEqual(errors,[])
  console.log('PASS 320/390/430 simultaneous submit, refresh and restart')
 }finally{await browser?.close();server.close()}
})()
