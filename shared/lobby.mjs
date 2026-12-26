import {randomUUID} from 'node:crypto'
export const readiness=r=>({readySeats:r.players.map(p=>!!p.prepared),waitingNames:r.players.filter(p=>!p.prepared).map(p=>p.name),lobbyRev:r.lobbyRev??0})
export function lobby(r,i,cmd,rev,open=r.phase==='lobby'){
 if(cmd==='prepare'||cmd==='unprepare'){
  if(!open||!r.players[i]||rev!==(r.lobbyRev??0))throw Error('准备室已变化，请刷新后重试')
  r.players[i].prepared=cmd==='prepare'
  return true
 }
 if(cmd==='start'){
  if(!open||!r.players.every(p=>p.prepared))throw Error('请等待全员准备')
 }
 if(['configure','hosting','mode','cycles','shuffle','team','role','start','stop','again','abort','reset','rebuild','mod','random','undo'].includes(cmd)){
  for(const p of r.players)p.prepared=false
  r.lobbyRev=randomUUID()
 }
 if(cmd==='accept'&&r.swap){
  for(const k of [r.swap.from,r.swap.to])r.players[k].prepared=false
  r.lobbyRev=randomUUID()
 }
 return false
}

