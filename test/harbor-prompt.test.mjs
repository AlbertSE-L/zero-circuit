import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8').replaceAll('\r\n','\n')
const skill=read('skills/harbor-storyteller/SKILL.md')

const source=read('harbor/app.js').match(/async function share\([\s\S]*?\n}/)[0]
test('host clipboard, share and fallback carry a short private handoff; guest only gets player URL',async()=>{
 assert(skill.startsWith('---\nname: harbor-storyteller\ndescription: '))
 const base='https://example.invalid/harbor/?room=123456'
 const invite='请仅主持 123456 房。先读主持页「AI 说书人指引」，领取后持续值守至本局结束或撤权，主动确认配席发牌、处理夜间裁决和私询。勿停在大厅或配席，链接和私密信息保密。\n'+base+'&desk#invite=testticket'
 for(const mode of ['clipboard','share','prompt']){
  const got=[]
  const navigator={clipboard:{writeText:async t=>{if(mode==='prompt')throw Error();got.push(t)}}}
  if(mode==='share'){delete navigator.clipboard;navigator.share=async p=>got.push(p.text||p.url)}
  const share=runInNewContext(source+';share',{navigator,location:new URL(base),toast(){},prompt:(_,t)=>got.push(t)})
  await share('123456','testticket')
  await share('123456')
  assert.deepEqual(got,[invite,base])
 }
})

test('static invitation landing exposes public instructions without JS or room credentials',()=>{
 const html=read('harbor/index.html')
 assert.ok(html.includes('<noscript><a href="./storyteller.txt" rel="noreferrer">AI 说书人指引'))
 for(const word of ['claim','attach','read','setup','confirm','judge','manual','respond','drop','禁止自动覆盖','私密工具输入'])assert.ok(skill.includes(word))
 assert.doesNotMatch(skill,/#invite=[a-f0-9]{48}/)
})
