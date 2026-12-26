const {chromium}=require('playwright'),assert=require('node:assert/strict')
const {mkdtempSync,readFileSync,rmSync}=require('node:fs'),{tmpdir}=require('node:os'),{join,sep}=require('node:path'),{pathToFileURL}=require('node:url')
delete process.env.D1_API_TOKEN
;(async()=>{
 const dir=mkdtempSync(join(tmpdir(),'harbor-assisted-'))
 const {createServer}=await import('../server.mjs')
 const server=createServer({dataDir:pathToFileURL(dir+sep)})
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
 const url='http://127.0.0.1:'+server.address().port+'/harbor/'
 const b=await chromium.launch({channel:'chrome'})
 try{
 const p=await b.newPage({viewport:{width:320,height:720}}),d=await b.newPage({viewport:{width:390,height:844}})
 const errors=[]
 for(const a of [p,d]){
  a.on('pageerror',e=>errors.push(e.message))
  a.on('dialog',x=>x.accept('联测问答'))
  a.setDefaultTimeout(12000)
 }
 const btn=(a,k)=>a.locator('[data-do="'+k+'"]')
 await p.goto(url);await p.fill('#name','甲');await btn(p,'create').click()
 await btn(p,'host-ai').click()
 await p.getByText(/主持方式 · AI/).first().waitFor()
 const code=new URL(p.url()).searchParams.get('room')
 const api=async x=>(await fetch(url+'room',{method:'POST',body:JSON.stringify({code,protocol:1,...x})})).json()
 for(let i=1;i<8;i++){
  const s=await api({cmd:'join',name:'测试'+i})
  assert(!(await api({cmd:'prepare',token:s.token,lobbyRev:s.lobbyRev,step:s.step})).error)
 }
 await p.getByText(/准备 7 \/ 8/).first().waitFor()
 await btn(p,'prepare').click();await btn(p,'start').click()
 await btn(p,'autoDeal').waitFor()
 await d.goto(url+'?desk&room='+code)
 await d.fill('#key',readFileSync(join(dir,'harbor','desk.key'),'utf8').trim())
 await btn(d,'attach').click()
 await btn(d,'draft-lock-0').click()
 await d.getByText('解锁',{exact:true}).waitFor()
 await d.locator('#decoy').selectOption({index:((Number(await d.locator('#decoy').inputValue()))+1)%8})
 await btn(d,'draft-confirm').click()
 await d.getByText(/有未保存的改动/).waitFor()
 await d.locator('#decoy').evaluate(el=>{el.value=el.querySelector('[selected]').value})
 await btn(d,'draft-roll').click()
 await btn(d,'draft-confirm').click()
 await btn(p,'private').click()
 await btn(d,'msg-close-0').click()
 await d.getByText(/已处理/).first().waitFor()
 await p.reload()
 await btn(p,'secret').waitFor()
 assert.deepEqual(errors,[])
 for(const a of [p,d])assert(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 console.log('PASS assisted mobile')
 }finally{await b.close();server.close();rmSync(dir,{recursive:true,force:true})}
})()
