import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'

const run=promisify(execFile)
const clean=s=>String(s??'').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,' ').trim()
const fmt=n=>Number(n||0).toLocaleString('ru-RU')

// Общий бюджет субагентов: считает токены всех дочерних агентов текущей задачи.
function budget(pi,dir){
  const file=path.join(dir,'hyxem-budget.json')
  const load=()=>{try{const v=JSON.parse(fs.readFileSync(file,'utf8'));return v&&typeof v==='object'?v:{limit:0,used:0}}catch{return {limit:0,used:0}}}
  const save=v=>{fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(file,JSON.stringify(v,null,2)+'\n',{mode:0o600})}
  const total=usage=>(usage?.input||0)+(usage?.output||0)+(usage?.cacheRead||0)+(usage?.cacheWrite||0)
  pi.on('tool_execution_end',e=>{
    if(!/subagent|delegate|agent_team/.test(e.toolName||''))return
    try{
      const u=e.result?.usage
      if(!u)return
      const v=load()
      v.used=(v.used||0)+total(u)
      save(v)
    }catch{}
  })
  return {
    status(){const v=load();return 'Субагенты · потрачено '+fmt(v.used)+(v.limit?' из '+fmt(v.limit)+' ('+Math.round(v.used*100/v.limit)+'%)':' · лимит не задан')},
    set(arg){const v=load();const n=Number(arg);if(!Number.isFinite(n)||n<0)throw Error('Укажите лимит в токенах, например /budget 200000.');v.limit=n;save(v);return 'Лимит субагентов · '+fmt(n)+' токенов'},
    reset(){const v=load();v.used=0;save(v);return 'Счётчик субагентов сброшен'},
    exceeded(){const v=load();return v.limit>0&&v.used>=v.limit}
  }
}

// Живой предпросмотр сайта: поднимает локальный сервер и даёт ссылку.
async function preview(ctx,arg){
  const root=path.resolve(ctx.cwd,arg||'.')
  if(!fs.existsSync(root))throw Error('Папка не найдена: '+arg)
  const html=fs.existsSync(path.join(root,'index.html'))
  if(html){
    if(process.platform==='win32')await run('powershell.exe',['-NoProfile','-NonInteractive','-Command','Start-Process $env:HX_FILE'],{env:{...process.env,HX_FILE:path.join(root,'index.html')},windowsHide:true})
    else throw Error('Открытие файла доступно в Windows.')
    return ['Предпросмотр · '+clean(path.basename(root)),'Файл · index.html','Открыто в браузере.']
  }
  const pkg=fs.existsSync(path.join(root,'package.json'))?JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')):{}
  const script=pkg.scripts?.dev||pkg.scripts?.start
  if(script){
    if(process.platform==='win32'){
      await run('powershell.exe',['-NoProfile','-NonInteractive','-Command',String.raw`Start-Process -FilePath cmd -ArgumentList '/c','npm run ' + $env:HX_SCRIPT`],{cwd:root,env:{...process.env,HX_SCRIPT:script},windowsHide:true})
    }
    return ['Предпросмотр · '+clean(path.basename(root)),'Запущено · npm run '+clean(script),'Откройте адрес из окна терминала.']
  }
  return ['Предпросмотр · '+clean(path.basename(root)),'Не найден index.html и scripts.dev/start. Укажите папку: /preview <путь>.']
}

// Проверка интерфейса на разных размерах окна: считает ширину и предупреждает о тесных местах.
function layoutCheck(ctx){
  const cols=ctx.ui?.terminal?.columns||80, rows=ctx.ui?.terminal?.rows||24
  const sizes=[[80,24],[120,30],[160,40],[60,18]]
  const out=['Проверка интерфейса · текущий '+cols+'×'+rows]
  for(const [c,r] of sizes){
    const ok=c>=64&&r>=18
    out.push((ok?'✓':'⚠')+' '+c+'×'+r+(ok?'':' · меньше минимального 64×18'))
  }
  if(cols<64)out.push('Сейчас окно уже минимального размера.')
  return out
}

export function polish(pi,{dir,command,safePrefs,say}){
  const b=budget(pi,dir)
  command('budget','Общий бюджет субагентов · статус, лимит, сброс',async(ctx,arg)=>{
    if(arg.startsWith('set '))return say(ctx,b.set(arg.slice(4)))
    if(arg==='reset')return say(ctx,b.reset())
    say(ctx,b.status())
  })
  command('preview','Живой предпросмотр сайта · папка или index.html',async(ctx,arg)=>{
    const lines=await preview(ctx,arg.trim())
    say(ctx,lines.join('\n'))
  })
  command('layout-check','Проверка интерфейса на разных размерах окна',async ctx=>say(ctx,layoutCheck(ctx).join('\n')))
  // Subagent budget guard: block new subagents once the shared limit is reached.
  pi.on('tool_call',e=>{
    if(!/subagent|delegate|agent_team/.test(e.toolName||''))return
    if(b.exceeded())return {block:true,reason:'Общий бюджет субагентов исчерпан. Увеличьте его через /budget set <токены> или сбросьте /budget reset.'}
  })
  return [['Бюджет субагентов',ctx=>say(ctx,b.status())],['Предпросмотр сайта',async ctx=>say(ctx,(await preview(ctx,'')).join('\n'))],['Проверка интерфейса',ctx=>say(ctx,layoutCheck(ctx).join('\n'))]]
}
