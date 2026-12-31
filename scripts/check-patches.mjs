import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {applyPatch,parsePatch} from 'diff'

process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const base='node_modules/@earendil-works/pi-coding-agent/dist/'
const read=p=>fs.readFileSync(p,'utf8').replaceAll('\r\n','\n')
const results=new Map()
let errors=0
for(const file of fs.readdirSync('patches').filter(x=>x.endsWith('.patch')).sort()){
 try{
  const patches=parsePatch(read('patches/'+file))
  if(!patches.length)throw Error('Пустой патч')
  for(const patch of patches){
   const path=patch.newFileName?.replace(/^b\//,'')
   try{
    if(!path||!/^([\w.-]+\/)*[\w.-]+\.js$/.test(path)||path.includes('..'))throw Error('Недопустимый путь')
    const source=results.get(path)??read(base+path)
    const result=applyPatch(source.trimEnd()+'\n',patch,{fuzzFactor:0})
    if(typeof result!=='string')throw Error('Изменился исходный код Pi')
    results.set(path,result)
   }catch(e){errors++; console.error(file,path,e.message)}
  }
 }catch(e){errors++;console.error(file,e.message)}
}
console.log('Совместимых файлов',results.size,'· ошибок',errors)
if(errors||!results.size)process.exitCode=1
