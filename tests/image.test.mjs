import test from 'node:test'
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {createServer} from 'node:http'
import {once} from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'

const dist=fileURLToPath(new URL('../build/cli/dist/',import.meta.url))
const read=file=>fs.readFileSync(path.join(dist,file),'utf8')
const image='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const fakeKey='local-image-test-only'
const model='claude-opus-5.6'

function run(dir,port){
  const guard=path.join(dir,'loopback-only.cjs')
  // Refuse outbound TCP even if a future provider migration overwrites the mock URL.
  fs.writeFileSync(guard,[
    'const {Socket}=require("node:net")',
    'const original=Socket.prototype.connect',
    'Socket.prototype.connect=function(...args){',
    '  const dest=Array.isArray(args[0])?args[0][0]:args[0]',
    '  if(dest?.host!=="127.0.0.1" || Number(dest.port)!=='+port+') throw Error("Unexpected network destination in test")',
    '  return original.apply(this,args)',
    '}',
  ].join('\n'))
  const env={
    HOME:dir,USERPROFILE:dir,APPDATA:dir,LOCALAPPDATA:dir,TEMP:dir,TMP:dir,TMPDIR:dir,
    HYXEMCLI_CODING_AGENT_DIR:dir,PI_CODING_AGENT_DIR:dir,PI_OFFLINE:'1',
    NODE_DISABLE_COMPILE_CACHE:'1',NO_COLOR:'1',PATH:process.env.PATH,
  }
  for(const key of ['SystemRoot','WINDIR','ComSpec','PATHEXT']) if(process.env[key])env[key]=process.env[key]
  const args=['--import',pathToFileURL(guard).href,path.join(dist,'cli.js'),'--offline','--agent-dir',dir,
    '--no-session','--no-mcp','--no-approve','--tools','+tool_search','-p','@картинка.png','Опиши этот пиксель.']
  return new Promise((resolve,reject)=>{
    const child=execFile(process.execPath,args,{env,cwd:dir,windowsHide:true,timeout:45000},(error,out,err)=>{
      if(error)reject(new Error('Ошибка тестового CLI: '+error.message+'\n'+err.slice(0,1200)))
      else resolve(out)
    })
    child.stdin.end()
  })
}

test('HyxemAi передаёт PNG, один экземпляр навыка 10/10 и desktop_control вместе с tool_search',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hyxem-local-image-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:3}))
  const calls=[]
  const server=createServer(async(req,res)=>{
    try{
      const data=[]
      for await (const chunk of req)data.push(chunk)
      const body=JSON.parse(Buffer.concat(data).toString('utf8'))
      calls.push({url:req.url,auth:req.headers.authorization,body})
      // Ask for metadata only. The test never invokes desktop_control or a Windows helper.
      const first=calls.length===1
      const delta=first
        ? {role:'assistant',tool_calls:[{index:0,id:'call_mock',type:'function',
            function:{name:'tool_search',arguments:JSON.stringify({query:'desktop_control'})}}]}
        : {role:'assistant',content:'LOCAL_IMAGE_OK'}
      const event={id:'local',object:'chat.completion.chunk',created:1,model:body.model,
        choices:[{index:0,delta,finish_reason:first?'tool_calls':'stop'}]}
      res.writeHead(200,{'Content-Type':'text/event-stream'})
      res.end('data: '+JSON.stringify(event)+'\n\ndata: [DONE]\n\n')
    }catch{res.writeHead(400).end()}
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.close();server.closeAllConnections()})
  const {port}=server.address()
  const provider=JSON.parse(read('hyxem-provider.json'))
  provider.baseUrl='http://127.0.0.1:'+port+'/v1'
  const save=(file,data)=>fs.writeFileSync(path.join(dir,file),JSON.stringify(data))
  save('models.json',{providers:{HyxemAi:provider}})
  save('auth.json',{HyxemAi:{type:'api_key',key:fakeKey}})
  save('settings.json',{defaultProvider:'HyxemAi',defaultModel:model,retry:{enabled:false}})
  fs.writeFileSync(path.join(dir,'картинка.png'),Buffer.from(image,'base64'))
  const output=await run(dir,port)
  assert.match(output,/LOCAL_IMAGE_OK/)
  assert.equal(calls.length,2,'Ожидался один шаг поиска и один итоговый ответ')
  const skill=read('skills/ten-out-of-ten/SKILL.md').replace(/\r\n/g,'\n').replace(/^---\n[\s\S]*?\n---\n/,'').trim()
  assert.match(skill,/10\/10 с первого запроса/)
  for(const {url,auth,body} of calls){
    assert.equal(url,'/v1/chat/completions')
    assert.equal(auth,'Bearer '+fakeKey)
    assert.equal(body.model,model)
    const prompt=body.messages.filter(m=>['system','developer'].includes(m.role)).map(m=>m.content).join('\n').replace(/\r\n/g,'\n')
    assert.equal(prompt.split(skill).length-1,1,'Навык 10/10 должен попадать в системный запрос ровно один раз')
    assert.equal(prompt.split('# 10/10 с первого запроса').length-1,1)
    const parts=body.messages.filter(m=>m.role==='user').flatMap(m=>m.content)
    assert.deepEqual(parts.filter(p=>p.type==='image_url').map(p=>p.image_url.url),['data:image/png;base64,'+image])
    const tools=body.tools.map(t=>t.function)
    assert.equal(tools.filter(t=>t.name==='tool_search').length,1)
    const desktop=tools.filter(t=>t.name==='desktop_control')
    assert.equal(desktop.length,1,'desktop_control должен объявляться при включённом tool_search')
    assert.ok(desktop[0].parameters.properties.action)
  }
  assert.ok(calls[1].body.messages.some(m=>m.role==='tool' && m.tool_call_id==='call_mock'))
})

