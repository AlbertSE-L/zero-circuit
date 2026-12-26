import {randomUUID} from 'node:crypto'
export function status(p,night){
 const drunk=p.role===5
 const poisoned=p.poisonedOn===night&&night>0
 return {drunk,poisoned,active:!p.dead&&!drunk&&!poisoned}
}
export function event(r,type,details={}){
 r.events??=[]
 r.events.push({seq:r.events.length+1,night:r.night,type,...details})
}
export function death(r,i,cause){
 if(r.players[i].dead)return false
 r.players[i].dead=true
 event(r,'death',{seat:i,cause})
 return true
}
// The desk only relays public declarations. Only the server can apply effects.
export function announce(r,{step,actor,target,kind}){
 if(!['day','nominate'].includes(r.phase)||!step||r.step!==step)throw Error('行动已过期或当前不能声明')
 if(![actor,target].every(i=>Number.isInteger(i)&&r.players[i]&&!r.players[i].dead)||actor===target)throw Error('请选择两位不同的存活玩家')
 if(!['escort','question'].includes(kind))throw Error('未知公共行动')
 if(r.events?.some(e=>e.type==='public'&&e.night===r.night&&e.actor===actor&&e.kind===kind))throw Error('本轮已登记该声明')
 const p=r.players[actor]
 const message=(actor+1)+'号'+(kind==='escort'?'声明为'+(target+1)+'号点亮引航灯':'公开质疑'+(target+1)+'号')
 if(kind==='escort'&&p.role===19&&!p.used){
  p.used=true
  if(status(p,r.night).active)r.escort={target,night:r.night+1}
 }
 event(r,'public',{actor,target,kind,message})
 r.log.push('第'+r.night+'轮 · '+message)
 r.step=randomUUID()
}

