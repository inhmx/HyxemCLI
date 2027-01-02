import fs from 'node:fs'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {execFile} from 'node:child_process'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {truncateToWidth} from '@earendil-works/pi-tui'
import lock from 'proper-lockfile'

const helper=fileURLToPath(new URL('./HyxemTools.exe',import.meta.url))
const clean=value=>String(value??'').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,' ').slice(0,120)
const themes={violet:'Фиолетовый',ocean:'Глубокий океан',emerald:'Изумруд',crimson:'Кармин',amber:'Янтарь',frost:'Иней',mono:'Монохром'}
const labels={read:'Чтение',write:'Запись',edit:'Правка',grep:'Поиск',find:'Поиск файлов',ls:'Каталог',bash:'Терминал',powershell:'PowerShell',desktop_control:'Окно Windows',tool_search:'Поиск инструмента',subagent:'Агенты'}
const time=n=>n>=60?Math.floor(n/60)+' мин '+n%60+' с':n+' с'
const count=n=>Number(n||0).toLocaleString('ru-RU')
const duration=s=>time(Math.max(0,Math.floor(((s.end||Date.now())-s.start)/1000)))
const defaults={motion:true,panel:true,toast:true,brief:true,eco:false}
const format=(s,long=false)=>{
 const base=[s.result||'Работа',duration(s),'Действий '+s.done+(s.errors?' · ошибок '+s.errors:''),s.files.size?'Файлов '+s.files.size:'',s.tokens?count(s.tokens)+' ток.':'']
 if(s.cost>0&&s.costKnown)base.push('≈ $'+s.cost.toFixed(4))
 if(long&&(!s.costKnown||s.cost<=0))base.push('Стоимость неизвестна')
 return base.filter(Boolean).join('  ·  ')
}
export function activity(s,width,theme) {
 const line=(tag,text)=>truncateToWidth('  '+theme.fg('accent',tag)+'  '+theme.fg('muted',text),Math.max(1,width-2),'…')
 const tools=Array.from(s.running.values()),agents=tools.flatMap(x=>x.names)
 const rows=['',line('◆',tools.length?tools.map(x=>x.label).join('  ·  ')+(s.done?'   ·   завершено  '+s.done:''):('Завершено   ·   действий  '+s.done+(s.errors?'   Ошибок  '+s.errors:'')))]
 if(agents.length){
  const frames=['⠋','⠙','⠹','⠸','⠼','⠴','⠦','⠧','⠇','⠏']
  const still=process.env.HYXEM_REDUCED_MOTION==='1'||process.env.NO_COLOR
  const items=agents.slice(0,5).map((name,i)=>(still?'•':frames[(Math.floor(Date.now()/130)+i*2)%frames.length])+' '+name)
  rows.push(line('└',items.join('   ')+(agents.length>5?'  +'+(agents.length-5):'')))
 }
 return rows
}
export function compactHistory(messages){
 let history=0,changed=false
 const copy=messages.slice()
 for(let i=copy.length-1;i>=0;i--){
  const m=copy[i]
  if(m.role!=='toolResult'||++history<=5||m.isError||!['bash','powershell','read','grep','find','ls'].includes(m.toolName)||!Array.isArray(m.content))continue
  let shortened=false
  const content=m.content.map(part=>{
   if(part.type!=='text'||part.text.length<=8000)return part
   changed=shortened=true
   return {...part,text:part.text.slice(0,1800)+'\n[… Старый вывод сокращён для экономии контекста. Если нужны детали, запроси их заново. …]\n'+part.text.slice(-1800)}
  })
  if(shortened)copy[i]={...m,content}
 }
 if(changed)return {messages:copy}
}
function validTools(e){
 const a=e.args||{}, names=[]
 if(/subagent|delegate|agent_team/.test(e.toolName)){
   const list=Array.isArray(a.tasks)?a.tasks:Array.isArray(a.chain)?a.chain:[a]
   for(const v of list.slice(0,24))names.push(clean(v?.agent||v?.name||'агент').slice(0,32))
 }
 const file=['write','edit','read'].includes(e.toolName)&&typeof a.path==='string'?a.path:undefined
 const label=(labels[e.toolName]||clean(e.toolName))+(file?'  '+clean(path.basename(file)):'')
 return {label,names,file}
}
export function studio(pi,dir){
 const prefs=path.join(dir,'hyxem-ui.json')
 const read=()=>{
  try{
   const v=JSON.parse(fs.readFileSync(prefs,'utf8'))
   if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(defaults).some(k=>k in v&&typeof v[k]!=='boolean'))throw Error()
   return {...defaults,...v}
  }catch(e){if(e.code==='ENOENT')return {...defaults};throw Error('Проверьте hyxem-ui.json. Файл сохранён без изменений.')}
 }
 const external=process.env.HYXEM_REDUCED_MOTION
 let prefsNow={...defaults},s,last
 const motion=()=>{if(external!==undefined)process.env.HYXEM_REDUCED_MOTION=external
  else if(!prefsNow.motion)process.env.HYXEM_REDUCED_MOTION='1'
  else delete process.env.HYXEM_REDUCED_MOTION}
 try{prefsNow=read();motion()}catch{}
 let pulse
 function clearPulse(){clearInterval(pulse);pulse=undefined}
 const hide=ctx=>{clearPulse();ctx.ui.setWidget('hx-live',undefined)}
 function paint(ctx){
  if(!ctx.hasUI||ctx.mode!=='tui')return
  const current=s
  if(!current||!prefsNow.panel)return hide(ctx)
  clearPulse()
  ctx.ui.setWidget('hx-live',(ui,theme)=>{
   let timer
   if(ui.requestRender && prefsNow.motion && process.env.HYXEM_REDUCED_MOTION!=='1' && !process.env.NO_COLOR &&
      [...current.running.values()].some(t=>t.names.length)){
    timer=pulse=setInterval(()=>ui.requestRender(),130)
    timer.unref()
   }
   return {render:width=>activity(current,width,theme),invalidate(){},dispose(){clearInterval(timer)}}
  })
 }
 async function toggle(k,value,ctx){
  fs.mkdirSync(dir,{recursive:true})
  const unlock=await lock.lock(prefs,{realpath:false,retries:3})
  const tmp=prefs+'.'+randomUUID()
  try{
   const state=read()
   state[k]=value??!state[k]
   fs.writeFileSync(tmp,JSON.stringify(state,null,2)+'\n',{mode:0o600,flag:'wx'})
   fs.renameSync(tmp,prefs)
   prefsNow=state
   motion()
   paint(ctx)
  }finally{fs.rmSync(tmp,{force:true});await unlock()}
 }
 const command=(name,description,fn)=>pi.registerCommand(name,{description,handler:async(args,ctx)=>{
  try{await fn(args.trim(),ctx)}catch(e){ctx.ui.notify(e.message,'error')}
 }})
 command('look','Темы, движение, ход работы и оповещения Windows',async(arg,ctx)=>{
  const choices={theme:'Цветовая тема',motion:'Анимации',panel:'Ход работы и агенты',brief:'Итоги работы',toast:'Оповещения Windows от 30 с',eco:'Экономия контекста'}
  if(!arg){
   const menu=Object.entries(choices).map(([k,v])=>k==='theme'?v+'  ›':v+'   ·   '+(prefsNow[k]?'вкл':'выкл'))
   arg=Object.keys(choices)[menu.indexOf(await ctx.ui.select('Внешний вид и работа',menu))]
   if(!arg)return
  }
  if(arg==='theme'){
   arg=Object.keys(themes)[Object.values(themes).indexOf(await ctx.ui.select('Тема HyxemCLI',Object.values(themes)))]
   if(!arg)return
  }
  if(Object.hasOwn(themes,arg)){
   const result=ctx.ui.setTheme('hyxem-'+arg)
   if(!result.success)throw Error('Не найдена тема. Проверьте папку themes в профиле.')
   return ctx.ui.notify('Тема  ·  '+themes[arg],'info')
  }
  const [key,v,extra]=arg.split(/\s+/)
  if(!Object.hasOwn(defaults,key)||extra||v&&!['on','off'].includes(v))throw Error('Откройте /look для выбора параметра.')
  await toggle(key,v?v==='on':undefined,ctx)
  ctx.ui.notify(choices[key]+'  ·  '+(prefsNow[key]?'вкл':'выкл')+(key==='motion'&&external==='1'?'  ·  ограничение HYXEM_REDUCED_MOTION':''),'info')
 })
 command('eco','Сокращать старый вывод в запросах · on / off',async(arg,ctx)=>{
  if(arg&&!['on','off'].includes(arg))throw Error('Используйте /eco on или /eco off.')
  if(!arg){
   const values=['Включить','Выключить']
   const i=values.indexOf(await ctx.ui.select('Сокращать длинный старый вывод чтения, поиска и терминала. Последние пять результатов и история на диске сохраняются.',values))
   if(i<0)return
   arg=i?'off':'on'
  }
  await toggle('eco',arg==='on',ctx)
  ctx.ui.notify('Экономия контекста  ·  '+(prefsNow.eco?'вкл':'выкл'),'info')
 })
 command('report','Подробности текущей или последней задачи',async(_arg,ctx)=>{
  const summary=s||last
  if(!summary)return ctx.ui.notify('В этой сессии ещё нет выполненных задач.','info')
  const rows=[format(summary,true),...Array.from(summary.totals,([k,v])=>'  '+clean(labels[k]||k)+'  × '+v)]
  if(summary.files.size)rows.push('Записано через edit и write',...Array.from(summary.files).slice(0,18).map(file=>{
   const url=pathToFileURL(file).href
   if(!process.env.WT_SESSION||ctx.mode!=='tui')return '  '+url
   return '  \x1b]8;;'+url+'\x1b\\'+clean(path.relative(ctx.cwd,file))+'\x1b]8;;\x1b\\'
  }))
  ctx.ui.notify(rows.join('\n'),'info')
 })
 pi.on('session_start',(_e,ctx)=>{
  last=s=undefined
  try{prefsNow=read();motion()}catch(e){if(ctx.hasUI)ctx.ui.notify(e.message,'warning')}
 })
 pi.on('session_shutdown',(_e,ctx)=>{if(ctx.hasUI&&ctx.mode==='tui')hide(ctx);last=s=undefined})
 pi.on('context',e=>prefsNow.eco?compactHistory(e.messages):undefined)
 pi.on('agent_start',()=>{s??={start:Date.now(),running:new Map(),totals:new Map(),files:new Set(),tokens:0,cost:0,costKnown:true,errors:0,done:0}})
 pi.on('tool_execution_start',(e,ctx)=>{if(s){s.running.set(e.toolCallId,validTools(e));paint(ctx)}})
 pi.on('tool_execution_end',(e,ctx)=>{
  if(!s)return
  const tool=s.running.get(e.toolCallId)
  if(e.isError)s.errors++
  else if(tool?.file&&['edit','write'].includes(e.toolName))s.files.add(path.resolve(ctx.cwd,tool.file))
  s.done++;s.totals.set(e.toolName,(s.totals.get(e.toolName)||0)+1)
  s.running.delete(e.toolCallId)
  paint(ctx)
 })
 pi.on('message_end',({message:m})=>{
  if(!s||m.role!=='assistant')return
  s.stop=m.stopReason
  const u=m.usage
  if(!u){s.costKnown=false;return}
  s.tokens+=u.totalTokens??((u.input||0)+(u.output||0)+(u.cacheRead||0)+(u.cacheWrite||0))
  s.cost+=u.cost?.total||0
  if(!u.cost?.total)s.costKnown=false
 })
 pi.on('agent_settled',(event,ctx)=>{
  if(!s)return
  const done=last=s
  s=undefined
  done.end=Date.now()
  done.result=event.aborted||done.stop==='aborted'?'Прервано':done.stop==='error'?'Ошибка':done.stop==='length'?'Достигнут лимит':done.stop==='stop'?'Завершено':'Остановлено'
  if(!ctx.hasUI||ctx.mode!=='tui')return
  hide(ctx)
  const elapsed=done.end-done.start
  if(prefsNow.brief&&(done.done>=3||elapsed>=20000))ctx.ui.notify(format(done),'info')
  if(prefsNow.toast&&process.platform==='win32'&&elapsed>=30000&&done.result!=='Прервано'){
   const child=execFile(helper,[done.result==='Завершено'?'notify':'failed'],{windowsHide:true,timeout:12000},()=>{})
   child.unref()
  }
 })
}
