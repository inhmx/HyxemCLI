import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {execFileSync} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
import {search} from '../src/indexer.js'
function temp(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hx-job-'))
 t.after(()=>fs.rmSync(dir,{force:true,recursive:true,maxRetries:3}))
 return dir
}
test('detached task survives exit of parent and preserves input',async t=>{
 const dir=temp(t)
 fs.mkdirSync(path.join(dir,'extensions'))
 fs.copyFileSync('src/jobs.js',path.join(dir,'extensions/jobs.js'))
 fs.writeFileSync(path.join(dir,'package.json'),'{"type":"module"}')
 fs.writeFileSync(path.join(dir,'cli.js'),"setTimeout(()=>process.stdin.pipe(process.stdout),350)")
 fs.writeFileSync(path.join(dir,'parent.js'),"import {launch} from './extensions/jobs.js';console.log(launch('jobs',process.cwd(),'привет $()'))")
 const id=execFileSync(process.execPath,['parent.js'],{cwd:dir,encoding:'utf8'}).trim()
 const root=path.join(dir,'jobs',id)
 for(let n=0;n<150;n++){
  const state=JSON.parse(fs.readFileSync(path.join(root,'state.json')))
  if(state.end){
   assert.equal(state.status,'Готово')
   assert.equal(fs.readFileSync(path.join(root,'answer.txt'),'utf8'),'привет $()')
   for(let i=0;i<100;i++){
    try{process.kill(state.pid,0)}catch(e){if(e.code==='ESRCH')return;throw e}
    await delay(50)
   }
   assert.fail('worker still running')
  }
  await delay(100)
 }
 assert.fail('timeout')
})
test('index handles edits, deletes, ignored files and imports',async t=>{
 const cwd=temp(t)
 execFileSync('git',['init','-q'],{cwd})
 const write=(n,s)=>fs.writeFileSync(path.join(cwd,n),s)
 write('.gitignore','ignore.js\n')
 write('ignore.js','secret sample')
 write('a.js','function sample(){}')
 write('b.js','import {sample} from "./a.js"')
 const result=await search(cwd,'sample')
 assert.match(result,/a.js:1.*b.js:1/s)
 assert.doesNotMatch(result,/secret/)
 write('a.js','function renamed(){}')
 fs.unlinkSync(path.join(cwd,'b.js'))
 assert.doesNotMatch(await search(cwd,'sample'),/sample/)
})
