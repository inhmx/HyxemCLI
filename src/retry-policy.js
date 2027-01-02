// Scope HTTP metadata to one agent request, never retain response headers.
export function observeResponse(response, now=Date.now()){
 const {status,headers={}}=response
 const header=name=>Object.entries(headers).find(([key])=>key.toLowerCase()===name)?.[1]
 const seconds=header('retry-after'),ms=header('retry-after-ms')
 const until=ms!=null&&Number.isFinite(+ms)?now+Number(ms):
  seconds==null?0:Number.isFinite(+seconds)?now+Number(seconds)*1000:Date.parse(seconds)
 return {status,until:Number.isFinite(until)?until:0}
}
export function transient(message,http,classify){
 if(message.stopReason!=='error'||message.content?.some(b=>b.type==='toolCall'))return false
 const text=message.errorMessage||''
 const status=http?.status>=400?http.status:Number(text.match(/^(?:HTTP\s+)?([45]\d\d)\b/i)?.[1])
 if(status>=400&&status<500&&![408,429].includes(status))return false
 if(/^(?:TypeError|ReferenceError|SyntaxError|RangeError|AbortError)\b|invalid (?:api key|request|model)|unauthori[sz]ed|permission denied|insufficient (?:funds|credits)|payment required|quota exceeded|insufficient_quota|billing|user cancel(?:led|ed)/i.test(text))return false
 if(/(?:quota|usage limit|insufficient balance|credit balance|invalid api[_ -]?key)/i.test(text))return false
 if(status===408||status===503)return true
 return classify(message)||/provider stream (?:was )?interrupted|upstream unavailable|socket hang up|ECONNRESET|EAI_AGAIN/i.test(text)
}
export function backoff(settings,attempt,http,delay,now=Date.now()){
 const cap=Math.min(60000,Math.max(0,settings.maxAgentDelayMs??60000))
 const required=(http?.until||0)-now
 if(required>cap)return null
 const base=delay(settings,attempt)
 return Math.max(required,Math.min(cap,Math.round(base*(1+Math.random()*.2))))
}
