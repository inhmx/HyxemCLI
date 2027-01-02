// Primary, secondary, selection, prompt, code strings; fixed accent across effort levels.
const palettes={
 violet:['#bb9aff','#8ebeff','#362850','#231d34','#98dfca'],
 ocean:['#65d6f5','#8daaff','#163c56','#102534','#88e0c0'],
 emerald:['#67e2b2','#8fd6f4','#164237','#112a24','#c0e8a4'],
 crimson:['#ff839c','#efac93','#57293b','#321d2b','#fecb9a'],
 amber:['#ffc270','#ec9473','#533b20','#332519','#e5dc9a'],
 frost:['#c0deff','#9be2e2','#30465e','#1c2938','#c5e0bb'],
 mono:['#ededf0','#c7c7cf','#3a3b40','#252629','#d1d1d4']
}
module.exports=base=>Object.entries(palettes).map(([id,[accent,blue,select,prompt,str]])=>{
 const t=structuredClone(base)
 t.name='hyxem-'+id
 t.vars={...t.vars,text:'#edeaf7',violet:accent,blue,blueBg:select,muted:'#aaa8be',green:'#82dab3',red:'#ff889b',yellow:'#f5c27c'}
 Object.assign(t.colors,{border:accent,borderAccent:accent,borderMuted:'#79758f',dim:'#918da7',thinkingText:'muted',
   userMessageBg:prompt,customMessageBg:prompt,toolPendingBg:'#201f2b',toolSuccessBg:'#152923',toolErrorBg:'#341e2b',
   mdHeading:accent,syntaxKeyword:accent,syntaxFunction:blue,syntaxString:str,syntaxVariable:'text',syntaxNumber:'#edb695',
   scrollbarTrack:prompt,scrollbarThumb:accent,searchMatchBg:select,searchMatchText:'text'})
 for(const k in t.colors)if(/^thinking(?!Text)/.test(k))t.colors[k]=accent
 if(id==='mono'){
   Object.assign(t.vars,{text:'#ededed',muted:'#aaaaaa',green:'#e4e4e4',yellow:'#cccccc',red:'#ffffff'})
   Object.assign(t.colors,{dim:'#969696',borderMuted:'#757575',toolPendingBg:'#1f1f1f',toolSuccessBg:'#242424',toolErrorBg:'#393939',syntaxNumber:'#dddddd',bashMode:'#eeeeee'})
 }
 t.export={pageBg:'#11101a',cardBg:prompt,infoBg:select}
 return t
})
