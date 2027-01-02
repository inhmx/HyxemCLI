import test from 'node:test'
import assert from 'node:assert/strict'
import {controls} from '../src/control.js'
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
test('controls · loop guard, adaptive depth, modes and local project',async t=>{
 const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'hx-control-'))
 t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}))
 execFileSync('git',['init','-q'],{cwd})
 fs.writeFileSync(path.join(cwd,'a.txt'),'проверка')
 const events={},cmd={},notes=[]
 let level='medium'
 const ctx={cwd,model:{reasoning:true},ui:{notify:s=>notes.push(s),select:(_,items)=>items[0]}}
 controls({registerCommand:(k,v)=>cmd[k]=v.handler,on:(k,v)=>events[k]=v,getThinkingLevel:()=>level,setThinkingLevel:v=>level=v})
 await cmd.files('a.txt',ctx)
 assert.match(notes.pop(),/проверка/)
 await cmd.verify('',ctx)
 assert.match(notes.pop(),/Git diff проверен/)
 await cmd['effort-auto']('on',ctx)
 events.before_agent_start({prompt:'архитектура'},ctx)
 assert.equal(level,'high')
 events.agent_settled()
 assert.equal(level,'medium')
 const e={toolCallId:1,toolName:'read',input:{path:'x'}}
 for(let i=0;i<3;i++){assert.equal(events.tool_call(e),undefined);events.tool_execution_end({...e,isError:true})}
 assert.equal(events.tool_call(e).block,true)
 assert.equal(events.tool_call({...e,input:{path:'y'}}),undefined)
 events.before_agent_start({prompt:'привет'},ctx)
 assert.equal(events.tool_call(e),undefined)
 assert.equal(level,'low')
 events.agent_settled()
})
