import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {stripVTControlCharacters as strip} from 'node:util'
import {visibleWidth} from '@earendil-works/pi-tui'
import {renderLayoutFrame} from '../node_modules/@earendil-works/pi-tui/dist/layout.js'
import {createChatViewport} from '../build/cli/dist/modes/interactive/chat-viewport.js'
import {bench,caption,aggregate,moscowDay,changes,workbench} from '../build/cli/dist/extensions/workbench.js'
import {undo} from '../build/cli/dist/extensions/undo.js'
import {paletteKey,palette,sideLines,settingGroups,layout} from '../build/cli/dist/modes/interactive/components/panels.js'
import {initTheme} from '../build/cli/dist/modes/interactive/theme/theme.js'
import {dashboard,HyxemHeader} from '../build/cli/dist/modes/interactive/components/hyxem-visual.js'
initTheme('dark')
test('Moscow day and month, header timestamp, footer spacing',()=>{
 const t=Date.parse('2026-12-31T21:15:00Z')
 assert.equal(moscowDay(t),'2027-01-01')
 const data=[t,t-3600000].map(timestamp=>({timestamp,role:'assistant',usage:{input:7,output:4},model:'m'}))
 assert.deepEqual(aggregate(data,t).get('m'),[11,11])
 const state={messages:[{role:'user',timestamp:t,content:'тест'}]}
 const app={session:{state},ui:{terminal:{rows:40}},defaultEditor:{hxApp:true},getStartupExpansionState:()=>false}
 assert.match(strip(new HyxemHeader(app).render(160)[1]),/00:15 МСК/)
 const rows=dashboard({state,width:200,pwd:'~',statsParts:['↓10'],percent:12})
 assert.equal(rows[0],'')
 assert.match(strip(rows[1]),/↓10    │    Контекст/)
})
test('no window names or process IDs above the editor',()=>{
 const previous=bench.tabs
 try{
  bench.tabs=[{pid:12345,label:'HyxemPreview'},{pid:67890,label:'other'}]
  const state={messages:[]}
  const header=new HyxemHeader({session:{state},ui:{terminal:{rows:40}},defaultEditor:{hxApp:true},getStartupExpansionState:()=>false})
  assert.deepEqual(header.render(140),[])
  state.messages.push({role:'user',content:'привет'})
  assert.doesNotMatch(strip(header.render(140).join('')),/HyxemPreview|12345|67890|other/)
 }finally{bench.tabs=previous}
})
test('palette search and escape preserve input, categories searchable',()=>{
 const e={tui:{terminal:{rows:30},requestRender(){}},getText:()=>'',setText(s){this.value=s},hxApp:{hxCommands:[{name:'plan',description:'Шаги'},{name:'stats',description:'Расход'}]}}
 paletteKey(e,'\x10')
 paletteKey(e,'расх')
 const rows=palette(e,64)
 assert.ok(rows.every(s=>visibleWidth(s)<=64))
 paletteKey(e,'\r')
 assert.equal(e.value,'/stats ')
 paletteKey(e,'\x10');paletteKey(e,'\x1b')
 assert.equal(e.value,'/stats ')
 assert.match(settingGroups([{id:'theme',label:'Тема'}])[0].label,/Экран/)
})
test('sidebar threshold, git numstat and title',t=>{
 const previous=bench.show
 bench.show=true
 t.after(()=>{bench.show=previous})
 assert.equal(caption('Пожалуйста, исправь экран'),'Исправь экран')
 assert.equal(caption('пароль 123'),'')
 bench.files=changes('2\t3\tsrc/test.js\0-\t-\tasset.bin\0')
 const app={session:{state:{messages:[{}]}},sessionManager:{getCwd:()=>'/demo'}}
 const panel=layout(app,{render:()=>['line']}).entries[1]
 assert.equal(panel.visible({width:125,height:35}),false)
 assert.equal(panel.visible({width:160,height:35}),true)
 const empty={render:()=>[],invalidate(){}}
 const viewport=createChatViewport({document:{render:()=>['Диалог']},pendingMessages:empty,status:empty,editor:{render:()=>['Ввод']},footer:empty})
 const root=layout(app,viewport.root)
 for(const [w,h] of [[35,12],[80,25],[125,30],[126,22],[160,46],[212,54],[90,24]]){
  const frame=renderLayoutFrame(root,w,h,()=>{})
  assert.equal(frame.lines.length,h)
  assert.ok(frame.lines.every(s=>visibleWidth(s)<=w))
  const all=strip(frame.lines.join('\n'))
  assert.match(all,/Диалог/)
  assert.match(all,/Ввод/)
  assert.equal(all.includes('Файлы'),w>=126&&h>=22)
 }
 for(const w of [30,34,40]){
  const rows=sideLines(app,w)
  assert.ok(rows.every(s=>visibleWidth(s)<=w))
  assert.match(strip(rows.join(' ')),/\+2 −3/)
 }
})
test('undo rechecks conflicts, preserves edits, removes new files after confirmation',async t=>{
 const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'hx-undo-'))
 t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}))
 const events={},ctx={cwd,mode:'tui',hasUI:true,isIdle:()=>true,ui:{confirm:async()=>true,notify(){}}}
 let run
 undo({on:(k,f)=>events[k]=f,registerCommand:(_,o)=>run=o.handler})
 const file=path.join(cwd,'a')
 fs.writeFileSync(file,'initial')
 for(const name of ['a','b']){
  events.tool_execution_start({toolName:'write',toolCallId:name,args:{path:name}},ctx)
  fs.writeFileSync(path.join(cwd,name),'agent')
  events.tool_execution_end({toolCallId:name})
 }
 fs.writeFileSync(file,'user')
 await run('',ctx)
 assert.equal(fs.readFileSync(file,'utf8'),'user')
 fs.writeFileSync(file,'agent')
 await run('',ctx)
 assert.equal(fs.readFileSync(file,'utf8'),'initial')
 assert.ok(!fs.existsSync(path.join(cwd,'b')))
})
test('plan accepts steps and toggles completion',async()=>{
 const commands={}
 workbench({on(){},registerCommand:(n,c)=>commands[n]=c.handler,appendEntry(){}})
 const ctx={mode:'tui',ui:{setStatus(){},select:async(_,x)=>x[0]}}
 await commands.plan('Анализ | Тест',ctx)
 await commands.plan('',ctx)
 assert.deepEqual(bench.steps.map(s=>s.done),[true,false])
})
