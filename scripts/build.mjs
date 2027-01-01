import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import path from 'node:path'
import {applyPatch, parsePatch} from 'diff'
import {fileURLToPath} from 'node:url'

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
 'SKILL.md':'skills/ten-out-of-ten/SKILL.md','cli.js':'cli.js',
 'hyxem-hub.js':'extensions/hyxem-hub.js','ru-commands.js':'extensions/ru-commands.js',
 'hyxem-background.js':'extensions/hyxem-background.js',
 'maintenance.js':'extensions/maintenance.js','client-identity.js':'core/client-identity.js'
})){
 const target=dest+'/dist/'+out
 fs.mkdirSync(path.dirname(target),{recursive:true})
 fs.copyFileSync('src/'+file,target)
}
if(process.platform==='win32'){
 const compiler=path.join(process.env.SystemRoot,'Microsoft.NET','Framework64','v4.0.30319','csc.exe')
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
console.log('HyxemCLI '+meta.version+' · '+dest+'/dist/cli.js')

