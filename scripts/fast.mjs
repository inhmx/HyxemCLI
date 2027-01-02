import fs from 'node:fs'
import path from 'node:path'
import {createRequire} from 'node:module'
export function accelerate(dest){
 const require=createRequire(import.meta.url)
 const bundler=require('esbuild')
 const dist=dest+'/dist'
 const entries=Object.fromEntries(['typebox','compile','value'].map(k=>[k,require.resolve(k==='typebox'?k:'typebox/'+k)]))
 bundler.buildSync({entryPoints:entries,outdir:dist+'/fast',bundle:true,splitting:true,format:'esm',platform:'node',target:'node22',minifyWhitespace:true,legalComments:'inline'})
 for(const file of fs.readdirSync(dist,{recursive:true})){
  if(!file.endsWith('.js')||file.startsWith('fast'+path.sep))continue
  const p=path.join(dist,file),src=fs.readFileSync(p,'utf8')
  const prefix='./'+path.relative(path.dirname(p),dist+'/fast').replaceAll('\\','/')
  const out=src.replace(/(\bfrom\s*['"])typebox(?:\/(compile|value))?(['"])/g,(_,a,k,b)=>a+prefix+'/'+(k||'typebox')+'.js'+b)
  if(src!==out)fs.writeFileSync(p,out)
 }
}
