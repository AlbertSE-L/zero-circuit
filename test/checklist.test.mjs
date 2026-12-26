import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,accessSync} from 'node:fs'
test('multiplayer acceptance matrix has unique IDs and live test paths',()=>{
 const rows=readFileSync(new URL('../docs/multiplayer-checklist.md',import.meta.url),'utf8').split(/\r?\n/).filter(x=>x.startsWith('| M'))
 const ids=new Set()
 for(const line of rows){
  const [id,action,expected,path]=line.split('|').slice(1).map(x=>x.trim())
  assert.match(id,/^M\d+$/);assert(!ids.has(id)&&action&&expected);ids.add(id)
  if(path!=='手工')accessSync(new URL('../'+path,import.meta.url))
 }
 assert(ids.size>=18)
})
