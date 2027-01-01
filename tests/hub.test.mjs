// Run with Node >=22 against the build indicated by DST (root containing dist/).
import fs from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import path from 'node:path'

const here=path.dirname(fileURLToPath(import.meta.url))
const dist=path.resolve(here,'../build/cli/dist')
const require=createRequire(path.join(dist,'main.js'))
const root=fs.mkdtempSync(path.join(here,'hub-test-'))
const profile=path.join(root,'profile')
const repo=path.join(root,'repository')
for(const d of [profile,repo])fs.mkdirSync(d)
process.env.HYXEMCLI_CODING_AGENT_DIR=profile
process.env.GIT_CONFIG_NOSYSTEM='1'
process.env.GIT_CONFIG_GLOBAL=path.join(root,'no-config')
for(const key of ['GIT_INDEX_FILE','GIT_DIR','GIT_WORK_TREE','GIT_COMMON_DIR'])delete process.env[key]
const url=f=>pathToFileURL(f).href
try{
 const {default:hub}=await import(url(path.join(dist,'extensions/hyxem-hub.js')))
 const models=['claude-opus-5.6','gemini-4-neon','gpt-6.3-astra'].map(id=>({provider:'HyxemAi',id}))
 const commands={},events={},notices=[]
 let choice=0,confirm=()=>true
 const ctx={cwd:repo,ui:{confirm:(...a)=>confirm(...a),select:(_,arr)=>arr[choice],notify:(t,k)=>notices.push([t,k]),setStatus:()=>{}},model:models[2],modelRegistry:{getAvailable:()=>models}}
 const start=()=>hub({registerCommand:(n,v)=>commands[n]=v.handler,on:(n,v)=>events[n]=v,setModel:async m=>{const prev=ctx.model;ctx.model=m;await events.model_select?.({model:m,previousModel:prev,source:'set'},ctx);return true}})
 const cmd=async(n,a='',want='info')=>{notices.length=0;await commands[n](a,ctx);assert.equal(notices.at(-1)?.[1],want||undefined,n+' '+notices.at(-1)?.[0])}
 const g=(...a)=>execFileSync('git',a,{cwd:repo,windowsHide:true,encoding:'utf8'}).trim()
 const file=path.join(repo,'тест 1.txt')
 const read=()=>fs.readFileSync(file,'utf8')
 const write=s=>fs.writeFileSync(file,s)
 const prefs=path.join(profile,'hyxem-preferences.json')
 g('init','-q','-b','main')
 g('config','user.name','Test');g('config','user.email','test@example.invalid')
 g('config','core.autocrlf','false')
 write('A')
 fs.writeFileSync(path.join(repo,'.gitignore'),'private.local\n')
 g('add','.');g('commit','-qm','first')
 fs.writeFileSync(path.join(repo,'private.local'),'untouched')
 fs.writeFileSync(path.join(repo,'new.txt'),'new')
 start()
 const before=g('rev-parse','HEAD')
 write('B');await cmd('checkpoint');write('C')
 confirm=()=>false;await cmd('restore','',null);assert.equal(read(),'C')
 confirm=()=>{write('D');return true};await cmd('restore','','error');assert.equal(read(),'D')
 confirm=()=>{g('switch','-q','-c','other');return true};await cmd('restore','','error');assert.equal(read(),'D')
 g('switch','-q','main')
 confirm=()=>true
 write('C')
 await cmd('restore');assert.equal(read(),'B')
 await cmd('restore');assert.equal(read(),'C')
 assert.equal(g('diff','--cached','--name-only'),'')
 assert.equal(g('rev-parse','HEAD'),before)
 assert.equal(fs.readFileSync(path.join(repo,'new.txt'),'utf8'),'new')
 assert.equal(fs.readFileSync(path.join(repo,'private.local'),'utf8'),'untouched')
 assert.equal(g('stash','list'),'')
 g('add','--','тест 1.txt')
 await cmd('restore','','error');assert.equal(read(),'C')
 g('restore','--staged','--','тест 1.txt')
 fs.unlinkSync(file)
 await cmd('restore','','error');assert(!fs.existsSync(file))
 write('D')
 g('update-index','--assume-unchanged','тест 1.txt')
 await cmd('restore','','error');assert.equal(read(),'D')
 g('update-index','--no-assume-unchanged','тест 1.txt')
 console.log('Git restore, undo, cancellation, concurrent edits, branch change, staged/deleted/hidden files, ignored and untracked files passed.')
 const input=text=>events.input({source:'interactive',text},ctx)
 for(const invalid of ['{"broken":', 'null','{"memory":[42]}','{"auto":"no"}']){
  fs.writeFileSync(prefs,invalid)
  start();events.session_start({},ctx)
  assert(!events.before_agent_start({systemPrompt:'test'},ctx))
  await input('исправь ошибку');assert.equal(ctx.model.id,models[2].id)
  await cmd('memory','проверка','error')
  assert.equal(fs.readFileSync(prefs,'utf8'),invalid)
 }
 fs.unlinkSync(prefs)
 start()
 await cmd('memory','Краткие ответы')
 await cmd('memory','Краткие ответы')
 assert.equal(JSON.parse(fs.readFileSync(prefs,'utf8')).memory.length,1)
 await cmd('memory','token=invalid','error')
 await cmd('auto-model','on')
 start()
 const event={systemPromptOptions:{appendSystemPrompt:'prior'}}
 const forced={hyxemSkillNames:['agent-browser','test-skill'],systemPromptOptions:{forceSystemPrompt:'external',skills:[]}}
 events.before_agent_start(forced,ctx)
 assert.match(forced.systemPromptOptions.forceSystemPrompt,/external.*agent-browser, test-skill/s)
 const hidden={systemPromptOptions:{skills:[{name:'manual-only',disableModelInvocation:true},{name:'public-skill'}]}}
 events.before_agent_start(hidden,ctx)
 assert.match(hidden.systemPromptOptions.appendSystemPrompt,/public-skill/)
 assert.doesNotMatch(hidden.systemPromptOptions.appendSystemPrompt,/manual-only/)
 events.before_agent_start(event,ctx)
 assert.match(event.systemPromptOptions.appendSystemPrompt,/prior.*Краткие ответы/s)
 choice=-1;await cmd('auto-model','',null)
 assert.equal(JSON.parse(fs.readFileSync(prefs,'utf8')).auto,true)
 for(const [text,i] of [['переведи текст',1],['исправь ошибку',0],['Привет',2]]){
  await input(text);assert.equal(ctx.model.id,models[i].id)
 }
 await input('объясни термин')
 await cmd('auto-model','on')
 await cmd('auto-model','off')
 assert.equal(ctx.model.id,models[2].id)
 await cmd('auto-model','on')
 await input('что такое дерево')
 ctx.scopedModels=[{model:models[2]},{model:models[1]}]
 await input('исправь код');assert.equal(ctx.model.id,models[2].id)
 await input('что такое Git')
 ctx.model=models[0];events.model_select({source:'cycle'},ctx)
 await cmd('auto-model','off')
 assert.equal(ctx.model.id,models[0].id)
 choice=1;await cmd('memory')
 assert(!events.before_agent_start({systemPrompt:'test'},ctx))
 console.log('Memory persistence, invalid file handling, autoselection, cancellation, model scope, base model and manual choice passed.')
}finally{
 fs.rmSync(root,{recursive:true,force:true})
}
