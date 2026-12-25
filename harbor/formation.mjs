// Original harbor crews. Keep the original eight-seat crew at eight.
export const extra=['望楼员','巡岸员','报时员','夜航员','逐浪客','雾笛手','暗礁客']
export const tips=['每夜知道存活暗方人数。','每夜知道最近的顺时针存活邻座是否属于暗方。','每夜知道上一日是否有暗方投给被放逐者。','每夜知道暗方是否相邻（仅看存活座位）。','明方。放逐你会额外失去一盏灯。','暗方。你在场时，测光员也会把你读作亮。','暗方。每夜获知巡堤人是否仍在场。']
export function crew(n){
 if(n<5||n>15||!Number.isInteger(n))throw Error('需要 5–15 位玩家')
 const deck=[1,2,3,6,7]
 if(n>=6)deck.push(5)
 if(n>=7)deck.push(0)
 if(n>=8)deck.push(4)
 if(n>=9)deck.push(8)
 if(n>=10)deck.push(13)
 if(n>=11)deck.push(9)
 if(n>=12)deck.push(12)
 if(n>=13)deck.push(10)
 if(n>=14)deck.push(14)
 if(n>=15)deck.push(11)
 return deck
}
