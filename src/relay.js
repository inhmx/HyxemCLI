import {fork} from 'node:child_process'
import {PassThrough,Writable} from 'node:stream'
import {fileURLToPath} from 'node:url'

export async function attach(file,args){
 const {stdin,stdout,stderr}=process
 const size=()=>[stdout.columns||80,stdout.rows||24]
 const worker=fork(fileURLToPath(file),args,{detached:true,windowsHide:true,stdio:['ignore','ignore','ignore','ipc'],
  env:{...process.env,HYXEM_RELAY:JSON.stringify(size())}})
 const send=data=>{if(worker.connected)worker.send(data,()=>{})}
 let composing=false,draft=''
 const {visibleWidth,truncateToWidth}=await import(new URL('utils.js',import.meta.resolve('@earendil-works/pi-tui')))
 function paint(){
  const [cols,rows]=size()
  if(!composing||rows<14||cols<32)return
  const width=Math.min(74,cols-4)
  const left=1+Math.floor((cols-width)/2)
  const label=truncateToWidth(draft||'Введите задачу · отправка после загрузки',width-4,'…')
  const color=draft?'\x1b[97m':'\x1b[90m'
  stdout.write('\x1b['+(Math.floor(rows/2)+6)+';'+left+'H\x1b[48;5;234m  '+color+label+' '.repeat(width-2-visibleWidth(label))+'\x1b[0m')
 }
 const resize=()=>send({size:size()})
 const input=data=>{
  if(!composing)return send({input:data.toString('base64')})
  const value=data.toString('utf8')
  if(value==='\x03'){worker.kill();stdout.write('\x1b[0m\x1b[?25h\x1b[?1049l');return}
  if(value==='\x7f'||value==='\b')draft=Array.from(draft).slice(0,-1).join('')
  else if(value==='\x1b')draft=''
  else if(!value.includes('\x1b')){
   const next=draft+value.replace(/[\x00-\x1f\x7f-\x9f]/g,'')
   if(next.length<=8192)draft=next
   else stdout.write('\x07')
  }
  paint()
 }
 const raw=stdin.isRaw
 const closed=new Promise((resolve,reject)=>{
  worker.once('error',reject)
  worker.once('exit',code=>resolve(code??1))
 })
 worker.on('message',m=>{
  if(m.compose===true)composing=true
  if(m.compose===false){
   composing=false
   send({draft})
   draft=''
  }
  if(m.output){
   ;(m.err?stderr:stdout).write(Buffer.from(m.output,'base64'))
   paint()
  }
 })
 try{
  stdin.setRawMode(true)
  try{
   const native=new URL('native-platform.js',import.meta.resolve('@earendil-works/pi-tui'))
   ;(await import(native)).getNativePlatformHelper()?.enableVirtualTerminalInput?.()
  }catch{}
  stdout.on('resize',resize)
  stdin.on('data',input)
  return await closed
 }finally{
  stdout.off('resize',resize)
  stdin.off('data',input)
  stdin.pause()
  stdin.setRawMode(raw)
  if(worker.connected)worker.disconnect()
 }
}

export function endpoint(proc=process){
 let [columns,rows]=JSON.parse(proc.env.HYXEM_RELAY)
 delete proc.env.HYXEM_RELAY
 let active=false,away=false,expiry
 const disconnect=new AbortController()
 let draft='',editor
 const applyDraft=()=>{
  if(draft&&editor){
   editor.setText(draft+editor.getText())
   draft=''
   editor.tui?.requestRender()
  }
 }
 const input=new PassThrough()
 input.setRawMode=value=>{input.isRaw=value;return input}
 function output(err){
  return new Writable({write(data,_,cb){
   if(!proc.connected)return cb()
   proc.send({err,output:data.toString('base64')},()=>{})
   cb()
  }})
 }
 for(const [name,value] of Object.entries({stdin:input,stdout:output(false),stderr:output(true)})){
  Object.defineProperty(proc,name,{configurable:true,value})
  value.isTTY=true
  value.getColorDepth=()=>24
  value.hasColors=()=>true
  value.getWindowSize=()=>[columns,rows]
  Object.assign(value,{columns,rows})
 }
 proc.on('message',m=>{
  if(typeof m.draft==='string'){draft=m.draft;applyDraft()}
  if(m.input)input.write(Buffer.from(m.input,'base64'))
  if(m.size){
   ;[columns,rows]=m.size
   for(const stream of [proc.stdout,proc.stderr]){
    Object.assign(stream,{columns,rows})
    stream.emit('resize')
   }
  }
 })
 function finish(){
  clearTimeout(expiry)
  if(away&&!active)expiry=setTimeout(()=>proc.exit(0),450)
 }
 proc.once('disconnect',()=>{
  away=true
  disconnect.abort()
  finish()
 })
 return {signal:disconnect.signal,get away(){return away},
  compose(value){if(proc.connected)proc.send({compose:value},()=>{})},
  ready(value){editor=value;applyDraft()},
  start(){active=true;finish()},end(){active=false;finish()}}
}
