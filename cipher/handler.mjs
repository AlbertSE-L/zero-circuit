import {roomsHandler} from '../shared/rooms.mjs'
import {offlineRoutes} from '../shared/offline.mjs'
import {check,move,view,initPlayer} from './rules.mjs'
export function cipherHandler(dataDir,sweeps,allow){
 const offline=offlineRoutes('/cipher/',new URL('./',import.meta.url),['index.html','app.js','style.css','connection.js'],[])
 return roomsHandler(dataDir,sweeps,allow,{game:'cipher',root:import.meta.url,check,move,view,offline,limit:16,initPlayer})
}
