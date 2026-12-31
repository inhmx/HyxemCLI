import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
process.env.ADDONS=path.resolve('addons')
for(const [file,orig,alias] of [
 ['pi-background-tasks/dist/src/fusion-extension.js',"registerCommand('fusion',","registerCommand('fusion-bg',"],
 ['pi-context-view/src/index.ts','registerCommand("context",','registerCommand("context-view",']
]){
 const target=path.resolve('addons/node_modules',file),text=fs.readFileSync(target,'utf8')
 if(text.includes(alias))continue
 if(!text.includes(orig))throw Error(file)
 fs.writeFileSync(target,text.replace(orig,alias))
}
await import('./localize-addons.cjs')
