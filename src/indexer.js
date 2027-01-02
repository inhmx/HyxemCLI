import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import fs from 'node:fs/promises'
import path from 'node:path'
import {stripVTControlCharacters as strip} from 'node:util'
import {Type} from 'typebox'
const exec=promisify(execFile)
const cache=new Map()
function links(name,lines){
 const result=new Set()
 for(const line of lines){
  if(line.length>4096)continue
  for(const [,spec] of line.matchAll(/(?:\bfrom\s*|\b(?:import|require)\s*\(?\s*)['"](\.[^'"]+)['"]/g))
   result.add(path.posix.join(path.posix.dirname(name),spec))
  if(name.endsWith('.py')){
   const m=line.match(/^\s*(?:from|import)\s+([.\w]+)/)
   if(m){
    const dots=m[1].match(/^\.+/)?.[0].length||0
    result.add(path.posix.join(dots?path.posix.dirname(name):'','../'.repeat(Math.max(0,dots-1)),m[1].slice(dots).replaceAll('.','/')))
   }
  }
 }
 return result
}
function architecture(modules,targets){
 const incoming=new Map(),edges=new Map()
 const aliases=new Map()
 for(const file of [...modules.keys()].sort()){
  const stem=file.replace(/\.(?:[cm]?[jt]sx?|py|vue|svelte)$/,'')
  aliases.set(stem,file)
  if(/\/(index|__init__)$/.test(stem))aliases.set(path.posix.dirname(stem),file)
 }
 for(const [file,imports] of modules){
  const out=new Set()
  for(const spec of imports){
   const target=modules.has(spec)?spec:aliases.get(spec.replace(/\.[cm]?js$/,''))
   if(!target||target===file)continue
   out.add(target)
   if(!incoming.has(target))incoming.set(target,new Set())
   incoming.get(target).add(file)
  }
  edges.set(file,out)
 }
 const top=targets.length?[...new Set(targets)]:[...incoming.keys()].sort((a,b)=>incoming.get(b).size-incoming.get(a).size||a.localeCompare(b))
 const list=items=>[...items].sort().slice(0,6).join(', ')
 const rows=[]
 for(const file of top.slice(0,5)){
  const direct=incoming.get(file)||new Set(),out=edges.get(file)||new Set()
  if(!direct.size&&!out.size)continue
  const seen=new Set([file]),queue=[file]
  for(const item of queue)for(const other of incoming.get(item)||[]){
   if(!seen.has(other)){seen.add(other);queue.push(other)}
  }
  rows.push(file+' · затрагивает до '+(seen.size-1)+' модулей')
  if(out.size)rows.push('  Импортирует → '+list(out))
  if(direct.size)rows.push('  Используют ← '+list(direct))
  const tests=queue.slice(1).filter(x=>/(^|[/.])(tests?|spec)([/.]|$)|\/test_/.test(x))
  if(tests.length)rows.push('  Связанные тесты · '+list(tests))
 }
 return rows
}
export async function search(cwd,query){
 const {stdout}=await exec('git',['ls-files','--cached','--others','--exclude-standard','-z'],{cwd,maxBuffer:32<<20,windowsHide:true})
 const root=await fs.realpath(cwd)
 const names=stdout.split('\0').filter(f=>/\.(?:[cm]?[jt]sx?|py|go|rs|java|cs|cpp|h|rb|php|swift|kt|vue|svelte|sql|css|html|sh|ps1)$/i.test(f)&&!/(^|\/)(node_modules|dist|build|vendor|\.git)\//.test(f))
 let bytes=0,skipped=0,files=0
 const hits=[],q=query.trim().toLowerCase(),modules=new Map()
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
    const lines=text.split(/\r?\n/)
    entry={stamp,lines,links:links(name,lines)}
    cache.set(file,entry)
   }
   modules.set(name,entry.links)
   if(!q)return
   if(name.toLowerCase().includes(q))hits.push([0,name,name])
   for(const [i,line] of entry.lines.entries()){
    if(!line.toLowerCase().includes(q))continue
    const rank=/\b(class|def|fn|func|function|interface|type|const|struct|enum)\s/.test(line)?1:/\b(import|require|from|use)\b/.test(line)?2:3
    if(hits.length<5000)hits.push([rank,name+':'+(i+1)+'  '+line.trim().slice(0,160),name])
   }
  }catch(e){if(!['ENOENT','EACCES','EPERM'].includes(e.code))throw e;skipped++}
 }))
 hits.sort(([a,x],[b,y])=>a-b||x.localeCompare(y))
 const graph=q&&!hits.length?[]:architecture(modules,hits.map(x=>x[2]))
 return strip(['Файлов '+files+' · пропущено '+skipped,...graph,...hits.slice(0,30).map(x=>x[1])].join('\n'))
}
export function indexer(pi){
 pi.registerCommand('index',{description:'Индекс Git-проекта · /index имя',handler:async(arg,ctx)=>{
  try{ctx.ui.notify(await search(ctx.cwd,arg),'info')}catch(e){ctx.ui.notify(e.message,'error')}
 }})
 pi.registerTool({name:'project_search',label:'Поиск в проекте',description:'Карта зависимостей Git-проекта. Пустая строка показывает ключевые модули. По имени ищи объявления, импорты, связанных потребителей и тесты перед многофайловыми изменениями.',
  parameters:Type.Object({query:Type.String()}),
  async execute(id,{query},signal,update,ctx){
   signal?.throwIfAborted()
   return {content:[{type:'text',text:await search(ctx.cwd,query)}],details:{}}
  }})
}
