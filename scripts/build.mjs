import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import path from 'node:path'
import {applyPatch, parsePatch} from 'diff'
import {fileURLToPath} from 'node:url'
import {applyVisual} from './visual.mjs'
import {applyRetries} from './retries.mjs'
import {accelerate} from './fast.mjs'

process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const base='node_modules/@earendil-works/pi-coding-agent'
const dest='build/cli'
const json=f=>JSON.parse(fs.readFileSync(f,'utf8'))
const meta=json(base+'/package.json'),project=json('package.json')
if(meta.version!==project.dependencies[meta.name])throw Error('Версия Pi отличается от зафиксированной.')
fs.rmSync(dest,{recursive:true,force:true})
fs.cpSync(base,dest,{recursive:true,filter:f=>!['bundle','node_modules'].includes(path.basename(f))&&!/\.(map|ts)$/.test(f)})
for(const name of fs.readdirSync('patches').filter(x=>x.endsWith('.patch')).sort()){
 for(const patch of parsePatch(fs.readFileSync('patches/'+name,'utf8').replaceAll('\r\n','\n'))){
  const filename=patch.newFileName.replace(/^b\//,'')
  if(!/^[\w./-]+\.js$/.test(filename)||filename.includes('..'))throw Error(filename)
  const target=dest+'/dist/'+filename
  const result=applyPatch(fs.readFileSync(target,'utf8').replaceAll('\r\n','\n').trimEnd()+'\n',patch,{fuzzFactor:0})
  if(typeof result!=='string')throw Error('Не удалось применить патч '+name+' к '+filename)
  fs.writeFileSync(target,result)
 }
}
for(const [file,out] of Object.entries({
 'hyxem-setup.js':'hyxem-setup.js','hyxem-provider.json':'hyxem-provider.json',
 ...Object.fromEntries(['jobs','indexer','insight','polish'].map(n=>[n+'.js','extensions/'+n+'.js'])),
 'SKILL.md':'skills/ten-out-of-ten/SKILL.md','cli.js':'cli.js','loading.js':'loading.js','control.js':'extensions/control.js','relay.js':'relay.js',
 'hyxem-hub.js':'extensions/hyxem-hub.js','ru-commands.js':'extensions/ru-commands.js',
 'hyxem-background.js':'extensions/hyxem-background.js',
 ...Object.fromEntries(['suite','desktop','pilot','telegram','studio','project','workbench','undo'].map(n=>[n+'.js','extensions/'+n+'.js'])),
 'maintenance.js':'extensions/maintenance.js','client-identity.js':'core/client-identity.js'
})){
 const target=dest+'/dist/'+out
 fs.mkdirSync(path.dirname(target),{recursive:true})
 fs.copyFileSync('src/'+file,target)
}
applyVisual(dest)
applyRetries(dest)
// Only evaluate the renderer selected by the command line.
const entry=dest+'/dist/main.js'
let main=fs.readFileSync(entry,'utf8')
for(const [before,after] of [
 ['import { InteractiveMode, runPrintMode, runRpcMode } from "./modes/index.js";',''],
 ['import { exportFromFile } from "./core/export-html/index.js";',''],
 ['result = await exportFromFile(', 'result = await (await import("./core/export-html/index.js")).exportFromFile('],
 ['await runRpcMode(runtime);','await (await import("./modes/rpc/rpc-mode.js")).runRpcMode(runtime);'],
 ['const interactiveMode = new InteractiveMode(', 'const {InteractiveMode}=await import("./modes/interactive/interactive-mode.js");\n        const interactiveMode = new InteractiveMode('],
 ['const exitCode = await runPrintMode(', 'const exitCode = await (await import("./modes/print-mode.js")).runPrintMode(']
]){
 if(main.split(before).length!==2)throw Error('Startup patch mismatch: '+before)
 main=main.replace(before,after)
}
fs.writeFileSync(entry,main)
fs.copyFileSync('src/addon-cache.js',dest+'/dist/core/extensions/addon-cache.js')
const loader=dest+'/dist/core/extensions/loader.js'
const originalLoader=fs.readFileSync(loader,'utf8')
const marker='const createJitiImpl = await'
if(!originalLoader.includes(marker))throw Error('Missing extension loader')
fs.writeFileSync(loader,"import {managedEntry,lazyDiff} from './addon-cache.js'\n"+originalLoader
 .replace('const factory = await loadExtensionModule(resolvedPath, cacheToken);','const factory = lazyDiff(resolvedPath,()=>loadExtensionModule(resolvedPath,cacheToken)) ?? await loadExtensionModule(resolvedPath, cacheToken);')
 .replace('const { extension, error } = await loadExtension(extPath,','const hxStart=performance.now(); const { extension, error } = await loadExtension(extPath,')
 .replace('resolvedRuntime, cacheToken);','resolvedRuntime, cacheToken); (globalThis.hxImports??=new Map()).set(extPath,performance.now()-hxStart);')
 .replace(marker,`let nativeFactory
    const entry=managedEntry(extensionPath)
    if(entry){
        try {nativeFactory=(await import(entry)).default}
        catch(error){if(process.env.PI_TIMING)console.error('fallback',entry.split('/node_modules/').pop(),error.message.slice(0,100))}
    }
    if(nativeFactory && typeof nativeFactory==='function'){
        if(isCurrentCacheToken(cacheToken))extensionCache.set(extensionPath,nativeFactory)
        return nativeFactory
    }
    `+marker))
// Custom OpenAI-compatible models default to text only in Pi. Keep explicit overrides.
const composer=dest+'/dist/core/provider-composer.js'
const original=fs.readFileSync(composer,'utf8')
const patched=original.replace('definition.input ?? ["text"]',
 'definition.input ?? (providerId==="HyxemAi" && /^(claude-|gpt-|gemini-)/.test(definition.id) ? ["text","image"] : ["text"])')
if(patched===original)throw Error('Проверьте настройки входных форматов Pi.')
fs.writeFileSync(composer,patched)
if(process.platform==='win32'){
 const compiler=path.join(process.env.SystemRoot,'Microsoft.NET','Framework64','v4.0.30319','csc.exe')
 for(const name of ['HyxemTools','HyxemDesktop']){
  const refs=['System.Windows.Forms.dll','System.Drawing.dll','System.Security.dll','System.Web.Extensions.dll']
  if(name==='HyxemDesktop')for(const lib of ['UIAutomationClient','UIAutomationTypes','WindowsBase'])refs.push(path.join(path.dirname(compiler),'WPF',lib+'.dll'))
  execFileSync(compiler,['/nologo','/target:winexe','/platform:x64','/codepage:65001',...refs.map(lib=>'/r:'+lib),
   '/out:'+path.resolve(dest,'dist/extensions/'+name+'.exe'),path.resolve('windows/'+name+'.cs')],{windowsHide:true,stdio:'inherit'})
 }
 execFileSync(compiler,['/nologo','/target:exe','/platform:x64','/codepage:65001',
  '/out:'+path.resolve(dest,'dist/extensions/HyxemKeepAwake.exe'),path.resolve('windows/HyxemKeepAwake.cs')],
  {windowsHide:true,stdio:'inherit'})
}
meta.piConfig.name='HyxemCLI'
Object.assign(meta,{name:'@earendil-works/hyxemcli-coding-agent',private:true,bin:{hyxemcli:'dist/cli.js'},version:project.version,description:project.description,repository:'https://github.com/inhmx/HyxemCLI',author:'HyxemCLI contributors, based on Pi by Mario Zechner'})
meta.exports['./rpc-entry'].import='./dist/rpc-entry.js'
for(const k of ['devDependencies','scripts','types'])delete meta[k]
fs.writeFileSync(dest+'/package.json',JSON.stringify(meta,null,2)+'\n')
fs.copyFileSync('LICENSE',dest+'/HYXEM-LICENSE')
fs.copyFileSync('PI-LICENSE',dest+'/PI-LICENSE')
if(fs.existsSync('README.md'))fs.copyFileSync('README.md',dest+'/README.md')
accelerate(dest)
console.log('HyxemCLI '+meta.version+' · '+dest+'/dist/cli.js')

