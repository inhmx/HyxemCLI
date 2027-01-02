import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Patch the staged copy only. Fail loudly on a changed upstream API.
export function applyVisual(dest) {
  const root = join(dest, 'dist/modes/interactive')
  const edit = (name, imports, replacements) => {
    const file = join(root, name + '.js')
    let text = readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
    for (const [pattern, value] of replacements) {
      const changed = text.replace(pattern, () => value)
      if (text === changed) throw new Error('Hyxem TUI · не найден фрагмент ' + name + ' · ' + pattern)
      text = changed
    }
    const source = name.startsWith('components/') ? './hyxem-visual.js' : './components/hyxem-visual.js'
    writeFileSync(file, 'import { ' + imports + ' } from "' + source + '";\n' + text)
  }
  copyFileSync(new URL('../src/visual/hyxem-visual.js', import.meta.url), join(root, 'components/hyxem-visual.js'))
  copyFileSync(new URL('../src/visual/panels.js', import.meta.url), join(root,'components/panels.js'))
  const bindings=join(dest,'dist/core/keybindings.js')
  for(const name of ['core/slash-commands.js','cli/args.js']){
    const file=join(dest,'dist',name)
    writeFileSync(file,readFileSync(file,'utf8').replaceAll('для Ctrl+P','для Alt+M'))
  }
  writeFileSync(bindings,readFileSync(bindings,'utf8').replace('defaultKeys: "ctrl+p"','defaultKeys: "alt+m"'))
  edit('tui-renderer','smooth',[
    ['return new TuiAltScreen(', 'return smooth(new TuiAltScreen('],
    ['\n        });','\n        }));'],
  ])
  edit('components/settings-selector','settingGroups',[
    ['new SettingsList(items, 10,','new SettingsList(settingGroups(items), 10,'],
    [/this\.addChild\(this\.settingsList\);/g,'const original=this.settingsList.render.bind(this.settingsList); this.settingsList.render=w=>original(w).map(line=>line.replace("Type to search","Поиск").replace(" to change"," изменить").replace(" to cancel"," назад")); this.addChild(this.settingsList);'],
  ])
  edit('components/tool-execution','compactTool',[
    ['    handleMouse(event) {','    handleMouse(event) {\n        if(this.hxCompact){if(event.type==="click" && event.button==="left" && event.y===1){ this.setExpanded(true); this.ui?.requestRender(); return {handled:true,render:true}; } return; }'],
    ['    render(width) {','    render(width) { return compactTool(this,width,()=>this.hxRender(width)); }\n    hxRender(width) {'],
  ])
  edit('interactive-mode', 'HyxemHeader, notice, trackSpeed, layout, menuOverlay', [
    ['this.isInitialized = true;', 'this.isInitialized = true;\n        globalThis.hxRelay?.ready(this.editor);'],
    ...['showExtensionSelector(title, options, opts)', 'showExtensionInput(title, placeholder, opts)'].map(signature=>[
      signature+' {',signature+' {\n        if(globalThis.hxRelay) opts={...opts,signal:AbortSignal.any([globalThis.hxRelay.signal,opts?.signal].filter(Boolean))};'
    ]),
    ['case "turn_start":','case "turn_start":\n                trackSpeed(this.footer,event);'],
    ['case "agent_start":','case "agent_start":\n                trackSpeed(this.footer,event);'],
    ['case "message_update":','case "message_update":\n                trackSpeed(this.footer,event);'],
    ['case "agent_settled":','case "agent_settled":\n                trackSpeed(this.footer,event);'],
    ['this.editorContainer.addChild(created.component);\n        this.ui.setFocus(created.focus);',
     'const overlay = this.ui.showOverlay(menuOverlay(this.ui,created.component,created.focus),{anchor:"center",width:88});\n        dispose = () => { overlay.hide(); created.dispose?.(); };\n        this.activeSelectorDispose = dispose;'],
    ['case "auto_retry_start": {','case "hyxem_retry_limit": this.showWarning("Повтор пропущен. Сервер просит ждать дольше установленного предела."); break;\n            case "auto_retry_start": {'],
    [/if \(!event.success\) \{\s*this.showError\(`Неудачи в повторении[^\n]+\n\s*\}/,
     'if(event.cancelled) this.showStatus("Повтор отменён"); else if(!event.success) { const reason=event.finalError || "Неизвестная ошибка"; this.showError((/\\b503\\b/.test(reason)?"Провайдер временно недоступен. ":"")+"Повторы завершены ("+event.attempt+"). "+reason); }'],
    [/\x60аборт после [^\n]+/g,'`Остановлено после повторов · ${retryAttempt}`'],
    ['this.fullscreenLayoutRoot = viewport.root;','this.fullscreenLayoutRoot = layout(this,viewport.root);'],
    ['this.chatContainer.addChild(this.streamingComponent);','this.streamingComponent.hxUi=this.ui; this.chatContainer.addChild(this.streamingComponent);'],
    ['return new CombinedAutocompleteProvider([...slashCommands, ...templateCommands, ...extensionCommands, ...skillCommandList],','this.hxCommands=[...slashCommands, ...templateCommands, ...extensionCommands, ...skillCommandList]; return new CombinedAutocompleteProvider(this.hxCommands,'],
    [/\$\{APP_TITLE\} - /g,'HyxemAi [${process.pid}] - '],
    ['case "message_start":','case "message_start":\n                trackSpeed(this.footer,event);'],
    ['case "message_end":','case "message_end":\n                trackSpeed(this.footer,event);'],
    ['this.headerContainer.addChild(new Spacer(1));\n            this.headerContainer.addChild(this.builtInHeader);\n            this.headerContainer.addChild(new Spacer(1));','this.headerContainer.addChild(this.builtInHeader);'],
    ['this.chatContainer.addChild(new ThemedText(() => theme.fg("accent", "Начался новый сеанс"), 1, 1));','this.ui.requestRender();'],
    ['this.editor = this.defaultEditor;', 'this.defaultEditor.hxState = () => this.session.state;\n        this.defaultEditor.hxApp = this;\n        this.editor = this.defaultEditor;'],
    ['["Yes", "No"], {','opts?.defaultDeny ? ["Нет", "Да"] : ["Да", "Нет"], {'],
    ['return result === "Yes";','return result === "Да";'],
    [/const showDetails = this\.shouldShowStartupDetails\(\);[\s\S]*?this\.builtInHeader = header;/,
      'this.builtInHeader = new HyxemHeader(this);'],
    ['const showListing = options?.force || this.shouldShowStartupDetails();',
      'const showListing = options?.force || this.options.verbose;'],
    ['theme.fg("error", `Ошибка: ${errorMessage}`)', 'notice("error", errorMessage)'],
    ['theme.fg("warning", `Предупреждение: ${warningMessage}`)', 'notice("warning", warningMessage)'],
    ['`${this.defaultWorkingMessage} (${keyText("app.interrupt")} Чтобы прервать`',
      '`${this.defaultWorkingMessage} · ${keyText("app.interrupt")} прервать`'],
    ['`Вывод инструмента: ${expanded ? "expanded" : "collapsed"}`',
      'expanded ? "Подробный вывод включён" : "Подробный вывод свёрнут"'],
  ])
  edit('components/user-message','surface',[
    ['bgColor: (content) => theme.bg("userMessageBg", content),','bgColor: (content) => surface(content),'],
    ['const lines = super.render(width);','const lines = super.render(width >= 12 ? width - 1 : width);'],
    ['const zoned = [...lines];','const zoned = width >= 12 ? lines.map(line => surface(theme.fg("accent","┃")) + line) : [...lines];'],
  ])
  edit('components/assistant-message', 'notice, revealAnswer', [
    ['const zoned = [...lines];','const zoned = revealAnswer(this,lines);'],
    ['theme.fg("error", `Ошибка: ${errorMsg}`)', 'notice("error", errorMsg)'],
    ['theme.fg("error", abortMessage)', 'notice("stop", abortMessage === "Операция прервана" ? "" : abortMessage)'],
  ])
  edit('components/diff','changeRows',[
    ['return result.join("\\n");','return changeRows(lines,result);']
  ])
  edit('components/custom-editor', 'HyxemEditor, paletteKey', [
    ['    handleInput(data) {','    handleInput(data) {\n        if(paletteKey(this,data))return;'],
    ['extends Editor', 'extends HyxemEditor'],
    ['renderTopBorder(width, hiddenLineCount) {', 'renderTopLine(width, hiddenLineCount) {'],
    [/super\.renderTopBorder\(/g, 'this.renderPlainTopBorder('],
    ['${hiddenLineCount} more ', '${hiddenLineCount} ещё '],
  ])
  edit('components/status-indicator', 'MotionLoader', [
    ['extends Loader', 'extends MotionLoader'],
    [/    renderInBorder\(width\) \{[\s\S]*?\n    \}\n/, ''],
    ['`Retrying (${attempt}/${maxAttempts}) in ${seconds}s... (${keyText("app.interrupt")} Отменить`',
      '`Повтор ${attempt}/${maxAttempts} через ${seconds} с · ${keyText("app.interrupt")} отменить`'],
    ['`(${keyText("app.interrupt")} Отменить`', '`· ${keyText("app.interrupt")} отменить`'],
    ['Компактный контекст... ', 'Сжимаю контекст '],
    ['${reason === "overflow" ? "обнаружена переливка контекста, " : ""}Auto-compacting... ',
      '${reason === "overflow" ? "Контекст заполнен · " : ""}Автосжатие '],
    ['Резюмируя ветвь${keyText("app.interrupt")} Отменить', 'Готовлю сводку · ${keyText("app.interrupt")} отменить'],
  ])
  edit('components/model-selector','modelPanel',[
    ['    updateList() {','    render(width) { return modelPanel(width, w => super.render(w)); }\n    updateList() {'],
  ])
  edit('components/footer', 'dashboard, speedLabel', [
    ['let pwd = formatCwdForFooter(this.session.sessionManager.getCwd(), process.env.HOME || process.env.USERPROFILE);',
     String.raw`let pwd = formatCwdForFooter(this.session.sessionManager.getCwd(), process.env.HOME || process.env.USERPROFILE);
        if (pwd) pwd = pwd.replace(/^[A-Za-z]:[\\/]Users[\\/][^\\/]+/i, "~");`],
    ['.map(([, text]) => sanitizeStatusText(text));',
     '.filter(([key]) => key !== "tokenSpeed").map(([, text]) => sanitizeStatusText(text)).filter(Boolean);'],
    ['const statusLine = sortedStatuses.join(" ");','const statusLine = sortedStatuses.join(theme.fg("dim","   ·   ")); if (!statusLine) return lines;'],
    [/        const contextPercentValue =[\s\S]*?(?=        \/\/ Replace home directory)/, ''],
    [/        \/\/ Colorize context percentage[\s\S]*?(?=        \/\/ Add extension statuses)/,
      `        if(state.messages?.length) statsParts.unshift(speedLabel(this,state));
        const lines = dashboard({
            width, state, pwd, statsParts, routed: this.session.routedModel,
            percent: contextUsage?.percent, capacity: contextWindow && formatTokens(contextWindow),
            auto: this.autoCompactEnabled
        });
`],
    ['lines.push(truncateToWidth(statusLine, width, theme.fg("dim", "...")));',
      'lines.push(truncateToWidth("  " + statusLine, Math.max(0, width - 2), theme.fg("dim", "…")));'],
  ])
}
