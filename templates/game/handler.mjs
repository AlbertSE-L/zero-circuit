import {roomsHandler} from '../../shared/rooms.mjs'
import {offlineRoutes} from '../../shared/offline.mjs'
import {check,move,view} from './rules.mjs'
export const game='sample'
export function handler(dataDir,sweeps,allow){
 const root=import.meta.url
 const offline=offlineRoutes('/'+game+'/',new URL('./',root),['index.html','app.js','style.css','connection.js'],[])
 return roomsHandler(dataDir,sweeps,allow,{game,root,offline,limit:12,initPlayer:()=>({choice:null}),
  check,move,view,ruleVersion:1})
}
