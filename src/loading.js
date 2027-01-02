const {visibleWidth,truncateToWidth}=await import(new URL('utils.js',import.meta.resolve('@earendil-works/pi-tui')))

export function loadingScreen(out,{motion,accent,logo}){
 const reset='\x1b[0m'
 let frame=0,previous='',stopped=false
 function draw(){
  const cols=Math.max(1,out.columns||80),rows=Math.max(1,out.rows||24)
  const dots=motion?'.'.repeat(1+frame++%3).padEnd(3):'...'
  const lines=rows>=logo.length+3&&cols>Math.max(...logo.map(visibleWidth))?[...logo,'']:[]
  lines.push('HyxemCLI   Загрузка'+dots)
  const top=Math.floor((rows-lines.length)/2)+1
  const size=cols+'x'+rows
  let buffer=previous===size?'':'\x1b[2J'
  previous=size
  for(const [i,text] of lines.entries()){
   const line=truncateToWidth(text,cols,'…')
   const left=1+Math.floor((cols-visibleWidth(line))/2)
   buffer+='\x1b['+(top+i)+';'+left+'H'+accent+line+reset
  }
  out.write(buffer)
 }
 out.write('\x1b[?1049h\x1b[?25l')
 out.on('resize',draw)
 const timer=motion?setInterval(draw,100).unref():undefined
 function stop(){
  if(stopped)return
  stopped=true
  clearInterval(timer)
  out.off('resize',draw)
  process.off('exit',stop)
  out.write(reset+'\x1b[?25h\x1b[?1049l')
 }
 process.once('exit',stop)
 draw()
 return stop
}
