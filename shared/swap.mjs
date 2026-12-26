import {randomUUID} from 'node:crypto'
export function exchange(r,i,cmd,j,open=r.phase==='lobby'){
 if(['leave','kick','abort','rebuild','reset'].includes(cmd))r.swap=null
 if(cmd==='start'&&r.swap)throw Error('请先处理换座申请')
 if(!['swap','accept','cancel'].includes(cmd))return false
 const ps=r.players,x=r.swap,host=r.hostId?ps.findIndex(p=>p.id===r.hostId):r.host??0
 if(!open||!ps[i])throw Error('仅开局前可换座')
 if(cmd==='swap'){
  if(x||!Number.isInteger(j)||!ps[j]||i===j)throw Error('换座目标无效或已有申请')
  r.swap={from:i,to:j}
 }else{
  if(!x||!(i===x.to||cmd==='cancel'&&(i===x.from||i===host)))throw Error('换座申请已失效或无权处理')
  if(cmd==='accept'){
   const h=ps[host]
   ;[ps[x.from],ps[x.to]]=[ps[x.to],ps[x.from]]
   if(!r.hostId)r.host=ps.indexOf(h)
  }
  r.swap=null
 }
 if(r.step)r.step=randomUUID()
 return true
}
