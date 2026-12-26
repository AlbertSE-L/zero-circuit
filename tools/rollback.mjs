import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
const ref=process.argv[2]
if(!ref||!/^([0-9a-f]{7,40}|v\d+\.\d+\.\d+)$/.test(ref))throw Error('请传入已验证提交号或 vX.Y.Z 标签')
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',windowsHide:true}).trim()
const id=git('rev-parse','--verify',ref+'^{commit}')
const root=git('rev-parse','--show-toplevel')
const target=resolve(root,'..','hub-recovery-'+id.slice(0,10))
git('worktree','add','--detach',target,id)
console.log('已准备独立回退副本',target,'原工作区和存档未动。请使用独立端口和兼容的存档副本验证。')
