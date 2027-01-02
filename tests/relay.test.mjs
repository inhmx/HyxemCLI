import test from 'node:test'
import assert from 'node:assert/strict'
import {fork,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {search} from '../src/indexer.js'

test('Граф · импорты TS, обратные связи, тесты, циклы',async t=>{
 const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'hx-map-'))
 t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}))
 execFileSync('git',['init','-q'],{cwd})
 fs.writeFileSync(path.join(cwd,'core.ts'),"import './ui.js'")
 fs.writeFileSync(path.join(cwd,'ui.ts'),"import './core.js'")
 fs.writeFileSync(path.join(cwd,'ui.test.ts'),"import './ui.js'")
 const result=await search(cwd,'core.ts')
 assert.match(result,/Используют ← ui.ts/)
 assert.match(result,/Связанные тесты · ui.test.ts/)
 assert.match(result,/до 2 модулей/)
})

test('Окно закрыто во время генерации · один запрос, сохранённый ответ, выход агента',{timeout:35000},async t=>{
 const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'hx-detach-'))
 let calls=0,worker
 const server=http.createServer(async(req,res)=>{
  for await(const part of req){}
  calls++
  worker.disconnect()
  await new Promise(resolve=>setTimeout(resolve,950))
  res.writeHead(200,{'Content-Type':'text/event-stream'})
  for(const [delta,finish_reason] of [[{role:'assistant'},null],[{content:'finished_after_disconnect'},null],[{},'stop']])
   res.write('data: '+JSON.stringify({id:'s',object:'chat.completion.chunk',created:123,model:'local',choices:[{index:0,delta,finish_reason}]})+'\n\n')
  res.end('data: [DONE]\n\n')
 })
 t.after(()=>{server.close();server.closeAllConnections();if(worker?.exitCode===null)worker.kill();else fs.rmSync(cwd,{recursive:true,force:true})})
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 fs.writeFileSync(path.join(cwd,'models.json'),JSON.stringify({providers:{HyxemAi:{apiKey:'dummy',baseUrl:'http://127.0.0.1:'+server.address().port+'/v1',api:'openai-completions',models:[{id:'local',name:'local'}]}}}))
 fs.writeFileSync(path.join(cwd,'settings.json'),JSON.stringify({defaultProvider:'HyxemAi',defaultModel:'local',quietStartup:true}))
 worker=fork(path.resolve('build/cli/dist/cli.js'),[],{cwd,detached:true,windowsHide:true,stdio:['ignore','ignore','ignore','ipc'],env:{...process.env,HOME:cwd,USERPROFILE:cwd,HYXEMCLI_CODING_AGENT_DIR:cwd,PI_CODING_AGENT_DIR:cwd,PI_OFFLINE:'1',NO_PROXY:'127.0.0.1',HYXEM_RELAY:'[100,30]'}})
 let screen='',sent=false
 worker.on('message',m=>{
  if(!m.output)return
  screen+=Buffer.from(m.output,'base64').toString()
  if(!sent&&screen.includes('Ctrl+L')){
   sent=true
   setTimeout(()=>{if(worker.connected)worker.send({input:Buffer.from('hello\r').toString('base64')})},300)
  }
 })
 const timer=setTimeout(()=>worker.kill(),25000)
 t.after(()=>clearTimeout(timer))
 const [code]=await once(worker,'exit')
 assert.equal(code,0,screen.slice(-480))
 assert.equal(calls,1)
 assert.ok(fs.readdirSync(cwd,{recursive:true}).some(n=>n.endsWith('.jsonl')&&fs.readFileSync(path.join(cwd,n),'utf8').includes('finished_after_disconnect')))
})
