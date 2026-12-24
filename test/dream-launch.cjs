const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const base=process.env.DREAM_TEST_URL
 assert(['localhost','127.0.0.1'].includes(new URL(base).hostname))
 const b=await chromium.launch({channel:'chrome'})
 try{
  const pages=await Promise.all(Array.from({length:12},()=>b.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true})))
  const errors=[]
  await Promise.all(pages.map(async p=>{
   p.on('pageerror',e=>errors.push(e.message))
   p.setDefaultTimeout(60000)
   await p.goto(base+'#offline')
   await p.waitForFunction(()=>document.querySelector('#pack').innerText.includes('/78'))
  }))
  await Promise.all(pages.map(async p=>{
   await p.waitForFunction(()=>!document.querySelector('[data-c=create]').disabled,null,{timeout:60000})
   await p.waitForFunction(()=>document.querySelector('#pack').innerText.includes('已备齐'))
   await p.click('#signal')
  }))
  console.log('12 packages ready')
  const [h,...guests]=pages
  await h.fill('#nickname','测试房主');await h.click('[data-c=create]')
  await h.waitForSelector('[data-c=share]')
  const code=new URL(h.url()).searchParams.get('room')
  await Promise.all(guests.map(async(p,i)=>{
   await p.fill('#nickname','测试'+i);await p.fill('#code',code);await p.click('[data-c=join]')
   await p.waitForSelector('[data-c=share]')
  }))
  await h.waitForFunction(()=>document.body.innerText.includes('12 人 · 房')||document.querySelectorAll('[data-c=kick]').length===11)
  await h.click('[data-c=start]')
  await Promise.all(pages.map(p=>p.waitForSelector('#board',{state:'attached'})))
  const leader=(await Promise.all(pages.map(async p=>await p.locator('#hint').count()?p:null))).find(Boolean)
  await leader.fill('#hint','星夜');await leader.locator('.card').first().click();await leader.click('#choose');await leader.click('[data-c=hint]')
  await Promise.all(guests.concat(h).filter(p=>p!==leader).map(async p=>{
   await p.waitForSelector('[data-c=pick]')
   await p.locator('.card').first().click();await p.click('#choose');await p.click('[data-c=pick]')
  }))
  await Promise.all(pages.map(p=>p.waitForFunction(()=>document.querySelectorAll('.card img').length===12&&[...document.querySelectorAll('.card img')].every(img=>img.naturalWidth>0))))
  assert.deepEqual(errors,[])
  console.log('12 joined, started, submitted, loaded 12 vote cards each')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
