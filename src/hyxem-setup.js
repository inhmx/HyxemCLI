import fs from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { Writable } from 'node:stream'
import { createInterface } from 'node:readline'
import lockfile from 'proper-lockfile'
import { AuthStorage } from './core/auth-storage.js'

const name = 'HyxemAi'
const bot = 'https://t.me/HyxemAi'
const template = JSON.parse(fs.readFileSync(new URL('./hyxem-provider.json',import.meta.url),'utf8'))
export const qualityPath = fileURLToPath(new URL('./skills/ten-out-of-ten/SKILL.md',import.meta.url))
export const quality = fs.readFileSync(qualityPath,'utf8').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/,'').trim()
function read(file) {
  if (!fs.existsSync(file)) return {}
  const obj = JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw Error()
  return obj
}
function hidden() {
  const sink = new Writable({ write(_data,_enc,done){done()} })
  const rl = createInterface({input:process.stdin,output:sink,terminal:true,historySize:0})
  process.stderr.write('Ключ HyxemAi (ввод скрыт, Ctrl+C для отмены) › ')
  return new Promise(resolve=>{
    rl.once('line',line=>{resolve(line.trim());rl.close()})
    rl.once('SIGINT',()=>rl.close())
    rl.once('close',()=>{process.stderr.write('\n');resolve(null)})
  })
}
function present(value){
  if(typeof value !== 'string' || !value.trim()) return false
  const env = value.match(/^\$(?:\{(\w+)\}|(\w+))$/)
  return !env || !!process.env[env[1]||env[2]]?.trim()
}
export async function setup(dir, settings, interactive, ask=hidden) {
  const models = join(dir,'models.json'), auth = join(dir,'auth.json')
  const current = read(models).providers?.[name]
  const stored = read(auth)[name]
  const known = present(current?.apiKey) || present(stored?.key)
  if(current?.models?.length && known && (settings.getDefaultProvider() || settings.getDefaultModel())) return true
  if(!known && current && current.baseUrl?.replace(/\/$/,'') !== template.baseUrl) {
    console.error('У HyxemAi другой адрес в models.json. Проверьте конфигурацию перед вводом ключа.')
    return false
  }
  let key
  if(!known) {
    if(!interactive) {
      console.error('Сначала запустите hyxemcli в терминале и подключите HyxemAi. Получить ключ в Telegram @HyxemAi · '+bot)
      return false
    }
    console.error('\nHyxemCLI  ·  Подключение HyxemAi\nПровайдер будет настроен автоматически · '+template.baseUrl+
      '\nПолучить API-ключ в Telegram @HyxemAi · '+bot+
      '\nКлюч будет сохранён локально в auth.json. Проверка у провайдера при первом запросе.')
    for(;;) {
      key = await ask()
      if(key===null) return false
      if(/^[\x21-\x7e]+$/.test(key) && !/^[!$]/.test(key)) break
      console.error('Вставьте непустой API-ключ без пробелов и управляющих символов.')
    }
  }
  fs.mkdirSync(dir,{recursive:true,mode:0o700})
  const unlock=await lockfile.lock(models,{realpath:false,retries:3})
  try {
    const config=read(models)
    config.providers ??= {}
    if(typeof config.providers!=='object'||Array.isArray(config.providers)) throw Error()
    const old=config.providers[name]
    if(JSON.stringify(old)!==JSON.stringify(current)) throw Error()
    const provider=old?.models?.length ? old : {...template,...old,models:template.models}
    if(provider!==old) {
      config.providers[name]=provider
      const tmp=models+'.'+randomUUID()
      try {
        fs.writeFileSync(tmp,JSON.stringify(config,null,2)+'\n',{mode:0o600,flag:'wx'})
        fs.renameSync(tmp,models)
      } finally { fs.rmSync(tmp,{force:true}) }
    }
    if(key) await AuthStorage.create(auth).modify(name,prev=>present(prev?.key)?undefined:{type:'api_key',key})
    if(!settings.getDefaultProvider() && !settings.getDefaultModel()){
      const id=provider.models.find(m=>m.id==='claude-opus-5.6')?.id ?? provider.models[0].id
      settings.setDefaultModelAndProvider(name,id)
      await settings.flush()
    }
  } finally { await unlock() }
  if(interactive) console.error('HyxemAi настроен.\n')
  return true
}
