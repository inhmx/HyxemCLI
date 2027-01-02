import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

test('Обновление и откат темы, настроек и лаунчера на изолированной установке',t=>{
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'hx-upgrade-')),agent=path.join(base,'.pi','agent')
 t.after(()=>fs.rmSync(base,{recursive:true,force:true}))
 const create=(file,data='')=>{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,data)}
 const release=(id,modern)=>{
  const root=path.join(agent,'install','hx',id)
  for(const name of ['node.exe','HyxemF11.exe','node_modules/@earendil-works/hyxemcli-coding-agent/dist/cli.js'])create(path.join(root,name))
  create(path.join(root,'addons/package.json'),JSON.stringify({dependencies:{example:'1'}}))
  create(path.join(root,'addons/node_modules/example/package.json'),'{"name":"example"}')
  create(path.join(root,'defaults/themes/advisory-highlight.json'),'old')
  if(modern)create(path.join(root,'defaults/themes/hyxem-violet.json'),'new')
  fs.copyFileSync(new URL('../windows/setup.cjs',import.meta.url),path.join(root,'setup.cjs'))
  return root
 }
 const a=release('aaaaaaaaaa',false),b=release('bbbbbbbbbb',true)
 const run=(r,mode='install')=>execFileSync(process.execPath,[path.join(r,'setup.cjs'),agent,'-',mode],{windowsHide:true,
  env:{...process.env,NODE_PATH:fileURLToPath(new URL('../node_modules',import.meta.url))}})
 const cfg=()=>JSON.parse(fs.readFileSync(path.join(agent,'settings.json')))
 const active=()=>JSON.parse(fs.readFileSync(path.join(agent,'hyxem-release.json'))).active
 const launcher=()=>fs.readFileSync(path.join(agent,'bin/hyxemcli.cmd'),'utf8')
 const custom=path.join(agent,'themes/advisory-highlight.json')
 create(path.join(agent,'settings.json'),JSON.stringify({defaultModel:'test',defaultThinkingLevel:'max',httpIdleTimeoutMs:300000,theme:'advisory-highlight'}))
 run(a)
 create(custom,'edited')
 run(b)
 assert.equal(active(),b);assert.ok(launcher().includes('bbbbbbbbbb'))
 assert.equal(cfg().theme,'hyxem-violet')
 assert.equal(cfg().defaultModel,'test')
 assert.equal(cfg().defaultThinkingLevel,'max')
 assert.equal(cfg().httpIdleTimeoutMs,300000)
 assert.ok(cfg().packages[0].includes('bbbbbbbbbb'))
 run(b,'rollback')
 assert.equal(active(),a);assert.ok(launcher().includes('aaaaaaaaaa'))
 assert.equal(cfg().theme,'advisory-highlight')
 assert.equal(fs.readFileSync(custom,'utf8'),'edited')
 assert.ok(cfg().packages[0].includes('aaaaaaaaaa'))
})
