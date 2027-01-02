import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {pilot} from '../src/pilot.js'

test('Цель продолжает работу только после прогресса и до лимита',async t=>{
 const h=setup(t)
 h.confirm(false);await h.cmd('goal','проверить');assert.equal(h.calls.length,0)
 h.confirm(true);await h.cmd('goal','2 проверить')
 for(let i=1;i<=2;i++){
  assert.equal(h.calls.length,i)
  assert.match(h.start().appendSystemPrompt,/Работа по цели/)
  h.emit('tool_execution_end',{isError:false})
  h.settle('stop',[{type:'text',text:'Шаг '+i+'\n[GOAL:CONTINUE]'}])
 }
 assert.equal(h.calls.length,2)
 await h.cmd('goal','проверить');h.start();h.settle()
 assert.equal(h.calls.length,3)
})

function setup(t,base,folder='repo'){
 const root=base||fs.mkdtempSync(path.join(os.tmpdir(),'hyxem-pilot-'))
 if(!base)t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const cwd=path.join(root,folder)
 fs.mkdirSync(cwd,{recursive:true})
 const events={},commands={},calls=[],notes=[],branch=[]
 let choice=0,confirm=true,idle=true,editor='',desktop=true
 const ctx={cwd,ui:{
  select:(_title,items)=>items[choice],confirm:()=>confirm,notify:(message,type)=>notes.push({message,type}),
  setEditorText:text=>{editor=text},getEditorText:()=>editor
 },sessionManager:{getBranch:()=>branch},isIdle:()=>idle,hasPendingMessages:()=>false,abort:()=>{idle=true}}
 const pi={
  on:(name,fn)=>{events[name]=fn},
  registerCommand:(name,{handler})=>{commands[name]=handler},
  sendUserMessage:(prompt,options)=>calls.push({prompt,options}),
  sendMessage:(message,options)=>calls.push({message,options})
 }
 const control=pilot(pi,root,()=>{desktop=false})
 const emit=(key,e={})=>events[key](e,ctx)
 const start=(trigger=calls.at(-1),options={})=>{
  idle=false
  emit('before_agent_start',{...trigger,systemPromptOptions:options})
  return options
 }
 const settle=(reason='stop',content=[])=>{
  emit('agent_end',{messages:[{role:'assistant',stopReason:reason,content}]})
  idle=true
  emit('agent_settled',{aborted:reason==='aborted'})
 }
 const cmd=(name,args='')=>commands[name](args,ctx)
 emit('session_start')
 return {root,ctx,calls,notes,control,start,settle,cmd,emit,pi,branch,editor:()=>editor,
  choice:n=>{choice=n},confirm:v=>{confirm=v},desktop:()=>desktop,
  file:()=>path.join(root,'pilot',fs.readdirSync(path.join(root,'pilot')).find(f=>f.endsWith('.json')))}
}

test('Авторевью после редактирования · один раз, с отключением',async t=>{
 const h=setup(t)
 h.ctx.hasUI=true
 const edit=()=>{
  h.start({prompt:'Правка'})
  h.emit('tool_execution_end',{toolName:'edit'})
  h.settle()
 }
 edit()
 assert.equal(h.calls.length,1)
 h.start()
 h.settle()
 await h.cmd('pilot','off')
 edit()
 assert.equal(h.calls.length,1)
})

test('Встроенный контроль, отдельная критика по запросу и лимит сессии',async t=>{
 const h=setup(t)
 const regular=h.start({prompt:'Создай документ'},{appendSystemPrompt:'базовая инструкция'})
 assert.match(regular.appendSystemPrompt,/базовая инструкция.*Перфекционист/s)
 h.emit('tool_execution_end')
 h.settle()
 assert.equal(h.calls.length,0)
 await h.cmd('pilot','on 9')
 assert.equal(h.notes.at(-1).type,'error')
 await h.cmd('pilot','on')
 assert.match(h.start({prompt:'Привет'},{forceSystemPrompt:'основа'}).forceSystemPrompt,/основа.*Перфекционист/s)
 h.settle()
 assert.equal(h.calls.length,0)
 h.start({prompt:'Реализуй CLI'})
 h.emit('tool_execution_end')
 h.settle()
 assert.equal(h.calls.length,1)
 assert.equal(h.calls[0].options.triggerTurn,true)
 assert.deepEqual(h.start(undefined,{selectedTools:['bash']}).selectedTools,['bash'])
 const messages=[{role:'system',content:'policy',toolsAdded:[{name:'read'}]},
  {role:'system',content:'changes',toolsAdded:[{name:'bash'}],toolsRemoved:[{name:'read'}]}]
 const review=h.emit('context_with_system',{messages})
 assert.deepEqual(review.messages,[{role:'system',content:'policy'},{role:'system',content:'changes'}])
 assert.equal(messages[0].toolsAdded[0].name,'read')
 assert.equal(h.emit('tool_call').block,true)
 h.emit('tool_execution_end')
 h.settle()
 h.start({prompt:'Ещё'})
 assert.equal(h.emit('context_with_system',{messages}),undefined)
 h.emit('tool_execution_end')
 h.settle()
 assert.equal(h.calls.length,1)
})
test('FIFO, отмена, пауза, занятый агент и безопасный статус',async t=>{
 const h=setup(t)
 assert.match(h.control.status(h.ctx),/Агент · ожидает/)
 h.start({prompt:'обычный вопрос'})
 assert.match(h.control.status(h.ctx),/Агент · работает/)
 h.control.enqueue('Задача А',h.ctx)
 await h.cmd('queue','Задача Б')
 await h.cmd('queue','Задача В')
 await h.cmd('queue','cancel 2')
 assert.equal(h.calls.length,0)
 h.settle()
 assert.equal(h.calls[0].prompt,'Задача А')
 assert.ok(!h.calls[0].options.expandPromptTemplates)
 assert.doesNotMatch(h.control.status(h.ctx),/Задача|repo|Задача А/)
 h.start()
 await h.cmd('queue','pause')
 h.settle()
 assert.equal(h.calls.length,1)
 await h.cmd('queue','resume')
 assert.equal(h.calls[1].prompt,'Задача В')
 h.start()
 h.settle()
 assert.deepEqual(JSON.parse(fs.readFileSync(h.file(),'utf8')).items,[])
 assert.doesNotMatch(fs.readFileSync(h.file(),'utf8'),/Задача/)
})
test('Текущая задача и обзор завершаются до следующей задачи',async t=>{
 const h=setup(t)
 await h.cmd('pilot','on 2')
 await h.cmd('queue','первое')
 await h.cmd('queue','второе')
 h.start()
 h.emit('tool_execution_end')
 h.settle()
 assert.equal(h.calls[1].message.customType,'hyxem-pilot-review')
 h.start()
 h.settle()
 assert.equal(h.calls[2].prompt,'второе')
 h.start()
 h.settle()
 assert.equal(h.calls.length,3)
})
test('Сбой не повторяет задачу, ручное восстановление бережёт черновики',async t=>{
 const h=setup(t)
 h.control.enqueue('первая',h.ctx)
 h.control.enqueue('следующая',h.ctx)
 h.start()
 h.settle('error')
 assert.equal(h.calls.length,1)
 const b=setup(t,h.root)
 assert.equal(b.calls.length,0)
 await b.cmd('queue','resume')
 assert.equal(b.notes.at(-1).type,'error')
 b.ctx.ui.setEditorText('черновик')
 await b.cmd('recover')
 assert.equal(b.editor(),'черновик')
 b.ctx.ui.setEditorText('')
 await b.cmd('recover')
 assert.match(b.editor(),/Не повторяй.*первая/s)
 assert.equal(b.calls.length,0)
 await b.cmd('queue','resume')
 assert.equal(b.calls[0].prompt,'следующая')
})
test('Проекты изолированы, параллельное окно не захватывает задачу, после остановки нет повтора',async t=>{
 const a=setup(t)
 a.control.enqueue('первое',a.ctx)
 a.start()
 const b=setup(t,a.root)
 assert.throws(()=>b.control.enqueue('другое',b.ctx),/другом окне/)
 const c=setup(t,a.root,'another')
 assert.doesNotMatch(c.control.status(c.ctx),/другое окно/)
 assert.equal(c.calls.length,0)
 await a.cmd('stop')
 assert.ok(!a.desktop())
 a.settle('aborted')
 assert.equal(a.calls.length,1)
 a.emit('session_shutdown')
 b.choice(1)
 b.confirm(false)
 await b.cmd('recover')
 b.confirm(true)
 await b.cmd('recover')
 assert.equal(b.calls.length,0)
 assert.equal(JSON.parse(fs.readFileSync(a.file(),'utf8')).current,null)
})
test('Повреждённые данные не перезаписываются, известные форматы ключей не принимаются',async t=>{
 const a=setup(t)
 assert.throws(()=>a.control.enqueue('TOKEN=abcdef',a.ctx),/секретов/)
 assert.throws(()=>a.control.enqueue(' ',a.ctx),/символов/)
 await a.cmd('queue','pause')
 const file=a.file()
 fs.writeFileSync(file,'{')
 await a.cmd('queue','resume')
 assert.equal(a.notes.at(-1).type,'error')
 assert.equal(fs.readFileSync(file,'utf8'),'{')
 assert.equal(a.calls.length,0)
})
test('Без подтверждения передачи задания оно остаётся в журнале без повтора',async t=>{
 const a=setup(t)
 a.pi.sendUserMessage=()=>{throw Error('offline')}
 await a.cmd('queue','Задание')
 assert.equal(a.calls.length,0)
 assert.equal(JSON.parse(fs.readFileSync(a.file(),'utf8')).current,'Задание')
 await a.cmd('recover')
 assert.match(a.editor(),/Задание/)
})
test('Повторное восстановление не вкладывает инструкцию в черновик',async t=>{
 const h=setup(t)
 let text='Работа'
 for(let i=0;i<3;i++){
  h.branch.push({type:'message',message:{role:'user',content:text}})
  h.ctx.ui.setEditorText('')
  await h.cmd('recover')
  text=h.editor()
  assert.equal(text.match(/Восстановление прерванной работы/g)?.length,1)
  assert.ok(text.endsWith('Работа'))
 }
})
test('Ручное восстановление последнего сообщения по локальной истории',async t=>{
 const h=setup(t)
 h.branch.push({message:{role:'user',content:[{type:'text',text:'Исходный запрос'}]}},{message:{role:'assistant',stopReason:'aborted'}})
 await h.cmd('recover')
 assert.match(h.editor(),/Исходный запрос/)
 assert.equal(h.calls.length,0)
 assert.ok(!fs.existsSync(path.join(h.root,'pilot')))
})
test('Остановка во время подготовки запроса отменяет его запоздалый старт',async t=>{
 const h=setup(t)
 let aborted=0
 h.ctx.abort=()=>{aborted++}
 await h.cmd('queue','Задача')
 await h.cmd('stop')
 assert.equal(aborted,1)
 h.start()
 assert.equal(aborted,2)
 h.settle('aborted')
 assert.equal(JSON.parse(fs.readFileSync(h.file(),'utf8')).current,'Задача')
})
test('Аварийное завершение не запускает старую очередь при входе и постановке новой задачи',async t=>{
 const h=setup(t)
 h.start({prompt:'текущая'})
 await h.cmd('queue','ожидающая')
 const file=h.file(),state=JSON.parse(fs.readFileSync(file,'utf8'))
 state.owner.pid=2147483647
 fs.writeFileSync(file,JSON.stringify(state))
 const b=setup(t,h.root)
 b.control.enqueue('новая',b.ctx)
 assert.equal(b.calls.length,0)
 await b.cmd('queue','resume')
 assert.equal(b.calls[0].prompt,'ожидающая')
 b.start()
 b.settle()
 assert.equal(b.calls[1].prompt,'новая')
})
