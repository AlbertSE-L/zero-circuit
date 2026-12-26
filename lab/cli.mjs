import {batch} from './run.mjs'
import {capture,save} from './replay.mjs'
const [game='all',games='1',size='auto',restore='0',seed=String(Date.now()),limit='500',flag]=process.argv.slice(2)
console.log('seed',seed)
const rows=batch({game,games:Number(games),size:size==='auto'?undefined:Number(size),restoreEvery:Number(restore),limit:Number(limit)},(opts,i)=>{
 const record=capture(opts,seed+'#'+(i+1))
 if(record.failure||flag==='save')console.log(record.seed,'npm run replay --',save(record))
 if(record.failure)throw Error(record.failure.message)
 return record.result
})
console.table(rows.map(r=>({...r,results:JSON.stringify(r.results)})))
