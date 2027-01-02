import {HStack,fuzzyFilter,matchesKey,visibleWidth,truncateToWidth} from '@earendil-works/pi-tui'
import {theme} from '../theme/theme.js'
import {bench,activateTab} from '../../../extensions/workbench.js'
import {keyDisplayText} from './keybinding-hints.js'
const fg=(key,s)=>theme.fg(key,String(s))
const soft=s=>fg('muted',s),hi=s=>fg('accent',s)
const safe=s=>String(s??'').replace(/[\x00-\x1f\x7f-\x9f]/g,' ')
const cut=(s,n)=>n<1?'':truncateToWidth(s,n,'…')
const motion=()=>process.env.HYXEM_REDUCED_MOTION!=='1'&&!process.env.NO_COLOR
export function gutter(width){return width>=38?3:2}
export function settingGroups(items){
 const category=id=>/theme|color|image|border|padding|scroll|cursor|terminal|screen|animations|spinner|render|display/.test(id)?'Экран':
 /model|thinking|reason|compac|context|token|retry/.test(id)?'Модель':
 /key|input|editor|paste|enter|queue|follow|steer|autocomplete/.test(id)?'Ввод':'Система'
 for(const item of items)item.label=category(item.id)+'  ·  '+item.label
 return items.sort((a,b)=>category(a.id).localeCompare(category(b.id),'ru'))
}
export function sideLines(app,w){
 const cwd=app.sessionManager.getCwd().split(/[\\/]/).filter(Boolean).pop()||'Проект'
 const data=bench.files
 const out=[theme.bold(fg('text',safe(cwd))),soft(safe(app.footerDataProvider?.getGitBranch?.()||'Рабочая папка')),'',hi('Сеанс'),soft(bench.status||'Готов к работе')]
 const tasks=bench.steps
 out.push('',hi('План')+(tasks.length?soft('   '+tasks.filter(x=>x.done).length+'/'+tasks.length):''))
 if(!tasks.length)out.push(soft('/plan   Добавить шаги'))
 for(const s of tasks.slice(0,6))out.push((s.done?fg('success','✓ '):soft('○ '))+safe(s.text))
 if(tasks.length>6)out.push(soft('ещё '+(tasks.length-6)+'  ·  /plan'))
 out.push('',hi('Файлы')+soft('   '+data.length))
 let folder=''
 for(const f of data.slice(0,12)){
  const j=f.file.lastIndexOf('/'),dir=f.file.slice(0,j+1)
  if(folder!==dir && dir)out.push(soft(dir))
  folder=dir
  const tag=f.add==='-'?soft('бинарный'):fg('success','+'+f.add)+' '+fg('error','−'+f.del)
  const name=cut((dir?'  ':'')+safe(f.file.slice(j+1)),w-visibleWidth(tag)-5)
  out.push(name+' '.repeat(Math.max(1,w-4-visibleWidth(name+tag)))+tag)
 }
 if(!data.length)out.push(soft(bench.git===false?'Git недоступен':'Нет правок в Git'))
 if(data.length>12)out.push(soft('ещё '+(data.length-12)))
 out.push('',soft('/diff   Все изменения'),soft('/queue  Очередь'),soft('/stats  Расход токенов'))
 return out.map(line=>soft('│')+'  '+cut(line,w-4))
}
export function layout(app,root){
 bench.redraw=()=>{if(app.isInitialized)app.ui.requestRender()}
 const panel={invalidate(){},render:w=>sideLines(app,w)}
 return new HStack([{component:root,basis:0,grow:1,minSize:1},{component:panel,basis:34,shrink:0,visible:v=>bench.show&&v.width>=126&&v.height>=22&&!!app.session.state.messages?.length}])
}
export function tabs(header,w){
 header.tabHits=[]
 if(bench.tabs.length<2||w<40)return []
 let line=' '
 for(const tab of [...bench.tabs].sort((a,b)=>Number(b.pid===process.pid)-Number(a.pid===process.pid))){
  const s=' '+safe(tab.label)+' · '+tab.pid+' '
  const start=visibleWidth(line)
  if(start+visibleWidth(s)>w-1)break
  header.tabHits.push({start,end:start+visibleWidth(s),pid:tab.pid})
  line+=(tab.pid===process.pid?theme.bg('selectedBg',s):soft(s))+' '
 }
 return [line]
}
export function focusTab(header,x,y){
 const hit=y===0&&header.tabHits?.find(r=>x>=r.start&&x<r.end)
 if(!hit)return false
 activateTab(hit.pid).catch(()=>header.app.showWarning('Не удалось переключить окно. Используйте Alt+Tab.'))
 return true
}
export function compactTool(tool,width,render){
 if(tool.isPartial)tool.hxStart??=Date.now()
 else if(tool.hxStart!==undefined)tool.hxEnd??=Date.now()
 tool.hxCompact=false
 const result=render()
 if(width<48||tool.expanded||!result.length||tool.hideComponent||tool.result?.isError||tool.result?.content?.some(x=>x.type==='image')||!['read','edit','write','bash','grep','find','ls'].includes(tool.toolName))return result
 tool.hxCompact=true
 const title=({bash:'Команда',read:'Чтение',write:'Запись',edit:'Правка',grep:'Поиск',find:'Файлы',ls:'Каталог'})[tool.toolName]||tool.toolName
 const label=tool.isPartial?hi('● '):fg('success','✓ ')
 const path=safe(tool.args?.path||tool.args?.command||tool.args?.pattern||'')
 const right=soft('  '+(keyDisplayText('app.tools.expand')||'')+' детали')
 const elapsed=tool.hxEnd-tool.hxStart
 const bytes=tool.result?.content?.reduce((size,c)=>size+(c.type==='text'?Buffer.byteLength(c.text??''):0),0)
 const meta=[Number.isFinite(elapsed)&&elapsed>=0?elapsed+' мс':'',bytes?bytes+' Б':''].filter(Boolean).join('  ·  ')
 const text=cut(label+safe(title)+'   '+soft(path)+(meta?soft('   '+meta):''),width-visibleWidth(right)-5)
 return ['','  '+text+' '.repeat(Math.max(1,width-visibleWidth(text+right)-4))+right]
}
import {stripVTControlCharacters} from 'node:util'
import {CURSOR_MARKER} from '@earendil-works/pi-tui'
export function menuOverlay(ui,component,focus){
 let top=0
 return {
  get focused(){return focus.focused},
  set focused(value){if('focused' in focus)focus.focused=value},
  get wantsKeyRelease(){return focus.wantsKeyRelease},
  invalidate(){component.invalidate?.()},
  handleInput(data){return focus.handleInput?.(data)},
  handleMouse(event){return component.handleMouse?.({...event,y:event.y+top})},
  render(width){
   const height=Math.max(1,ui.terminal.rows)
   const lines=component.render(width)
   const active=lines.findIndex(line=>/^\s*[→┃❯›]/u.test(stripVTControlCharacters(line)))
   const cursor=lines.findIndex(line=>line.includes(CURSOR_MARKER))
   const index=active<0?Math.max(cursor,0):active
   top=Math.max(0,Math.min(index-Math.floor(height/2),lines.length-height))
   return lines.slice(top,top+height).map(line=>cut(line,width))
  }
 }
}
export function paletteKey(e,data){
 if(!e.hxApp)return false
 if(!e.picker && e.savedPaletteDraft && matchesKey(data,'escape') && !e.isShowingAutocomplete?.() && !e.getText()){
  e.setText(e.savedPaletteDraft);e.savedPaletteDraft=undefined;e.tui.requestRender();return true
 }
 if(matchesKey(data,'ctrl+p')){
  if(e.picker){e.picker.overlay?.hide();e.picker=null}
  else{
   e.picker={query:'',index:0,commands:e.hxApp.hxCommands||[],born:Date.now()}
   e.picker.overlay=e.tui.showOverlay?.({render:w=>palette(e,w),invalidate(){}},{anchor:'center',width:84,nonCapturing:true})
   if(motion())setTimeout(()=>e.tui.requestRender(),100).unref()
  }
  e.tui.requestRender()
  return true
 }
 const p=e.picker
 if(!p)return false
 if(matchesKey(data,'escape')||matchesKey(data,'ctrl+c'))e.picker=null
 else if(matchesKey(data,'up'))p.index=Math.max(0,p.index-1)
 else if(matchesKey(data,'down'))p.index=Math.min(Math.max(0,(p.rows?.length||0)-1),p.index+1)
 else if(matchesKey(data,'backspace')){p.query=Array.from(p.query).slice(0,-1).join('');p.index=0}
 else if(matchesKey(data,'enter')&&p.rows?.[p.index]){
  const name=p.rows[p.index].name
  e.picker=null
  if(e.getText()){e.savedPaletteDraft=e.getText();e.addToHistory(e.getText())}
  e.setText('/'+name+' ')
 }else if(!/[\x00-\x1f\x7f]/.test(data)){p.query=(p.query+data).slice(0,100);p.index=0}
 if(!e.picker)p.overlay?.hide()
 e.tui.requestRender()
 return true
}
export function palette(e,width){
 const p=e.picker,w=Math.min(width,84),space=' '.repeat(Math.floor((width-w)/2))
 const items=p.rows=fuzzyFilter(p.commands,p.query.replace(/^\//,''),x=>x.name+' '+(x.description||''))
 const n=Math.max(1,Math.min(10,e.tui.terminal.rows-10))
 const top=Math.max(0,Math.min(p.index-Math.floor(n/2),items.length-n))
 function row(text,active=false){
  const pad=Math.min(gutter(w),Math.floor(w/2))
  text=cut(text,w-2*pad)
  const inside=' '.repeat(pad)+text+' '.repeat(Math.max(0,w-pad-visibleWidth(text)))
  return space+theme.bg(active?'selectedBg':'customMessageBg',inside)
 }
 const tiny=e.tui.terminal.rows<7
 const lines=tiny?[]:[row(''),row((motion()&&Date.now()-p.born<90?soft:hi)('Команды   ')+safe(p.query)+'_'),row('')]
 items.slice(top,top+n).forEach((item,j)=>{
  if(w<40){lines.push(row('/'+safe(item.name),j+top===p.index));return}
  const left=cut('/'+safe(item.name),Math.floor(w*.4))
  lines.push(row(left+' '.repeat(Math.max(2,Math.floor(w*.4)+1-visibleWidth(left)))+soft(safe(item.description)),j+top===p.index))
 })
 if(!items.length)lines.push(row(soft('Нет совпадений')))
 if(!tiny)lines.push(row(''),row(soft(w>=55?'Enter  в редактор   Esc  назад    '+items.length+' команд':w>=26?'Enter выбор  Esc назад':w>=13?'Esc назад':'')))
 return lines
}
export function smooth(tui){
 if(typeof tui.routeWheel!=='function')return tui
 const wheel=tui.routeWheel.bind(tui)
 let timer,rest=0
 tui.routeWheel=(event,delta)=>{
  clearTimeout(timer)
  if(!motion()||Math.abs(delta)<=1){rest=0;return wheel(event,delta)}
  rest=Math.sign(delta)*Math.min(40,Math.abs(delta)+(Math.sign(rest)===Math.sign(delta)?Math.abs(rest):0))
  function frame(){
   const step=Math.sign(rest)*Math.ceil(Math.abs(rest)*.45)
   rest-=step
   wheel(event,step)
   if(rest)timer=setTimeout(frame,14).unref()
  }
  frame()
 }
 const stop=tui.stop.bind(tui)
 tui.stop=()=>{clearTimeout(timer);rest=0;return stop()}
 return tui
}
