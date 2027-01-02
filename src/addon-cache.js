import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
let managedIndex
export function lazyDiff(file,load){
 if(process.env.HYXEM_LEGACY_LOADER==='1'||pathToFileURL(file).href!==new URL('../../../../../../addons/node_modules/pi-git-diff/src/extension.ts',import.meta.url).href)return
 return pi=>{
  let ready
  pi.registerCommand('diff',{description:'Дерево изменений Git',async handler(...args){
   ready??=(async()=>{
    const start=performance.now()
    const factory=await load()
    let command
    const proxy=Object.create(pi)
    Object.defineProperty(proxy,'registerCommand',{value:(name,options)=>{if(name==='diff')command=options}})
    await factory(proxy)
    if(!command)throw Error('Не найдена команда /diff')
    globalThis.hxImports?.set(file,performance.now()-start)
    return command
   })().catch(e=>{ready=undefined;throw e})
   return (await ready).handler(...args)
  }})
 }
}
export function managedEntry(file) {
 if(process.env.HYXEM_LEGACY_LOADER==='1')return
 if(!managedIndex){
  try{managedIndex=JSON.parse(fs.readFileSync(new URL('../../../../../../addons/.hyxem-cache/index.json',import.meta.url),'utf8'))}
  catch{managedIndex={}}
 }
 const item=managedIndex[path.resolve(file)]
 if(item && item.url.startsWith(new URL('../../../../../../addons/.hyxem-cache/',import.meta.url).href) &&
    pathToFileURL(file).href.startsWith(new URL('../../../../../../addons/node_modules/',import.meta.url).href)){
  try{if(item.inputs.every(([src,mtime])=>fs.statSync(src).mtimeMs===mtime))return item.url}catch{}
 }
}
