const {chromium}=require('playwright')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{for(const game of ['circuit','gang','avalon','cipher','dream']){
 const base='http://localhost:'+(process.env.PORT||9016)+'/'+game+(game==='circuit'?'':'/')
 const [p,q]=await Promise.all([1,2].map(async()=>{const page=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});page.setDefaultTimeout(12000);page.on('pageerror',e=>console.log(game,e.message));page.on('dialog',d=>d.accept());return page}))
 try{
 await p.goto(base)
 const zero=game==='circuit',name=['avalon','dream'].includes(game)?'#nickname':'#name'
 await p.fill(zero?'#host-name':name,'甲')
 const response=p.waitForResponse(r=>r.request().method()==='POST'&&r.status()<300&&/create|rooms/.test(r.url()+r.request().postData()))
 await p.click(zero?'#create-form button':'[data-c=create],[data-cmd=create]')
 const data=await (await response).json(),code=data.code||data.room.code
 await q.goto(base+'?room='+code)
 await q.fill(zero?'#player-name':name,'乙')
 await q.fill('#room-code,#code,input#room',code)
 await q.click(zero?'#join-form button':'[data-c=join],[data-cmd=join]')
 await p.getByText("我在 1 号").first().waitFor()
 await p.locator("#seat-swap1,[data-c=swap],[data-cmd=swap]").first().waitFor()
 const ready=label=>Promise.all([p,q].map(a=>a.getByText(label,{exact:true}).waitFor()))
 await Promise.all([p,q].map(a=>a.getByText('我已准备',{exact:true}).click()))
 await ready('取消准备')
 await Promise.all([p,q].map(a=>a.getByText(/全员已准备/).first().waitFor()))
 await p.click('#seat-swap1,[data-c=swap],[data-cmd=swap]')
 await q.click('#seat-accept,[data-c=accept],[data-cmd=accept]')
 await p.getByText('我在 2 号').first().waitFor()
 await q.getByText('我在 1 号').first().waitFor()
 await ready('我已准备')
 await p.reload()
 await p.getByText('我在 2 号').first().waitFor()
 console.log(game,'PASS')
 }catch(e){console.log(game,e.message.slice(0,180),...(await Promise.all([p,q].map(async a=>(await a.innerText('body')).slice(-130)))));process.exitCode=1}
 finally{await p.close();await q.close()}
 }}finally{await b.close()}
})()
