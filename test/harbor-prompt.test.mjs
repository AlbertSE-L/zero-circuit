import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8').replaceAll('\r\n','\n')
const skill=read('skills/harbor-storyteller/SKILL.md')
const body=skill.split('\n---\n')[1].trim().split(/\n+/).join('')
const source=read('harbor/app.js').match(/async function share\([\s\S]*?\n}/)[0]
test('host clipboard, share and fallback carry exactly the Skill body; guest only gets player URL',async()=>{
 assert(skill.startsWith('---\nname: harbor-storyteller\ndescription: '))
 const base='https://example.invalid/harbor/?room=123456'
 const invite='请领取说书人席位并遵守以下规则。'+body+'\n'+base+'&desk#invite=testticket'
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
