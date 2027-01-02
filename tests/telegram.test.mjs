import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as tick} from 'node:timers/promises'
import {telegram,telegramApi,privateMessage} from '../src/telegram.js'

// All token retrieval and Bot API traffic are replaced with in-memory fakes.
const token='12345678:'+'a'.repeat(35)
const reply=(result,status=200)=>({ok:status===200,status,json:async()=>({ok:status===200,result})})
const message=(text,id=777)=>({message:{chat:{id,type:'private'},from:{id,is_bot:false},date:Math.floor(Date.now()/1000),text}})

test('Telegram принимает только свежий прямой текст из личной переписки',()=>{
 const row=message('/status'),start=row.message.date
 assert.deepEqual(privateMessage(row,start,start*1000),{id:777,text:'/status'})
 for(const fields of [
  {from:{id:777,is_bot:true}},{chat:{type:'group',id:777}},{chat:{type:'private',id:778}},
  {from:{id:'777',is_bot:false}},{forward_origin:{}},{sender_chat:{}},{via_bot:{}},
  {business_connection_id:'fake'},{edit_date:start},{date:start-1},{date:start+91},
  {text:' /task \u202eопасно'},{text:'\x1b[31m'},{text:'a'.repeat(1551)},{text:null},
  {text:'token=hidden'},{text:'/task '+token},{text:'Bearer sample'}
 ])assert.equal(privateMessage({message:{...row.message,...fields}},start,start*1000),undefined)
 assert.equal(privateMessage(row,start,(start+91)*1000),undefined)
 assert.equal(privateMessage({edited_message:row.message},start,start*1000),undefined)
})
test('API применяет белый список методов, запрет перенаправлений и скрывает токен при ошибках',async()=>{
 const abort=new AbortController()
 assert.throws(()=>telegramApi('invalid',abort.signal,()=>{}),/setup/)
 let request
 const api=telegramApi(token,abort.signal,async(url,params)=>{request={url,params};return reply({ok:true})})
 await assert.rejects(api('setWebhook'),/method/)
 assert.equal(request,undefined)
 await api('getUpdates',{offset:7})
 assert.equal(request.url,'https://api.telegram.org/bot'+token+'/getUpdates')
 assert.equal(request.params.method,'POST')
 assert.equal(request.params.redirect,'error')
 assert.deepEqual(JSON.parse(request.params.body),{offset:7})
 abort.abort()
 assert.equal(request.params.signal.aborted,true)
 for(const [request,code] of [
  [async()=>{throw Error('HTTP '+token)},'network'],
  [async()=>reply(null,409),'conflict'],
  [async()=>reply(null,500),'network'],
  [async()=>({json(){throw Error(token)}}),'network']
 ])await assert.rejects(telegramApi(token,new AbortController().signal,request)('getMe'),{message:code})
})

function harness(t,options={}){
 const events={},notifications=[],calls=[],replies=[],prompts=[],tasks=[],statuses=[],native=[]
 let handler,poll,pair,stopped=0,offset=100
 const pi={
  registerCommand:(name,command)=>{assert.equal(name,'telegram');handler=command.handler},
  on:(event,fn)=>{events[event]=fn}
 }
 const ctx={hasUI:true,ui:{
  notify:(text,kind)=>notifications.push({text,kind}),
  setStatus:(_key,value)=>statuses.push(value),
  select:async(title,items,{signal})=>{
   pair=title.match(/\/pair \d{8}/)?.[0]
   return new Promise(resolve=>signal.addEventListener('abort',()=>resolve(),{once:true}))
  },
  confirm:async(title,message,params)=>{
   const i=prompts.length
   prompts.push({title,message,params})
   return options.confirm?.(i)??true
  }
 }}
 const pilot={
  status:()=> 'Статус без содержимого задач',
  stop:()=>{stopped++},
  enqueue:(text,context)=>{
   if(options.enqueueError)throw Error('private: '+text)
   tasks.push({text,context})
  }
 }
 const close=telegram(pi,pilot,{
  interactive:options.interactive??true,
  getToken:async action=>{native.push(action);return options.invalid?'fake':token},
  fetch:async(url,req)=>{
   const method=url.split('/').at(-1)
   const body=JSON.parse(req.body)
   calls.push({method,body})
   if(options.failure)throw Error(url)
   if(method==='getMe')return reply({is_bot:true,username:'Example_bot'})
   if(method==='getWebhookInfo')return reply({url:options.webhook?'https://example.invalid':''})
   if(method==='sendMessage'){replies.push(body);return reply(true)}
   if(method!=='getUpdates')throw Error('unexpected request')
   if(body.offset===-1)return reply([{...message('/stop'),update_id:99}])
   return new Promise((resolve,reject)=>{
    poll=rows=>resolve(reply(rows))
    req.signal.addEventListener('abort',()=>{poll=undefined;reject(Error('aborted'))},{once:true})
   })
  }
 })
 t.after(close)
 const command=async(arg='on')=>{await handler(arg,ctx);await tick()}
 const batch=async(...rows)=>{
  assert.ok(poll,'Ожидался запрос getUpdates')
  const deliver=poll
  poll=undefined
  deliver(rows.map(row=>({update_id:offset++,...(typeof row==='string'?message(row):row)})))
  await tick()
 }
 const connect=async()=>{await command();assert.ok(pair);await batch(pair)}
 return {events,ctx,calls,notifications,replies,prompts,tasks,statuses,native,command,batch,connect,
  pair:()=>pair,stopped:()=>stopped,connected:()=>Boolean(statuses.at(-1))}
}
test('Уведомления требуют /watch и не содержат ответа или запроса',async t=>{
 const h=harness(t)
 await h.connect()
 const done=async()=>{
  h.events.agent_start()
  h.events.agent_end({messages:[{role:'assistant',content:'private-output',stopReason:'stop'}]})
  h.events.agent_settled({aborted:false})
  await tick()
 }
 await done()
 assert.equal(h.replies.length,1)
 await h.batch('/watch')
 await done()
 assert.match(h.replies.at(-1).text,/готов/)
 assert.doesNotMatch(JSON.stringify(h.replies),/private-output/)
 await h.batch('/quiet')
 const n=h.replies.length
 await done()
 assert.equal(h.replies.length,n)
})
test('Сопряжение требует локального согласия, старые сообщения и посторонние игнорируются',async t=>{
 const h=harness(t)
 await h.command()
 assert.deepEqual(h.calls.filter(c=>c.method==='getUpdates').map(c=>c.body.offset),[-1,100])
 assert.equal(h.stopped(),0)
 assert.equal(h.connected(),false)
 await h.batch('/pair 00000000','/status','/stop')
 assert.equal(h.prompts.length,1)
 assert.equal(h.replies.length,0)
 await h.batch(h.pair())
 assert.equal(h.prompts.length,2)
 assert.equal(h.connected(),true)
 assert.ok(h.prompts[1].title.includes('777'))
 await h.batch(message('/stop',888),message('/task обойди',888),message('/disconnect',888),
  {...message('/stop'),update_id:100},'/status')
 assert.equal(h.stopped(),0)
 assert.equal(h.tasks.length,0)
 assert.equal(h.replies.length,2)
 assert.equal(h.replies.at(-1).text,'Статус без содержимого задач')
 assert.ok(h.replies.every(x=>x.chat_id===777&&x.protect_content===true))
 await h.batch('/disconnect')
 assert.equal(h.connected(),false)
})
test('Заявка требует подтверждения на ПК, не раскрывает её текст и не выполняет команды CLI',async t=>{
 const h=harness(t,{confirm:i=>i!==2})
 await h.connect()
 await h.batch('/task /stop','/task !cmd','/task $shell','/task @file','/task token=hidden','/task '+'а'.repeat(1401))
 assert.equal(h.prompts.length,2)
 await h.batch('/task тест отклонён')
 assert.equal(h.tasks.length,0)
 await h.batch('/task тест разрешён')
 assert.equal(h.tasks.length,1)
 assert.equal(h.tasks[0].context,h.ctx)
 assert.equal(h.tasks[0].text,'тест разрешён')
 assert.equal(h.prompts.length,4)
 assert.match(h.prompts[3].message,/тест разрешён/)
 assert.doesNotMatch(JSON.stringify(h.replies),/тест разрешён|тест отклонён/)
})
test('Отказ в сопряжении не активирует пульт',async t=>{
 const h=harness(t,{confirm:i=>i!==1})
 await h.connect()
 assert.equal(h.connected(),false)
 assert.equal(h.replies.length,0)
})
test('Стоп отменяет даже запоздавшее согласие, вторая заявка не вытесняет первую',async t=>{
 const deferred=Promise.withResolvers()
 const h=harness(t,{confirm:i=>i>=2?deferred.promise:true})
 await h.connect()
 await h.batch('/task задача 1','/task задача 2')
 assert.equal(h.prompts.length,3)
 await h.batch('/stop')
 assert.equal(h.stopped(),1)
 deferred.resolve(true)
 await tick()
 assert.equal(h.tasks.length,0)
})
test('Отключение и смена сессии прекращают ожидание заявки',async t=>{
 for(const event of ['session_shutdown','session_start','off']){
  const deferred=Promise.withResolvers()
  const h=harness(t,{confirm:i=>i>=2?deferred.promise:true})
  await h.connect()
  await h.batch('/task проверка')
  if(event==='off')await h.command('off')
  else h.events[event]()
  deferred.resolve(true)
  await tick()
  assert.equal(h.connected(),false)
  assert.equal(h.tasks.length,0)
  assert.equal(h.prompts[2].params.signal.aborted,true)
 }
})
test('Ошибки сети, токена и занятый webhook не приводят к утечке токена или ожиданию команд',async t=>{
 for(const options of [{webhook:true},{invalid:true},{failure:true}]){
  const h=harness(t,options)
  await h.command('setup')
  assert.deepEqual(h.native,['setup'])
  assert.equal(h.connected(),false)
  assert.equal(h.calls.some(c=>c.method==='getUpdates'),false)
  assert.equal(h.notifications.at(-1).kind,'warning')
  assert.ok(!JSON.stringify(h.notifications).includes(token))
 }
 const h=harness(t,{enqueueError:true})
 await h.connect()
 await h.batch('/task приватное')
 assert.equal(h.tasks.length,0)
 assert.doesNotMatch(h.replies.at(-1).text,/приватное/)
})
test('Автозапуска нет, команды без интерактивного UI и передача токена аргументом отклоняются',async t=>{
 const h=harness(t,{interactive:false})
 await h.command()
 assert.equal(h.native.length,0)
 const b=harness(t)
 b.ctx.hasUI=false
 await b.command()
 b.ctx.hasUI=true
 await b.command(token)
 assert.equal(b.native.length,0)
 assert.ok(!JSON.stringify(b.notifications).includes(token))
 await b.command('forget')
 assert.deepEqual(b.native,['forget'])
})
