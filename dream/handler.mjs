import {roomsHandler} from '../shared/rooms.mjs'
import {readdirSync} from 'node:fs'
import {offlineRoutes} from '../shared/offline.mjs'
import {check,move,view} from './rules.mjs'
export function dreamHandler(dataDir,sweeps,allow){
 const count=readdirSync(new URL('cards/',import.meta.url)).filter(x=>/^\d+\.webp$/.test(x)).length
 check(count>=78,'卡牌资源不完整')
 const offline=offlineRoutes('/dream/',new URL('./',import.meta.url),['index.html','app.js','style.css','connection.js','manifest.webmanifest','icon.svg'],Array.from({length:count},(_,i)=>'cards/'+i+'.webp'))
 return roomsHandler(dataDir,sweeps,allow,{game:'dream',root:import.meta.url,check,move,view,offline,count,limit:12,initPlayer:()=>({score:0,hand:[]})})
}
