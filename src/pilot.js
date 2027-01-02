import fs from 'node:fs'
import path from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import lockfile from 'proper-lockfile'

const policy='Перфекционист включён всегда. Отвечай прямо на простые вопросы. Для существенных задач самостоятельно пройди от условий приёмки до результата. Проверь основной сценарий и вероятный сбой, критически оцени результат, исправь и перепроверь найденное. Не расширяй разрешения. Перед необратимыми, внешними или платными действиями убедись, что есть явное согласие. Не повторяй действие с неизвестным исходом. При реальном блокере остановись и объясни его. Не заявляй о непроверенном.'
const recovery='Восстановление прерванной работы. Сначала сверь историю и фактическое состояние. Не повторяй выполненное. Если исход внешнего, необратимого или платного действия неизвестен, остановись и запроси подтверждение. Продолжи только оставшуюся безопасную часть.\n\n'
const reviewType='hyxem-pilot-review'
const preview=s=>s.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]+/g,' ').slice(0,90)
const secret=/sk-[\w-]{12}|gh[pousr]_[\w]{15}|github_pat_[\w]{12}|Bearer\s+\S+|(?:пароль|token|key|password|секрет|токен)\s*[:=]\s*\S+|\d{7,}:[\w-]{30,}|-----BEGIN .*PRIVATE KEY/i
const valid=s=>typeof s==='string'&&s.trim().length>0&&s.length<=12000&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(s)&&!secret.test(s)
const blank=()=>({version:1,items:[],current:null,owner:null,paused:false})
const check=q=>{
 if(q?.version!==1||!Array.isArray(q.items)||q.items.length>50||!q.items.every(valid)||
    (q.current!==null&&!valid(q.current))||typeof q.paused!=='boolean'||
    (q.owner!==null&&(!Number.isSafeInteger(q.owner?.pid)||q.owner.pid<1||typeof q.owner.id!=='string')))
  throw Error('Неверный формат очереди.')
 return q
}
const foreign=(q,id)=>{
 if(!q.owner||q.owner.id===id)return false
 try{process.kill(q.owner.pid,0);return true}catch(e){return e.code!=='ESRCH'}
}
function recoveryDraft(text){
 while(text.startsWith(recovery))text=text.slice(recovery.length)
 return recovery+text
}
const interrupted=ctx=>{
 // Rely on the native transcript for manual prompts, never persist a second copy.
 const branch=ctx.sessionManager?.getBranch?.()||[]
 for(let i=branch.length-1;i>=0;i--){
  const entry=branch[i]
  if(entry.type==='custom_message'&&entry.customType===reviewType)return
  const m=entry.message
  if(m?.role==='assistant'&&m.stopReason==='stop')return
  if(m?.role==='user'){
   if(typeof m.content==='string')return m.content
   if(m.content?.every(c=>c.type==='text'))return m.content.map(c=>c.text).join('\n')
   return
  }
 }
}

export function pilot(pi,dir,stopDesktop=()=>{}){
 let goal
 const goalType='hyxem-goal'
 function endGoal(ctx){
  if(goal)ctx?.ui?.setStatus?.('hx-goal',undefined)
  goal=undefined
 }
 let owner=randomUUID(),file,budget=0,run,dispatch,cancelled,armed=false
 let autoReview=true
 const say=(ctx,text,type='info')=>ctx.ui.notify(text,type)
 const target=ctx=>{
  let cwd=fs.realpathSync.native(ctx.cwd)
  if(process.platform==='win32')cwd=cwd.toLowerCase()
  return path.join(dir,'pilot',createHash('sha256').update(cwd).digest('hex')+'.json')
 }
 function load(){
  try{return check(JSON.parse(fs.readFileSync(file,'utf8')))}
  catch(e){
   if(e.code==='ENOENT')return blank()
   throw Error('Не удалось прочитать очередь проекта. Файл сохранён без изменений.')
  }
 }
 function edit(fn){
  fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700})
  let release
  try{release=lockfile.lockSync(file,{realpath:false})}
  catch{throw Error('Очередь занята. Повторите команду.')}
  const tmp=file+'.'+randomUUID()
  try{
   const q=load()
   if(foreign(q,owner))throw Error('Очередь открыта в другом окне HyxemCLI.')
   if(q.owner&&q.owner.id!==owner){q.owner=null;q.paused=true}
   fn(q)
   if(!q.current&&!q.items.length&&!q.paused)q.owner=null
   fs.writeFileSync(tmp,JSON.stringify(check(q)),{flag:'wx',mode:0o600,flush:true})
   fs.renameSync(tmp,file)
   return q
  }finally{try{fs.rmSync(tmp,{force:true})}finally{release()}}
 }
 function ensure(ctx){
  if(!file)file=target(ctx)
  if(file!==target(ctx))throw Error('Проект изменился. Откройте очередь в нужном проекте.')
 }
 function status(ctx){
  ensure(ctx)
  const q=load()
  const phase=foreign(q,owner)?'другое окно':q.current&&!armed?'прервано':q.paused||(!armed&&q.items.length)?'пауза':q.current?'работает':'готова'
  const agent=run?.cancelled?'остановка':run?.review?'ревью':run||dispatch||ctx.isIdle?.()===false?'работает':'ожидает'
  return 'Агент · '+agent+(goal?' · этап '+goal.step+'/'+goal.limit:'')+'\nПерфекционист включён · '+(autoReview?'авторевью правок':'ревью осталось '+budget)+' · очередь '+phase+' · ожидают '+q.items.length
 }
 const claim=q=>{q.owner={id:owner,pid:process.pid}}
 const busy=ctx=>!ctx.isIdle()||ctx.hasPendingMessages?.()
 function clearDispatch(){
  clearTimeout(dispatch?.timer)
  dispatch=undefined
 }
 function suspend(ctx,why){
  endGoal(ctx)
  clearDispatch()
  armed=false
  try{
   if(load().owner?.id===owner)edit(q=>{q.paused=true;q.owner=null})
  }catch(e){say(ctx,e.message,'error')}
  say(ctx,why,'warning')
 }
 function send(ctx,job,fn){
  // The extension API reports submission failures asynchronously. Keep the
  // journal intact if no matching run ever starts, and never retry on a timer.
  const failed=()=>{
   if(dispatch===job)suspend(ctx,'Не подтверждён запуск. Проверьте /queue и /recover.')
  }
  dispatch=job
  job.timer=setTimeout(failed,60000)
  job.timer.unref?.()
  try{Promise.resolve(fn()).catch(failed)}catch{failed()}
 }
 function pump(ctx){
  if(!armed||run||dispatch||busy(ctx))return
  const state=load()
  if(state.owner?.id!==owner||state.paused||state.current||!state.items.length)return
  const q=edit(q=>{
   if(q.owner?.id!==owner||q.paused||q.current||!q.items.length)throw Error('Очередь изменилась.')
   // Urgent tasks (prefixed with !) are taken first, keeping their relative order.
   const urgent=q.items.findIndex(t=>/^!/.test(t))
   const index=urgent>=0?urgent:0
   q.current=q.items.splice(index,1)[0].replace(/^!\s*/,'')
  })
  send(ctx,{text:q.current},()=>pi.sendUserMessage(q.current,{expandPromptTemplates:false}))
 }
 function enqueue(text,ctx){
  if(goal)throw Error('Сначала завершите цель или используйте /stop.')
  ensure(ctx)
  text=text.trim()
  if(!valid(text))throw Error('Задача должна содержать от 1 до 12 000 символов без секретов.')
  const q=edit(q=>{
   if(q.items.length>=50)throw Error('Очередь заполнена. Максимум 50 ожидающих задач.')
   if(!armed&&(q.items.length||q.current))q.paused=true
   q.items.push(text)
   if(!q.paused)claim(q)
  })
  if(q.paused)return 'Добавлено на паузе. '+(q.current?'Откройте /recover.':'Продолжить через /queue resume.')
  armed=true
  pump(ctx)
  return 'Задача принята. '+status(ctx)
 }
 function stop(ctx){
  endGoal(ctx)
  budget=0
  armed=false
  // An extension prompt can still be waiting for input hooks or auth.
  // Abort that specific run if it finally starts after the stop command.
  if(dispatch)cancelled=dispatch
  clearDispatch()
  if(run)run.cancelled=true
  try{stopDesktop()}finally{ctx.abort()}
  ensure(ctx)
  const q=load()
  if(!foreign(q,owner)&&(q.items.length||q.current))edit(s=>{s.paused=true;if(!run?.queued)s.owner=null})
  return 'Остановлено. '+status(ctx)
 }
 function shutdown(){
  autoReview=true
  goal=undefined
  armed=false
  cancelled=undefined
  clearDispatch()
  budget=0
  run=undefined
  try{
   if(file&&load().owner?.id===owner)edit(q=>{q.paused=!!(q.current||q.items.length);q.owner=null})
  }finally{file=undefined;owner=randomUUID()}
 }
 pi.on('session_shutdown',shutdown)
 pi.on('session_start',(_e,ctx)=>{
  ctx.ui.setStatus?.('hx-goal',undefined)
  try{
   shutdown()
   ensure(ctx)
   const q=load()
   if(ctx.mode==='tui' && ctx.hasUI && !foreign(q,owner) && !ctx.ui.getEditorText?.()?.trim()){
    const last=ctx.sessionManager?.getBranch?.().findLast(e=>e.type==='message')?.message
    const text=q.current||((last?.role==='user'||last?.role==='toolResult'||last?.stopReason==='toolUse')&&interrupted(ctx))
    if(valid(text) && ctx.ui.setEditorText){
     ctx.ui.setEditorText(recoveryDraft(text))
     say(ctx,'Задача восстановлена в черновике. Проверьте перед отправкой.')
    }
   }
   if(!foreign(q,owner)&&(q.current||q.items.length))
    say(ctx,q.current?'Работа прервана. Откройте /recover для сверки.':'Ожидают задач '+q.items.length+'. Откройте /queue для продолжения.')
  }catch(e){say(ctx,e.message,'warning')}
 })
 pi.on('before_agent_start',(e,ctx)=>{
  const stage=e.message?.customType===goalType
  if(stage){
   if(!goal||dispatch?.goal!==goal||goal.step>=goal.limit){
    run={cancelled:true};ctx.abort();return
   }
   goal.step++
   ctx.ui.setStatus?.('hx-goal','Цель  '+goal.step+'/'+goal.limit)
   clearDispatch()
  }else if(goal)endGoal(ctx)
  const review=e.message?.customType===reviewType
  const queued=!!dispatch?.text&&dispatch.text===e.prompt
  if(!dispatch&&cancelled&&((review&&cancelled.review)||(cancelled.text&&cancelled.text===e.prompt))){
   cancelled=undefined
   run={cancelled:true}
   ctx.abort()
   return
  }
  if(dispatch){
   if(queued||(dispatch.review&&review))clearDispatch()
   else suspend(ctx,'Запущен другой запрос. Проверьте /queue.')
  }
  run={review,queued,eligible:!review&&typeof e.prompt==='string',tools:0}
  if(stage)run.goal=goal
  const options=e.systemPromptOptions
  if(!options)return
  const key=options.forceSystemPrompt===undefined?'appendSystemPrompt':'forceSystemPrompt'
  options[key]=[options[key],review?'Режим ревью. Только оценка уже предоставленных результатов, без действий.':policy].filter(Boolean).join('\n')
  if(stage)options[key]+='\nРабота по цели, этап '+goal.step+' из '+goal.limit+'. Сделай максимум за текущий этап. Не запускай дополнительных агентов. Для блокера объясни причину. Если цель достигнута или есть блокер, закончи обычным итогом. Только если есть проверяемый прогресс и осталось конкретное безопасное действие, опиши его и добавь отдельной последней строкой [GOAL:CONTINUE]. На последнем этапе дай итог без маркера.'
 })
 // Changing selectedTools would also persist an empty loadout in the session.
 // Hide declarations only in the review request, including incremental changes.
 pi.on('context_with_system',e=>{
  if(!run?.review)return
  return {messages:e.messages.map(message=>{
   if(message.role!=='system'||(!message.toolsAdded&&!message.toolsRemoved))return message
   const {toolsAdded,toolsRemoved,...rest}=message
   return rest
  })}
 })
 pi.on('tool_execution_end',e=>{
  if(!run)return
  run.tools++
  if(e?.isError)run.failed=true
  else if(['edit','write','apply_patch'].includes(e?.toolName))run.changed=true
 })
 // A malformed review can still ask for a tool. Returning a blocked tool
 // result alone lets Pi send another paid turn to the provider.
 pi.on('message_end',({message},ctx)=>{
  if(run?.goal&&message.role==='assistant'&&message.stopReason==='toolUse'&&(run.rounds=(run.rounds||0)+1)>=8){
   run.cancelled=true;ctx.abort();say(ctx,'Цель остановлена по лимиту шагов.','warning')
  }
  if(run?.review&&message.role==='assistant'&&
     (message.stopReason==='toolUse'||message.content?.some?.(part=>part.type==='toolCall'))){
   run.cancelled=true
   ctx.abort()
   say(ctx,'Ревью остановлено. Модель запросила недоступное действие.','warning')
  }
 })
 pi.on('tool_call',()=>{if(run?.review)return {block:true,reason:'В режиме ревью действия отключены.'}})
 pi.on('agent_end',e=>{
  if(run)run.reason=e.messages.findLast(m=>m.role==='assistant')?.stopReason
  if(run?.goal){
   const m=e.messages.findLast(m=>m.role==='assistant')
   run.report=Array.isArray(m?.content)?m.content.filter(p=>p.type==='text').map(p=>p.text).join('\n').trim():''
  }
 })
 pi.on('agent_settled',(e,ctx)=>{
  const done=run
  run=undefined
  if(!done)return
  try{
   const ok=!e.aborted&&!done.cancelled&&done.reason==='stop'
   if(done.goal){
    const report=done.report||''
    const more=/\n\[GOAL:CONTINUE\]$/.test(report)
    if(ok&&goal&&goal===done.goal&&more&&done.tools&&!done.failed&&!busy(ctx)&&!goal.seen.has(report)&&goal.step<goal.limit){
     goal.seen.add(report)
     nextStage(ctx)
    }else{
     if(more&&ok)say(ctx,'Цель остановлена. Достигнут лимит или нет подтверждённого прогресса.','warning')
     endGoal(ctx)
    }
    return
   }
   if(!ok){
    if(done.queued||armed)suspend(ctx,done.queued?'Задача прервана. Откройте /recover.':'Очередь на паузе. Откройте /queue.')
    return
   }
   if(done.queued){
    const q=edit(q=>{
     if(q.owner?.id!==owner||!q.current)throw Error('Очередь изменилась. Проверьте /queue.')
     q.current=null
     if(q.paused)q.owner=null
    })
    armed=!q.paused&&!!q.items.length
   }
   if(done.eligible&&done.tools>0&&(budget>0||autoReview&&done.changed&&ctx.hasUI)&&!busy(ctx)&&!dispatch){
    if(budget>0)budget--
    say(ctx,autoReview?'Проверяю изменения':'Ревью результата · осталось '+budget)
    send(ctx,{review:true},()=>pi.sendMessage({customType:reviewType,display:false,
     content:'Сделай одно финальное ревью результата предыдущей задачи по имеющимся данным. Сверь исходные требования с фактическими правками, проверь затронутые вызовы, граничные случаи и вывод проверок после последней правки. Не вызывай инструменты. Не выполняй задачу повторно. Кратко сообщи конкретные ошибки с местом и способом воспроизведения или что именно подтверждено и что осталось непроверенным.'},{triggerTurn:true}))
   }else pump(ctx)
  }catch(err){suspend(ctx,err.message)}
 })
 function command(name,description,fn){
  pi.registerCommand(name,{description,handler:async(args,ctx)=>{
   try{
    ensure(ctx)
    const result=await fn(args.trim(),ctx)
    if(result)say(ctx,result)
   }catch(e){say(ctx,e.message,'error')}
  }})
 }
 function nextStage(ctx){
  const content=goal.step?'Продолжи исходную цель с проверенного места. Не повторяй выполненное.':'Цель — '+goal.text
  send(ctx,{goal},()=>pi.sendMessage({customType:goalType,display:!goal.step,content},{triggerTurn:true}))
 }
 command('goal','Автопилот по цели · /goal [1–5] задача',async(arg,ctx)=>{
  const available=()=>{const q=load();return !goal&&!run&&!dispatch&&!busy(ctx)&&!q.current&&!q.items.length}
  if(!available())throw Error('Сначала завершите активную задачу и разберите очередь.')
  const raw=arg||(await ctx.ui.input('Цель · перед текстом можно указать число этапов от 1 до 5'))?.trim()
  if(!raw)return
  const parts=/^(\d+)\s+([\s\S]+)$/.exec(raw)
  const limit=parts?Number(parts[1]):2,text=parts?parts[2]:raw
  if(!valid(text)||limit<1||limit>5)throw Error('Укажите 1–5 этапов и цель без секретов.')
  if(!await ctx.ui.confirm('Запустить цель · максимум этапов '+limit+'?',text+'\nВозможны несколько запросов и действия с правами текущей сессии. Дополнительное ревью выключено. Остановка через /stop.',{defaultDeny:true}))return
  if(!available())throw Error('Состояние изменилось. Повторите команду.')
  goal={step:0,text,limit,seen:new Set()}
  nextStage(ctx)
 })
 command('stop','Остановить агента, автопилот и управление ПК',(_arg,ctx)=>stop(ctx))
 command('pilot','Авторевью правок · auto / on [1–3] / off',async(arg,ctx)=>{
  if(!arg){
   const choices=['Оставить только самопроверку','Лимит в 1 ревью','Лимит в 2 ревью','Лимит в 3 ревью','Авторевью после изменения файлов']
   const i=choices.indexOf(await ctx.ui.select(status(ctx)+'\nРевью тратит дополнительный запрос после работы инструментами. Бюджет действует до смены сессии.',choices))
   if(i<0)return
   autoReview=i===4
   budget=autoReview?0:i
  }else if(arg==='auto'){autoReview=true;budget=0}
  else if(arg==='off'){autoReview=false;budget=0}
  else if(/^on(?: [1-3])?$/.test(arg)){autoReview=false;budget=Number(arg.split(' ')[1]||1)}
  else throw Error('Укажите /pilot auto, /pilot on [1–3] или /pilot off.')
  return status(ctx)+(budget||autoReview?'\nКаждое ревью расходует дополнительный запрос.':'')
 })
 command('queue','Задачи проекта · текст / pause / resume / cancel N / clear',async(arg,ctx)=>{
  if(goal)throw Error('Сначала завершите цель или используйте /stop.')
  const q=load()
  if(!arg){
   const choices=['＋ Добавить задачу',q.paused||!armed?'▷ Продолжить':'Ⅱ Пауза']
   if(q.current&&!armed)choices.push('Восстановить')
   const offset=choices.length
   choices.push(...q.items.map((s,i)=>'× '+(i+1)+'. '+preview(s)))
   const i=choices.indexOf(await ctx.ui.select(status(ctx)+(q.current?'\nТекущая · '+preview(q.current):'')+'\nВыберите задачу для удаления.',choices))
   if(i<0)return
   if(i===0){
    const text=await ctx.ui.input('Задача без секретов · хранится в локальном профиле до завершения')
    return text?.trim()?enqueue(text,ctx):undefined
   }
   if(i===1)arg=q.paused||!armed?'resume':'pause'
   else if(i<offset)return recover('',ctx)
   else{
    if(!await ctx.ui.confirm('Снять задачу?',preview(q.items[i-offset])))return
    arg='cancel '+(i-offset+1)
   }
  }
  if(arg==='list')return [status(ctx),q.current&&'Текущая · '+preview(q.current),...q.items.map((s,i)=>(i+1)+'. '+(/^!/.test(s)?'Срочно · ':'')+preview(s.replace(/^!\s*/,'')))].filter(Boolean).join('\n')
  if(arg==='pause'){
   edit(s=>{s.paused=true;if(!s.current)s.owner=null})
   armed=!!q.current&&q.owner?.id===owner
   return status(ctx)
  }
  if(arg==='resume'){
   const next=edit(s=>{
    if(s.current&&(!armed||s.owner?.id!==owner))throw Error('Сначала разберите прерванную задачу через /recover.')
    s.paused=false
    claim(s)
   })
   armed=!!(next.current||next.items.length)
   pump(ctx)
   return status(ctx)
  }
  if(arg==='clear'||/^cancel(?:\s|$)/.test(arg)){
   const index=Number(arg.split(' ')[1])-1
   if(arg!=='clear'&&(!/^cancel [1-9]\d*$/.test(arg)||!q.items[index]))throw Error('Укажите номер из /queue list, например /queue cancel 1.')
   if(arg==='clear'&&!await ctx.ui.confirm('Очистить ожидающие задачи?',String(q.items.length)))return
   const next=edit(s=>{
    if(JSON.stringify(s.items)!==JSON.stringify(q.items))throw Error('Список изменился. Откройте /queue заново.')
    if(arg==='clear')s.items=[]
    else s.items.splice(index,1)
   })
   if(!next.items.length&&!next.current)armed=false
   return status(ctx)
  }
  return enqueue(arg.replace(/^add\s+/i,''),ctx)
 })
 async function recover(_arg,ctx){
  if(busy(ctx)||run||dispatch)throw Error('Сначала дождитесь остановки агента.')
  const q=load()
  if(foreign(q,owner))throw Error('Очередь открыта в другом окне HyxemCLI.')
  const text=q.current||interrupted(ctx)
  if(!text)return q.items.length?'Для продолжения очереди используйте /queue resume.':'Нет прерванных текстовых задач.'
  const choices=['Вернуть в редактор для сверки']
  if(q.current)choices.push('Снять прерванную задачу')
  const i=choices.indexOf(await ctx.ui.select('Восстановление без повторного запуска\n'+(valid(text)?preview(text):'Прерванное сообщение'),choices))
  if(i<0)return
  if(i===1&&!await ctx.ui.confirm('Убрать из очереди?','Уже выполненные действия сохранятся.'))return
  if(busy(ctx)||run||dispatch||load().current!==q.current)throw Error('Состояние изменилось. Откройте /recover заново.')
  if(i===0){
   if(ctx.ui.getEditorText?.()?.trim())throw Error('Сначала сохраните текст из редактора.')
   ctx.ui.setEditorText(recoveryDraft(text))
  }
  if(q.current){
   edit(s=>{
    if(s.current!==q.current)throw Error('Очередь изменилась.')
    s.current=null
    s.paused=!!s.items.length
    s.owner=null
   })
   armed=false
  }
  return (i===0?'Проверьте текст перед отправкой.':'Задача снята.')+(q.items.length?' Остальные задачи на паузе.':'')
 }
 command('recover','Вернуть прерванное задание в редактор для сверки',recover)
 return {enqueue,stop,status}
}
