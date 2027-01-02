import fs from 'node:fs'
import path from 'node:path'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {randomUUID} from 'node:crypto'
import {stripVTControlCharacters} from 'node:util'
const worker=fileURLToPath(import.meta.url)
function write(dir,data){
 const file=path.join(dir,'state.json')
 fs.writeFileSync(file+'.tmp',JSON.stringify(data),{mode:0o600})
 fs.renameSync(file+'.tmp',file)
}
export function launch(root,cwd,text,options=[]){
 const id=randomUUID().slice(0,12),dir=path.join(root,id)
 fs.mkdirSync(root,{recursive:true,mode:0o700})
 fs.mkdirSync(dir,{mode:0o700})
 fs.writeFileSync(path.join(dir,'request'),text,{mode:0o600,flag:'wx'})
 write(dir,{status:'Запуск'})
 const proc=spawn(process.execPath,[worker,dir,...options],{cwd,detached:true,windowsHide:true,stdio:'ignore'})
 proc.on('error',e=>write(dir,{status:'Ошибка запуска',error:e.code}))
 proc.unref()
 return id
}
function work(dir,args){
 const file=n=>path.join(dir,n)
 const state={pid:process.pid,start:Date.now(),status:'В работе'}
 write(dir,state)
 const input=fs.readFileSync(file('request'),'utf8')
 fs.unlinkSync(file('request'))
 const out=fs.openSync(file('answer.txt'),'wx',0o600),log=fs.openSync(file('errors.txt'),'wx',0o600)
 const child=spawn(process.execPath,[fileURLToPath(new URL('../cli.js',import.meta.url)),'--print','--no-session','--no-approve',...args],{windowsHide:true,stdio:['pipe',out,log]})
 fs.closeSync(out);fs.closeSync(log)
 let stopped=false
 const timer=setInterval(()=>{
  if(!stopped&&fs.existsSync(file('stop'))){stopped=true;child.kill()}
 },500)
 child.stdin.on('error',e=>{state.error=e.code})
 child.on('error',e=>{state.error=e.code})
 child.on('close',code=>{
  clearInterval(timer)
  write(dir,{...state,end:Date.now(),code,status:stopped?'Остановлено':code===0&&!state.error?'Готово':'Ошибка'})
 })
 child.stdin.end(input)
}
if(process.argv[1]===worker){
 const dir=process.argv[2]
 try{work(dir,process.argv.slice(3))}catch(e){if(dir&&fs.existsSync(path.join(dir,'state.json')))write(dir,{status:'Ошибка запуска',error:e.code});throw e}
}
export function jobs(pi,dir){
 const root=path.join(dir,'background-jobs')
 pi.registerCommand('bg',{description:'Отдельная задача · /bg текст, list, show ID, stop ID',handler:async(raw,ctx)=>{
  const say=(text,type='info')=>ctx.ui.notify(stripVTControlCharacters(text),type)
  const arg=raw.trim()
  if(!arg||arg==='list'){
   const ids=fs.existsSync(root)?fs.readdirSync(root).filter(id=>/^[a-f0-9]{8}-[a-f0-9]{3}$/.test(id)):[]
   return say(ids.map(id=>{
    const s=JSON.parse(fs.readFileSync(path.join(root,id,'state.json'),'utf8'))
    if(!s.end&&s.pid)try{process.kill(s.pid,0)}catch{s.status='Процесс недоступен'}
    return id+'   '+s.status
   }).join('\n')||'Нет задач. /bg текст задания')
  }
  if(/^(stop|show)\b/.test(arg)){
   const [action,id]=arg.split(/\s+/)
   if(!/^[a-f0-9]{8}-[a-f0-9]{3}$/.test(id)||!fs.existsSync(path.join(root,id,'state.json')))return say('Неизвестный ID','error')
   const folder=path.join(root,id)
   if(action==='stop'){
    if(await ctx.ui.confirm('Прервать задачу '+id+'?','Уже выполненные действия сохранятся.'))fs.writeFileSync(path.join(folder,'stop'),'')
    return
   }
   const answer=path.join(folder,'answer.txt')
   return say(folder+'\n'+(fs.existsSync(answer)?fs.readFileSync(answer,'utf8').slice(-4000):'Запуск'))
  }
  if(!ctx.hasUI||!await ctx.ui.confirm('Запустить отдельно от окна?',ctx.cwd+'\n'+arg+'\nНовая сессия с доступом к проекту. Возможны расходы. Ответ и журнал сохраняются локально.'))return
  const opts=['--agent-dir',dir]
  if(ctx.model)opts.push('--provider',ctx.model.provider,'--model',ctx.model.id)
  say('Фоновая задача · '+launch(root,ctx.cwd,arg,opts)+'\n/bg list')
 }})
}
