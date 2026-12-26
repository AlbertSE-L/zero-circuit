// Only gameplay draws use this module. Seat credentials, IDs and storage stay on node:crypto.
import {AsyncLocalStorage} from 'node:async_hooks'
import {randomInt as secureDraw} from 'node:crypto'
const scope=new AsyncLocalStorage()
export const withDraws=(draw,run)=>scope.run(draw,run)
export function randomInt(max){
 const draw=scope.getStore()
 if(!draw)return secureDraw(max)
 if(!Number.isSafeInteger(max)||max<=0)throw RangeError('抽取范围无效')
 return Math.floor(draw()*max)
}
