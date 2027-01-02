import assert from 'node:assert/strict'

test('edit shows counts and preserves context and line numbers',async()=>{
 const themes=await import(base+'theme/theme.js')
 themes.initTheme('dark')
 const {renderDiff}=await import(base+'components/diff.js')
 const body=strip(renderDiff(' 1 keep\n-2 old\n+2 new\n+3 more'))
 assert.match(body,/\+2.*−1/)
 assert.match(body,/▎ -2 old/)
 assert.match(body,/▎ \+3 more/)
 assert.match(body,/keep/)
})
import test from 'node:test'
import { stripVTControlCharacters as strip } from 'node:util'
import { CURSOR_MARKER, visibleWidth } from '@earendil-works/pi-tui'

const dist = process.env.HYXEM_TEST_VISUAL === '1' ? 'visual-test' : 'cli'
const base = '../build/' + dist + '/dist/modes/interactive/'
const { initTheme, getEditorTheme } = await import(base + 'theme/theme.js')
const { CustomEditor } = await import(base + 'components/custom-editor.js')
const { HyxemHeader, dashboard, notice } = await import(base + 'components/hyxem-visual.js')
const { modelPanel } = await import(base + 'components/hyxem-visual.js')
test('model picker keeps selected row and search inside the panel',()=>{
 for(const w of [48,61,83,120,201]){
  const rows=modelPanel(w,()=>['border','→ test','border'])
  fits(rows,w)
  assert.equal(strip(rows[0]).trim(),"")
  assert.equal(visibleWidth(rows[0]),visibleWidth(rows[1]))
  assert.match(strip(rows[1]),/   Поиск модели/)
  assert.match(strip(rows[2]),/┃ +test/)
 }
})
const { WorkingStatusIndicator } = await import(base + 'components/status-indicator.js')
const { FooterComponent } = await import(base + 'components/footer.js')
initTheme('dark')
const state = { model: { id: 'test-model', reasoning: true, contextWindow: 200000 }, thinkingLevel: 'xhigh', messages: [] }
function app() {
  const ui = { requestRender() {}, terminal: { rows: 30, columns: 112 } }
  return { ui, session: { state }, getStartupExpansionState: () => false, isInitialized: true }
}
function fits(lines, width) {
  for (const line of lines) {
    assert.ok(visibleWidth(line) <= width, 'width ' + width + ' exceeded by ' + JSON.stringify(line))
  }
}

test('header adapts to width, height, session restore and model changes', () => {
  const a = app()
  const header = new HyxemHeader(a)
  let text = strip(header.render(112).join('\n'))
  assert.match(text, /test-model · xhigh/)
  assert.match(text, /\/pilot/)
  assert.doesNotMatch(text, /\d+\.\d+\.\d+/)
  a.session.state = { ...state, thinkingLevel: 'low' }
  assert.match(strip(header.render(112).join('')), /test-model · low/)
  for (const expanded of [true, false]) {
    header.setExpanded(expanded)
    for (let w = 1; w <= 145; w++) fits(header.render(w), w)
  }
  a.ui.terminal.rows = 10
  assert.equal(header.render(112).length, 1)
  a.ui.terminal.rows = 30
  a.session.state.messages = [{}]
  assert.equal(new HyxemHeader(a).render(112).length, 1)
})

test('startup actions follow resize, never submit commands or overwrite a draft', () => {
  const a = app()
  a.ui.setFocus = () => {}
  a.defaultEditor = a.editor = new CustomEditor(a.ui, getEditorTheme(), {})
  a.editor.onSubmit = () => assert.fail('Unexpected auto-submit')
  let id = '1'
  a.sessionManager = { getSessionId: () => id }
  const header = new HyxemHeader(a)
  for (const width of [112, 50]) {
    a.editor.setText('')
    const lines = header.render(width).map(strip)
    const y = lines.findIndex(line => line.includes('/pilot'))
    const x = visibleWidth(lines[y].split('/pilot')[0])
    const click = { type: 'click', button: 'left', x, y }
    assert.ok(header.handleMouse(click)?.handled)
    assert.equal(a.editor.getText(), '/pilot')
    a.editor.setText('draft')
    assert.equal(header.handleMouse(click), undefined)
    assert.equal(a.editor.getText(), 'draft')
  }
  id = '2'
  a.session.state = { ...state, messages: [{}] }
  assert.equal(header.render(112).length, 1)
  id = '3'
  a.session.state = state
  assert.ok(header.render(112).length > 1)
})

test('rounded frame retains cursor, wraps unicode and never inserts the placeholder into input', () => {
  const { ui } = app()
  const editor = new CustomEditor(ui, getEditorTheme(), {}, { paddingX: 0, embedWorkingStatus: true })
  editor.focused = true
  const lines = editor.render(90).map(strip)
  assert.match(lines[0], /^╭─+╮$/)
  assert.match(lines[1], /^│.{1,36}Опишите задачу.*│$/)
  assert.match(lines[2], /^╰─+╯$/)
  assert.equal(editor.getText(), '')
  const loader = new WorkingStatusIndicator(ui, 'Проверяю сборку')
  loader.dispose()
  editor.setWorkingStatusIndicator(loader)
  assert.match(strip(editor.render(90)[0]), /Проверяю сборку/)
  for (const value of ['', 'проверка', '⚡ Привет! 测试\n'.repeat(12), 'A'.repeat(76)]) {
    editor.setText(value)
    for (let w = 8; w <= 128; w++) {
      const output = editor.render(w)
      fits(output, w)
      assert.equal(output.join('').split(CURSOR_MARKER).length, 2)
      assert.equal(editor.getText(), value)
    }
  }
})

test('conversation replaces the welcome screen and keeps the model in one place',()=>{
 const a=app()
 const editor=new CustomEditor(a.ui,getEditorTheme(),{},{paddingX:3})
 a.defaultEditor=editor
 editor.hxApp=a
 editor.hxState=()=>a.session.state
 const header=new HyxemHeader(a)
 assert.deepEqual(header.render(140),[])
 a.session.state={...state,messages:[{role:'user',content:[{type:'text',text:'Проверь проект'}]},{role:'assistant'}]}
 for(const w of [24,42,70,100,140,210]){
  const top=header.render(w)
  fits(top,w)
  fits(editor.render(w),w)
 }
 assert.equal(header.render(140)[0],'')
 assert.equal(header.render(140)[2],'')
 assert.match(strip(header.render(140)[1]),/^   Проверь проект.*TTFT —.*1 запрос/)
 const text=strip(editor.render(140).join('')).replace(/\x1b_pi:[^\x07]*\x07/g,'')
 assert.match(text,/Продолжить разговор.*test-model.*команды/)
 assert.doesNotMatch(text,/С чего начнём/)
 a.session.state=state
 assert.deepEqual(header.render(140),[])
})
test('response speed ignores bursts and aborted responses',async()=>{
 const {trackSpeed}=await import(base+'components/hyxem-visual.js')
 const footer={}
 const message={role:'assistant',usage:{output:149},content:[{type:'text',text:'Ответ'}],stopReason:'stop'}
 for(const duration of [4,20,2000,3000]){
  if(duration===3000)message.stopReason='aborted'
  trackSpeed(footer,{type:'message_start',message},100)
  trackSpeed(footer,{type:'message_end',message},100+duration)
  assert.equal(footer.hxSpeed?.text,duration===2000?'≈74,5 ток/с':undefined)
 }
})
test('slash menu, status and selection fit the editor',t=>{
 const a=app()
 const e=new CustomEditor(a.ui,getEditorTheme(),{},{paddingX:3,embedWorkingStatus:true,autocompleteMaxVisible:3})
 e.hxApp=a
 e.hxState=()=>a.session.state
 a.ui.terminal.rows=54
 a.renderer={mode:'fullscreen'}
 const inputY=lines=>54-lines.length+lines.findIndex(line=>strip(line).includes('┃'))
 const resting=inputY(e.render(210))
 e.setText('/')
 e.autocompleteState='regular'
 e.autocompleteList=e.createAutocompleteList('/',Array.from({length:146},(_,i)=>({label:'item'+i,value:'item'+i,description:'Описание команды '.repeat(8)})))
 e.autocompleteList.setSelectedIndex(12)
 assert.equal(inputY(e.render(210)),resting)
 for(const w of [38,45,76,120,210]){
  const rows=e.render(w)
  fits(rows,w)
  const text=strip(rows.join('\n'))
  assert.match(text,/\/item12/)
  assert.match(text,/13 \/ 146/)
  assert.equal(e.renderedAutocompleteHeight,9)
 }
 e.cancelAutocomplete()
 const loader=new WorkingStatusIndicator(a.ui,'В работе')
 t.after(()=>loader.dispose())
 e.setWorkingStatusIndicator(loader)
 e.setText('')
 for(const width of [38,80,110,210]){
  const busy=e.render(width).map(s=>strip(s).replace(/\x1b_pi:[^\x07]*\x07/g,''))
  const status=busy.findIndex(x=>x.includes('В работе'))
  assert.ok(status>=1)
  assert.match(busy[status],/┃   .*В работе/)
  assert.match(busy[status+1],/^┃\s*$/)
  assert.match(busy[status+2],/┃   .*Уточните задачу/)
  assert.match(busy[status+4],/┃   Агент/)
  assert.doesNotMatch(busy[status],/[╭╮─]/)
  fits(busy,width)
 }
})
test('home input panel centres model and keeps cursor while resizing',()=>{
 const a=app()
 const editor=new CustomEditor(a.ui,getEditorTheme(),{},{paddingX:2,embedWorkingStatus:true})
 editor.hxState=()=>a.session.state
 editor.focused=true
 const panel=editor.render(120).map(strip)
 assert.match(panel[0],/^ {22}┃/)
 assert.match(panel[2],/Агент.*test-model · xhigh/)
 editor.hxApp={...a,renderer:{mode:'fullscreen'}}
 const home=editor.render(120).map(strip)
 assert.match(home.join('\n'),/█.*┃.*команды/s)
 assert.ok(home.indexOf(panel[0])>0)
 const start=home.indexOf(panel[0])
 const plain=home[start+1].replace(/\x1b_pi:[^\x07]*\x07/g,'')
 assert.equal(plain.indexOf('С чего'),home[start+3].indexOf('Агент'),JSON.stringify(plain))
 assert.equal(home[start+2],panel[0])
 assert.equal(home[start+4],panel[0])
 assert.equal(home[start+6].trimEnd().length,98)
 assert.ok(home.slice(-6).every(x=>x===''))
 assert.ok(home.length<30)
 editor.setText('длинный текст ⚡ '.repeat(14))
 for(let w=15;w<=165;w++){
  const rows=editor.render(w)
  fits(rows,w)
  assert.equal(rows.join('').split(CURSOR_MARKER).length,2)
 }
 a.session.state={...state,messages:[{}]}
 assert.ok(strip(editor.render(120)[0]).startsWith('┃'))
})
test('dashboard keeps context, extension statuses and current model, respects unknown usage', () => {
  const args = { state, pwd: 'C:/проект (main)', statsParts: ['↑20k', '↓2k'], capacity: '200k', auto: true }
  for (const percent of [null, 0, 81, 105]) {
    for (let width = 1; width <= 150; width++) fits(dashboard({ ...args, width, percent }), width)
  }
  const footer = new FooterComponent({
    state, modelRuntime: { isUsingSubscription: () => false },
    sessionManager: {
      getEntryCount: () => 0, getSessionId: () => '1', getLeafId: () => null, getEntries: () => [],
      getCwd: () => process.cwd(), getSessionName: () => 'test',
    },
    getContextUsage: () => ({ percent: null, contextWindow: 200000 }),
  }, { getGitBranch: () => 'main', getExtensionStatuses: () => new Map([['pilot', 'Автопилот']]) })
  const text = strip(footer.render(112).join('\n'))
  assert.match(text, /Контекст.*\? \/ 200k/)
  assert.match(text, /Автопилот/)
  assert.doesNotMatch(text, /команды/)
  const active=strip(dashboard({...args,state:{...state,messages:[{}]},width:112}).join(''))
  assert.doesNotMatch(active,/test-model|xhigh/)
  assert.match(active,/проект.*↑20k.*Контекст/)
  assert.match(text, /main/)
  for (let w = 1; w <= 112; w++) fits(footer.render(w), w)
  assert.equal(strip(notice('error', 'Ошибка: Сбой')), '│ Ошибка  ·  Сбой')
})

test('motion opt-out freezes animation and custom indicators still work', t => {
  const old = process.env.HYXEM_REDUCED_MOTION
  t.after(() => {
    if (old === undefined) delete process.env.HYXEM_REDUCED_MOTION
    else process.env.HYXEM_REDUCED_MOTION = old
  })
  process.env.HYXEM_REDUCED_MOTION = '1'
  const a = app()
  const loader = new WorkingStatusIndicator(a.ui, 'Жду')
  t.after(() => loader.dispose())
  assert.equal(loader.intervalId, null)
  assert.equal(strip(loader.renderInBorder(80)), '◆   Жду')
  loader.setIndicator({ frames: ['A', 'B'] })
  assert.equal(loader.intervalId, null)
  assert.equal(strip(loader.renderInBorder(80)), 'A   Жду')
})
