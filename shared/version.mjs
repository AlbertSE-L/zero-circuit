import pkg from '../package.json' with {type:'json'}
export const release=Object.freeze({
 version:pkg.version, protocol:1, save:1,
 rules:Object.freeze({circuit:1,gang:1,avalon:1,dream:1,cipher:1,harbor:1,'trouble-brewing':1,rose:1})
})
export function stamp(room,game,ruleVersion){
 const key=game==='harbor'?room.edition??game:game
 const rules=ruleVersion??release.rules[key]
 if(!Number.isInteger(rules))throw Error('未登记的规则版本')
 const old=room.format
 if(old!==undefined&&(old.game!==key||old.save!==release.save||old.rules!==rules))throw Error('存档版本不兼容，已停止读写')
 room.format={game:key,save:release.save,rules,app:release.version}
 return room
}
