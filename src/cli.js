#!/usr/bin/env node
import {enableCompileCache,flushCompileCache} from 'node:module'
enableCompileCache()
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
