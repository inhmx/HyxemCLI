import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {randomInt} from 'node:crypto'

const helper=fileURLToPath(new URL('./HyxemTools.exe',import.meta.url))
const input=/^[0-9]{5,16}:[a-zA-Z0-9_-]{30,120}$/
const forbidden=/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]|sk-[\w-]{8}|gh[pousr]_[\w]{12}|github_pat_[\w]{12}|Bearer\s+\S+|(?:пароль|token|key|password)\s*[:=]|\d{5,}:[\w-]{30,}/iu
const usage='Личный пульт HyxemCLI\n/status — ход работы\n/task текст — запросить задачу с подтверждением на ПК\n/watch — уведомлять о завершении без содержимого задач\n/quiet — отключить уведомления\n/stop — остановить агента и отключить управление ПК\n/disconnect — отключить пульт'
const native=(action,signal)=>new Promise((resolve,reject)=>{
  execFile(helper,[action],{windowsHide:true,signal,maxBuffer:512},(error,value)=>error?reject(Error('setup')):resolve(value.trim()))
})
export function telegramApi(token,signal,request=fetch) {
  if(!input.test(token))throw Error('setup')
  return async(method,body={})=>{
    if(!['getMe','getWebhookInfo','getUpdates','sendMessage'].includes(method))throw Error('method')
    let res,data
    try {
      res=await request('https://api.telegram.org/bot'+token+'/'+method,{
        method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(body),signal:AbortSignal.any([signal,AbortSignal.timeout(35000)])
      })
      data=await res.json()
    } catch {throw Error('network')}
    if(!res.ok||!data?.ok)throw Error([401,403,404,409].includes(res.status)?'conflict':'network')
    return data.result
  }
}
export function privateMessage(item,start,now=Date.now()){
  const m=item?.message,id=m?.from?.id
  if(!Number.isSafeInteger(id)||id<=0||m.from.is_bot!==false||m.chat?.type!=='private'||m.chat.id!==id||
    m.forward_origin||m.via_bot||m.sender_chat||m.business_connection_id||m.edit_date||
    !Number.isInteger(m.date)||m.date<start||Math.abs(now/1000-m.date)>90||
    typeof m.text!=='string'||m.text.length>1550||forbidden.test(m.text))return
  return {id,text:m.text.trim()}
}

export function telegram(pi,pilot,options={}) {
  let link
  const exit=(s=link)=>{
    if(!s||s!==link)return
    link=undefined
    s.abort.abort()
    s.ctx.ui.setStatus('hx-remote',undefined)
  }
  pi.on('session_shutdown',()=>exit())
  pi.on('session_start',()=>exit())
  pi.on('agent_start',()=>{if(link)Object.assign(link,{outcome:undefined,done:0,errors:0,lastProgress:Date.now()})})
  pi.on('tool_execution_end',e=>{
    const s=link
    if(!s?.owner||s.done===undefined)return
    s.done++
    if(e.isError)s.errors++
    if(s.watch&&s.send&&Date.now()-s.lastProgress>=30000){
      s.lastProgress=Date.now()
      void s.send('В работе · действий '+s.done+' · ошибок '+s.errors)
    }
  })
  pi.on('agent_end',e=>{if(link)link.outcome=e.messages?.findLast(m=>m.role==='assistant')?.stopReason})
  pi.on('agent_settled',event=>{
    const s=link
    if(!s?.owner||!s.watch||!s.send)return
    void s.send(event.aborted||s.outcome==='aborted'?'Работа прервана.':s.outcome==='stop'?'Ответ готов на компьютере.':'Проверьте состояние задачи на компьютере.')
  })
  const show=(s,t,k='info')=>{if(s===link)s.ctx.ui.notify(t,k)}
  async function connect(s,action){
    const {ctx,abort:{signal}}=s
    const token=await (options.getToken||native)(action,signal)
    if(!token||signal.aborted)return
    const api=telegramApi(token,signal,options.fetch)
    const me=await api('getMe')
    if(!me?.is_bot||!/^[a-zA-Z0-9_]{4,40}$/.test(me.username))throw Error('conflict')
    if((await api('getWebhookInfo'))?.url)throw Error('conflict')
    const updates=(offset,timeout)=>api('getUpdates',{offset,timeout,allowed_updates:['message']})
    const oldest=await updates(-1,0)
    let offset=(oldest.at(-1)?.update_id??-1)+1
    const start=Math.floor(Date.now()/1000),code=String(randomInt(10000000,100000000))
    const panel=new AbortController()
    const dismiss=AbortSignal.any([signal,panel.signal])
    const pairing=ctx.ui.select('Откройте @'+me.username+' и за 2 минуты отправьте в личный чат\n/pair '+code,
      ['Отменить подключение'],{signal:dismiss,timeout:120000}).then(()=>{if(!dismiss.aborted)exit(s)},()=>{if(!dismiss.aborted)exit(s)})
    const keyboard={keyboard:[[{text:'Статус'},{text:'Остановить'}],[{text:'Уведомления вкл'},{text:'Уведомления выкл'}]],resize_keyboard:true,one_time_keyboard:false}
    const send=async text=>{
      if(!s.owner||signal.aborted)return
      try{await api('sendMessage',{chat_id:s.owner,text,protect_content:true,reply_markup:keyboard})}
      catch{show(s,'Не удалось ответить в Telegram.','warning')}
    }
    s.send=send
    const task=async text=>{
      if(s.pending)return send('Предыдущая заявка ожидает подтверждения.')
      if(!text||text.length>1400||/^[\/!@$]/.test(text))return send('Отправьте /task и обычный текст, до 1400 символов.')
      s.pending=true
      const request=new AbortController()
      const active=AbortSignal.any([signal,request.signal])
      s.cancelPending=()=>request.abort()
      try{
        const yes=await ctx.ui.confirm('Telegram · запустить в этом проекте?',text+'\n\nАгент получит обычные разрешения текущей сессии. Возможен расход токенов.',{timeout:90000,signal:active,defaultDeny:true})
        if(active.aborted)return
        if(!yes)return send('Заявка отклонена или истекло время.')
        pilot.enqueue(text,ctx)
        await send('Заявка принята. Подробности доступны на компьютере.')
      } catch {await send('Не удалось принять задачу. Проверьте очередь на ПК.')}
      finally{s.pending=false;s.cancelPending=undefined}
    }
    let fails=0
    while(!signal.aborted) {
      if(!s.owner&&Date.now()/1000-start>120)return
      let batch
      try{batch=await updates(offset,20);fails=0}
      catch(e){
        if(signal.aborted)return
        if(e.message!=='network'||++fails>4)throw e
        await new Promise(resolve=>{const t=setTimeout(resolve,1000*2**fails);t.unref?.()})
        continue
      }
      for(const row of batch){
        if(signal.aborted)return
        if(!Number.isSafeInteger(row.update_id)||row.update_id<offset)continue
        offset=row.update_id+1
        const msg=privateMessage(row,start)
        if(!msg)continue
        const {id,text}=msg
        if(!s.owner){
          if(text!=='/pair '+code||Date.now()/1000-start>120)continue
          panel.abort();await pairing
          if(signal.aborted||!await ctx.ui.confirm('Связать @'+me.username+' с аккаунтом '+id+'?',
            'Разрешить просмотр статуса и остановку работы. Запуск каждой задачи потребует подтверждения на ПК.',{signal,timeout:45000,defaultDeny:true})||signal.aborted)return
          s.owner=id
          ctx.ui.setStatus('hx-remote','TG · подключён')
          show(s,'Пульт активен до закрытия сессии. Отключение  /telegram off')
          await send(usage)
          continue
        }
        if(id!==s.owner)continue
        const label=({Статус:'/status',Остановить:'/stop','Уведомления вкл':'/watch','Уведомления выкл':'/quiet'})[text]
        const command=label||text
        if(command==='/disconnect'){await send('Пульт отключён.');return}
        if(command==='/watch'||command==='/quiet'){
          s.watch=command==='/watch'
          await send(s.watch?'Уведомления включены до отключения пульта.':'Уведомления выключены.')
        }else if(command==='/stop'){
          s.cancelPending?.()
          try{pilot.stop(ctx)}catch{await send('Проверьте остановку на ПК.');continue}
          await send('Запрошена остановка. Управление ПК отключено.')
        }else if(command==='/status')await send(pilot.status(ctx))
        else if(command.startsWith('/task '))void task(command.slice(6).trim())
        else await send(usage)
      }
    }
  }
  pi.registerCommand('telegram',{description:'Личный пульт · подключить, отключить, забыть токен',handler:async(raw,ctx)=>{
    if(!ctx.hasUI||!(options.interactive??(process.stdin.isTTY&&ctx.mode==='tui')))return
    let arg=raw.trim()
    if(!arg){
      const menu=link?['Отключить пульт']:['Подключить личного бота','Ввести новый токен','Забыть сохранённый токен']
      const i=menu.indexOf(await ctx.ui.select('Telegram · отдельный бот из @BotFather · только для этой сессии',menu))
      if(i<0)return
      arg=link?'off':['on','setup','forget'][i]
    }
    if(arg==='off'){exit();ctx.ui.notify('Пульт выключен.','info');return}
    if(arg==='forget'){
      if(!await ctx.ui.confirm('Удалить токен из профиля Windows?','Все подключения в этом окне будут закрыты.'))return
      exit()
      try{await (options.getToken||native)('forget');ctx.ui.notify('Сохранённый токен удалён.','info')}
      catch{ctx.ui.notify('Не удалось удалить токен.','error')}
      return
    }
    if(!['on','setup'].includes(arg))return ctx.ui.notify('Используйте /telegram без токена.','warning')
    if(process.argv.includes('--offline')||process.env.PI_OFFLINE==='1'&&!options.fetch)return ctx.ui.notify('В автономном режиме Telegram выключен.','warning')
    if(link)return ctx.ui.notify('Подключение уже открыто. Отключение  /telegram off','info')
    const s=link={ctx,abort:new AbortController()}
    if(!await ctx.ui.confirm('Подключить отдельного бота?','Используйте свободного бота. Старые сообщения будут пропущены. Токен вводится только в окне Windows.')||s!==link){exit(s);return}
    void connect(s,arg==='setup'?'setup':'connect').catch(e=>{
      show(s,({setup:'Проверьте токен через /telegram setup.',conflict:'Проверьте токен и убедитесь, что у бота нет webhook или другой копии пульта.'})[e.message]||'Пульт отключён. Проверьте подключение к Telegram.','warning')
    }).finally(()=>exit(s))
  }})
  return Object.assign(()=>exit(),{cancelPending:()=>link?.cancelPending?.()})
}
