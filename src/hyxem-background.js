import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'

export function background(pi){
 if(process.platform!=='win32')return
 const exe=fileURLToPath(new URL('./HyxemKeepAwake.exe',import.meta.url))
 let child
 function release(){
  const proc=child
  child=undefined
  proc?.stdin?.end()
 }
 pi.on('agent_start',(_event,ctx)=>{
  if(child)return
  const proc=spawn(exe,[],{windowsHide:true,stdio:['pipe','ignore','ignore']})
  child=proc
  function failed(){
   if(child!==proc)return
   release()
   if(ctx.hasUI)ctx.ui.notify('Не удалось предотвратить автоматический сон на время задачи.','warning')
  }
  proc.on('error',failed)
  proc.stdin.on('error',failed)
  proc.on('exit',failed)
  proc.unref()
  proc.stdin.unref()
 })
 pi.on('agent_end',release)
 pi.on('session_shutdown',release)
}
