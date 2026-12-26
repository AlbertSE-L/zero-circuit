const {chromium}=require('playwright')
;(async()=>{
const b=await chromium.launch({channel:'chrome'})
const page=()=>b.newPage({viewport:{width:390,height:844}})
const p=await page(),q=await page()
try{
 for(const a of [p,q]){
 a.setDefaultTimeout(11000)
 a.on('dialog',d=>d.accept())
 await a.goto('http://localhost:'+(process.env.PORT||9016)+'/rose/')
 await a.getByPlaceholder('昵称',{exact:true}).fill(a===p?'甲':'乙')
 if(a===q)await q.getByPlaceholder(/房间号/).fill(new URLSearchParams(p.url().split('#')[1]).get('room'))
 await a.getByRole('button',{name:a===p?'创建房间':'进入房间'}).click()
 await a.locator('.seat-card.mine').waitFor()
 }
 const both=(label,act)=>Promise.all([p,q].map(a=>a.getByText(label,{exact:true})[act]()))
 await both('我已准备','click')
 await both('取消准备','waitFor')
 await q.getByText('起身换座',{exact:true}).click()
 await q.getByText('观战中',{exact:true}).first().waitFor()
 await p.locator('.seat-card').nth(1).click()
 await p.locator('.seat-card.mine').filter({hasText:'房主'}).waitFor()
 await q.locator('.seat-card').nth(0).click()
 await q.locator('.seat-card.mine').waitFor()
 if([p,q].map(a=>new URLSearchParams(a.url().split('#')[1]).get('seat')).join()!=='1,0')throw Error('wrong seat')
 await both('我已准备','waitFor')
 console.log('host',new URLSearchParams(p.url().split('#')[1]).get('seat'),'guest',new URLSearchParams(q.url().split('#')[1]).get('seat'))
}catch(e){console.log(e.message.slice(0,200),...(await Promise.all([p,q].map(async a=>(await a.innerText('body')).slice(0,260)))));process.exitCode=1}
finally{await b.close()}
})()
