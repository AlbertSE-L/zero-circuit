import {randomUUID} from 'node:crypto'
import {readiness} from '../../shared/lobby.mjs'
export function check(ok,message='操作已过期，请同步'){
 if(!ok)throw Error(message)
}
export function move(r,i,b){
 const host=i===(r.host??0)
 check(r.step===b.step)
 switch(b.cmd){
 case 'leave':
 case 'kick':{
  const j=b.cmd==='leave'?i:b.j
  check(Number.isInteger(j)&&r.players[j]&&(b.cmd==='leave'||host&&j!==i))
  r.players.splice(j,1)
  break
 }
 case 'stop':check(host);break
 case 'start':
  check(host&&r.phase==='lobby'&&r.players.length>=2,'房主开局，至少两人')
  r.phase='choose';r.step=randomUUID();return
 case 'choose':{
  const p=r.players[i]
  check(r.phase==='choose'&&p.choice==null&&[0,1].includes(b.value))
  p.choice=b.value
  if(r.players.every(x=>x.choice!=null)){
   r.phase='done';r.step=randomUUID()
  }
  return
 }
 default:throw Error('不支持此操作')
 }
 r.phase='lobby';r.step=randomUUID();r.swap=null;r.lobbyRev=randomUUID()
 for(const p of r.players){p.choice=null;p.prepared=false}
}
export function view(r,i){
 const {code,phase,v,step,swap}=r
 return {...readiness(r),code,phase,v,step,swap,host:r.host??0,me:i,
  players:r.players.map(p=>({name:p.name,submitted:p.choice!=null})),
  own:r.players[i].choice,total:phase==='done'?r.players.filter(p=>p.choice===1).length:null}
}
