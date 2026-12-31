const {execFileSync}=require('node:child_process')
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',windowsHide:true}).trim()
const fs=require('fs'),p=require('path'),os=require('os')
const home=p.resolve('build/defaults'),repo=p.resolve('build/pack'),read=f=>fs.readFileSync(p.join(repo,f),'utf8').replaceAll('\r',''),body=s=>s.replace(/^---\n[\s\S]*?\n---\n/,'').trim()
const files={},labels={}
const ref='0cd27b19b43134e34ee387e16372cec6fc5c1f3f'
if(!fs.existsSync(repo)){git('init','-q',repo);git('-C',repo,'fetch','-q','--depth=1','https://github.com/qwertkov1/agent-skills-pack.git',ref);git('-C',repo,'checkout','--detach',ref)}
if(git('-C',repo,'rev-parse','HEAD')!==ref||git('-C',repo,'status','--porcelain'))throw Error('Проверьте build/pack')
function add(file,content){files[file]=content+'\n'}
function skill(name,desc,text){
labels['skill:'+name]=desc
add('skills/'+name+'/SKILL.md','---\nname: '+name+'\ndescription: '+JSON.stringify(desc)+'\n---\n\n'+text)
}
const orig=n=>body(read('skills/'+n+'/SKILL.md'))
for(const [n,d] of Object.entries({
'agent-browser':'Автоматизация интерфейса браузера для проверки веб-приложений',
'api-test-suite-generator':'Тесты API по спецификации OpenAPI',
'content-scraper':'Сбор открытых структурированных данных с сайтов',
'binary-diff':'Сопоставление символов в версиях собственной программы',
'supply-chain-security':'Аудит зависимостей, SBOM, сборки и происхождения пакетов',
'extracting-iocs-from-malware-samples':'Извлечение индикаторов компрометации для обнаружения угроз',
'zw-steganography':'Обнаружение невидимых символов в тексте',
'reverse-engineering-rust-malware':'Статический анализ подозрительных программ на Rust для защиты'
})){
let t=orig(n).replace(/## ACTION REQUIRED[\s\S]*?\n## /,'## ').split(/## (?:按需自举|Offensive use|Related|任务完成自检|References)/)[0]
if(n==='agent-browser')t='Проверь наличие agent-browser. При его отсутствии используй доступный браузерный инструмент для проверки пользовательского сценария. Не устанавливай программы без запроса.\n\n'+t.split('## Specialized skills')[0].replace(/^Install:.*$/m,'')
if(n==='content-scraper')t+='\nСначала проверь доступность источника и правила публикации. Выведи образец записей, устрани дубликаты и укажи пропуски.'
if(n.includes('malware'))t='Работай только с локальными данными для защитного анализа. Не запускай образцы и не передавай их сторонним сервисам.\n\n'+t
skill(n,d,t)
}
for(const [n,d,method] of [
['malware-analysis','Защитный анализ подозрительных файлов','Сравни метаданные, строки и импорты с журналами событий.'],
['deobfuscating-javascript-malware','Анализ подозрительного JavaScript','Построй AST без исполнения, найди константы и вызовы сетевых API. Покажи подозрительные домены в обезвреженном виде.'],
['deobfuscating-powershell-obfuscated-malware','Анализ журналов и кода PowerShell','Используй статический разбор AST и записи журнала Script Block Logging. Выдели цепочку процессов и подозрительные пути.'],
['reverse-engineering-android-malware-with-jadx','Защитный разбор Android-приложений в JADX','Сопоставь разрешения AndroidManifest, компоненты и обращения к персональным данным.'],
['reverse-engineering-dotnet-malware-with-dnspy','Защитный разбор сборок .NET в dnSpy','Изучи метаданные сборки, зависимости, ресурсы и граф вызовов в режиме чтения.'],
['reverse-engineering-malware-with-ghidra','Защитный анализ файлов в Ghidra','Изучи формат, секции, строки и перекрёстные ссылки для выявления индикаторов заражения.'],
['web-scraping','Извлечение опубликованных данных из HTML','Проверь публичный API, robots.txt и разрешённые способы доступа. Используй ограничение частоты, кэш и проверку схемы. При запрете доступа остановись. Выведи данные с URL источника.']
])skill(n,d,'# '+d+'\n\n'+method+(n==='web-scraping'?'':' Работай с копией в изоляции без запуска и внешней передачи. Укажи хеш файла, наблюдаемые индикаторы, их источник и уверенность. Отдели факты от предположений, предложи проверку по локальным журналам и меры сдерживания.'))
function prompt(n,d,t){
labels[n]=d
add('prompts/'+n+'.md','---\ndescription: '+JSON.stringify(d)+'\n---\n\n'+t+(t.includes('$ARGUMENTS')?'':'\n\nЗадача пользователя — $ARGUMENTS')+'\n\nОтветь по-русски. Используй доступные инструменты HyxemCLI. Если отдельные агенты недоступны, выполни проверки по очереди в этом сеансе и укажи это. Не выдавай имитацию за независимую проверку.')
}
for(let n of fs.readdirSync(repo+'/agents').map(f=>f.slice(0,-3))){
let s=read('agents/'+n+'.md')
prompt(n,s.match(/^description: "?([^"\n]+)/m)[1].split('.')[0],body(s))
}
const alias={'gsd-init':'gsd-new-project','gsd-plan':'gsd-plan-phase','gsd-execute':'gsd-execute-phase','gsd-discuss':'gsd-discuss-phase','gsd-verify':'gsd-verify-work'}
const gsd={'gsd-new-project':'Создать план проекта','gsd-plan-phase':'Спланировать этап','gsd-execute-phase':'Выполнить план этапа','gsd-discuss-phase':'Обсудить решения по этапу','gsd-verify-work':'Проверить результаты этапа','gsd-status':'Показать состояние проекта','gsd-eni':'Провести проект по этапам с целевыми тестами','ship':'Проверить готовность к выпуску','review':'Проверить изменения кода'}
for(let n of [...Object.keys(gsd),...Object.keys(alias)]){let k=alias[n]||n;prompt(n,gsd[k],body(read('commands/'+k+'.md')))}
for(let [n,t] of Object.entries({
'ashy':'Уточни цель и критерии приёмки, изучи проект, предложи компактный план. Воспроизведи проблему тестом, внеси минимальные изменения и проверь регрессии.',
'awesome-app':'Найди в awesome-llm-apps до трёх подходящих приложений, сравни зависимости, лицензии и риски. До установки представь конкретный план и дождись согласования.',
'cleanup':'Найди лишние файлы и неиспользуемый код. Проверь ссылки, тесты и статус Git. Покажи обоснованный список кандидатов до удаления.',
'ctx-fix':'Восстанови контекст по текущему запросу и изменённым файлам. Кратко перечисли цель, решения, ограничения и ближайшее действие. Не копируй большие журналы.',
'deepresearch':'Исследуй задачу по первичным источникам. Сопоставь альтернативы, лицензии, зрелость, цену внедрения и ограничения. Приведи ссылки, даты и проверяемую рекомендацию.',
'fix-issues':'Разбери указанные задачи проекта, воспроизведи дефекты, устрани первопричины и проверь исправления тестами. Приведи отчёт по каждой задаче.',
'fusion':'Сопоставь четыре точки зрения на задачу — разработка, тестирование, архитектура и эксплуатация. Разбери разногласия и предложи итоговое решение.',
'health':'Проверь версии HyxemCLI и Node, наличие каталогов, доступность локальных инструментов и список моделей через hyxemcli --offline --list-models. Не выводи секреты. Отдельно укажи, что не проверено.',
'parse':'Извлеки открытые данные по указанному URL с помощью навыка content-scraper. Проверь схему, пропуски и дубликаты. Сохрани источник каждой записи.',
'peer':'Подготовь пакет для второго рецензента — задача, ограничения, изменённые файлы, доказательства и открытые вопросы. При отсутствии второго агента явно отметь это.',
'review-prs':'Проверь указанные запросы на слияние. Сопоставь изменения с требованиями, тестами и совместимостью. Покажи замечания с путями и строками без публикации.',
'todo-dashboard':'Составь таблицу задач по текущему плану и маркерам TODO. Покажи статус, блокировки, приоритеты, зависимости и следующий шаг.',
'triage':'Распредели задачи по срочности и влиянию, объедини дубликаты, перечисли недостающие доказательства и шаги для воспроизведения.'
}))prompt(n,t.split('.')[0],t)
let theme=JSON.parse(read('themes/advisory-highlight.json')),base=JSON.parse(fs.readFileSync(p.resolve('build/cli')+'/dist/modes/interactive/theme/dark.json'))
theme.$schema=base.$schema;theme.appearance='dark'
theme.colors=Object.fromEntries(Object.keys(base.colors).map(k=>[k,theme.colors[k]??({scrollbarTrack:'subtleGray',scrollbarThumb:'dimAluminum',searchMatchBg:'titaniumGold',searchMatchText:'darkTitanium',thinkingMax:'electricBlue'})[k]]))
add('themes/advisory-highlight.json',JSON.stringify(theme,null,2))

fs.rmSync(home,{recursive:true,force:true})
for(const [file,text] of Object.entries(files)){const target=p.resolve(home,file);if(!target.startsWith(home+p.sep))throw Error(file);fs.mkdirSync(p.dirname(target),{recursive:true});fs.writeFileSync(target,text)}
const ag=home,readPrompt=f=>fs.readFileSync(f,'utf8')
const roles=['debug','critic','tester','research','github-scout','context']
for(let role of roles)if(fs.existsSync(ag+'/agents/'+role+'.md'))throw Error(role)

fs.mkdirSync(ag+'/agents',{recursive:true})
for(let role of roles){
let prompt=readPrompt(ag+'/prompts/'+role+'.md').replaceAll('\r','').split('Задача пользователя — $ARGUMENTS')[0].trim()
let tools='read, grep, find, ls'+(role==='debug'?', bash, edit, write':role==='tester'?', bash':['github-scout','research'].includes(role)?', free_search, free_fetch':'')
let src=prompt.replace(/^---\n/,'---\nname: '+role+'\ntools: '+tools+'\n')
fs.writeFileSync(ag+'/agents/'+role+'.md',src+'\n\nОтветь по-русски. Работай в рамках полученной задачи и доступных инструментов.\n',{flag:'wx'})
}
