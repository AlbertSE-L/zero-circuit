import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import '../templates/game/contract.test.mjs'
import {scaffold} from '../tools/new-game.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
test('generator prevents path escape, reserved routes and clobbering',t=>{
 const root=mkdtempSync(join(tmpdir(),'hub-template-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 for(const bad of ['../hub','api','rose','CON',undefined])assert.throws(()=>scaffold(root,bad))
 const dir=scaffold(root,'mosaic')
 assert.throws(()=>scaffold(root,'mosaic'))
 const handler=readFileSync(join(dir,'handler.mjs'),'utf8')
 assert(handler.includes("game='mosaic'")&&handler.includes("from '../shared/rooms.mjs'"))
})

test('generated game runs as an independent project subdirectory',t=>{
 const root=fileURLToPath(new URL('../',import.meta.url))
 const id='fixture-'+process.pid+'-'+Date.now()
 const dir=scaffold(root,id)
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const env={...process.env}
 delete env.NODE_TEST_CONTEXT
 const report=execFileSync(process.execPath,['--test','--test-reporter=tap',join(dir,'contract.test.mjs')],{windowsHide:true,env,encoding:'utf8'})
 assert(report.includes('ok 1 - '+id+' seats')&&report.includes('# pass 1'),report)
})
