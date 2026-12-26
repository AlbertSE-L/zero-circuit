import * as tb from './tb.mjs'
import {edition} from './editions.mjs'
import * as harbor from './rules.mjs'
import {announce,status} from './events.mjs'

const modules=new Map([
 ['trouble-brewing',tb],
 ['harbor',{...harbor,announce,status,limit:r=>r.fixed?8:15}]
])
export function engine(r){
 const info=edition(r.edition)
 const rules=modules.get(info.id)
 if(!info.active||!rules)throw Error('此版型仅供查阅，尚未开放建房')
 return rules
}
export function initialize(r,b){
 r.edition=edition(b.edition).id
 engine(r)
 if(r.edition==='trouble-brewing')r.hosting='human'
}
export function playerView(r,i){
 return {...engine(r).view(r,i),edition:edition(r.edition).id}
}
