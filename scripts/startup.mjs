import {spawn} from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {once} from 'node:events'
const root=fs.mkdtempSync(path.join(os.tmpdir(),'hx-start-'))
const cli=path.resolve(process.argv[2]||'build/cli/dist/cli.js')
const env={...process.env,PI_OFFLINE:'1',HOME:root,USERPROFILE:root,PI_CODING_AGENT_DIR:root,HYXEMCLI_CODING_AGENT_DIR:root,NODE_COMPILE_CACHE:path.join(root,'cache')}
fs.writeFileSync(path.join(root,'models.json'),JSON.stringify({providers:{HyxemAi:{apiKey:'dummy',baseUrl:'http://127.0.0.1:1/v1',api:'openai-completions',models:[{id:'local',name:'local'}]}}}))
fs.writeFileSync(path.join(root,'settings.json'),JSON.stringify({defaultProvider:'HyxemAi',defaultModel:'local'}))
try{
 for(const args of [['--version'],...Array(3).fill(['--mode','rpc','--offline','--no-session','--no-approve'])]){
  const start=performance.now()
  const p=spawn(process.execPath,[cli,...args],{env,cwd:root,windowsHide:true,timeout:30000})
  let out='',err='',ready
  p.stderr.on('data',d=>err+=d)
  p.stdout.on('data',d=>{out+=d;if(!ready&&out.includes('"command":"get_state"')){ready=performance.now();p.stdin.end()}})
  if(args.length>1)p.stdin.write('{"type":"get_state"}\n')
  else p.stdin.end()
  const [code]=await once(p,'exit')
  if(code||args.length>1&&!ready)throw Error(err.slice(-250)+out.slice(0,120))
  console.log(args[0],Math.round((ready||performance.now())-start),'ms')
 }
}finally{fs.rmSync(root,{recursive:true,force:true})}
