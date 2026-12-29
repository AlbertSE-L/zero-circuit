// Run locally with Chrome, Playwright and Node 24. Never use live analytics.
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const {DatabaseSync}=require('node:sqlite'),{randomBytes}=require('node:crypto')
const {mkdtempSync,rmSync}=require('node:fs'),{tmpdir}=require('node:os')
const {join,sep}=require('node:path'),{pathToFileURL}=require('node:url')
delete process.env.D1_API_TOKEN
;(async()=>{
 const {createServer}=await import('../server.mjs'),{archive}=await import('../harbor/archive.mjs')
 const root=mkdtempSync(join(tmpdir(),'desk-demo-')),key=randomBytes(32).toString('hex')
 let server,port=0,db,round=0,code,base
 async function start(){
  db=new DatabaseSync(join(root,'test.sqlite'))
  const store=archive(async(sql,params=[])=>db.prepare(sql).all(...params),key)
  server=createServer({dataDir:pathToFileURL(join(root,String(++round))+sep),harborStore:store})
  await new Promise(ok=>server.listen(port,'127.0.0.1',ok))
  port=server.address().port;base='http://127.0.0.1:'+port+'/harbor/'
 }
 async function stop(){await new Promise(ok=>server.close(ok));db.close()}
 const browser=await chromium.launch({channel:'chrome'})
 try{
 await start()
 const host=await browser.newPage({viewport:{width:320,height:720},isMobile:true,hasTouch:true})
 const errors=[]
 host.on('pageerror',e=>errors.push(e.message))
 host.on('dialog',d=>d.accept())
 await host.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.invite=s}}}))
 await host.goto(base)
 const tap=k=>host.locator('[data-do="'+k+'"]').first().tap()
 await host.fill('#name','主测');await tap('create')
 await host.waitForSelector('[data-do=start]')
 const auth=await host.evaluate(()=>JSON.parse(localStorage.getItem('harbor-seat')))
 code=auth.code
 const call=async(cmd,x={},path='room')=>(await fetch(base+path,{method:'POST',headers:{connection:'close'},body:JSON.stringify({protocol:1,code,cmd,...x})})).json()
 const tokens=[auth.token]
 for(let i=1;i<8;i++)tokens.push((await call('join',{name:'模拟'+i})).token)
 const send=(i,cmd,x={})=>call(cmd,{token:tokens[i],...x})
 const sync=(i=0)=>send(i,'sync')
 const desk=(cmd,x)=>call(cmd,x,'desk')
 const getControl=async()=>{
  await host.evaluate(()=>window.invite=null)
  await tap('invite')
  await host.waitForFunction(()=>window.invite)
  const msg=await host.evaluate(()=>window.invite)
  assert.ok(msg.split('\n').length===2&&msg.includes('AI 说书人指引')&&msg.length<220)
  const page=await browser.newPage({viewport:{width:390,height:800}})
  let claims=0
  page.on('request',req=>{if(req.method()==='POST'&&req.url().endsWith('/desk'))claims++})
  await page.goto(base+'?room='+code+'&desk#invite='+msg.split('#invite=')[1])
  await page.locator('#instructions summary').click()
  await page.waitForFunction(()=>document.querySelector('#brief')?.textContent.includes('禁止重复裁决'))
  const body=require('node:fs').readFileSync(join(__dirname,'../skills/harbor-storyteller/SKILL.md'),'utf8').replaceAll('\r\n','\n').split('\n---\n')[1].trim()
  assert.ok((await page.locator('#brief').textContent()).endsWith(body))
  assert.ok(!page.url().includes('#')&&claims===0)
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.close()
  const ticket=msg.split('#invite=')[1]
  const {grant}=await desk('claim',{ticket})
  assert.ok(grant&&(await desk('claim',{ticket})).error)
  const control={grant,session:randomBytes(12).toString('hex')}
  assert.ok((await desk('attach',control)).players)
  return control
 }
 await host.getByText(/候船厅.*8 \/ 15/).waitFor()
 const old=await getControl()
 const before=await call('sync',{token:tokens[0]});await Promise.all(tokens.map(token=>call('prepare',{token,step:before.step,lobbyRev:before.lobbyRev})))
 await send(0,'start',{step:(await sync()).step})
 await Promise.all(tokens.map(async(_,i)=>{
  const r=await sync(i)
  await send(i,'act',{step:r.step,targets:tokens.map((_,j)=>j).filter(j=>j!==i).slice(0,r.task.count)})
 }))
 const first=await desk('read',old)
 assert.ok(first.job)
 assert.equal((await sync(1)).review,undefined)
 assert.ok((await send(2,'extend',{step:(await sync()).step})).error)
 const beat=setInterval(()=>desk('read',old).catch(()=>{}),3500)
 try{await host.getByText('裁决响应延迟',{exact:true}).waitFor({timeout:40000})}finally{clearInterval(beat)}
 console.log('PASS heartbeats without decision, 30s host warning')
 await host.getByText('说书人断联',{exact:true}).waitFor({timeout:23000})
 const pending=await sync()
 assert.ok(pending.review.deadline-Date.now()>110000)
 await tap('extend')
 await host.waitForFunction(()=>parseInt(document.querySelector('#remaining')?.textContent)>160)
 const fresh=await getControl()
 assert.ok((await desk('attach',old)).error)
 assert.equal((await desk('read',fresh)).job.id,first.job.id)
 assert.ok(!db.prepare('SELECT body FROM harbor_snapshots').get().body.includes(tokens[0]))
 console.log('PASS lost heartbeat, extension, replacement and stale grant rejection')
 await stop();await start()
 const recovered=await desk('attach',fresh)
 assert.equal(recovered.job.id,first.job.id)
 const decision={...fresh,id:first.job.id,values:first.job.choices.map(x=>x.auto),reason:'模拟恢复'}
 assert.equal((await desk('judge',decision)).phase,'day')
 assert.ok((await desk('judge',decision)).error)
 await send(0,'vote',{step:(await sync()).step})
 await send(0,'nominate',{step:(await sync()).step,j:1})
 const v=await sync()
 await send(v.ballot.order[0],'cast',{step:v.step,yes:true})
 await stop();await start()
 const continued=await sync()
 assert.equal(continued.ballot.yes.length,1)
 assert.equal(continued.ballot.order.length,7)
 for(let j=0;j<7;j++){const state=await sync();await send(state.ballot.order[0],'cast',{step:state.step,yes:false})}
 await send(0,'endDay',{step:(await sync()).step})
 assert.equal((await sync()).night,2)
 assert.equal((await desk('attach',fresh)).audit.length,1)
 await host.reload()
 await host.getByText(/第 2 轮.*守夜/).first().waitFor()
 assert.deepEqual(errors,[])
 console.log('PASS two empty-directory restarts, pending decision, ordered voting, night 2 and host reload')
 }finally{await browser.close();if(server?.listening)await stop();rmSync(root,{recursive:true,force:true})}
})()
