import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {createHash} from 'node:crypto'
import {stripVTControlCharacters as strip} from 'node:util'
const run=promisify(execFile)
const clean=s=>strip(String(s)).replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f]/g,' ')
const modes=new Map([
 ['Разработчик','Реализуй минимальное изменение и проверь регрессии.'],
 ['Дизайнер','Проверь композицию, контраст, фокус, адаптивность и состояния интерфейса.'],
 ['Исследователь','Изучи источники, укажи неопределённость. Не редактируй файлы.'],
 ['Архитектор','Опиши границы компонентов, компромиссы и план миграции. Не меняй файлы.'],
 ['Автономный агент','Веди план, проверяй каждый этап и меняй подход при сбоях. Сохраняй все ограничения и подтверждения.']
])
export function depth(text){
 return /архитектур|миграци|рефактор|безопасност|отлад|расслед|оптимиз/i.test(text)||text.length>700?'high':text.length<90?'low':'medium'
}
export function controls(pi){
 let mode,auto=false,previous,applied,failures=0,last,compact=false
 const calls=new Map()
 const reset=()=>{calls.clear();failures=0;last=undefined}
 const release=()=>{
  if(applied&&pi.getThinkingLevel()===applied)pi.setThinkingLevel(previous)
  previous=applied=undefined
 }
 pi.on('session_start',()=>{reset();release();auto=false;mode=undefined;compact=false;delete process.env.HYXEM_COMPACT})
 pi.on('session_shutdown',release)
 pi.on('agent_settled',release)
 pi.on('before_agent_start',(e,ctx)=>{
  reset()
  if(auto&&ctx.model?.reasoning&&e.prompt){
   previous=pi.getThinkingLevel()
   pi.setThinkingLevel(depth(e.prompt))
   applied=pi.getThinkingLevel()
  }
  if(mode&&e.systemPromptOptions){
   const o=e.systemPromptOptions,k=o.forceSystemPrompt===undefined?'appendSystemPrompt':'forceSystemPrompt'
   o[k]=[o[k],modes.get(mode)].filter(Boolean).join('\n')
  }
 })
 pi.on('tool_call',e=>{
  const id=createHash('sha256').update(JSON.stringify([e.toolName,e.input])).digest('hex')
  if(last===id&&failures>=3)return {block:true,reason:'Три одинаковые неудачи. Проверь причину и измени подход.'}
  calls.set(e.toolCallId,id)
 })
 pi.on('tool_execution_end',e=>{
  const id=calls.get(e.toolCallId)
  calls.delete(e.toolCallId)
  if(!id)return
  failures=e.isError?(last===id?failures+1:1):0
  last=id
 })
 const cmd=(name,description,fn)=>pi.registerCommand(name,{description,handler:async(raw,ctx)=>{
  try{
   const result=await fn(ctx,raw.trim())
   if(result)ctx.ui.notify(clean(result).slice(0,4000),'info')
  }catch(e){ctx.ui.notify(clean(e.message).slice(0,500),'error')}
 }})
 cmd('mode','Стиль работы в текущей сессии',async ctx=>{
  const pick=await ctx.ui.select('Режим работы',['Обычный',...modes.keys()])
  if(pick)mode=modes.has(pick)?pick:undefined
  return pick
 })
 cmd('effort-auto','Адаптивная глубина на один запрос · on/off',(ctx,arg)=>{
  if(!['','on','off'].includes(arg))throw Error('/effort-auto on или off')
  auto=arg?arg==='on':!auto
  if(!auto)release()
  return 'Автоглубина '+(auto?'включена':'выключена')
 })
 cmd('compact-ui','Компактный интерфейс',()=>{
  compact=!compact
  if(compact)process.env.HYXEM_COMPACT='1'
  else delete process.env.HYXEM_COMPACT
  return compact?'Компактный вид':'Обычный вид'
 })
 const git=async(ctx,...args)=>(await run('git',['--no-pager',...args],{cwd:ctx.cwd,windowsHide:true,timeout:30000,maxBuffer:8<<20})).stdout
 cmd('timeline','История Git и список изменений',async ctx=>{
  const lines=(await git(ctx,'log','-80','--format=%H %s')).trim().split('\n')
  const pick=await ctx.ui.select('История проекта',lines.map(l=>clean(l.slice(0,9)+l.slice(40))))
  if(pick)return git(ctx,'show','--stat','--no-ext-diff',pick.slice(0,9))
 })
 cmd('files','Поиск файлов Git и просмотр текста',async(ctx,arg)=>{
  const files=(await git(ctx,'ls-files','-z','--cached','--others','--exclude-standard')).split('\0').filter(f=>f&&!/[\x00-\x1f]|(^|\/)\.env|\.pem$|\.key$/i.test(f)&&f.toLowerCase().includes(arg.toLowerCase()))
  if(!files.length)return 'Нет совпадений'
  const pick=await ctx.ui.select('Файлы · '+files.length,files)
  if(!pick||!files.includes(pick))return
  const root=await fs.realpath(ctx.cwd),file=await fs.realpath(path.join(root,pick))
  if(!file.startsWith(root+path.sep)||!(await fs.stat(file)).isFile())throw Error('Недоступный путь')
  const fd=await fs.open(file,'r')
  try{
   const b=Buffer.alloc(4096),{bytesRead}=await fd.read(b)
   return b.subarray(0,bytesRead).includes(0)?'Двоичный файл':pick+'\n'+b.toString('utf8',0,bytesRead)
  }finally{await fd.close()}
 })
 cmd('sandbox','Отдельная рабочая копия HEAD без локальных правок',async ctx=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'hyxem-tree-'))
  await git(ctx,'worktree','add','--detach',dir,'HEAD')
  return 'Рабочая копия Git · '+dir
 })
 cmd('verify','Проверить изменения и запустить тесты npm',async ctx=>{
  await git(ctx,'diff','--check')
  await git(ctx,'diff','--cached','--check')
  const file=path.join(ctx.cwd,'package.json')
  const pkg=await fs.readFile(file,'utf8').catch(e=>{if(e.code!=='ENOENT')throw e})
  if(!pkg||!JSON.parse(pkg).scripts?.test)return 'Git diff проверен. Скрипт npm test отсутствует.'
  if(!await ctx.ui.confirm('Запустить npm test?',clean(ctx.cwd)))return 'Git diff проверен. Тесты отменены.'
  const result=await pi.exec(process.platform==='win32'?'cmd.exe':'npm',process.platform==='win32'?['/d','/c','npm test']:['test'],{cwd:ctx.cwd,timeout:180000})
  if(result.code!==0||result.killed)throw Error('Тесты не завершились успешно. '+(result.stderr||result.stdout).slice(-450))
  return 'Git diff и npm test прошли.\n'+result.stdout.slice(-900)
 })
}
