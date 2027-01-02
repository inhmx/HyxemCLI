import hub from './hyxem-hub.js'
import {getAgentDir} from '../config.js'
import {quality} from '../hyxem-setup.js'
import {desktop} from './desktop.js'
import {pilot} from './pilot.js'
import {telegram} from './telegram.js'
import {studio} from './studio.js'
import {project} from './project.js'
import {workbench} from './workbench.js'
import {undo} from './undo.js'
import {controls} from './control.js'
import {jobs} from './jobs.js'
import {indexer} from './indexer.js'

export default function suite(pi){
 if(globalThis.hxRelay){
  pi.on('agent_start',()=>globalThis.hxRelay.start())
  pi.on('agent_settled',()=>globalThis.hxRelay.end())
}
 const dir=getAgentDir(),handlers=new Map()
 const ui=Object.create(pi)
 Object.defineProperty(ui,'registerCommand',{value:(name,options)=>{
  handlers.set(name,options.handler)
  return pi.registerCommand(name,options)
 }})
 const stopDesktop=desktop(ui)
 let remote
 const control=pilot(ui,dir,()=>{remote?.cancelPending();stopDesktop()})
 studio(ui,dir)
 project(ui,dir)
 workbench(ui)
 undo(ui)
 controls(ui)
 jobs(ui,dir)
 indexer(ui)
 remote=telegram(ui,control)
 const menu=[
  ['Режим работы','mode'],['Файлы проекта','files'],['Компактный вид','compact-ui'],['История Git','timeline'],['Проверки проекта','verify'],['Изолированная копия','sandbox'],
  ['Внешний вид','look'],['Задать цель','goal'],['Автопилот','pilot'],['Очередь','queue'],['Вернуть прерванную задачу','recover'],
  ['Управление окном Windows','computer'],['Снимок окна','screen'],['Пульт Telegram','telegram'],
  ['Итоги работы','report'],['Правила проекта','lesson'],['Команда агентов','team'],['Визуальная проверка','visual-check'],
  ['Экономия контекста','eco'],['Остановить работу','stop']
 ]
 hub(pi,menu.map(([label,name])=>[label+'  /'+name,ctx=>handlers.get(name)('',ctx)]))
 // Extensions may provide a replacement prompt instead of Pi's appended defaults.
 pi.on('before_agent_start',e=>{
  const opts=e.systemPromptOptions
  if(!opts)return
  const field=opts.forceSystemPrompt===undefined?'appendSystemPrompt':'forceSystemPrompt'
  if(!e.message?.customType)opts[field]=[opts[field],'Перед сложной многофайловой правкой используй project_search с пустой строкой и именем целевого модуля, если доступно. Проверь реальные импорты и потребителей. После правок посмотри итоговый diff и проверь изменённые пути и пограничный случай подходящими локальными проверками. Исправь обнаруженные регрессии и повтори проверку.'].filter(Boolean).join('\n')
  if(!(opts[field]||'').includes(quality))opts[field]=[opts[field],quality].filter(Boolean).join('\n\n')
 })
}
