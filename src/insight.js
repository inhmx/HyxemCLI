import fs from 'node:fs'
import path from 'node:path'

const clean=s=>String(s??'').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,' ').slice(0,160)
const clock=ms=>new Date(ms).toLocaleTimeString('ru-RU',{timeZone:'Europe/Moscow',hour:'2-digit',minute:'2-digit',second:'2-digit'})
const secs=ms=>ms>=60000?Math.floor(ms/60000)+' мин '+Math.round(ms%60000/1000)+' с':Math.round(ms/1000)+' с'

// Диагностика соединения: модель, провайдер, адрес, доступность, задержка.
async function probe(ctx){
  const model=ctx.model
  if(!model)return ['Модель не выбрана. Выберите её через /model.']
  const lines=['Соединение']
  lines.push('Модель   '+clean(model.provider)+' / '+clean(model.id))
  let base=model.baseUrl||model.provider
  try{
    const reg=ctx.modelRegistry
    const entry=reg?.getProvider?.(model.provider)
    if(entry?.baseUrl)base=entry.baseUrl
  }catch{}
  lines.push('Адрес   '+clean(base))
  if(!/^https?:\/\//.test(String(base)))return lines
  const started=Date.now()
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),8000)
  timer.unref?.()
  try{
    const res=await fetch(base,{method:'HEAD',redirect:'manual',signal:controller.signal})
    lines.push('Ответ   '+res.status+' за '+(Date.now()-started)+' мс')
  }catch(e){
    lines.push('Ответ   ошибка за '+(Date.now()-started)+' мс · '+clean(e.name==='AbortError'?'таймаут':e.message))
  }finally{clearTimeout(timer)}
  const c=ctx.getContextUsage?.()
  if(Number.isFinite(c?.tokens)&&c.contextWindow>0)lines.push('Контекст   '+Math.round(c.tokens*100/c.contextWindow)+'%')
  return lines
}

// Таймлайн задачи: что делал агент и сколько это заняло.
function timeline(ctx){
  const branch=ctx.sessionManager?.getBranch?.()||[]
  const rows=[]
  let start,last
  for(const entry of branch){
    if(entry.type!=='message')continue
    const m=entry.message
    if(!m)continue
    const t=Date.parse(m.timestamp||entry.timestamp||0)
    if(m.role==='user'&&typeof m.content==='string'&&!start){start=t||Date.now()}
    if(m.role==='assistant'){
      if(!start)start=t
      const text=Array.isArray(m.content)?m.content.filter(p=>p.type==='text').map(p=>p.text).join(' '):m.content
      rows.push({t:Number.isFinite(t)?t:Date.now(),kind:'Ответ',text:clean(text||'…').slice(0,90)})
      last=t
    }
    if(m.role==='toolResult')rows.push({t:Number.isFinite(t)?t:Date.now(),kind:'Инструмент',text:clean(m.toolName||'')+(m.isError?' · ошибка':'')})
  }
  if(!rows.length)return ['В этой сессии пока нет задач.']
  const out=['Таймлайн · '+rows.length+' событий']
  let prev=start||rows[0].t
  for(const r of rows.slice(-24)){
    const delta=r.t-prev
    out.push(clock(r.t)+'   +'+(delta>=1000?secs(delta):delta+' мс')+'   '+r.kind+'   '+r.text)
    prev=r.t
  }
  if(last&&start)out.push('Всего   '+secs(last-start))
  return out
}

export function insight(pi,{dir,command,safePrefs,say}){
  const forget=path.join(dir,'hyxem-errors.json')
  const load=()=>{try{const v=JSON.parse(fs.readFileSync(forget,'utf8'));return Array.isArray(v)?v:[]}catch{return []}}
  const save=v=>{fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(forget,JSON.stringify(v,null,2)+'\n',{mode:0o600})}

  command('net','Диагностика соединения с моделью',async ctx=>{
    const lines=await probe(ctx)
    say(ctx,lines.join('\n'),lines.some(l=>l.includes('ошибка'))?'warning':'info')
  })

  command('activity-log','Таймлайн задачи: что делал агент и сколько это заняло',async ctx=>{
    say(ctx,timeline(ctx).join('\n'))
  })

  command('errors','Повторяющиеся ошибки задач',async ctx=>{
    const list=load()
    if(!list.length)return say(ctx,'Ошибок в этом профиле пока нет.')
    say(ctx,['Повторяющиеся ошибки',...list.slice(-12).map(e=>e.count+' × '+clean(e.text))].join('\n'))
  })

  pi.on('tool_execution_end',(e,ctx)=>{
    if(!e.isError)return
    try{
      const text=clean(String(e.error?.message||e.result?.content?.map(c=>c.text).join(' ')||'')).slice(0,200)
      if(!text)return
      const list=load()
      const row=list.find(x=>x.text===text)
      if(row)row.count++
      else list.push({text,count:1,first:Date.now()})
      while(list.length>40)list.shift()
      save(list)
      if(row&&row.count>=3&&ctx.hasUI)ctx.ui.notify('Эта ошибка уже повторялась '+row.count+' раза. Проверьте окружение перед повтором.','warning')
    }catch{}
  })

  pi.on('session_start',(_e,ctx)=>{
    if(ctx.hasUI&&ctx.mode==='tui')return
  })
  return [['Диагностика соединения',async ctx=>say(ctx,(await probe(ctx)).join('\n'))],['Таймлайн задачи',async ctx=>say(ctx,timeline(ctx).join('\n'))]]
}
