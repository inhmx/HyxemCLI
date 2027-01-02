import {test} from 'node:test'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'

test('Windows PrintWindow · снимок только синтетического окна и отказ при неверном идентификаторе',
 {skip:process.platform!=='win32'},t=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'hx-native-test-'))
 t.after(()=>fs.rmSync(temp,{recursive:true,force:true}))
 const opts={windowsHide:true,encoding:'utf8',timeout:12000}
 const compiler=path.join(process.env.SystemRoot,'Microsoft.NET','Framework64','v4.0.30319','csc.exe')
 const fixture=path.join(temp,'fixture.exe')
 const desktop=fileURLToPath(new URL('../build/cli/dist/extensions/HyxemDesktop.exe',import.meta.url))
 execFileSync(compiler,['/nologo','/target:exe','/platform:x64','/codepage:65001','/r:System.Windows.Forms.dll',
  '/r:System.Drawing.dll','/out:'+fixture,fileURLToPath(new URL('./native-fixture.cs',import.meta.url))],opts)
 assert.match(execFileSync(fixture,[desktop],opts),/OK 400x200 synthetic pixels verified/)
 const result=JSON.parse(execFileSync(desktop,[],{...opts,input:'{"action":"snapshot","target":"not-an-id"}'}))
 assert.equal(result.ok,false)
 assert.equal(result.data,undefined)
})
