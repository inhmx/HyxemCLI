#!/usr/bin/env node
import {enableCompileCache,flushCompileCache,createRequire} from 'node:module'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
enableCompileCache()
if(process.platform==='win32'){
 const modules=(createRequire(import.meta.url).resolve.paths('agent-browser')??[]).filter(root=>root.endsWith('node_modules'))
 for(const root of modules){
  const bin=join(root,'@agent-browser','cli-win32-x64-msvc','bin')
  const guides=join(root,'agent-browser','skill-data')
  if(existsSync(join(bin,'agent-browser.exe'))&&existsSync(join(guides,'core','SKILL.md'))){
   process.env.PATH=bin+';'+(process.env.PATH||'')
   process.env.AGENT_BROWSER_SKILLS_DIR=guides
   break
  }
 }
}
process.env.PI_SKIP_VERSION_CHECK='1'
const {setupCli}=await import('./cli/setup.js')
setupCli()
const args=process.argv.slice(2)
let timer
if(process.stderr.isTTY&&process.stdin.isTTY&&!args.length&&!process.env.NO_COLOR&&process.env.TERM!=='dumb'){
 let n=0
 const frame=()=>process.stderr.write('\r\x1b[36m'+['◐','◓','◑','◒'][n++%4]+'  Hyxem\x1b[0mCLI  ·  Загрузка…')
 frame()
 timer=setInterval(frame,95).unref()
}
const {main}=await import('./main.js').finally(()=>{if(timer){clearInterval(timer);process.stderr.write('\r\x1b[2K')}})
flushCompileCache()
await main(args)
