'use strict'
// Russian display strings for the four versions shipped with HyxemCLI.
// Run on a staged node_modules tree. Command names, persisted settings,
// shortcut IDs and model-facing tool descriptions remain unchanged.
const fs = require('node:fs')
const path = require('node:path')
const root = process.env.ADDONS
if (!root) throw Error('Укажите ADDONS — каталог сборки с node_modules')
const changes = new Map()
const versions = {'pi-context-view':'0.11.1','pi-subagents':'0.91.0','pi-btw':'0.11.1','@earendil-works/pi-voice':'0.2.0'}
let count = 0
function prepare(name, folder) {
  const dir = path.join(root,'node_modules',name)
  const pkg = JSON.parse(fs.readFileSync(path.join(dir,'package.json'),'utf8'))
  if (pkg.name !== name || pkg.version !== versions[name]) throw Error('Проверьте переводы для '+pkg.name+' '+pkg.version)
  return function translate(file, strings, fragments = {}) {
    const target = path.join(dir,folder,file)
    const before = fs.readFileSync(target,'utf8')
    let text = before
    const quoted = Object.entries(strings).map(pair=>pair.map(value=>JSON.stringify(value)))
    for (const [en,ru] of [...quoted,...Object.entries(fragments)]) {
      if (!text.includes(en)) {
        if (!text.includes(ru)) throw Error('Строка не найдена в '+file+' — '+en)
        continue
      }
      text = text.replaceAll(en,()=>ru)
      count++
    }
    if (text !== before) changes.set(target,text)
  }
}
const context = prepare('pi-context-view','src')
context('model.ts',{'System Prompt':'Системный промпт','Instruction Files':'Файлы инструкций','Skills':'Навыки','Built-in Tools':'Встроенные инструменты'})
context('usage.ts',{
  'Custom Tools':'Доп. инструменты','MCP Tools':'Инструменты MCP','Tool Output':'Вывод инструментов',
  'Bash Executions':'Команды Bash','User Messages':'Сообщения пользователя','Assistant Messages':'Ответы ассистента',
  'Assistant Thinking':'Рассуждения','Tool Calls':'Вызовы инструментов','Extensions':'Расширения','Compacted Data':'Сжатые данные'
})
context('ui/usage-view.ts',{
  'Context Usage':'Расход контекста','Single category block':'Блок одной категории','Shared block, largest category shown':'Общий блок, цвет главной категории',
  'Block Size':'Размер блока','Free Space':'Свободно','Overflow':'Переполнение','Window':'Окно','Content':'Текст','Preview':'Просмотр',
  'Icons':'Значки','Zoom':'Масштаб','Back':'Назад','Encoded':'Скрыто','Reasoning':'Рассуждения'
})
context('ui/injections-view.ts',{
  'Context Injections':'Источники контекста','Name':'Имя','Content':'Текст','Mode':'Режим','Preview':'Просмотр','Filter':'Фильтр','Clear':'Сброс'
})
context('ui/search.ts',{'No matches':'Не найдено','Search':'Поиск','Next/Prev':'Далее/назад','Back':'Назад','Clear':'Сброс'})
context('ui/copy.ts',{'Copy':'Копия','Nothing to copy':'Нечего копировать'})
context('ui/status-bar.ts',{'Already counted in System Prompt':'Уже учтено в системном промпте','Change':'Изменение','Changed By':'Автор правки','Unknown':'Неизвестно'})
context('ui/notes.ts',{
  'Estimated context for the next model request. ':'Оценка контекста следующего запроса. ',
  "Token counts are approximate and may differ from the provider's estimate.":'Число токенов приблизительное и может отличаться от расчёта провайдера.',
  'No request':'Нет запросов',' is observed yet. Request-only injections are not visible before the first prompt.':'. Часть данных появится после первого запроса.',
  'Request probing':'Пробный запрос',' is disabled. Request-only injections may be missing before the first prompt.':' отключён. Часть данных появится после первого запроса.',
  'Payload changes are not checked yet: the comparison is pending.':'Сравнение данных запроса ещё не завершено.',
  'Payload changes appear only in the provider payload. Their sources are unknown.':'Изменения видны только в отправленных провайдеру данных. Их источник неизвестен.'
})

const btw = prepare('pi-btw','extensions')
btw('btw-shortcuts.ts',{'↑↓ scroll':'↑↓ листать'},{'label: "focus"':'label: "фокус"','label: "width"':'label: "ширина"','label: "height"':'label: "высота"'})
btw('btw.ts',{
  'No BTW thread yet. Ask a side question to start one.':'Задайте вопрос, чтобы начать отдельный диалог.',
  'Ready. Enter submits; Escape dismisses without clearing.':'Enter отправляет вопрос, Esc закрывает окно с сохранением диалога.',
  'BTW tangent':'BTW · отдельная тема','BTW ask · read-only':'BTW · только чтение',
  ' · streaming':' · идёт ответ',' · idle':' · ожидание',
  'Started a fresh BTW thread.':'Начат отдельный диалог.','Cleared BTW thread.':'Диалог очищен.',
  'No BTW thread to copy.':'Нет диалога для копирования.','No BTW answer to copy yet.':'Пока нет ответа для копирования.',
  'No BTW thread to compact.':'Нет диалога для сжатия.','A compaction is already running.':'Сжатие уже выполняется.',
  'No BTW thread to inject.':'Нет диалога для переноса.','No BTW thread to summarize.':'Пока нечего обобщать.',
  'Saved BTW note to the session.':'Заметка сохранена в сеансе.','BTW note queued to save after the current turn finishes.':'Заметка сохранится после текущего ответа.',
  '⏹ Aborting. Press Esc again to dismiss the BTW overlay.':'⏹ Останавливаю. Повторный Esc закроет окно.',
  '⏹ Aborted. Press Esc again to dismiss the BTW overlay.':'⏹ Остановлено. Повторный Esc закроет окно.',
  'Enter a BTW prompt before submitting.':'Введите вопрос.'
},{
  ' · hidden thread preserved':' · история сохранена',
  'buildTranscriptBadge(theme, "Thinking"':'buildTranscriptBadge(theme, "Рассуждения"',
  'buildTranscriptBadge(theme, "Assistant"':'buildTranscriptBadge(theme, "Ассистент"',
  'buildTranscriptBadge(theme, "Tool"':'buildTranscriptBadge(theme, "Инструмент"',
  '${exchanges} exchange${exchanges === 1 ? "" : "s"}${active}':'Пар реплик · ${exchanges}${active}',
  'BTW extension error: ${message}':'Ошибка BTW · ${message}'
})

const voice = prepare('@earendil-works/pi-voice','src')
voice('settings-menu.ts',{
  'Pi Voice settings':'Настройки голоса','Preferred languages':'Языки речи','Model':'Модель','Transcription language':'Язык записи',
  'Chinese output':'Китайский текст','Microphone':'Микрофон','Shortcut':'Клавиши','Preferred languages saved':'Языки сохранены',
  'Languages you speak, used to rank and recommend transcription models':'По этим языкам подбираются модели распознавания речи',
  'Switch between downloaded models, or download a new one':'Выберите установленную модель или загрузите новую',
  'Language expected in recordings, or automatic detection when supported':'Укажите язык речи или выберите автоопределение, если оно доступно',
  'Character style used for Chinese transcripts':'Начертание иероглифов в расшифровке',
  'Grant microphone access to the terminal application running Pi':'Разрешите терминалу доступ к микрофону',
  'Input device used for dictation':'Устройство голосового ввода',
  'Terminal shortcut that starts and stops microphone dictation':'Сочетание клавиш для начала и остановки записи',
  'Downloading language detector…':'Загрузка определителя языка…','Language detector downloaded. Auto detect is ready.':'Автоопределение языка готово к работе.',
  'Choose Auto detect again to retry the download.':'Чтобы повторить загрузку, снова выберите автоопределение.',
  'Simplified':'Упрощённое','Traditional (Taiwan)':'Традиционное (Тайвань)','Traditional (Hong Kong)':'Традиционное (Гонконг)',
  'Choose Chinese output':'Выберите начертание','Microphone access':'Доступ к микрофону',
  'Pi Voice settings require the interactive TUI':'Настройки голоса доступны только в интерактивном режиме'
})
voice('microphone-picker.ts',{
  'System default':'Как в системе','Follow the input device selected by the operating system':'Использовать устройство ввода, выбранное в системе',
  'Microphone: ✓ Access granted':'Микрофон · ✓ доступ разрешён','Microphone: ✗ Access denied':'Микрофон · ✗ доступ запрещён',
  'Microphone: ⚠ Not yet requested — first recording will prompt for access':'Микрофон · ⚠ доступ будет запрошен при первой записи',
  'Choose microphone input':'Выберите микрофон'
})
voice('ui-components.ts',{
  'Preparing download…':'Подготовка загрузки…','Models run locally — audio never leaves this machine.':'Модели обрабатывают звук на этом устройстве.',
  'stop (keeps progress)':'пауза с сохранением','clear search':'сбросить поиск'
},{
  '.navHint("navigate")':'.navHint("выбор")','"tui.select.confirm", "select"':'"tui.select.confirm", "выбрать"',
  '"tui.select.cancel", "stop"':'"tui.select.cancel", "стоп"','fg("dim", "current")':'fg("dim", "выбрано")',
  'cancelLabel ?? "back"':'cancelLabel ?? "назад"','} matching choices':'} совпадений','} choices':'} вариантов'
})
voice('model-picker.ts',{
  'Choose your languages':'Выберите языки','Select the languages you speak':'Укажите языки речи','Which languages will you speak to Pi in?':'На каких языках будете диктовать?',
  'Used to recommend models':'Для подбора моделей распознавания','  No matching languages':'  Языки не найдены',
  'Select at least one language to continue':'Выберите хотя бы один язык','Browse all models':'Каталог моделей','Choose a model':'Выбор модели',
  'Downloaded':'Загруженные','All models':'Все модели','Recommended':'Рекомендованные','Other languages':'Другие языки',
  'Preparing download…':'Подготовка загрузки…','Auto detect':'Автоопределение','Choose transcription language':'Выберите язык записи',
  'Language expected in recordings, or automatic detection.':'Язык речи или автоопределение.','Language expected in recordings.':'Язык речи в записях.',
  'Models that lack one of your languages, or a benchmark for it.':'Нет поддержки или оценки хотя бы одного из ваших языков.',
  'Enter shows them':'Enter покажет модели','Enter hides them again':'Enter скроет модели','rating guide':'об оценках','clear search':'сбросить поиск'
},{
  '}  Continue ': '}  Далее ','.navHint("move")':'.navHint("выбор")','.navHint("navigate")':'.navHint("выбор")',
  '"tui.select.confirm"], "select"':'"tui.select.confirm"], "выбрать"',
  'cancelLabel ?? "close"':'cancelLabel ?? "закрыть"','"voice.languages.change", "change"':'"voice.languages.change", "изменить"',
  '${this.recommended.length ? "Other" : "All"} models':'${this.recommended.length ? "Другие" : "Все"} модели'
})
voice('onboarding.ts',{'Pi Voice configuration requires the interactive TUI':'Настройка голоса доступна только в интерактивном режиме','Change model':'Сменить модель','Browse all models':'Каталог моделей'})
voice('recommendation-picker.ts',{
  'Choose a model':'Выбор модели','For faster or more accurate transcriptions':'Для более быстрого или точного распознавания',
  'For faster transcriptions':'Для быстрого распознавания','For more accurate transcriptions':'Для точного распознавания',
  'Fast, accurate, and a good all-around choice.':'Быстрая и точная универсальная модель.',
  'The best balance of speed and accuracy available.':'Лучшее сочетание скорости и точности.',
  'A well-balanced model that also transcribes quickly.':'Универсальная модель с быстрым распознаванием.',
  'A well-balanced model with especially accurate transcriptions.':'Универсальная модель с высокой точностью.',
  'A good balance of speed and accuracy.':'Хорошее сочетание скорости и точности.',
  'Faster and more accurate.':'Быстрее и точнее.','Faster, but may make more mistakes.':'Быстрее, но возможны ошибки.',
  'More accurate, but may take longer.':'Точнее, но может работать дольше.','Other options':'Другие варианты',
  'Browse models anyway':'Всё равно открыть каталог','Available models are unlikely to produce a usable transcript':'Доступные модели могут плохо распознавать речь',
  'Inspect models whose language support has not been verified':'Посмотреть модели с непроверенной поддержкой языков',
  'Show all models':'Все модели','Search the whole catalog and pick a model yourself':'Выбрать модель самостоятельно из полного каталога',
  'Experimental option':'Экспериментальная модель','No supported model':'Подходящих моделей нет','No benchmark-backed recommendation':'Нет результатов тестирования',
  'Recommended':'Рекомендуем','Model cards claim support, but measured accuracy is unavailable.':'Поддержка заявлена в описании, но точность не измерена.'
},{
  '"voice.recommendations.browseAll", "all models"':'"voice.recommendations.browseAll", "все модели"',
  '"voice.languages.change", "languages"':'"voice.languages.change", "языки"','"tui.select.cancel", "back"':'"tui.select.cancel", "назад"'
})
voice('try-it.ts',{
  'Try it':'Проверка записи','Your transcript will appear here.':'Здесь появится распознанный текст.',
  'Transcribing…':'Распознавание…','Starting microphone…':'Включение микрофона…','Cancelling…':'Отмена…',
  'No speech detected':'Речь не обнаружена','Could not load the model':'Не удалось загрузить модель','Microphone capture failed':'Ошибка записи с микрофона',
  'Transcription failed':'Не удалось распознать речь','to transcribe':'распознать','to discard':'сбросить','looks good':'принять','try again':'повторить'
},{
  'setting("Shortcut",':'setting("Клавиши",','setting("Microphone",':'setting("Микрофон",','setting("Model",':'setting("Модель",',
  '"tui.select.cancel", "cancel"':'"tui.select.cancel", "отмена"','"tui.select.cancel", "done"':'"tui.select.cancel", "готово"',
  '"tui.select.cancel", "skip"':'"tui.select.cancel", "пропустить"',' : "record")':' : "запись")'
})
voice('runtime.ts',{
  'Transcription cancelled':'Распознавание отменено','Recording discarded':'Запись сброшена',
  'A Pi Voice operation is already in progress':'Голосовой ввод уже занят'
},{'✓ Pi Voice ready ·':'✓ Голосовой ввод готов ·','Recording failed to start: ':'Не удалось начать запись · '})

// Keep action keys in English. Map the display label back to its original
// key before existing comparisons, including cancellation and direct commands.
const agents = prepare('pi-subagents','bundle')
agents('chunk-6VNQK7ML.js',{
  'Select subagent':'Выберите субагента','  No matching entries':'  Ничего не найдено',
  'Default / inherit session model':'Как в основном сеансе','Default / inherit session thinking':'Как в основном сеансе',
  'Model: default / inherit':'Модель как в сеансе','Subagent cost':'Расходы на субагентов',
  'No subagent child usage found in this session.':'В этом сеансе нет данных о расходах субагентов.',
  'Subagent failed':'Субагент завершился с ошибкой','Subagent fleet inspector is already open.':'Окно контроля субагентов уже открыто.',
  'Usage: /run <agent> [task] [--bg] [--fork]':'Формат · /run <агент> [задача] [--bg] [--fork]',
  'Usage: /subagents-guide [topic]':'Формат · /subagents-guide [тема]','Usage: /subagents-refine <agent>':'Формат · /subagents-refine <агент>',
  'Usage: /subagents-models [agent-name]':'Формат · /subagents-models [агент]',
  'Subagent session cwd is not initialized yet':'Рабочий каталог субагента ещё не задан',
  'No active foreground single-subagent run to detach.':'Нет активного субагента для перевода в фон.',
  'No active current-session async runs or scheduled subagent runs to stop.':'В этом сеансе нет активных фоновых или запланированных запусков.',
  'Model registry refresh timed out; using the currently loaded choices.':'Время обновления истекло. Показаны ранее загруженные модели.'
},{
  'formatCostUsage("Parent",':'formatCostUsage("Основной сеанс",','formatCostUsage("Children",':'formatCostUsage("Субагенты",',
  'formatCostUsage("Total",':'formatCostUsage("Всего",',
  'keyHint("tui.select.confirm", "select")':'keyHint("tui.select.confirm", "выбор")',
  'keyHint("tui.select.cancel", "cancel")':'keyHint("tui.select.cancel", "отмена")',
  'rawKeyHint("\\u2191\\u2193", "navigate")':'rawKeyHint("\\u2191\\u2193", "вверх/вниз")',
  'Select model for ${agent.name}':'Модель · ${agent.name}','Select thinking level for ${agent.name}':'Глубина рассуждений · ${agent.name}',
  'Save subagent override for ${agent.name}':'Параметры ${agent.name} · user для всех проектов, project для текущего',
  "Edit '${agent.name}' system prompt":'Системные инструкции · ${agent.name}',
  'Agent: ${agent.name} (${agent.source})':'Агент · ${agent.name} (${agent.source})','Path: ${agent.filePath}':'Путь · ${agent.filePath}',
  'Description: ${agent.description}':'Описание · ${agent.description}','Package: ${agent.packageName}':'Пакет · ${agent.packageName}',
  'Model: ${agent.model ?? "default / inherit"}':'Модель · ${agent.model ?? "как в сеансе"}',
  'Thinking: ${agent.thinking === false ? "off" : agent.thinking ?? "default / inherit"}':'Рассуждения · ${agent.thinking === false ? "выкл" : agent.thinking ?? "как в сеансе"}',
  'Thinking: ${agent.thinking === false ? "off" : agent.thinking}':'Рассуждения · ${agent.thinking === false ? "выкл" : agent.thinking}',
  'Source: ${agent.source}':'Источник · ${agent.source}','Administer ${agent.name}':'Настройки · ${agent.name}',
  'Tools: ${tools.join(", ")}':'Инструменты · ${tools.join(", ")}','Skills: ${agent.skills.join(", ")}':'Навыки · ${agent.skills.join(", ")}',
  'System prompt mode: ${agent.systemPromptMode}':'Режим инструкций · ${agent.systemPromptMode}',
  'Inherit project context: ${agent.inheritProjectContext':'Контекст проекта · ${agent.inheritProjectContext',
  'Inherit global context: ${agent.inheritGlobalContext':'Общий контекст · ${agent.inheritGlobalContext',
  'Inherit skills: ${agent.inheritSkills':'Наследование навыков · ${agent.inheritSkills',
  'Max subagent depth: ${agent.maxSubagentDepth}':'Глубина вложенности · ${agent.maxSubagentDepth}',
  'lines.push("", "System Prompt:", agent.systemPrompt)':'lines.push("", "Системные инструкции", agent.systemPrompt)',
  'ctx.ui.setStatus("subagent-slash", "running...")':'ctx.ui.setStatus("subagent-slash", "выполняется…")',
  'ctx.ui.notify("Cancelled", "warning")':'ctx.ui.notify("Отменено", "warning")',
  'action = await ctx.ui.select(':'const hxActions = new Map([["Сменить модель","Change model"],["Глубина рассуждений","Change thinking level"],["Изменить инструкции","Edit system prompt"],["Подробнее","Show details"],["Готово","Done"]]);\n    const hxChoice = await ctx.ui.select(',
  '["Change model", "Change thinking level", "Edit system prompt", "Show details", "Done"]\n    );':'[...hxActions.keys()]\n    );\n    action = hxActions.get(hxChoice);'
})
for(const [file,text] of changes)fs.writeFileSync(file,text)
console.log('Локализация · '+count+' замен, файлов обновлено '+changes.size)
