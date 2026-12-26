// Only public metadata belongs here. Existing saves without an edition predate the registry.
export const defaultEdition='harbor'
export const editions=[
 {id:'harbor',title:'暮港信标 · 原创变体',active:true,description:'5–15 人 · 自动、真人或 AI 会话主持'},
 {id:'trouble-brewing',title:'暗流涌动 · 标准版',active:true,description:'5–15 人 · 测试版 · 需独立真人或 AI 会话主持，不含旅行者',links:[
 ['官方角色表','https://wiki.bloodontheclocktower.com/Trouble_Brewing'],
 ['规则讲解','https://wiki.bloodontheclocktower.com/Rules_Explanation'],
 ['开局准备','https://wiki.bloodontheclocktower.com/Setup'],
 ['说书人建议','https://wiki.bloodontheclocktower.com/Storyteller_Advice']]}
]
export function edition(id=defaultEdition){
 const info=editions.find(x=>x.id===id)
 if(!info)throw Error('未知版型，请更新客户端')
 return info
}
