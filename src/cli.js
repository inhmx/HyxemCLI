#!/usr/bin/env node
import {enableCompileCache,createRequire} from 'node:module'
import {existsSync,readdirSync,readFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
enableCompileCache()
if(process.argv.length===3&&['--version','-v'].includes(process.argv[2])){
 console.log(JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version)
 process.exit(0)
}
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
const args=process.argv.slice(2)
if(process.send&&process.env.HYXEM_RELAY){
 globalThis.hxRelay=(await import('./relay.js')).endpoint()
}else if(process.platform==='win32'&&!args.length&&process.stdin.isTTY&&process.stdout.isTTY&&process.stderr.isTTY&&process.env.HYXEM_FOREGROUND!=='1'){
 const {attach}=await import('./relay.js')
 process.exit(await attach(import.meta.url,args))
}
let stop
if(process.stderr.isTTY&&process.stdin.isTTY&&!args.length&&!process.env.NO_COLOR&&process.env.TERM!=='dumb'){
 const dir=process.env.HYXEMCLI_CODING_AGENT_DIR||process.env.PI_CODING_AGENT_DIR||join(homedir(),'.pi','agent')
 let motion=process.env.HYXEM_REDUCED_MOTION!=='1',theme='hyxem-violet'
 try{const prefs=JSON.parse(readFileSync(join(dir,'hyxem-ui.json'),'utf8'));if(prefs.motion===false)motion=false}catch{}
 try{const cfg=JSON.parse(readFileSync(join(dir,'settings.json'),'utf8').replace(/^\uFEFF/,''));if(typeof cfg.theme==='string')theme=cfg.theme}catch{}
 // Цвет берём из выбранной темы: vars.violet/accent, иначе --theme <путь>.
 let hex
 try{
  let file
  const direct=/^[\w-]+$/.test(theme)?join(dir,'themes',theme+'.json'):null
  for(const f of direct&&existsSync(direct)?[direct]:fsList(dir))if(f.endsWith('.json')){
   const j=JSON.parse(readFileSync(f,'utf8').replace(/^\uFEFF/,''))
   if(j.name===theme){file=f;break}
  }
  if(file){const j=JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''));hex=j.vars?.[j.colors?.accent]||j.vars?.violet||j.vars?.blue||j.vars?.green}
 }catch{}
 const rgb=hex&&/^#[0-9a-f]{6}$/i.test(hex)?[parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)]:null
 const c=(r,g,b)=>'\x1b[38;2;'+r+';'+g+';'+b+'m'
 const A=rgb?c(...rgb):'\x1b[38;5;177m'
 const logo=['██╗  ██╗██╗   ██╗██╗  ██╗███████╗███╗   ███╗','██║  ██║╚██╗ ██╔╝╚██╗██╔╝██╔════╝████╗ ████║','███████║ ╚████╔╝  ╚███╔╝ █████╗  ██╔████╔██║','██╔══██║  ╚██╔╝   ██╔██╗ ██╔══╝  ██║╚██╔╝██║','██║  ██║   ██║   ██╔╝ ██╗███████╗██║ ╚═╝ ██║','╚═╝  ╚═╝   ╚═╝   ╚═╝  ╚═╝╚══════╝╚═╝     ╚═╝']
 const {loadingScreen}=await import('./loading.js')
 globalThis.hxRelay?.compose(true)
 stop=loadingScreen(process.stderr,{logo,motion,accent:A})
}
function fsList(dir){
 const out=[]
 for(const sub of ['themes',join('install','hx')]){
  try{for(const e of readdirSync(join(dir,sub)))if(e.endsWith('.json'))out.push(join(dir,sub,e))}catch{}
 }
 return out
}
const {main}=await (async()=>{
 const {setupCli}=await import('./cli/setup.js')
 setupCli()
 return import('./main.js')
})().finally(()=>{if(stop){globalThis.hxRelay?.compose(false);stop()}})
await main(args)
