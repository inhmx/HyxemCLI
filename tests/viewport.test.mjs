import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {stripVTControlCharacters as strip} from 'node:util'
import {visibleWidth} from '@earendil-works/pi-tui'
import {loadingScreen} from '../build/cli/dist/loading.js'
import {menuOverlay,trackSpeed,speedLabel,dashboard} from '../build/cli/dist/modes/interactive/components/hyxem-visual.js'
import {initTheme} from '../build/cli/dist/modes/interactive/theme/theme.js'
import {transient,backoff,observeResponse} from '../build/cli/dist/core/retry-policy.js'
initTheme('dark')

test('loading centres cells, restores terminal, redraws on resize with motion off',()=>{
 const out=new EventEmitter()
 let frame=''
 Object.assign(out,{columns:120,rows:40,write:s=>frame=s})
 const stop=loadingScreen(out,{logo:['界е\u0301'],motion:false,accent:'\x1b[34m'})
 try{
  assert.match(frame,/\x1b\[19;59H/)
  assert.doesNotMatch(frame,/[◐◓◑◒◆�▏▎▍▌▋▊▉]/)
  for(const [columns,rows] of [[22,6],[183,54],[10,2],[80,23]]){
   Object.assign(out,{columns,rows});out.emit('resize')
   for(const [,y,x,text] of frame.matchAll(/\x1b\[(\d+);(\d+)H(.*?)(?=\x1b\[\d+;\d+H|$)/g)){
    const width=visibleWidth(text)
    assert.equal(+x,1+Math.floor((columns-width)/2))
    assert.ok(+y<=rows&&width<=columns)
   }
  }
 }finally{stop()}
 assert.equal(out.listenerCount('resize'),0)
 assert.match(frame,/\x1b\[\?1049l/)
})
test('scrolling overlay follows selection, focus and mouse through resize',()=>{
 const ui={terminal:{rows:5}}
 let selected=0,clicked
 const list={focused:false,handleInput(){selected++},handleMouse(e){clicked=e.y},
  render(){return Array.from({length:35},(_,i)=>(i===selected?'→ ':'  ')+i+' 界е\u0301👨‍👩‍👧‍👦'.repeat(12))}}
 const overlay=menuOverlay(ui,list,list)
 overlay.focused=true
 for(const [width,height] of [[80,24],[28,6],[130,42],[19,4]]){
  ui.terminal.rows=height
  for(let n=0;n<8;n++){
   overlay.handleInput('down')
   const rows=overlay.render(width)
   assert.ok(rows.length<=height&&rows.every(x=>visibleWidth(x)<=width))
   const y=rows.findIndex(x=>strip(x).includes('→ '+selected+' '))
   assert.ok(y>=0)
   overlay.handleMouse({y});assert.equal(clicked,selected)
   assert.equal(list.focused,true)
  }
 }
})
test('speed is per assistant segment, never tool time, missing or stale data',()=>{
 const f={},state={model:{provider:'p',id:'m'},messages:[]}
 let time=0
 for(const [stopReason,tokens,text,result] of [['stop',100,'x','≈50,0'],['error',100,'x'],['aborted',100,'x'],['stop',-1,'x'],['stop',NaN,'x'],['stop',5,''],['stop',0,'x'],['stop',42,'x','≈21,0']]){
  const message={role:'assistant',provider:'p',model:'m',stopReason,usage:{output:tokens},content:[{type:'text',text}]}
  state.messages.push(message)
  time+=60000
  trackSpeed(f,{type:'message_start',message},time)
  trackSpeed(f,{type:'message_update',message},time+500)
  assert.equal(speedLabel(f,state),'— ток/с')
  trackSpeed(f,{type:'message_end',message},time+2000)
  assert.equal(speedLabel(f,state),(result||'—')+' ток/с')
 }
 for(const width of [25,38,86,160]){
  const rows=dashboard({state,width,pwd:'界',statsParts:[speedLabel(f,state),'↑3k']})
  assert.match(strip(rows.join('')),/≈21,0 ток\/с/)
 }
 state.model.id='other'
 assert.equal(speedLabel(f,state),'— ток/с')
})
test('TTFT ignores empty chunks and stays fixed until next request',()=>{
 const footer={}
 const push=(delta,time)=>trackSpeed(footer,{type:'message_update',assistantMessageEvent:{type:'text_delta',delta}},time)
 trackSpeed(footer,{type:'agent_start'},100)
 push('',130)
 assert.equal(footer.hxFirst.text,undefined)
 push('Привет',1340)
 push('!',2000)
 assert.equal(footer.hxFirst.text,'1,24 с')
 trackSpeed(footer,{type:'agent_start'},3000)
 push('Hi',3260)
 assert.equal(footer.hxFirst.text,'260 мс')
})
test('local errors, unsafe tool retries and excessive server hints',()=>{
 assert.equal(transient({stopReason:'error',errorMessage:'offline'},{status:503},()=>false),true)
 assert.equal(transient({stopReason:'error',errorMessage:'quota exhausted'},{status:503},()=>true),false)
 assert.equal(transient({stopReason:'error',errorMessage:'read ECONNRESET'},null,()=>false),true)
 for(const errorMessage of ['ReferenceError: 503','401: server error','billing 503','AbortError: stream interrupted']){
  assert.equal(transient({stopReason:'error',errorMessage},null,()=>true),false)
 }
 assert.equal(transient({stopReason:'error',errorMessage:'503',content:[{type:'toolCall'}]},null,()=>true),false)
 const http=observeResponse({status:503,headers:{'Retry-After':new Date(91000).toUTCString()}},0)
 assert.equal(backoff({},1,http,()=>10,0),null)
})
