// Optional local cache. Only prebuild TypeScript entry points in this release.
import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {registerHooks,createRequire} from 'node:module'
const {build}=createRequire(new URL('../build/optimizer/package.json',import.meta.url))('esbuild')
const base=path.resolve(process.env.DST)
const loader=pathToFileURL(path.join(base,'dist/core/extensions/loader.js')).href
const hook=registerHooks({load(id,ctx,next){
 const r=next(id,ctx)
 if(id===loader)r.source=String(r.source)+'\nexport {getAliases as getCacheAliases};'
 return r
}})
const {getCacheAliases}=await import(loader)
hook.deregister()
const aliases=getCacheAliases()
const root=path.resolve(base,'../../../addons')
const cache=path.join(root,'.hyxem-cache')
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'))
const entries=process.argv[3]?read(path.join(cache,'index.json')):{}
fs.mkdirSync(cache,{recursive:true})
for(const folder of read(process.argv[2]).packages){
 if(typeof folder!=='string'||!path.resolve(folder).startsWith(path.join(root,'node_modules')+path.sep))continue
 if(process.argv[3]&&path.basename(folder)!==process.argv[3])continue
 for(const file of read(path.join(folder,'package.json')).pi?.extensions??(path.basename(folder)==='pi-free-search'?['extensions/free-search.ts']:[])){
  if(!file.endsWith('.ts'))continue
  const src=path.resolve(folder,file)
  const out=path.basename(folder)+'.mjs'
  try{
   const result=await build({entryPoints:[src],bundle:true,format:'esm',platform:'node',target:'node24',metafile:true,
    outfile:path.join(cache,out),logLevel:'silent',write:false,
    plugins:[{name:'pi',setup(api){
     api.onLoad({filter:/pi-free-search[\\/]extensions[\\/]free-search\.ts$/},({path:file})=>{
      const original=fs.readFileSync(file,'utf8')
      const contents=original.replace(/^import .* from 'free-search-core'$/m,'')
       .replace(/  const scheduler = createScheduler[\s\S]+?const cfg = normalizeConfig\(loadUserConfig\(\)\)/,'  let scheduler,cfg')
       .replaceAll('async execute(_id, params, signal) {',"async execute(_id, params, signal) {\n const {createScheduler,normalizeConfig,loadUserConfig,fetchPage}=await import('free-search-core'); scheduler??=createScheduler({env:process.env}); cfg??=normalizeConfig(loadUserConfig());")
      if(!contents.includes('let scheduler,cfg')||!contents.includes('await import('))return
      return {contents,loader:'ts'}
     })
     api.onResolve({filter:/^[^./]/},async args=>{
      if(args.pluginData?.skip)return
      if(Object.hasOwn(aliases,args.path))return {path:pathToFileURL(aliases[args.path]).href,external:true}
      if(args.kind!=='entry-point'&&!path.isAbsolute(args.path)){
       if(args.path.startsWith('node:'))return {path:args.path,external:true}
       const resolved=await api.resolve(args.path,{kind:args.kind,resolveDir:args.resolveDir,pluginData:{skip:true}})
       const id=resolved.path||createRequire(args.importer).resolve(args.path)
       return {path:path.isAbsolute(id)?pathToFileURL(id).href:id,external:true}
      }
     })
     api.onLoad({filter:/\.[mtj]+s$/},({path:file})=>({loader:file.endsWith('.ts')?'ts':'js',contents:fs.readFileSync(file,'utf8').replaceAll('import.meta.url',JSON.stringify(pathToFileURL(file).href)).replaceAll('import.meta.dirname',JSON.stringify(path.dirname(file))).replaceAll('import.meta.filename',JSON.stringify(file))}))
    }}]})
   if(result.warnings.length||/import\.meta|\b__require\(|\b__dirname\b|\b__filename\b/.test(result.outputFiles[0].text))continue
   const inputs=Object.keys(result.metafile.inputs).map(f=>[path.resolve(f),fs.statSync(f).mtimeMs])
   fs.writeFileSync(path.join(cache,out),result.outputFiles[0].contents)
   entries[src]={url:pathToFileURL(path.join(cache,out)).href,inputs}
  }catch(e){console.warn(out,e.message.slice(0,240))}
 }
}
fs.writeFileSync(path.join(cache,'index.json'),JSON.stringify(entries))
console.log(Object.keys(entries).length,'cached')
