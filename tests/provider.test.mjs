import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {once} from 'node:events'
import {pathToFileURL} from 'node:url'
import {stripVTControlCharacters as strip} from 'node:util'
const dist=pathToFileURL(path.resolve(process.env.HX_PROBE||'build/cli','dist')).href
const ui=dist+'/modes/interactive/'
test('SDK → HTTP/SSE → session → TUI',{timeout:45000},async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'hx-net-'))
 const agentDir=path.join(root,'profile'),cwd=path.join(root,'repo')
 fs.mkdirSync(agentDir);fs.mkdirSync(cwd)
 fs.writeFileSync(path.join(cwd,'sample.txt'),'проба')
 Object.assign(process.env,{HYXEMCLI_CODING_AGENT_DIR:agentDir,PI_CODING_AGENT_DIR:agentDir,HOME:root,USERPROFILE:root,NO_PROXY:'127.0.0.1',PI_OFFLINE:'1'})
 let plan,times,runtime
 const server=http.createServer(async(req,res)=>{
  for await(const part of req){}
  times.push(Date.now())
  const code=plan.shift()??400
  if(typeof code==='number'){
   res.writeHead(code,{'Content-Type':'application/json','Retry-After':code===504?'3600':'1'})
   return res.end(JSON.stringify({message:'Upstream unavailable',type:'api_error',code:String(code)}))
  }
  res.writeHead(200,{'Content-Type':'text/event-stream'})
  const send=(delta,finish_reason=null)=>res.write('data: '+JSON.stringify({id:'s',object:'chat.completion.chunk',created:123,model:'fake',choices:[{index:0,delta,finish_reason}]})+'\n\n')
  send({role:'assistant'})
  if(code==='tool'){
   send({tool_calls:[{index:0,id:'call_1',type:'function',function:{name:'read',arguments:'{"path":"sample.txt"}'}}]})
   send({},'tool_calls')
  }else{
   send({content:'часть 界'})
   if(code==='drop')return res.end('data: {"error":{"message":"Provider stream interrupted"}}\n\n')
   send({},'stop')
   if(code==='usage'){
    await new Promise(resolve=>setTimeout(resolve,200))
    res.write('data: '+JSON.stringify({id:'s',object:'chat.completion.chunk',model:'fake',choices:[],usage:{completion_tokens:5,prompt_tokens:7,total_tokens:12}})+'\n\n')
   }
  }
  res.end('data: [DONE]\n\n')
 })
 t.after(async()=>{server.closeAllConnections();server.close();await runtime?.dispose();fs.rmSync(root,{recursive:true,force:true})})
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const origin='http://127.0.0.1:'+server.address().port
 const original=globalThis.fetch
 t.mock.method(globalThis,'fetch',(url,params)=>{
  assert.equal(new URL(url.url??url).origin,origin)
  return original(url,params)
 })
 const {createAgentSession,ModelRuntime,SessionManager,SettingsManager,DefaultResourceLoader}=await import(dist+'/index.js')
 const {initTheme}=await import(ui+'theme/theme.js');initTheme('dark')
 const {InteractiveMode}=await import(ui+'interactive-mode.js')
 const {compactTool}=await import(ui+'components/panels.js')
 await t.test('compactTool partial and complete',()=>{
  for(const isPartial of [true,false])assert.match(strip(compactTool({toolName:'read',isPartial,args:{path:'界.txt'}},80,()=>['data']).join('')),/界.txt/)
 })
 const modelsPath=path.join(agentDir,'models.json')
 fs.writeFileSync(modelsPath,JSON.stringify({providers:{local:{baseUrl:origin+'/v1',api:'openai-completions',apiKey:'dummy',models:[{id:'fake',name:'fake',contextWindow:128000,maxTokens:2048}]}}}))
 runtime=await ModelRuntime.create({authPath:path.join(agentDir,'auth.json'),modelsPath,modelsStorePath:path.join(agentDir,'cache'),allowModelNetwork:false,refreshOnCreate:false})
 const model=runtime.getModel('local','fake')
 assert.equal(model.baseUrl,origin+'/v1')
 for(const [name,steps,count] of [['recover',[503,'ok'],2],['down',[503,503],2],['abort',[503],1],['during',[503],1],['cap',[504],1],['drop',['drop','ok'],2],['read',['tool',503,'ok'],3],...[400,401,402,403,404,422].map(x=>[String(x),[x],1])]){
  if(name==='recover')steps[1]='usage'
  await t.test(name,async()=>{
   plan=steps.slice();times=[]
   const settingsManager=SettingsManager.inMemory({retry:{enabled:true,maxRetries:1,baseDelayMs:30},compaction:{enabled:false},cacheWarming:'off'})
   const resourceLoader=new DefaultResourceLoader({cwd,agentDir,settingsManager,noExtensions:true,noSkills:true,noPromptTemplates:true,noThemes:true})
   await resourceLoader.reload()
   const {session}=await createAgentSession({cwd,agentDir,resourceLoader,settingsManager,modelRuntime:runtime,model,tools:['read'],sessionManager:SessionManager.inMemory(cwd)})
   const events=[]
   const {trackSpeed,speedLabel}=await import(ui+'components/hyxem-visual.js')
   const footer={session}
   try{
    session.subscribe(e=>{
     events.push(e)
     trackSpeed(footer,e)
     if(e.type==='auto_retry_start'){
      if(name==='abort')session.abortRetry()
      if(name==='during')setTimeout(()=>session.abortRetry(),30)
     }
    })
    await session.prompt('test')
    await session.agent.waitForIdle()
    const last=events.filter(e=>e.type==='message_end').at(-1)?.message
    assert.equal(times.length,count,last?.errorMessage)
    if(name==='during'||name==='abort')assert.ok(events.some(e=>e.type==='auto_retry_end'&&e.cancelled))
    if(name==='cap')assert.ok(events.some(e=>e.type==='hyxem_retry_limit'))
    if(['ok','usage'].includes(steps.at(-1)))assert.equal(last.stopReason,'stop',last.errorMessage)
    if(name==='recover'){
     assert.equal(last.usage.output,5)
     assert.match(speedLabel(footer,session.state),/^≈[0-9]+,[0-9] ток\/с$/)
    }
    if(name==='recover')assert.ok(times[1]-times[0]>=990,'Retry-After ignored')
    if(name==='read')assert.equal(events.filter(e=>e.type==='tool_execution_end').length,1)
    if(name==='drop'){
     const partial=session.sessionManager.getBranch().find(e=>e.message?.stopReason==='error')?.message
     assert.ok(partial?.content.some(c=>c.text==='часть 界'))
     const {AssistantMessageComponent}=await import(ui+'components/assistant-message.js')
     const block=new AssistantMessageComponent(partial)
     block.updateContent(partial,false)
     assert.match(strip(block.render(42).join(' ')),/часть 界/)
    }
    if(name==='down'){
     const errors=[]
     const app={isInitialized:true,footer:{invalidate(){}},programStatus:{handleEvent(){}},ui:{requestRender(){}},clearStatusIndicator(){},outputPad:1,
      chatContainer:{addChild:component=>errors.push(component)},showError:InteractiveMode.prototype.showError}
     await InteractiveMode.prototype.handleEvent.call(app,events.find(e=>e.type==='auto_retry_end'))
     for(const width of [38,116]){
      const text=strip(errors.flatMap(c=>c.render(width)).join(' ')).replace(/\s+/g,' ')
      assert.match(text,/недоступен.*Повторы завершены.*503/i)
     }
    }
   }finally{session.dispose()}
  })
 }
})
