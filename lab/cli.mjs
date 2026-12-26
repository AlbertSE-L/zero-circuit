import {batch} from './run.mjs'
const [game='all',games='1',size='auto',restore='0']=process.argv.slice(2)
const rows=batch({game,games:Number(games),size:size==='auto'?undefined:Number(size),restoreEvery:Number(restore)})
console.table(rows.map(r=>({...r,results:JSON.stringify(r.results)})))
