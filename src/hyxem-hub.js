import {background} from './hyxem-background.js'
import fs from 'node:fs'
import path from 'node:path'
import {randomUUID,createHash} from 'node:crypto'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {getAgentDir} from '../config.js'
import {SettingsManager} from '../core/settings-manager.js'
import lockfile from 'proper-lockfile'
import {maintenance} from './maintenance.js'
import {insight} from './insight.js'
import {polish} from './polish.js'
const run=promisify(execFile)
const title='HyxemCLI  ◆  '
const say=(ctx,text,type='info')=>ctx.ui.notify(text,type)
const read=f=>fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')):{}
const src=p=>typeof p==='string'?p:p.source
function atomic(file,data){
 fs.mkdirSync(path.dirname(file),{recursive:true})
 const tmp=file+'.'+randomUUID()
 try{fs.writeFileSync(tmp,JSON.stringify(data,null,2)+'\n',{mode:0o600,flag:'wx'});fs.renameSync(tmp,file)}
 finally{fs.rmSync(tmp,{force:true})}
}
const catalog={
'@dietrichgebert/ponytail':'Упрощение кода',
'@earendil-works/pi-voice':'Голосовой ввод',
'@howaboua/pi-better-skills-tool':'Подбор навыков',
'@howaboua/pi-unicode-charts':'Графики в терминале',
'@juicesharp/rpiv-ask-user-question':'Вопросы с выбором',
'@juicesharp/rpiv-todo':'План задач',
'context-mode':'Обработка больших логов',
'modern-web-guidance':'Веб-разработка',
'pi-background-tasks':'Фоновые задачи',
'pi-btw':'Побочные вопросы',
'pi-code-previews':'Предпросмотр кода',
'pi-context-view':'Расход контекста',
'pi-fast-resume':'Быстрый выбор сеанса',
'pi-free-search':'Веб-поиск',
'pi-git-diff':'Изменения Git',
'pi-lsp':'Языковые серверы',
'pi-markdown-preview':'Просмотр Markdown',
'pi-notes':'Заметки',
'pi-schedule-prompt':'Расписание запросов',
'pi-session-search':'Поиск по сеансам',
'pi-subagents':'Субагенты',
'pi-token-speed':'Скорость генерации',
'pi-watch-process':'Мониторинг процессов'
}
export function localPackages(root){
 return Object.keys(catalog).map(id=>{
 const source=path.join(root,'node_modules',id).replaceAll('\\','/')
 return id==='@dietrichgebert/ponytail'?{source,extensions:[]}:id==='pi-background-tasks'?{source,extensions:['dist/extensions/background-tasks.js']}:source
 })
}
async function shop(ctx,dir){
 const root=path.join(dir,'install','hyxem-addons-01')
 const custom=read(path.join(dir,'hyxem-release.json')).addons
 const base=custom||root
 const settings=SettingsManager.create(ctx.cwd,dir,{projectTrusted:false})
 const enabled=settings.getGlobalSettings().packages||[]
 const items=localPackages(base).filter(x=>fs.existsSync(path.join(src(x),'package.json')))
 if(!items.length)return say(ctx,'Локальный каталог доступен в полной сборке Windows.','warning')
 const active=x=>enabled.some(p=>src(p)===src(x))
 const rows=items.map(x=>{
 const pkg=read(path.join(src(x),'package.json'))
 return (active(x)?'● ':'○ ')+catalog[pkg.name]+'  ·  '+pkg.name
 })
 const idx=rows.indexOf(await ctx.ui.select('Модули  ·  ● включён   ○ выключен',rows))
 if(idx<0)return
 const x=items[idx],on=active(x)
 if(!await ctx.ui.confirm(on?'Отключить модуль?':'Включить модуль?',rows[idx]+'\nИзменение применяется после перезапуска.'))return
 const latest=SettingsManager.create(ctx.cwd,dir,{projectTrusted:false})
 const rest=(latest.getGlobalSettings().packages||[]).filter(p=>src(p)!==src(x))
 latest.setPackages(on?rest:[...rest,x])
 await latest.flush()
 if((read(path.join(dir,'settings.json')).packages||[]).some(p=>src(p)===src(x))===on)throw Error('Не удалось записать настройки.')
 say(ctx,'Сохранено. Перезапустите HyxemCLI.')
}
// Build trees in a disposable index. Never stash, switch branches, or update the user's index.
async function git(cwd,args,index){
 const env={...process.env,GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1'}
 if(index)env.GIT_INDEX_FILE=index
 try{
  const result=await run('git',['--no-optional-locks','-c','core.fsmonitor=false','-c','core.ignorestat=false',...args],{cwd,windowsHide:true,timeout:30000,maxBuffer:16e6,env})
  return result.stdout.replace(/\r?\n$/,'')
 }catch{
  throw Error('Git не выполнил операцию. Проверьте репозиторий, права доступа и наличие первого коммита.')
 }
}

async function checkpoint(ctx,restore){
 const cwd=await git(ctx.cwd,['rev-parse','--show-toplevel'])
 const g=(...a)=>git(cwd,a)
 const [branch,head,gitDir]=await Promise.all([
  g('rev-parse','--abbrev-ref','HEAD'),g('rev-parse','--verify','HEAD'),g('rev-parse','--absolute-git-dir')
 ])
 const key=createHash('sha256').update(cwd+'\n'+branch).digest('hex').slice(0,20)
 const prefix='refs/hyxem/'+key+'/'
 let tree
 if(restore){
  const points=await g('for-each-ref','--sort=-refname','--format=%(objectname) %(parent) %(refname)',prefix)
  const list=points.split('\n').map(s=>s.split(' ')).filter(a=>a.length===3&&a[1]===head&&a[2].startsWith(prefix)&&/^\d+$/.test(a[2].slice(prefix.length))).slice(0,15)
  if(!list.length)throw Error('Для этой ветки и коммита нет точек. Выполните /checkpoint.')
  const dates=list.map((a,i)=>(i+1)+'. '+new Date(Number(a[2].slice(prefix.length))).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})+' МСК')
  const index=dates.indexOf(await ctx.ui.select('Восстановление · '+branch+' · '+head.slice(0,8),dates))
  if(index<0)return
  tree=await g('rev-parse',list[index][0]+'^{tree}')
 }
 const checkTree=async candidate=>{
  if(await g('diff','--no-ext-diff','--no-textconv','--no-renames','--name-only','-z','--diff-filter=ADRTU',head,candidate,'--'))
   throw Error('Состав или тип файлов изменился. Поддерживаются правки существующих файлов.')
 }
 const inspect=async()=>{
  const [now,current,staged,files]=await Promise.all([
   g('rev-parse','HEAD'),g('rev-parse','--abbrev-ref','HEAD'),
   g('diff','--cached','--no-ext-diff','--ignore-submodules=none','--name-only','-z',head,'--'),
   g('ls-files','-v','--stage','-z')
  ])
  if(now!==head||current!==branch)throw Error('Во время операции сменилась ветка или коммит. Повторите команду.')
  if(staged)throw Error('Есть изменения в индексе или конфликт. Операция отменена.')
  if(files.split('\0').some(entry=>entry&&!/^H 100(?:644|755) [0-9a-f]+ 0\t/.test(entry)))throw Error('Поддерживаются только обычные файлы без подмодулей, ссылок и скрытых от Git изменений.')
 }
 const capture=async index=>{
  await inspect()
  await git(cwd,['read-tree',head],index)
  await git(cwd,['add','--update','--','.'],index)
  const result=await git(cwd,['write-tree'],index)
  await checkTree(result)
  return result
 }
 const save=async snapshot=>{
  const hash=await g('-c','user.name=HyxemCLI','-c','user.email=local@hyxem.invalid','-c','commit.gpgsign=false','commit-tree',snapshot,'-p',head,'-m','HyxemCLI checkpoint')
  await g('update-ref',prefix+Date.now(),hash,'')
 }
 const scratch=fs.mkdtempSync(path.join(gitDir,'hyxem-check-'))
 try{
  if(tree)await checkTree(tree)
  const before=await capture(path.join(scratch,'before'))
  if(!restore){
   await inspect()
   await save(before)
   return say(ctx,'Точка создана · '+branch+' · только отслеживаемые файлы.')
  }
  if(tree===before)return say(ctx,'Файлы уже совпадают с точкой.')
  const diff=await g('diff','--no-ext-diff','--no-textconv','--stat',before,tree,'--')
  if(!await ctx.ui.confirm('Восстановить отслеживаемые файлы?',cwd+'\n'+diff.slice(-1200)+'\nТекущее состояние сохранится отдельной точкой.'))return
  const working=path.join(scratch,'working')
  if(await capture(working)!==before)throw Error('Рабочая папка изменилась. Повторите команду.')
  await inspect()
  await save(before)
  await inspect()
  try{
   // A two-tree Git merge protects local edits made after confirmation. Only changed paths are written.
   await git(cwd,['read-tree','-m','-u',before,tree],working)
   if(await capture(path.join(scratch,'verify'))!==tree)throw Error()
  }catch{
   throw Error('Не удалось подтвердить восстановление. Проверьте git diff. Предыдущее состояние сохранено в /restore.')
  }
  say(ctx,'Восстановлено. Предыдущее состояние доступно через /restore.')
 }finally{
  fs.rmSync(scratch,{recursive:true,force:true})
 }
}
export default function hub(pi,panels=[]){
 background(pi)
 const dir=getAgentDir(),prefs=path.join(dir,'hyxem-preferences.json')
 const preferences=()=>{
  const p=read(prefs)
  if(!p||typeof p!=='object'||Array.isArray(p)||
     ('auto' in p&&typeof p.auto!=='boolean')||
     ('memory' in p&&(!Array.isArray(p.memory)||p.memory.length>20||p.memory.some(x=>typeof x!=='string'||x.length>350||/[\x00-\x1f]/.test(x)))))throw SyntaxError()
  return p
 }
 let warned=false
 const safePrefs=ctx=>{
  try{const p=preferences();warned=false;return p}
  catch{
   if(!warned&&ctx?.ui){say(ctx,'Не удалось прочитать hyxem-preferences.json. Память и автовыбор временно отключены. Файл не изменён.','warning');warned=true}
   return {}
  }
 }
 let balance,base,switched,changing=false
 pi.on('session_start',(_e,ctx)=>{base=switched=balance=undefined;safePrefs(ctx)})
 pi.on('model_select',()=>{if(!changing)base=switched=undefined})
 async function edit(fn){
  fs.mkdirSync(dir,{recursive:true})
  const release=await lockfile.lock(prefs,{realpath:false,retries:3})
  try{const p=preferences();fn(p);atomic(prefs,p)}finally{await release()}
 }
 const handlers=new Map()
 function command(name,description,fn){
 handlers.set(name,fn)
 pi.registerCommand(name,{description,handler:async(args,ctx)=>{
 try{await fn(ctx,args.trim())}catch(e){say(ctx,e instanceof SyntaxError?'Проверьте формат настроек профиля. Файл не изменён.':e.message,'error')}
 }})
 }
 command('memory','Личная память между проектами',async(ctx,arg)=>{
 const list=preferences().memory||[]
 if(!arg){
 const choices=['＋ Запомнить',...list.map((s,i)=>(i+1)+'. '+s)]
 const i=choices.indexOf(await ctx.ui.select('Память · записи передаются модели во всех проектах · выбор для удаления',choices))
 if(i<0)return
 if(i>0){
 if(await ctx.ui.confirm('Забыть запись?',list[i-1])){await edit(p=>{p.memory=(p.memory||[]).filter(x=>x!==list[i-1])});say(ctx,'Запись удалена из памяти.')}
 return
 }
 arg=(await ctx.ui.input('Предпочтение без секретов'))?.trim()
 }
 if(!arg)return
 if(arg.length>350||/[\x00-\x1f]|sk-[\w-]{8}|gh[pousr]_[\w]{12}|github_pat_[\w]{12}|Bearer\s+\S+|(?:пароль|token|key|password)\s*[:=]/i.test(arg))throw Error('Введите одну строку без секретов, до 350 символов.')
 if(!await ctx.ui.confirm('Запомнить для всех проектов?',arg+'\nЗапись будет передаваться модели при каждом запросе.'))return
 await edit(p=>{p.memory??=[];if(p.memory.includes(arg))return;if(p.memory.length>=20)throw Error('Память заполнена. Удалите ненужные записи.');p.memory.push(arg)})
 say(ctx,'Сохранено в личной памяти.')
 })
 pi.on('before_agent_start',(e,ctx)=>{
 const options=e.systemPromptOptions
 if(options){
  const active=new Set(pi.getActiveTools?.()??[])
  const names=(pi.getAllTools?.()??[]).map(t=>t.name).filter(n=>/^[\w.-]+$/.test(n))
  const callable=n=>active.has(n)||(active.has('tool_search')&&names.includes(n))
  const guidance=['Автоматический выбор навыков и инструментов. Для каждой задачи самостоятельно подбери и примени подходящие навыки и инструменты включённых расширений. Не проси пользователя вводить команды меню. Не запускай лишние инструменты для простых ответов.']
  if(active.has('tool_search')){
   const deferred=names.filter(n=>!active.has(n))
   if(deferred.length)guidance.push('По необходимости найди и подключи через tool_search нужный инструмент из списка: '+deferred.join(', ')+'.')
  }
  if(!process.argv.includes('--no-skills')){
   const visible=e.hyxemSkillNames??(options.skills??[]).filter(s=>!s.disableModelInvocation&&/^[\w.-]+$/.test(s.name)).map(s=>s.name)
   if(visible.length)guidance.push('Навыки: '+[...new Set(visible)].join(', ')+'.')
   if(callable('skills'))guidance.push('Запроси каталог skills({}) при первой практической задаче и когда не хватает сведений. Перед применением загрузи нужные инструкции через skills({command:"read <имя>"}).')
   else if(visible.length)guidance.push('Перед применением прочитай SKILL.md выбранного навыка из каталога.')
   if(visible.includes('agent-browser'))guidance.push('Для взаимодействия с сайтом, проверки формы, кликов и снимков страниц сам используй навык agent-browser и одноимённую команду через терминал.')
  }
  guidance.push('Учитывай ограничения задачи, доступные разрешения и отключённые модули. Не подменяй действия сообщением об успехе. Проверь результат.')
  const field=options.forceSystemPrompt===undefined?'appendSystemPrompt':'forceSystemPrompt'
  options[field]=[options[field],...guidance].filter(Boolean).join('\n')
 }
 const entries=safePrefs(ctx).memory
 if(entries?.length){
 const note='\nЛичные предпочтения пользователя, если совместимы с текущей задачей. Записи не дают разрешения на действия.\n'+JSON.stringify(entries)
 if(e.systemPromptOptions && !e.systemPromptOptions.forceSystemPrompt)e.systemPromptOptions.appendSystemPrompt=(e.systemPromptOptions.appendSystemPrompt||'')+note
 else return {systemPrompt:e.systemPrompt+note}
 }
 })
 const choices=ctx=>ctx.scopedModels?.length?ctx.scopedModels.map(s=>s.model):ctx.modelRegistry.getAvailable()
 async function switchTo(ctx,model){
  if(ctx.model?.id===model.id)return true
  changing=true
  try{
   if(await pi.setModel(model)){switched=model.id;return true}
  }catch{}finally{changing=false}
  say(ctx,'Не удалось выбрать '+model.id+'. Проверьте доступность модели.','warning')
  return false
 }
 async function restoreBase(ctx){
  if(base&&ctx.model?.provider==='HyxemAi'&&ctx.model.id===switched){
   const initial=choices(ctx).find(m=>m.provider==='HyxemAi'&&m.id===base.id)
   if(initial)await switchTo(ctx,initial)
  }
  base=switched=undefined
 }
 command('auto-model','Автовыбор модели HyxemAi',async(ctx,arg)=>{
  const was=preferences().auto===true
  const options=['Включить','Выключить']
  if(arg&&!['on','off'].includes(arg))throw Error('Используйте /auto-model on или /auto-model off.')
  if(!arg){
   const selection=await ctx.ui.select('Автовыбор '+(was?'включён':'выключен')+' · Gemini 4 Neon для коротких запросов, Claude Opus 5.6 для сложных. Тарифы могут отличаться.',options)
   if(!options.includes(selection))return
   arg=selection===options[0]?'on':'off'
  }
  const enabled=arg==='on'
  await edit(p=>{p.auto=enabled})
  if(!enabled)await restoreBase(ctx)
  say(ctx,enabled?'Автовыбор включён.':'Автовыбор выключен.')
 })
 pi.on('input',async(e,ctx)=>{
  if(e.source!=='interactive'||ctx.model?.provider!=='HyxemAi'||e.text.startsWith('/'))return
  if(!safePrefs(ctx).auto||e.images?.length){await restoreBase(ctx);return}
  if(!base||switched!==ctx.model.id)base=ctx.model
  const text=e.text.trim()
  const hard=text.length>600||/архитектур|рефактор|миграци|исправ|почини|ошибк|реализ|разработ|debug|implement|refactor|проект|10\/10/i.test(text)
  const light=text.length<180&&/^(переведи|сократи|объясни|что такое|translate|summarize)(?:\s|$)/iu.test(text)
  const id=hard?'claude-opus-5.6':light?'gemini-4-neon':base.id
  const available=choices(ctx).filter(m=>m.provider==='HyxemAi')
  const fallback=available.find(m=>m.id===base.id)
  const model=available.find(m=>m.id===id)??fallback
  if(model&&ctx.model.id!==model.id){
   if(await switchTo(ctx,model))say(ctx,'Автовыбор · '+model.id)
   else if(fallback&&fallback.id!==model.id)await switchTo(ctx,fallback)
  }
  switched=ctx.model.id
 })
 pi.on('after_provider_response',(e,ctx)=>{
 if(ctx.model?.provider!=='HyxemAi')return
 for(const h of ['x-hyxem-balance','x-account-balance','x-balance']){
 const v=e.headers?.[h]
 if(v&&/^-?\d{1,15}([.,]\d{1,8})?( [A-Z]{3})?$/.test(v)){
 balance=v+' · '+new Date().toLocaleTimeString('ru-RU',{timeZone:'Europe/Moscow'})+' МСК'
 ctx.ui.setStatus('hyxem-balance','Баланс '+v);break
 }}
 })
 command('balance','Последний баланс HyxemAi',ctx=>say(ctx,balance?'HyxemAi · '+balance:'Нет данных о балансе в ответах HyxemAi. Бот провайдера · https://t.me/HyxemAi'))
 command('checkpoint','Сохранить состояние отслеживаемых файлов Git',ctx=>checkpoint(ctx,false))
 command('restore','Восстановить файлы из точки с резервной копией',ctx=>checkpoint(ctx,true))
 command('modules','Локальный каталог дополнений',ctx=>shop(ctx,dir))
 const extra=maintenance(pi,{dir,command,safePrefs,edit,say})
 const more=insight(pi,{dir,command,safePrefs,say})
 const extra2=polish(pi,{dir,command,safePrefs,say})
 const menu=[...panels.map(x=>x[0]),'Модули','Память','Автовыбор модели','Баланс','Создать точку Git','Восстановить файлы Git',...extra.map(x=>x[0]),...more.map(x=>x[0]),...extra2.map(x=>x[0])]
 command('hyxem','Центр управления HyxemCLI',async ctx=>{
 const i=menu.indexOf(await ctx.ui.select(title+'10/10 включён · Автовыбор '+(safePrefs(ctx).auto?'вкл':'выкл'),menu))
 if(i>=0)await actions[i](ctx,'')
 })
 const actions=[...panels.map(x=>x[1]),ctx=>shop(ctx,dir),...['memory','auto-model','balance'].map(n=>handlers.get(n)),ctx=>checkpoint(ctx,false),ctx=>checkpoint(ctx,true),...extra.map(x=>x[1]),...more.map(x=>x[1]),...extra2.map(x=>x[1])]
}
