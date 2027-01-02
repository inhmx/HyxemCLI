import fs from 'node:fs'
import path from 'node:path'

const fmt=n=>n.toLocaleString('ru-RU')
export function maintenance(pi,{dir,command,safePrefs,say}){
 const health=async ctx=>{
  const file=path.join(dir,'settings.json')
  const cfg=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')):{}
  const packages=cfg?.packages??[]
  if(!Array.isArray(packages)) throw Error('Проверьте список модулей в settings.json.')
  const missing=packages.map(x=>typeof x==='string'?x:x?.source).filter(x=>!x||typeof x!=='string'||(path.isAbsolute(x)&&!fs.existsSync(x)))
  const p=safePrefs(ctx)
  const quality=ctx.getSystemPrompt().includes('10/10 с первого запроса')
  const lines=[
   'HyxemCLI · проверка профиля',
   'Модель   '+(ctx.model?ctx.model.provider+' / '+ctx.model.id:'не выбрана'),
   'Рассуждения   '+(ctx.thinkingLevel||'по умолчанию'),
   'Самопроверка 10/10   '+(quality?'включена':'проверьте системные инструкции'),
   'Память   '+(p.memory?.length||0)+' из 20 записей',
   'Модули в настройках   '+packages.length+' · ошибок пути   '+missing.length,
   'Автовыбор модели   '+(p.auto?'вкл':'выкл')
  ]
  if(missing.length) lines.push('Проверьте пути · '+missing.map(x=>typeof x==='string'?path.basename(x):'не задан').join(', '))
  say(ctx,lines.join('\n'),missing.length||!quality||!ctx.model?'warning':'info')
 }
 const usage=async ctx=>{
  const rows=ctx.sessionManager.getBranch().filter(e=>e.type==='message'&&e.message.role==='assistant'&&e.message.usage).map(e=>e.message.usage)
  const sum=k=>fmt(rows.reduce((a,r)=>a+(Number.isFinite(r[k])?r[k]:0),0))
  const lines=['Токены · текущая ветка']
  if(rows.length)lines.push('Ввод   '+sum('input')+'    Вывод   '+sum('output'),'Кеш · чтение   '+sum('cacheRead')+'    запись   '+sum('cacheWrite'))
  else lines.push('Пока нет данных о расходе токенов.')
  const c=ctx.getContextUsage()
  if(Number.isFinite(c?.tokens)&&c.contextWindow>0)lines.push('Контекст   '+fmt(c.tokens)+' из '+fmt(c.contextWindow)+' · '+Math.round(c.tokens*100/c.contextWindow)+'%')
  say(ctx,lines.join('\n'))
 }
 command('diagnostics','Проверить профиль, модель, память и модули',health)
 command('doctor','Диагностика профиля, модели и модулей',health)
 command('usage','Показать расход токенов и заполнение контекста',usage)
 return [['Проверка профиля',health],['Токены и контекст',usage]]
}
