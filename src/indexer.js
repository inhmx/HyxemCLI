import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import fs from 'node:fs/promises'
import path from 'node:path'
import {stripVTControlCharacters as strip} from 'node:util'
import {Type} from 'typebox'
const exec=promisify(execFile)
const cache=new Map()
export async function search(cwd,query){
 const {stdout}=await exec('git',['ls-files','--cached','--others','--exclude-standard','-z'],{cwd,maxBuffer:32<<20,windowsHide:true})
 const root=await fs.realpath(cwd)
 const names=stdout.split('\0').filter(f=>/\.(?:[cm]?[jt]sx?|py|go|rs|java|cs|cpp|h|rb|php|swift|kt|vue|svelte|sql|css|html|sh|ps1)$/i.test(f)&&!/(^|\/)(node_modules|dist|build|vendor|\.git)\//.test(f))
 let bytes=0,skipped=0,files=0
 const hits=[],q=query.trim().toLowerCase()
 if(cache.size>5000)cache.clear()
 for(let n=0;n<names.length;n+=12)await Promise.all(names.slice(n,n+12).map(async name=>{
  const file=path.resolve(root,name)
  try{
   if(!file.startsWith(root+path.sep)||await fs.realpath(file)!==file){skipped++;return}
   const stat=await fs.stat(file)
   if(!stat.isFile()||stat.size>512000||bytes+stat.size>32000000){skipped++;return}
   bytes+=stat.size;files++
   let entry=cache.get(file)
   const stamp=stat.size+':'+stat.mtimeMs+':'+stat.ctimeMs
   if(entry?.stamp!==stamp){
    const text=await fs.readFile(file,'utf8')
    entry={stamp,lines:text.split(/\r?\n/)}
    cache.set(file,entry)
   }
   if(!q)return
   if(name.toLowerCase().includes(q))hits.push([0,name])
   for(const [i,line] of entry.lines.entries()){
    if(!line.toLowerCase().includes(q))continue
    const rank=/\b(class|def|fn|func|function|interface|type|const|struct|enum)\s/.test(line)?1:/\b(import|require|from|use)\b/.test(line)?2:3
    if(hits.length<5000)hits.push([rank,name+':'+(i+1)+'  '+line.trim().slice(0,160)])
   }
  }catch(e){if(!['ENOENT','EACCES','EPERM'].includes(e.code))throw e;skipped++}
 }))
 return strip(['Файлов '+files+' · пропущено '+skipped,...hits.sort(([a,x],[b,y])=>a-b||x.localeCompare(y)).slice(0,30).map(x=>x[1])].join('\n'))
}
export function indexer(pi){
 pi.registerCommand('index',{description:'Индекс Git-проекта · /index имя',handler:async(arg,ctx)=>{
  try{ctx.ui.notify(await search(ctx.cwd,arg),'info')}catch(e){ctx.ui.notify(e.message,'error')}
 }})
 pi.registerTool({name:'project_search',label:'Поиск в проекте',description:'Поиск объявлений, импортов и использований по имени в исходниках текущего Git-проекта.',
  parameters:Type.Object({query:Type.String({minLength:1})}),
  async execute(id,{query},signal,update,ctx){
   signal?.throwIfAborted()
   return {content:[{type:'text',text:await search(ctx.cwd,query)}],details:{}}
  }})
}
