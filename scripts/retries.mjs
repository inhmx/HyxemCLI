import fs from 'node:fs'
export function applyRetries(dest){
 const core=dest+'/dist/core/'
 fs.copyFileSync('src/retry-policy.js',core+'retry-policy.js')
 function edit(name,imports,changes){
  const file=core+name+'.js'
  let s=fs.readFileSync(file,'utf8').replaceAll('\r\n','\n')
  for(const [a,b] of changes){
   if(s.split(a).length!==2)throw Error('Retry patch mismatch: '+name+' '+a)
   s=s.replace(a,()=>b)
  }
  fs.writeFileSync(file,'import { '+imports+' } from "./retry-policy.js";\n'+s)
 }
 edit('sdk','observeResponse',[
  ['const requestOptions = buildRequestOptions(options);',`const requestOptions = buildRequestOptions(options);
            if (options?.sessionId === sessionManager.getSessionId()) {
                const http = session.hxHttp = {};
                const notify = requestOptions.onResponse;
                requestOptions.onResponse = (response, model) => {
                    Object.assign(http, observeResponse(response));
                    return notify?.(response, model);
                };
                if (settingsManager.getRetryEnabled()) requestOptions.maxRetries = 0;
            }`]
 ])
 edit('agent-session','transient, backoff',[
  ['return isRetryableAssistantError(message);','return transient(message, this.hxHttp, isRetryableAssistantError);'],
  ['const delayMs = retryDelayMs(settings, this._retryAttempt);',`const delayMs = backoff(settings, this._retryAttempt, this.hxHttp, retryDelayMs);
        if (delayMs === null) {
            this._retryAttempt--;
            this._emit({type:"hyxem_retry_limit"});
            return false;
        }
        this._retryAbortController = new AbortController();`],
  ['this._retryAbortController = new AbortController();\n        try {\n            await sleep(delayMs, this._retryAbortController.signal);\n        }\n        catch {',`try {
            await sleep(delayMs, this._retryAbortController.signal);
        }
        catch (error) {
            if (!this._retryAbortController.signal.aborted) throw error;`],
  ['finalError: "Отменён возврат",','cancelled: true, finalError: "Повтор отменён",']
 ])
}
