import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {setup} from '../build/cli/dist/hyxem-setup.js'
import {maintenance} from '../build/cli/dist/extensions/maintenance.js'

test('Отмена, повторный ввод, сохранение модели и ключа',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hyxem-qa-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 let provider,model
 const settings={getDefaultProvider:()=>provider,getDefaultModel:()=>model,setDefaultModelAndProvider:(p,m)=>{provider=p;model=m},flush:async()=>{}}
 assert.equal(await setup(dir,settings,true,async()=>null),false)
 assert.deepEqual(fs.readdirSync(dir),[])
 const keys=['','test-only-no-real-key',null]
 assert.equal(await setup(dir,settings,true,async()=>keys.shift()),true)
 assert.equal(model,'claude-opus-5.6')
 assert.equal(provider,'HyxemAi')
 const read=f=>fs.readFileSync(path.join(dir,f),'utf8')
 assert.equal(JSON.parse(read('auth.json')).HyxemAi.key,'test-only-no-real-key')
 assert.ok(!read('models.json').includes('test-only-no-real-key'))
 model='manual'
 assert.equal(await setup(dir,settings,true,async()=>assert.fail()),true)
 assert.equal(model,'manual')
})
test('Расход учитывает только ответы в текущей ветке',async()=>{
 const commands={}
 let message
 maintenance(null,{command:(n,d,f)=>commands[n]=f,say:(_,m)=>message=m})
 await commands.usage({sessionManager:{getBranch:()=>['assistant','user','assistant'].map(role=>({type:'message',message:{role,usage:{input:3,output:4}}}))},getContextUsage:()=>({tokens:20,contextWindow:80})})
 assert.match(message,/Ввод\s+6\s+Вывод\s+8/)
 assert.match(message,/25%/)
})

test('Отступ справа при изменении ширины терминала', async t=>{
 const {createInteractiveTui}=await import('../build/cli/dist/modes/interactive/tui-renderer.js')
 const original=Object.getOwnPropertyDescriptor(process.stdout,'columns')
 t.after(()=>{
  if(original)Object.defineProperty(process.stdout,'columns',original)
  else delete process.stdout.columns
 })
 for(const tuiMode of ['regular','fullscreen']){
  const ui=createInteractiveTui({tuiMode})
  for(const width of [80,160,40,1,100]){
   Object.defineProperty(process.stdout,'columns',{value:width,configurable:true})
   assert.equal(ui.terminal.columns,process.platform==='win32'?Math.max(1,width-2):width)
  }
 }
})
