'use strict'
const fs = require('node:fs')
const p = require('node:path')
const { randomUUID } = require('node:crypto')
const lock = require('proper-lockfile')

const agent = p.resolve(process.argv[2] || '.')
const mode = process.argv[4]
const bin = p.join(agent, 'bin')
const settings = p.join(agent, 'settings.json')
const pointer = p.join(agent, 'hyxem-release.json')
const releases = p.join(agent, 'install', 'hx')
const cli = 'node_modules/@earendil-works/hyxemcli-coding-agent/dist/cli.js'
const fail = message => { throw Error(message) }
const norm = file => p.normalize(file).toLowerCase()
const source = x => typeof x === 'string' ? x : x?.source

function rejectLink(file) {
  const stat = fs.lstatSync(file, { throwIfNoEntry: false })
  if (stat?.isSymbolicLink()) fail('Путь содержит символическую ссылку или соединение каталогов. ' + file)
  return stat
}
function checked(root, file) {
  const rel = p.relative(root, file)
  if (p.isAbsolute(rel) || rel.split(p.sep).includes('..')) fail('Выход за пределы каталога установки.')
  rejectLink(root)
  let current = root
  for (const piece of rel.split(p.sep)) {
    current = p.join(current, piece)
    rejectLink(current)
  }
  return file
}
function release(file) {
  if (typeof file !== 'string' || !p.isAbsolute(file) ||
      !/^[0-9a-f]{10}$/i.test(p.basename(file)) ||
      norm(p.dirname(file)) !== norm(releases) || file !== p.normalize(file)) {
    fail('Проверьте путь сборки в hyxem-release.json.')
  }
  return checked(agent, p.join(releases, p.basename(file)))
}
function bytes(file) {
  return rejectLink(file) ? fs.readFileSync(file) : null
}
function json(file, data = bytes(file)) {
  if (data === null) return {}
  let obj
  try { obj = JSON.parse(data.toString('utf8').replace(/^\uFEFF/, '')) } catch {
    fail('Не удалось прочитать JSON. Проверьте ' + file)
  }
  if (!obj || Array.isArray(obj) || typeof obj !== 'object') fail('Ожидался объект в ' + file)
  return obj
}
function validateRelease(dest) {
  for (const item of [cli, 'node.exe', 'setup.cjs', 'HyxemF11.exe', 'addons/package.json']) {
    const file = checked(dest, p.join(dest, item))
    if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) fail('Сборка неполная. Не найден ' + item)
  }
}

// Read metadata, never execute a module chosen by the saved release pointer.
function packages(dest) {
  const addons = p.join(dest, 'addons')
  const ids = Object.keys(json(p.join(addons, 'package.json')).dependencies || {})
  if (!ids.length) fail('В сборке отсутствует каталог модулей.')
  return ids.map(id => {
    if (!/^(?:@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/i.test(id)) fail('Некорректное имя модуля.')
    const file = checked(dest, p.join(addons, 'node_modules', id, 'package.json'))
    if (json(file).name !== id) fail('Не найден модуль ' + id)
    const source = p.dirname(file).replaceAll('\\', '/')
    if (id === '@dietrichgebert/ponytail') return { source, extensions: [] }
    if (id === 'pi-background-tasks') return { source, extensions: ['dist/extensions/background-tasks.js'] }
    return source
  })
}
function migrate(cfg, last, dest) {
  const list = packages(dest)
  if (cfg.packages !== undefined && !Array.isArray(cfg.packages)) fail('Поле packages в settings.json должно быть списком.')
  const current = cfg.packages || []
  const old = last.active ? p.join(last.active, 'addons') : p.join(agent, 'install', 'hyxem-addons-01')
  const names = list.map(x => source(x).split('/node_modules/').pop())
  const paths = new Map(names.map((name, i) => [norm(p.join(old, 'node_modules', name)), i]))
  let managed = !!last.active
  cfg.packages = current.map(x => {
    if (typeof source(x) !== 'string') fail('Проверьте список packages в settings.json.')
    const i = paths.get(norm(source(x)))
    if (i === undefined) return x
    managed = true
    return typeof x === 'string' ? source(list[i]) : { ...x, source: source(list[i]) }
  })
  // Preserve disabled packages, custom filters, pinned npm installs and unrelated paths.
  if (!managed) list.forEach((item, i) => {
    const id = names[i]
    if (!current.some(x => {
      const spec = source(x).replace(/^npm:/, '')
      return spec === id || spec.startsWith(id + '@') || norm(spec) === norm(source(item))
    })) cfg.packages.push(item)
  })
  cfg.defaultTools ??= ['+tool_search']
  if (mode === 'install' && !cfg.hyxemIdleTimeoutMigrated) {
    if (cfg.httpIdleTimeoutMs == null || Number(cfg.httpIdleTimeoutMs) === 60000) cfg.httpIdleTimeoutMs = 600000
    cfg.hyxemIdleTimeoutMigrated = true
  }
  if (!cfg.lastChangelogVersion || ['1.12.0', '1.13.0', '1.13.1','1.13.2','1.13.3'].includes(cfg.lastChangelogVersion)) cfg.lastChangelogVersion = '1.13.4'
}

const same = (left, right) => left === right || (Buffer.isBuffer(left) && Buffer.isBuffer(right) && left.equals(right))
function replace(file, data) {
  if (data === null) { fs.unlinkSync(file); return }
  fs.mkdirSync(p.dirname(file), { recursive: true })
  const tmp = file + '.' + randomUUID()
  try {
    fs.writeFileSync(tmp, data, { mode: 0o600, flag: 'wx', flush: true })
    fs.renameSync(tmp, file)
  } finally { fs.rmSync(tmp, { force: true }) }
}
function commit(changes) {
  const done = []
  try {
    for (const { file, before, after } of changes) {
      if (same(before, after)) continue
      if (!same(before, bytes(file))) fail('Файл изменился во время установки. ' + file)
      replace(file, after)
      done.push({ file, before, after })
    }
  } catch (error) {
    const failed = []
    for (const { file, before, after } of done.reverse()) {
      try {
        if (!same(after, bytes(file))) failed.push(file)
        else replace(file, before)
      } catch { failed.push(file) }
    }
    if (failed.length) fail(error.message + '\nПроверьте изменённые файлы\n' + failed.join('\n'))
    throw error
  }
}
function configure() {
  const before = bytes(pointer), last = json(pointer, before)
  if (last.active !== undefined) release(last.active)
  if (last.previous !== undefined) release(last.previous)
  if (last.addons !== undefined && (!last.active || typeof last.addons !== 'string' ||
      norm(last.addons) !== norm(p.join(last.active, 'addons')))) fail('Неверный каталог модулей в hyxem-release.json.')
  if (mode === 'rollback' && (!last.previous || !last.active || norm(last.active) === norm(last.previous))) {
    fail('Предыдущей версии пока нет. Откат доступен после обновления.')
  }
  const dest = release(mode === 'rollback' ? last.previous : __dirname)
  validateRelease(dest)
  const prior = bytes(settings), cfg = json(settings, prior)
  migrate(cfg, last, dest)
  if(mode==='install' && (cfg.theme==null || cfg.theme==='advisory-highlight') &&
     fs.existsSync(p.join(dest,'defaults','themes','hyxem-violet.json'))) {
    cfg.hyxemOriginalTheme=cfg.theme??null
    cfg.theme='hyxem-violet'
  }
  if(mode==='rollback' && cfg.theme==='hyxem-violet' && Object.hasOwn(cfg,'hyxemOriginalTheme')){
    if(cfg.hyxemOriginalTheme)cfg.theme=cfg.hyxemOriginalTheme
    else delete cfg.theme
    delete cfg.hyxemOriginalTheme
  }
  const changes = []
  function set(file, value, before = bytes(file)) {
    const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n'
    changes.push({ file, before, after: Buffer.from(text) })
  }
  for (const group of ['skills', 'prompts', 'agents', 'themes']) {
    const base = checked(dest, p.join(dest, 'defaults', group))
    if (!fs.existsSync(base)) continue
    for (const name of fs.readdirSync(base, { recursive: true })) {
      const from = checked(base, p.join(base, name))
      if (!fs.statSync(from).isFile()) continue
      const file = checked(agent, p.join(agent, group, name))
      const previous = last.active && checked(last.active, p.join(last.active, 'defaults', group, name))
      const packaged = previous && bytes(previous)
      const current = bytes(file)
      // Upgrade only unmodified defaults. Keep deliberate changes and deletions.
      if (packaged ? !same(packaged, current) : current !== null) continue
      changes.push({ file, before: current, after: fs.readFileSync(from) })
    }
  }
  const hot = p.join(bin, 'HyxemF11.exe')
  if (!rejectLink(hot)) changes.push({ file: hot, before: null, after: bytes(p.join(dest, 'HyxemF11.exe')) })
  const search = checked(p.dirname(agent), p.join(p.dirname(agent), 'session-search', 'config.json'))
  if (!fs.existsSync(search)) set(search, { primer: { enabled: false } }, null)
  const prefix = root => '@echo off\r\nsetlocal DisableDelayedExpansion\r\nset "HX=%~dp0' +
    p.relative(bin, root) + '"\r\nset "PATH=%HX%;%PATH%"\r\n'
  const finish = '\r\nexit /b %errorlevel%\r\n'
  const browser = p.join(bin, 'agent-browser.cmd')
  const previousBrowser = bytes(browser)
  const marker = 'rem HyxemCLI managed browser'
  const browserRoot = p.join(dest, 'node_modules')
  const executable = '@agent-browser\\cli-win32-x64-msvc\\bin\\agent-browser.exe'
  if ((!previousBrowser || previousBrowser.toString().includes(marker)) && fs.existsSync(p.join(browserRoot, executable))) {
    set(browser, prefix(dest) + marker + '\r\nset "AGENT_BROWSER_SKILLS_DIR=%HX%\\node_modules\\agent-browser\\skill-data"\r\n"%HX%\\node_modules\\' + executable + '" %*' + finish, previousBrowser)
  }
  const launcher = p.join(bin, 'hyxemcli.cmd')
  const oldLauncher = bytes(launcher)
  if (oldLauncher && mode === 'install') {
    const backup = p.join(dest, 'previous-launcher.cmd')
    if (!rejectLink(backup)) changes.push({ file: backup, before: null, after: oldLauncher })
  }
  const previous = last.active === dest ? last.previous : last.active
  set(settings, cfg, prior)
  set(pointer, { ...last, active: dest, previous, addons: p.join(dest, 'addons') }, before)
  // Keep the newest validated rollback code even when switching to an older release.
  set(p.join(bin, 'hyxem-rollback.cmd'), prefix(__dirname) + '"%HX%\\node.exe" "%HX%\\setup.cjs" "%~dp0.." - rollback' + finish)
  set(launcher, prefix(dest) + '"%HX%\\node.exe" "%HX%\\' + cli.replaceAll('/', '\\') + '" %*' + finish, oldLauncher)
  commit(changes)
}
try {
  if (!['install', 'rollback'].includes(mode)) fail('Выберите режим установки или отката.')
  release(__dirname)
  checked(agent, bin)
  const unlock = lock.lockSync(settings, { realpath: false, stale: 60000 })
  try { configure() } finally { unlock() }
  console.log('HyxemCLI готов. Команда /hyxem открывает меню.')
} catch (error) {
  console.error(error.code === 'ELOCKED' ? 'Профиль занят. Закройте HyxemCLI и повторите установку.' : error.message)
  process.exitCode = 1
}
