import {spawnSync} from 'node:child_process'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {release} from '../shared/version.mjs'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const env={...process.env,HARBOR_D1:'0',D1_API_TOKEN:'',RENDER_EXTERNAL_URL:''}
function run(cmd,args,quiet=false){
 const r=spawnSync(cmd,args,{env,windowsHide:true,stdio:quiet?'pipe':'inherit',encoding:'utf8'})
 if(r.status!==0)throw r.error||Error(cmd+' '+args.join(' ')+' 未通过')
 return r.stdout?.trim()
}
const git=(...args)=>run('git',args,true)
const head=git('rev-parse','HEAD')
const status=()=>git('status','--porcelain','--untracked-files=normal')
const before=status()
assert(readFileSync('CHANGELOG.md','utf8').includes('## '+release.version+'\n')||readFileSync('CHANGELOG.md','utf8').includes('## '+release.version+'\r\n'))
run('git',['diff','--check','HEAD'])
for(const args of [['--check','gateway.mjs'],['--check','server.mjs'],['--test','test/*.test.mjs'],['lab/cli.mjs','all','2','auto','5','release'],['tools/smoke.mjs']])run(process.execPath,args)
assert.equal(git('rev-parse','HEAD'),head)
assert.equal(status(),before,'检查过程中工作区发生变化')
const report={release,head,verifiedAt:new Date().toISOString(),clean:!before,checks:['syntax','node-test','simulation','websocket-smoke']}
mkdirSync('.data',{recursive:true})
writeFileSync('.data/release-check.json',JSON.stringify(report,null,2))
console.log('本地检查通过',report)
if(before)console.warn('含未提交文件，当前结果不代表纯净提交。没有推送或部署。')
