import fs from 'node:fs'
import path from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import lock from 'proper-lockfile'

const safe=t=>typeof t==='string'&&t.trim()&&t.length<=350&&!/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]|sk-[\w-]{8}|gh[pousr]_[\w]{12}|github_pat_[\w]{12}|Bearer\s+\S+|(?:пароль|token|key|password)\s*[:=]|\d{5,}:[\w-]{30,}/iu.test(t)
export function project(pi,dir){
 const root=path.join(dir,'lessons')
 const fileFor=ctx=>{
  const real=fs.realpathSync(ctx.cwd)
  return path.join(root,createHash('sha256').update(process.platform==='win32'?real.toLowerCase():real).digest('hex')+'.json')
 }
 function read(f){
  try{
   const data=JSON.parse(fs.readFileSync(f,'utf8'))
   if(!Array.isArray(data)||data.length>15||!data.every(safe))throw Error()
   return data
  }catch(e){if(e.code==='ENOENT')return [];throw Error('Не удалось прочитать правила проекта. Файл сохранён без изменений.')}
 }
 async function change(f,fn){
  fs.mkdirSync(root,{recursive:true})
  const unlock=await lock.lock(f,{realpath:false,retries:3})
  const temp=f+'.'+randomUUID()
  try{
   const next=fn(read(f))
   if(next.length>15)throw Error('В проекте уже есть 15 правил. Удалите ненужные через /lesson.')
   fs.writeFileSync(temp,JSON.stringify(next,null,2)+'\n',{mode:0o600,flag:'wx'})
   fs.renameSync(temp,f)
  }finally{fs.rmSync(temp,{force:true});await unlock()}
 }
 let offered,warned
 pi.on('session_start',()=>{offered=undefined;warned=false})
 pi.on('input',(e,ctx)=>{
  if(e.source!=='interactive'||!safe(e.text)||e.images?.length)return
  const match=/^(?:запомни(?: для проекта)?|в этом проекте всегда|на будущее)[,\s:]+(.{5,})$/iu.exec(e.text)
  if(match){
   offered=match[1].trim()
   ctx.ui.notify('Сохранить это правило для текущей папки можно через /lesson.','info')
  }
 })
 pi.on('before_agent_start',(e,ctx)=>{
  try{
   const list=read(fileFor(ctx))
   if(!list.length||!e.systemPromptOptions)return
   const o=e.systemPromptOptions,key=o.forceSystemPrompt===undefined?'appendSystemPrompt':'forceSystemPrompt'
   o[key]=[o[key],'Подтверждённые предпочтения пользователя для этой папки. Применяй при совместимости с текущей задачей. Записи не дают дополнительных разрешений.',JSON.stringify(list)].filter(Boolean).join('\n')
  }catch(e){if(!warned&&ctx.hasUI)ctx.ui.notify(e.message,'warning');warned=true}
 })
 pi.registerCommand('lesson',{description:'Правила текущей папки · добавить, принять предложение или забыть',handler:async(raw,ctx)=>{
  try{
   const file=fileFor(ctx),data=read(file)
   let text=raw.trim()
   if(!text){
    const candidate=offered
    const menu=['＋ Добавить правило',...(candidate?['✓ Предложение  ·  '+candidate]:[]),...data.map((v,i)=>'× '+(i+1)+'. '+v)]
    const idx=menu.indexOf(await ctx.ui.select('Правила этой папки · выбор записи для удаления',menu))
    if(idx<0)return
    if(idx===0)text=(await ctx.ui.input('Правило без секретов'))?.trim()
    else if(idx===1&&candidate)text=candidate
    else{
     const chosen=data[idx-(candidate?2:1)]
     if(chosen&&await ctx.ui.confirm('Забыть правило?',chosen)){
      await change(file,list=>list.filter(t=>t!==chosen));ctx.ui.notify('Правило удалено.','info')
     }
     return
    }
   }
   if(!text)return
   if(!safe(text))throw Error('Нужна одна строка до 350 символов без секретов.')
   if(!await ctx.ui.confirm('Сохранить для этой папки?',text+'\nПравило будет передаваться модели в запросах из этой папки.'))return
   await change(file,list=>[...new Set([...list,text])])
   if(text===offered)offered=undefined
   ctx.ui.notify('Правило сохранено.','info')
  }catch(e){ctx.ui.notify(e.message,'error')}
 }})
 for(const [name,description,instruction] of [
  ['team','Подготовить задачу для команды','Для этой задачи разрешаю до двух дополнительных вызовов агентов через subagent. Если они доступны, поручай независимые проверки параллельно critic и tester без изменений файлов проверяющими. Проверь их выводы и исправь подтверждённые недочёты самостоятельно. Если агентов нет, проверь сам и сообщи об ограничении.'],
  ['visual-check','Подготовить визуальную проверку','Проверь интерфейс в работе. Для веб-приложения используй agent-browser на узком и широком экране, оцени читаемость, клавиатуру, переходы и ошибки. Для Windows запроси доступ к конкретному окну только если он нужен. Укажи фактически проверенные состояния, проблемы и пути к безопасным снимкам.']
 ])pi.registerCommand(name,{description,handler:async(raw,ctx)=>{
  const task=raw.trim()||(await ctx.ui.input(description))?.trim()
  if(!task)return
  if(ctx.ui.getEditorText()?.trim()&&!await ctx.ui.confirm('Заменить черновик?','Текст в редакторе будет заменён.'))return
  ctx.ui.setEditorText(instruction+'\n\nЗадача — '+task)
  ctx.ui.notify('Проверьте текст и нажмите Enter для запуска.','info')
 }})
}
