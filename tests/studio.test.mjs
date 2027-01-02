import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import process from 'node:process'
import {pathToFileURL} from 'node:url'
import {stripVTControlCharacters as strip} from 'node:util'
import {syncBuiltinESMExports} from 'node:module'
import childProcess from 'node:child_process'
import {visibleWidth} from '@earendil-works/pi-tui'
import {studio,compactHistory} from '../src/studio.js'

const initialMotion=process.env.HYXEM_REDUCED_MOTION
function motion(value){
 if(value===undefined)delete process.env.HYXEM_REDUCED_MOTION
 else process.env.HYXEM_REDUCED_MOTION=value
}
test.afterEach(()=>motion(initialMotion))

function app(t,{existing,external,initial}={}){
 const root=existing||fs.mkdtempSync(path.join(os.tmpdir(),'hyxem-studio-'))
 const file=path.join(root,'hyxem-ui.json')
 if(!existing)t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 if(initial!==undefined)fs.writeFileSync(file,initial)
 motion(external)
 const commands={},events={},notes=[],themes=[],panels=[],choices=[]
 const pi={
  registerCommand:(name,command)=>{commands[name]=command.handler},
  on:(name,fn)=>{events[name]=fn}
 }
 const theme={fg:(name,text)=>'\x1b['+(name==='accent'?35:34)+'m'+text+'\x1b[0m'}
 const ctx={cwd:root,mode:'tui',hasUI:true,ui:{
  notify:(text,kind)=>notes.push({text,kind}),
  select:async(_title,items)=>items[choices.shift()],
  setTheme:name=>{themes.push(name);return {success:true}},
  setWidget:(key,build)=>{
   assert.equal(key,'hx-live')
   panels.push(build?.({},theme))
  }
 }}
 studio(pi,root)
 const emit=(key,data={})=>events[key](data,ctx)
 const command=async(key,arg='')=>{
  const n=notes.length
  await commands[key](arg,ctx)
  return notes.length===n?undefined:notes.at(-1)
 }
 const start=(id,toolName,args={})=>emit('tool_execution_start',{toolName,toolCallId:id,args})
 const end=(id,toolName,isError=false)=>emit('tool_execution_end',{toolName,toolCallId:id,isError})
 const message=(stopReason,usage)=>emit('message_end',{message:{role:'assistant',stopReason,usage}})
 const history=messages=>emit('context',{messages})
 const report=async()=> (await command('report')).text
 emit('session_start')
 return {ctx,root,file,notes,themes,panels,choices,emit,command,start,end,message,history,report,
  prefs:()=>JSON.parse(fs.readFileSync(file,'utf8')),widget:()=>panels.at(-1)}
}

const long='НАЧАЛО'+'x'.repeat(9100)+'КОНЕЦ'
const tool=(toolName='read',text=long)=>({role:'toolResult',toolName,content:[{type:'text',text}]})
const recent=()=>Array.from({length:5},()=>tool('grep'))
test('Экономия сокращает только давние результаты чтения, поиска и терминала без мутаций',()=>{
 const image={type:'image',mimeType:'image/png',data:'mock'}
 const mixed=tool('bash')
 mixed.content.push(image,{type:'text',text:'детали'})
 const allowed=['bash','powershell','read','grep','find','ls'].map(name=>tool(name))
 const hidden=[
  {...tool(),isError:true},tool('write'),tool('edit'),tool('read','x'.repeat(8000)),
  {...tool(),role:'user'},{...tool(),role:'assistant'},...recent()
 ]
 const original=[mixed,...allowed,...hidden],snapshot=structuredClone(original)
 const {messages}=compactHistory(original)
 assert.deepEqual(original,snapshot)
 assert.equal(messages.length,original.length)
 assert.notEqual(messages[0],mixed)
 assert.equal(messages[0].content[1],image)
 assert.equal(messages[0].content[2].text,'детали')
 for(const result of messages.slice(0,allowed.length+1)){
  const text=result.content[0].text
  assert.ok(text.length<4000)
  assert.match(text,/^НАЧАЛО.*сокращён.*КОНЕЦ$/s)
 }
 assert.deepEqual(messages.slice(-hidden.length),hidden)
 assert.equal(compactHistory(messages),undefined)
 assert.equal(compactHistory(recent()),undefined)
})

test('Установки сохраняются после перезапуска, экономия отключаема, отмена меню не пишет файл',async t=>{
 const h=app(t)
 const messages=[tool(),...recent()]
 assert.equal(h.history(messages),undefined)
 assert.equal(await h.command('look'),undefined)
 assert.equal(await h.command('eco'),undefined)
 assert.ok(!fs.existsSync(h.file))
 assert.equal((await h.command('eco','неверно')).kind,'error')
 for(const arg of ['motion 1','motion off extra','constructor','__proto__','bad']){
  assert.equal((await h.command('look',arg)).kind,'error')
 }
 assert.ok(!fs.existsSync(h.file))
 h.choices.push(0)
 await h.command('eco')
 assert.ok(h.history(messages))
 await h.command('look','panel off')
 await h.command('look','brief off')
 await h.command('look','toast off')
 await h.command('look','motion off')
 assert.equal(process.env.HYXEM_REDUCED_MOTION,'1')
 assert.deepEqual(h.prefs(),{motion:false,toast:false,panel:false,brief:false,eco:true})
 const b=app(t,{existing:h.root})
 assert.equal(process.env.HYXEM_REDUCED_MOTION,'1')
 assert.ok(b.history(messages))
 b.emit('agent_start')
 for(let i=0;i<3;i++){b.start(i,'ls');b.end(i,'ls')}
 assert.equal(b.widget(),undefined)
 b.emit('agent_settled')
 assert.equal(b.notes.length,0)
 await b.command('eco','off')
 assert.equal(b.history(messages),undefined)
 await b.command('look','motion on')
 assert.equal(process.env.HYXEM_REDUCED_MOTION,undefined)
 assert.deepEqual(fs.readdirSync(h.root),['hyxem-ui.json'])
})
test('Настройки темы и ограничение движения из окружения',async t=>{
 const h=app(t,{external:'1'})
 h.choices.push(0,1)
 await h.command('look')
 await h.command('look','mono')
 assert.deepEqual(h.themes,['hyxem-ocean','hyxem-mono'])
 h.ctx.ui.setTheme=()=>({success:false})
 assert.equal((await h.command('look','violet')).kind,'error')
 const notice=await h.command('look','motion on')
 assert.match(notice.text,/HYXEM_REDUCED_MOTION/)
 assert.equal(process.env.HYXEM_REDUCED_MOTION,'1')
})
test('Повреждённые настройки не заменяются умолчаниями',async t=>{
 for(const initial of ['{','null','[]','{"panel":"false"}','{"eco":3}']){
  const h=app(t,{initial})
  assert.equal(h.notes[0].kind,'warning')
  assert.equal((await h.command('look','panel off')).kind,'error')
  assert.equal(fs.readFileSync(h.file,'utf8'),initial)
  assert.deepEqual(fs.readdirSync(h.root),['hyxem-ui.json'])
 }
})
test('Список параллельных агентов и инструментов помещается на узком экране и очищает управляющие символы',async t=>{
 const h=app(t)
 h.emit('agent_start')
 h.start('reader','read',{path:path.join('secret-dir','файл⚡测试.txt')})
 h.start('delegated','subagent',{tasks:[
  {agent:'Архитектор\x1b[0m\n'}, {name:'Аналитик'}, {agent:'Тесты\u202e'}, {agent:'设计'}, {agent:'UX'}, {agent:'скрыт'}
 ]})
 const check=()=>{
  const widget=h.widget()
  widget.invalidate()
  for(let width=1;width<=160;width++){
   const rows=widget.render(width)
   for(const row of rows){
    assert.ok(visibleWidth(row)<=width,'Ширина превышена при '+width)
    assert.doesNotMatch(strip(row),/[\u0000-\u001f\u202a-\u202e]/)
   }
  }
  return widget.render(160).map(strip).join('\n')
 }
 const both=check()
 assert.match(both,/Чтение.*файл.*Агенты.*Архитектор.*Аналитик.*\+1/s)
 assert.doesNotMatch(both,/secret-dir|скрыт/)
 h.end('reader','read',true)
 assert.doesNotMatch(check(),/Чтение/)
 await h.command('look','panel off')
 assert.equal(h.widget(),undefined)
 await h.command('look','panel on')
 assert.match(check(),/Агенты/)
 h.end('delegated','subagent')
 assert.match(check(),/Ошибок\s+1/)
 h.emit('agent_settled')
 assert.equal(h.widget(),undefined)
})
test('Отчёт учитывает только успешные изменения, ошибки действий и стоимость всей задачи',async t=>{
 const h=app(t)
 assert.match(await h.report(),/нет выполненных задач/)
 h.emit('agent_start')
 for(const [id,name,file,failed] of [
  [1,'read','вход.txt',false],[2,'write','итог 1.md',false],[3,'edit','итог 1.md',false],[4,'write','ошибка.md',true]
 ]){
  h.start(id,name,{path:file})
  h.end(id,name,failed)
 }
 h.emit('message_end',{message:{role:'user',usage:{totalTokens:900}}})
 h.message('toolUse',{totalTokens:10,cost:{total:0.03}})
 assert.match(await h.report(),/Работа/)
 h.message('stop',{input:1,output:2,cacheRead:3,cacheWrite:4,cost:{total:0.025}})
 h.emit('agent_settled')
 assert.match(h.notes.at(-1).text,/Завершено.*Действий 4.*ошибок 1.*Файлов 1.*20 ток.*\$0\.0550/)
 const report=await h.report()
 assert.match(report,/Запись\s+× 2/)
 assert.ok(report.includes(pathToFileURL(path.join(h.root,'итог 1.md')).href))
 for(const file of ['вход.txt','ошибка.md'])assert.ok(!report.includes(pathToFileURL(path.join(h.root,file)).href))
 h.emit('session_shutdown')
 h.emit('session_start')
 assert.match(await h.report(),/нет выполненных задач/)
})
test('Простые ответы не создают уведомления, завершение с ошибкой и прерывание различимы',async t=>{
 const h=app(t)
 h.emit('agent_start')
 h.message('stop',{totalTokens:47})
 h.emit('agent_settled')
 assert.equal(h.notes.length,0)
 assert.match(await h.report(),/47 ток.*Стоимость неизвестна/)
 h.emit('agent_start')
 h.message('error')
 h.emit('agent_settled')
 assert.match(await h.report(),/^Ошибка.*Стоимость неизвестна/)
 h.emit('agent_start')
 h.message('stop')
 h.emit('agent_settled',{aborted:true})
 assert.match(await h.report(),/^Прервано/)
})
test('Повтор запроса сохраняет накопленные действия, пропуски в данных скрывают неполную цену',async t=>{
 const h=app(t)
 h.emit('agent_start')
 h.start('entry','read',{path:'проверка.txt'})
 h.end('entry','read')
 h.message('error',{totalTokens:18,cost:{total:0.01}})
 h.emit('agent_start')
 h.start('fix','edit',{path:'проверка.txt'})
 h.end('fix','edit')
 h.message('stop')
 h.emit('agent_settled')
 const report=await h.report()
 assert.match(report,/Завершено.*Действий 2.*Файлов 1.*18 ток.*Стоимость неизвестна/)
 assert.doesNotMatch(report,/\$/)
 h.emit('agent_start')
 h.message('length',{totalTokens:51,cost:{total:0.005}})
 h.emit('agent_settled')
 assert.match(await h.report(),/^Достигнут лимит.*Действий 0.*51 ток.*\$0\.0050/)
 h.emit('agent_start')
 h.emit('agent_settled')
 assert.match(await h.report(),/^Остановлено/)
})
test('В неинтерактивном режиме виджет и сводка не рисуются',t=>{
 for(const [mode,hasUI] of [['rpc',true],['tui',false]]){
  const h=app(t)
  Object.assign(h.ctx,{mode,hasUI})
  h.emit('agent_start')
  for(let i=1;i<=3;i++){h.start(i,'ls');h.end(i,'ls')}
  h.emit('agent_settled')
  h.emit('session_shutdown')
  assert.equal(h.notes.length,0)
  assert.equal(h.panels.length,0)
 }
})
test('Порог сводки и уведомления проверяется на подменённых часах без запуска помощника Windows',async t=>{
 let now=Date.now()
 const calls=[]
 const original=childProcess.execFile
 childProcess.execFile=(file,args,opts)=>{calls.push({file,args,opts});return {unref(){}}}
 syncBuiltinESMExports()
 t.after(()=>{childProcess.execFile=original;syncBuiltinESMExports()})
 t.mock.method(Date,'now',()=>now)
 const h=app(t)
 function run(elapsed,reason='stop',aborted=false){
  h.emit('agent_start')
  now+=elapsed
  h.message(reason)
  h.emit('agent_settled',{aborted})
 }
 run(19999)
 assert.equal(h.notes.length,0)
 run(20000)
 assert.equal(h.notes.length,1)
 assert.equal(calls.length,0)
 run(65000)
 assert.match(h.notes.at(-1).text,/1 мин 5 с/)
 run(30000,'error')
 run(30000,'aborted',true)
 run(30000,'aborted',false)
 run(30000,'length')
 if(process.platform==='win32'){
  assert.deepEqual(calls.map(c=>c.args),[['notify'],['failed'],['failed']])
  assert.ok(calls.every(c=>c.opts.windowsHide&&path.basename(c.file)==='HyxemTools.exe'))
 }else assert.equal(calls.length,0)
})
