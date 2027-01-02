import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'

// Drive Pi's real extension runner, streaming adapter, tool loop and deferred
// follow-up dispatch. Only the provider is fake, on an ephemeral loopback port.
for(const scenario of ['успех','ошибка провайдера','отмена через /stop','инструмент вопреки запрету','цель'])
test('Pi SDK · очередь и ревью без инструментов · '+scenario,{timeout:45000},async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'hyxem-pi-integration-'))
 const cwd=path.join(root,'repo'),agentDir=path.join(root,'profile')
 fs.mkdirSync(cwd)
 fs.mkdirSync(agentDir)
 fs.writeFileSync(path.join(cwd,'sample.txt'),'Локальная проверка чтения')
 const backup={}
 for(const [key,value] of Object.entries({
  HYXEMCLI_CODING_AGENT_DIR:agentDir,PI_CODING_AGENT_DIR:agentDir,
  HOME:root,USERPROFILE:root,NO_PROXY:'127.0.0.1,localhost',
  ...(process.platform==='win32'?{}:{no_proxy:'127.0.0.1,localhost'})
 })){
  backup[key]=process.env[key]
  process.env[key]=value
 }
 const requests=[],notes=[],errors=[],settled=[],opened=[],network=[],executed=[]
 const first=Promise.withResolvers()
 let session,runtime
 const server=http.createServer(async(req,res)=>{
  try{
   let raw=''
   for await(const part of req)raw+=part
   const payload=JSON.parse(raw)
   const step=requests.push({payload,url:req.url})
   if(step===1)await first.promise
   if(step>4){res.writeHead(400);res.end('Unexpected extra request');return}
   if(step===3&&scenario==='отмена через /stop')return // Hold the response until Pi cancels the request.
   if(step===3&&scenario==='ошибка провайдера'){
    res.writeHead(400,{'Content-Type':'application/json'})
    res.end(JSON.stringify({error:{message:'Simulated review rejection'}}))
    return
   }
   res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'})
   const chunk=(delta,finish_reason=null)=>{
    const data={id:'chatcmpl-test-'+step,object:'chat.completion.chunk',created:Math.floor(Date.now()/1000),model:'local-model',
     choices:[{index:0,delta,finish_reason}]}
    res.write('data: '+JSON.stringify(data)+'\n\n')
   }
   chunk({role:'assistant'})
   if(step===1||(step===3&&scenario==='инструмент вопреки запрету')){
    chunk({tool_calls:[{index:0,id:'call_sample_'+step,type:'function',function:{name:'read',arguments:JSON.stringify({path:'sample.txt'})}}]})
    chunk({},'tool_calls')
   }else{
    chunk({content:scenario==='цель'&&step===2?'Прочитал файл\n[GOAL:CONTINUE]':['','','Первый ответ','Итог ревью','Второй ответ'][step]})
    chunk({},'stop')
   }
   res.end('data: [DONE]\n\n')
  }catch(e){errors.push(e.message);res.destroy()}
 })
 t.after(async()=>{
  first.resolve()
  server.closeAllConnections()
  server.close()
  try{
   if(session&&!session.isIdle)await session.abort()
   session?.dispose()
   await runtime?.dispose()
  }finally{
   for(const [key,value] of Object.entries(backup)){
    if(value===undefined)delete process.env[key]
    else process.env[key]=value
   }
   fs.rmSync(root,{recursive:true,force:true})
  }
 })
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const origin='http://127.0.0.1:'+server.address().port
 const original=globalThis.fetch
 t.mock.method(globalThis,'fetch',async(url,params)=>{
  const target=new URL(typeof url==='string'||url instanceof URL?url:url.url)
  if(target.origin!==origin){
   network.push('Внешний запрос запрещён')
   throw Error('Only localhost is available')
  }
  return original(url,params)
 })
 const {createAgentSession,ModelRuntime,SessionManager,SettingsManager,DefaultResourceLoader,getAgentDir}=
  await import('../build/cli/dist/index.js')
 const {pilot}=await import('../src/pilot.js')
 assert.equal(getAgentDir(),agentDir)
 const modelsPath=path.join(agentDir,'models.json')
 fs.writeFileSync(modelsPath,JSON.stringify({providers:{'local-pilot':{
  baseUrl:origin+'/v1',api:'openai-completions',apiKey:'local-dummy-key',
  models:[{id:'local-model',name:'In-memory test',contextWindow:128000,maxTokens:2048}]
 }}}))
 runtime=await ModelRuntime.create({authPath:path.join(agentDir,'auth.json'),modelsPath,
  modelsStorePath:path.join(agentDir,'models-cache'),allowModelNetwork:false,refreshOnCreate:false})
 const model=runtime.getModel('local-pilot','local-model')
 assert.equal(model?.baseUrl,origin+'/v1')
 const settingsManager=SettingsManager.inMemory({retry:{enabled:false},compaction:{enabled:false},cacheWarming:'off'})
 const resourceLoader=new DefaultResourceLoader({
  cwd,agentDir,settingsManager,noExtensions:true,noSkills:true,noPromptTemplates:true,noThemes:true,
  extensionFactories:[pi=>{
   pilot(pi,agentDir)
   pi.on('before_agent_start',e=>{opened.push(e.prompt??e.message?.customType)})
   // Pi emits tool_execution_start even for rejected calls. Only the end
   // event records whether the action ran or the request was cancelled.
   pi.on('tool_execution_end',e=>{executed.push({tool:e.toolName,error:e.isError,result:e.result})})
   pi.on('agent_settled',e=>{settled.push(e.aborted)})
  }]
 })
 await resourceLoader.reload()
 const created=await createAgentSession({cwd,agentDir,resourceLoader,settingsManager,modelRuntime:runtime,
  model,tools:['read'],sessionManager:SessionManager.inMemory(cwd)})
 session=created.session
 await session.bindExtensions({
  mode:'rpc',uiContext:{confirm:async()=>true,notify:(text,kind)=>notes.push({text,kind})},onError:e=>errors.push(e.error??e.message)
 })
 const until=async predicate=>{
  const started=Date.now()
  while(!predicate()){
   if(errors.length||network.length||notes.some(n=>n.kind==='error')||Date.now()-started>7000){
    const assistant=session.state.messages.filter(m=>m.role==='assistant').map(m=>[m.stopReason,m.errorMessage])
    assert.fail(JSON.stringify({errors,network,notes,opened,settled,assistant,requests:requests.length}))
   }
   await delay(15)
  }
 }
 if(scenario==='цель'){
  first.resolve()
  await session.prompt('/goal 2 Прочти sample.txt')
  await until(()=>settled.length>=2&&session.isIdle)
  assert.deepEqual(opened,['hyxem-goal','hyxem-goal'])
  assert.equal(requests.length,3)
  assert.deepEqual(settled,[false,false])
  return
 }
 await session.prompt('/pilot on 1')
 await session.prompt('/queue Прочти sample.txt')
 await until(()=>requests.length===1)
 await session.prompt('/queue Второе задание')
 assert.equal(requests.length,1)
 first.resolve()
 const journal=path.join(agentDir,'pilot')
 const [entry]=fs.readdirSync(journal).filter(name=>name.endsWith('.json'))
 const state=()=>JSON.parse(fs.readFileSync(path.join(journal,entry),'utf8'))
 if(scenario!=='успех'){
  await until(()=>requests.length>=3)
  if(scenario==='отмена через /stop')await session.prompt('/stop')
  await until(()=>settled.length>=2&&session.isIdle)
  assert.equal(requests.length,3)
  assert.equal(state().paused,true)
  assert.equal(state().current,null)
  assert.deepEqual(state().items,['Второе задание'])
  assert.deepEqual(session.getActiveToolNames(),['read'])
  await session.prompt('/queue resume')
 }
 await until(()=>settled.length>=3&&session.isIdle)
 await session.waitForIdle()
 assert.deepEqual(network,[])
 assert.deepEqual(errors,[])
 assert.deepEqual(executed.filter(r=>!r.error).map(r=>r.tool),['read'])
 if(scenario==='инструмент вопреки запрету'){
  assert.equal(executed[1].error,true)
  assert.match(JSON.stringify(executed[1].result),/aborted|отключены/i)
 }
 assert.deepEqual(opened,['Прочти sample.txt','hyxem-pilot-review','Второе задание'])
 assert.deepEqual(settled,[false,scenario==='отмена через /stop'||scenario==='инструмент вопреки запрету',false])
 assert.equal(session.sessionManager.getBranch().some(e=>e.message?.toolsRemoved?.some(t=>t.name==='read')),false)
 assert.equal(requests.length,4)
 assert.ok(requests.every(r=>r.url==='/v1/chat/completions'))
 const [read,reply,review,next]=requests.map(r=>r.payload)
 assert.match(JSON.stringify(read.messages),/Перфекционист/)
 assert.deepEqual(read.tools.map(tool=>tool.function.name),['read'])
 assert.match(JSON.stringify(reply.messages),/Локальная проверка чтения/)
 assert.match(JSON.stringify(review.messages),/финальное ревью/)
 assert.deepEqual(review.tools??[],[])
 assert.deepEqual(next.tools?.map(tool=>tool.function.name),['read'])
 assert.match(JSON.stringify(next.messages),/Второе задание/)
 const saved=state()
 assert.equal(saved.current,null)
 assert.deepEqual(saved.items,[])
 assert.equal(saved.owner,null)
})
