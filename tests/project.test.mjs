import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {project} from '../src/project.js'
function harness(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hyxem-rules-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const events={},commands={},notices=[]
 let yes=true,draft=''
 const ctx={cwd:dir,hasUI:true,ui:{
  notify:value=>notices.push(value),select:async(_title,items)=>items[1],
  confirm:async()=>yes,getEditorText:()=>draft,setEditorText:text=>draft=text
 }}
 project({on:(e,fn)=>events[e]=fn,registerCommand:(key,cmd)=>commands[key]=cmd.handler},dir)
 const prompt=(opts={})=>{events.before_agent_start({systemPromptOptions:opts},ctx);return opts.forceSystemPrompt??opts.appendSystemPrompt??''}
 return {dir,ctx,events,commands,notices,prompt,yes:v=>yes=v,draft:()=>draft}
}
test('Уроки сохраняются по согласию и действуют только для выбранного проекта',async t=>{
 const h=harness(t)
 const rule='Пиши тесты на русском'
 h.events.input({source:'interactive',text:'Запомни для проекта, '+rule},h.ctx)
 assert.equal(h.prompt(),'')
 h.yes(false)
 await h.commands.lesson('',h.ctx)
 assert.equal(h.prompt(),'')
 h.yes(true)
 await h.commands.lesson('',h.ctx)
 assert.ok(h.prompt().includes(rule))
 const other=path.join(h.dir,'second')
 fs.mkdirSync(other);h.ctx.cwd=other
 assert.equal(h.prompt(),'')
 h.ctx.cwd=h.dir
 assert.ok(h.prompt({forceSystemPrompt:'custom'}).startsWith('custom\n'))
 await h.commands.lesson('',h.ctx)
 assert.equal(h.prompt(),'')
})
test('Секреты и управляющие знаки не попадают в правила, повреждённый файл сохраняется',async t=>{
 const h=harness(t)
 for(const line of ['token=12345','bad\u001b[0m','github_pat_'+'x'.repeat(35),'a'.repeat(351)])await h.commands.lesson(line,h.ctx)
 assert.equal(h.prompt(),'')
 await h.commands.lesson('Тестировать локально',h.ctx)
 const sub=path.join(h.dir,'lessons'),file=path.join(sub,fs.readdirSync(sub)[0])
 fs.writeFileSync(file,'broken')
 assert.equal(h.prompt(),'')
 await h.commands.lesson('Тест',h.ctx)
 assert.equal(fs.readFileSync(file,'utf8'),'broken')
})
test('Командная и визуальная проверки готовят черновик с сохранением ввода при отказе',async t=>{
 const h=harness(t)
 await h.commands.team('Проверить сборку',h.ctx)
 const first=h.draft()
 assert.match(first,/critic и tester/)
 h.yes(false)
 await h.commands['visual-check']('Проверить форму',h.ctx)
 assert.equal(h.draft(),first)
 h.yes(true)
 await h.commands['visual-check']('Проверить форму',h.ctx)
 assert.match(h.draft(),/agent-browser.*\n\nЗадача — Проверить форму/)
})
