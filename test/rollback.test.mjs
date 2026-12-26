import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
test('rollback preview leaves current working files untouched',t=>{
 const cwd=mkdtempSync(join(tmpdir(),'preview-'))
 const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',windowsHide:true}).trim()
 let target
 t.after(()=>{if(target)git('worktree','remove',target);rmSync(cwd,{recursive:true,force:true})})
 git('init','-q')
 const file=join(cwd,'marker')
 writeFileSync(file,'stable')
 git('add','marker')
 git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','-qm','stable')
 const id=git('rev-parse','HEAD')
 writeFileSync(file,'new')
 execFileSync(process.execPath,[fileURLToPath(new URL('../tools/rollback.mjs',import.meta.url)),id],{cwd,windowsHide:true})
 target=join(cwd,'..','hub-recovery-'+id.slice(0,10))
 assert.equal(readFileSync(join(target,'marker'),'utf8'),'stable')
 assert.equal(readFileSync(file,'utf8'),'new')
})
