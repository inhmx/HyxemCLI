import fs from 'node:fs'
import path from 'node:path'

function snapshot(file){
 try{
  const s=fs.lstatSync(file)
  if(!s.isFile()||s.nlink!==1||s.size>2*1024*1024)throw Error('Неподдерживаемый файл')
  return fs.readFileSync(file)
 }catch(e){if(e.code==='ENOENT')return null;throw e}
}
const same=(a,b)=>a===b||!!(a&&b&&a.equals(b))
export function undo(pi){
 let edits=new Map(),pending=new Map(),bytes=0
 const reset=()=>{edits.clear();pending.clear();bytes=0}
 pi.on('session_start',reset)
 pi.on('session_shutdown',reset)
 let changed=false
 pi.on('agent_start',()=>{changed=false})
 pi.on('tool_execution_start',(e,ctx)=>{
  if(ctx.mode!=='tui'||!['write','edit'].includes(e.toolName)||!e.args?.path)return
  if(!changed){reset();changed=true}
  try{
   const root=fs.realpathSync(ctx.cwd)
   const f=path.resolve(ctx.cwd,e.args.path)
   const file=path.join(fs.realpathSync(path.dirname(f)),path.basename(f))
   if(!file.startsWith(root+path.sep)||path.relative(root,file).split(path.sep).includes('.git'))return
   const before=snapshot(file)
   if(bytes+(before?.length||0)>16*1024*1024)return
   const prior=edits.get(file)
   if(prior&&!same(prior.after,before)){edits.delete(file);return}
   pending.set(e.toolCallId,{file,before:prior?prior.before:before})
  }catch{}
 })
 pi.on('tool_execution_end',e=>{
  const entry=pending.get(e.toolCallId)
  if(!entry)return
  pending.delete(e.toolCallId)
  try{
   const after=snapshot(entry.file)
   if(e.isError||!after||same(after,entry.before)){edits.delete(entry.file);return}
   bytes+=after.length+(entry.before?.length||0)
   if(bytes<=16*1024*1024)edits.set(entry.file,{...entry,after})
  }catch{edits.delete(entry.file)}
 })
 pi.registerCommand('undo',{description:'Отменить последние изменения edit и write',handler:async(_,ctx)=>{
  if(!ctx.hasUI||ctx.mode!=='tui')return
  const rows=[...edits.values()]
  if(!rows.length||!ctx.isIdle())return ctx.ui.notify('Нет доступных правок или задача ещё выполняется. Для Git используйте /restore.','info')
  const verify=r=>{
   if(fs.realpathSync(r.file)!==r.file||!same(snapshot(r.file),r.after))throw Error('После агента файл изменился. Откат остановлен.')
  }
  try{
   rows.forEach(verify)
   if(!await ctx.ui.confirm('Отменить правки? Новые файлы будут убраны из проекта.',rows.map(r=>path.relative(ctx.cwd,r.file).replace(/[\x00-\x1f]/g,' ')).join('\n')))return
   if(!ctx.isIdle()||rows.some(r=>edits.get(r.file)!==r))throw Error('Задача изменилась.')
   rows.forEach(verify)
   const done=[]
   try{
    for(const r of rows){
     verify(r)
     if(r.before===null)fs.unlinkSync(r.file)
     else fs.writeFileSync(r.file,r.before)
     done.push(r)
    }
   }catch(e){
    for(const r of done.reverse())if(same(snapshot(r.file),r.before))fs.writeFileSync(r.file,r.after)
    throw e
   }
   reset()
   ctx.ui.notify('Отменено правок файлов · '+rows.length,'info')
  }catch(e){ctx.ui.notify(e.message,'error')}
 }})
}
