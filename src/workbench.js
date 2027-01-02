import fs from 'node:fs'
import path from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {randomUUID} from 'node:crypto'
import {getAgentDir} from '../config.js'

const run=promisify(execFile)
const clean=s=>String(s??'').replace(/[\x00-\x1f\x7f-\x9f]/g,' ').trim()
export const bench={files:[],steps:[],status:'',tabs:[],show:false}
const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'})
export const moscowDay=n=>day.format(n)
export function caption(text){
 const s=clean(text).replace(/^(?:привет[!,. ]+|пожалуйста[, ]+|можешь\s+|помоги\s+|мне нужно\s+)+/iu,'').split(/[.!?]\s/)[0]
 if(!s || /(?:sk-|https?:|@|[a-z0-9_-]{34}|пароль|токен|api.key|secret)/i.test(s))return ''
 return s[0].toUpperCase()+s.slice(1,63).replace(/\s+\S*$/u,m=>s.length>64?'':m)
}
export function changes(raw){
 return raw.split('\0').filter(Boolean).map(row=>{
  const [a,b,...rest]=row.split('\t')
  return {file:clean(rest.join(' ')),add:a,del:b}
 }).filter(x=>x.file)
}
async function scan(ctx){
 const seq=bench.seq=(bench.seq||0)+1
 const args=['-c','core.quotepath=false','-c','core.fsmonitor=false','diff','--no-ext-diff','--no-textconv','--no-renames','--numstat','-z','HEAD','--','.']
 try{
  const {stdout}=await run('git',args,{cwd:ctx.cwd,windowsHide:true,timeout:3500,maxBuffer:2e6})
  if(seq===bench.seq){bench.files=changes(stdout);bench.git=true;bench.redraw?.()}
 }catch{if(seq===bench.seq){bench.files=[];bench.git=false;bench.redraw?.()}}
}
export function aggregate(messages,now=Date.now()){
 const today=moscowDay(now),rows=new Map()
 for(const m of messages){
  if(m?.role!=='assistant'||!m.usage||!Number.isFinite(m.timestamp))continue
  const date=moscowDay(m.timestamp)
  if(date.slice(0,7)!==today.slice(0,7)||date>today)continue
  const name=clean(m.model)||'Без модели',n=(m.usage.input||0)+(m.usage.output||0)
  const row=rows.get(name)||[0,0]
  if(date===today)row[0]+=n
  row[1]+=n
  rows.set(name,row)
 }
 return rows
}
async function statistics(ctx){
 const {SessionManager}=await import('../core/session-manager.js')
 const all=await SessionManager.listAll()
 const seen=new Set(),messages=[]
 const take=e=>{
  const m=e.message
  if(e.type!=='message'||m?.role!=='assistant'||!m.usage)return
  const id=[e.id,m.timestamp,m.model].join('/')
  if(!seen.has(id)){seen.add(id);messages.push({timestamp:m.timestamp,role:m.role,model:m.model,usage:m.usage})}
 }
 ctx.sessionManager.getEntries().forEach(take)
 let skipped=0
 for(const file of all){
  if(file.modified && moscowDay(new Date(file.modified)).slice(0,7)<moscowDay(Date.now()).slice(0,7))continue
  try{
   const data=await fs.promises.readFile(file.path,'utf8')
   for(const line of data.split('\n'))if(line.trim())try{take(JSON.parse(line))}catch{skipped++}
  }catch{skipped++}
 }
 const rows=[...aggregate(messages)].sort((a,b)=>b[1][1]-a[1][1])
 const num=n=>n.toLocaleString('ru-RU')
 ctx.ui.notify(['Вход + выход   ·   сегодня  /  месяц   ·   МСК',...rows.map(([m,[a,b]])=>m+'   '+num(a)+'  /  '+num(b)),!rows.length?'Пока нет данных':'',skipped?'Пропущено записей или файлов: '+skipped:''].filter(Boolean).join('\n'),'info')
}
const tabsDir=()=>path.join(getAgentDir(),'hyxem-tabs')
function refreshTabs(){
 const was=bench.tabs.map(t=>t.pid).join()
 try{
  bench.tabs=fs.readdirSync(tabsDir()).filter(f=>/^\d+\.json$/.test(f)).flatMap(f=>{
   try{
    const pid=parseInt(f)
    process.kill(pid,0)
    const {label}=JSON.parse(fs.readFileSync(path.join(tabsDir(),f),'utf8'))
    return [{pid,label:clean(label).slice(0,24)}]
   }catch{return []}
  }).sort((a,b)=>a.pid-b.pid)
 }catch{bench.tabs=[]}
 if(was!==bench.tabs.map(t=>t.pid).join())bench.redraw?.()
}
export async function activateTab(pid){
 if(!bench.tabs.some(t=>t.pid===pid)||pid===process.pid)return
 await run('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$w=New-Object -ComObject WScript.Shell; if(!$w.AppActivate('HyxemAi ["+Number(pid)+"]')){exit 1}"],{windowsHide:true,timeout:5000})
}
async function newTab(ctx){
 const env={...process.env,HX_TAB_NODE:process.execPath,HX_TAB_CLI:process.argv[1],HX_TAB_ID:randomUUID()}
 await run('powershell.exe',['-NoProfile','-NonInteractive','-Command',String.raw`Start-Process -FilePath $env:HX_TAB_NODE -ArgumentList ('"'+$env:HX_TAB_CLI+'" --session-id '+$env:HX_TAB_ID) -WorkingDirectory (Get-Location).Path -WindowStyle Normal`],{cwd:ctx.cwd,env,windowsHide:true})
}
async function attach(pi,ctx,args){
 const name=(args||await ctx.ui.input('Файл для просмотра','Путь к файлу'))?.trim().replace(/^"|"$/g,'')
 if(!name)return
 const file=path.resolve(ctx.cwd,name),stat=await fs.promises.stat(file)
 if(!stat.isFile()||stat.size>8*1024*1024)throw Error('Выберите обычный файл до 8 МБ.')
 const data=await fs.promises.readFile(file)
 const ext=path.extname(file).toLowerCase()
 if(ext==='.pdf'){
  const pages=(data.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length
  if(!await ctx.ui.confirm('Открыть PDF в системном просмотрщике?',clean(path.basename(file))+'  ·  '+(pages||'?')+' стр.'))return
  if(process.platform!=='win32')throw Error('Просмотр PDF доступен в Windows.')
  await run('powershell.exe',['-NoProfile','-NonInteractive','-Command','Start-Process -FilePath $env:HX_PDF'],{env:{...process.env,HX_PDF:file},windowsHide:true})
  return
 }
 const mime={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif'}[ext]
 const label=clean(path.basename(file))+'  ·  '+stat.size+' Б'
 if(mime){
  if(!ctx.model?.input?.includes('image'))throw Error('У выбранной модели нет поддержки изображений.')
  if(process.platform==='win32'){
   await run('powershell.exe',['-NoProfile','-NonInteractive','-Command',String.raw`Add-Type -AssemblyName System.Windows.Forms; $p=New-Object Windows.Forms.PictureBox; $p.Dock='Fill'; $p.SizeMode='Zoom'; $p.Load($env:HX_IMAGE); $f=New-Object Windows.Forms.Form; $f.Text='HyxemAi'; $f.Width=820; $f.Height=620; $f.Controls.Add($p); [void]$f.ShowDialog()`],{env:{...process.env,HX_IMAGE:file},windowsHide:true})
  }else throw Error('Просмотр изображений доступен в Windows.')
 }else{
  if(data.includes(0)||data.length>128*1024)throw Error('Нужен текстовый файл до 128 КБ.')
  const {matchesKey,truncateToWidth,wrapTextWithAnsi}=await import('@earendil-works/pi-tui')
  const content=data.toString('utf8').replace(/\r\n/g,'\n').replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f]/g,' ')
  if(!await ctx.ui.custom((tui,theme,_kb,done)=>{
   let top=0,lines=[],size=1,lastWidth=0
   return {invalidate(){lastWidth=0},render(w){
    size=Math.max(1,Math.min(24,tui.terminal.rows-7))
    if(w!==lastWidth){lines=wrapTextWithAnsi(content,Math.max(1,w-2));lastWidth=w}
    top=Math.min(top,Math.max(0,lines.length-size))
    const help=(top+1)+' / '+lines.length+'   ↑↓ прокрутка   Enter далее   Esc отмена'
    return [theme.fg('accent',truncateToWidth(label,w)),...lines.slice(top,top+size),theme.fg('muted',truncateToWidth(help,w))]
   },handleInput(key){
    if(matchesKey(key,'escape')||matchesKey(key,'ctrl+c'))return done(false)
    if(matchesKey(key,'enter'))return done(true)
    const n=matchesKey(key,'pageUp')?-size:matchesKey(key,'pageDown')?size:matchesKey(key,'up')?-1:matchesKey(key,'down')?1:0
    top=Math.max(0,top+n);tui.requestRender()
   }}
  }))return
 }
 const prompt=await ctx.ui.input('Запрос для '+label,'Что сделать с файлом?')
 if(!prompt?.trim()||!await ctx.ui.confirm('Отправить файл целиком?',label+'\n'+clean(prompt)))return
 const part=mime?{type:'image',mimeType:mime,data:data.toString('base64')}:{type:'text',text:path.basename(file)+'\n'+data.toString('utf8')}
 pi.sendUserMessage([{type:'text',text:prompt},part],{deliverAs:'followUp'})
}
export function workbench(pi){
 let tabFile,timer
 const register=(name,description,fn)=>pi.registerCommand(name,{description,handler:async(args,ctx)=>{
  try{if(ctx.mode!=='tui')throw Error('Откройте интерактивный терминал.');await fn(ctx,args.trim())}
  catch(e){ctx.ui.notify(clean(e.message).slice(0,200),'error')}
 }})
 register('stats','Токены по моделям за день и месяц',statistics)
 register('attach','Посмотреть файл или изображение перед отправкой',(ctx,args)=>attach(pi,ctx,args))
 register('sidebar','Боковая панель проекта',async ctx=>{bench.show=!bench.show;ctx.ui.notify(bench.show?'Панель включена от 126 колонок':'Панель скрыта','info')})
 register('slow','Время загрузки расширений',ctx=>{
  const list=[...(globalThis.hxImports||new Map())].sort((a,b)=>b[1]-a[1])
  ctx.ui.notify(list.slice(0,14).map(([file,n])=>Math.round(n)+' мс   '+clean(file.split('node_modules').pop())).join('\n')||'Нет замеров','info')
 })
 register('tab','Вкладки в одном окне · new / list / switch N',async(ctx,arg)=>{
  const {SessionManager}=await import('../core/session-manager.js')
  const all=await SessionManager.listAll()
  const list=all.slice(0,30)
  const labels=['+ Новый сеанс в этом окне',...list.map(x=>{
   const name=clean(x.name||x.title||path.basename(x.path||'').replace(/\.jsonl?$/,'')).slice(0,40)||'Сеанс'
   return name+(x.modified?'  ·  '+new Date(x.modified).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'}):'')
  })]
  if(arg==='list'){ctx.ui.notify(['Вкладки · текущий сеанс '+clean(ctx.sessionManager.getSessionId?.()||'')+'',...labels].join('\n'),'info');return}
  let i=-1
  if(arg==='new')i=0
  else if(/^switch \d+$/.test(arg))i=Number(arg.split(' ')[1])
  else if(arg){i=labels.findIndex(l=>l.includes(arg))}
  else i=labels.indexOf(await ctx.ui.select('Вкладки · откройте сеанс в этом же окне',labels))
  if(i<0)return
  if(i===0){await ctx.newSession?.();ctx.ui.notify('Новый сеанс открыт в этом окне.','info');return}
  const target=list[i-1]
  if(!target)return
  if(!await ctx.ui.confirm('Переключить вкладку?',labels[i]+'\nТекущий сеанс останется сохранённым.'))return
  await ctx.switchSession?.(target.path||target.file||target,{})
 })
 register('plan','Шаги через | · отметить выполненные',async(ctx,arg)=>{
  if(arg==='clear')bench.steps=[]
  else if(arg)bench.steps=arg.split('|').map(clean).filter(Boolean).slice(0,40).map(text=>({text,done:false}))
  else if(bench.steps.length){
   const choices=bench.steps.map((s,i)=>(s.done?'✓ ':'○ ')+(i+1)+'. '+s.text)
   const i=choices.indexOf(await ctx.ui.select('Отметить шаг',choices))
   if(i<0)return
   bench.steps[i].done=!bench.steps[i].done
  }else return ctx.ui.notify('/plan Анализ | Правки | Проверка','info')
  pi.appendEntry('hx-plan',bench.steps.map(s=>({...s})))
  ctx.ui.setStatus('hx-plan',bench.steps.length?'План  '+bench.steps.filter(s=>s.done).length+'/'+bench.steps.length:undefined)
 })
 function saveTab(ctx){
  try{
   fs.mkdirSync(tabsDir(),{recursive:true})
   tabFile=path.join(tabsDir(),process.pid+'.json')
   fs.writeFileSync(tabFile,JSON.stringify({label:path.basename(ctx.cwd)||'Сеанс'}))
   refreshTabs()
  }catch{}
 }
 pi.on('session_start',(_e,ctx)=>{
  if(ctx.mode!=='tui')return
  bench.seq=(bench.seq||0)+1;bench.files=[];bench.git=undefined;bench.status='';bench.steps=[]
  const p=ctx.sessionManager.getBranch().findLast(e=>e.type==='custom'&&e.customType==='hx-plan')
  if(Array.isArray(p?.data))bench.steps=p.data.filter(s=>typeof s?.text==='string').slice(0,40).map(s=>({text:clean(s.text),done:!!s.done}))
  saveTab(ctx)
  clearInterval(timer)
  timer=setInterval(refreshTabs,1800).unref()
  if(ctx.sessionManager.getBranch().some(e=>e.type==='message'))void scan(ctx)
 })
 pi.on('session_shutdown',()=>{clearInterval(timer);bench.seq++;if(tabFile)try{fs.unlinkSync(tabFile)}catch{}})
 pi.on('before_agent_start',(e,ctx)=>{
  if(ctx.mode!=='tui')return
  const name=caption(e.prompt)
  if(name&&!pi.getSessionName()&&!ctx.sessionManager.getBranch().some(e=>e.message?.role==='user'))pi.setSessionName(name)
  bench.status='Ожидание ответа'
  ctx.ui.setStatus('hx-link',undefined)
 })
 pi.on('tool_execution_start',e=>{bench.status=clean(e.toolName)})
 pi.on('tool_execution_end',()=>{bench.status='Ожидание ответа'})
 pi.on('message_update',(_e,ctx)=>{
  if(ctx.mode!=='tui'||bench.status==='Получение ответа')return
  bench.status='Получение ответа'
  ctx.ui.setStatus('hx-link',undefined)
 })
 pi.on('agent_end',(e,ctx)=>{
  if(ctx.mode!=='tui')return
  const last=e.messages?.findLast(m=>m.role==='assistant')
  bench.status=last?.stopReason==='error'?'Ошибка ответа':last?.stopReason==='aborted'?'Остановлено':'Ответ получен'
  ctx.ui.setStatus('hx-link',last?.stopReason==='error'?bench.status:undefined)
  void scan(ctx).then(()=>{try{ctx.ui.setStatus('hx-files',bench.files.length?'Δ '+bench.files.length:undefined)}catch{}})
 })
}
