import { stripVTControlCharacters } from "node:util";
import { Editor, Loader, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import { theme } from "../theme/theme.js";
import { keyDisplayText } from "./keybinding-hints.js";
import { palette, gutter } from "./panels.js";
export { layout, smooth, compactTool, paletteKey, settingGroups, menuOverlay } from "./panels.js";

const ink = text => theme.fg("text", text);
const accent = text => theme.fg("accent", text);
const muted = text => theme.fg("muted", text);
const dim = text => theme.fg("dim", text);
const clean = value => stripVTControlCharacters(String(value)).replace(/[\x00-\x1f\x7f-\x9f]/gu, " ");
const clip = (value, width) => width < 1 ? "" : truncateToWidth(value, width, "…");
export const reduceMotion = () => process.env.HYXEM_REDUCED_MOTION === "1" || !!process.env.NO_COLOR;

const logo = [
    ["██▄▄▄▄", "▄▄  ▄▄", "▄▄  ▄▄", "▄▄▄▄▄▄", "▄▄▄▄▄▄▄▄"],
    ["██  ██", "██  ██", " ▀██▀ ", "██▄▄██", "██ ██ ██"],
    ["██  ██", "▀▀▀▀██", "██  ██", "██▄▄▄▄", "██ ██ ██"],
    ["      ", "▀▀▀▀▀▀", "      ", "      ", "        "],
];

export function surface(text) {
    if (process.env.NO_COLOR || theme.name?.includes("light")) return theme.bg("userMessageBg",text);
    const bg = theme.getFgAnsi("accent").includes("38;2;") ? "\x1b[48;2;32;32;32m" : "\x1b[48;5;234m";
    return bg + text.replace(/\x1b\[(?:0|49)?m/g, code => code + bg) + "\x1b[49m";
}

export function modelPanel(width, render) {
    if(width<48)return render(width);
    const size=Math.min(68,width-2);
    const margin=" ".repeat(Math.floor((width-size)/2));
    const lines=["",...render(size-6)];
    return lines.map((row,i)=>{
        const selected=stripVTControlCharacters(row).startsWith("→ ");
        const title=i===1;
        if(title)row=theme.bold(ink("Поиск модели"));
        if(i===lines.length-1)row="";
        if(selected)row=row.replace("→ ","  ");
        const line=(selected?accent("┃"):" ")+"  "+row+" ".repeat(Math.max(0,size-3-visibleWidth(row)));
        const fill=selected?"selectedBg":"customMessageBg";
        if(process.env.NO_COLOR || theme.name?.includes("light"))return margin+theme.bg(fill,line);
        const rgb=theme.getFgAnsi("accent").includes("38;2;");
        const bg=rgb?(selected?"\x1b[48;2;36;51;73m":"\x1b[48;2;22;22;23m"):(selected?"\x1b[48;5;24m":"\x1b[48;5;233m");
        return margin+bg+line.replace(/\x1b\[(?:0|49)?m/g,code=>code+bg)+"\x1b[49m";
    });
}

function greeting() {
    const h = new Date().getHours();
    const when = h < 5 ? "Доброй ночи" : h < 12 ? "Доброе утро" : h < 18 ? "Добрый день" : "Добрый вечер";
    const name = clean(process.env.HYXEM_NAME || "").trim();
    return when + (name && visibleWidth(name) <= 22 ? ", " + name : "");
}

// Interpolate the actual theme colours during the one-shot reveal. A plain 256-colour
// terminal keeps its native palette. The final glyphs are identical in both modes.
function reveal(frame) {
    const rgb = key => theme.getFgAnsi(key).match(/38;2;(\d+);(\d+);(\d+)m/)?.slice(1).map(Number);
    const from = rgb("text"), to = rgb("accent");
    const blend = t => from.map((x, i) => Math.round(x + (to[i] - x) * t)).join(";");
    return (s, i, row) => {
        const fixed = i < 2 ? muted(s) : ink(s);
        if (frame >= 16 || reduceMotion()) return fixed;
        const phase = frame - (2 * i + row * 0.6);
        if (phase < 0) return dim(s);
        if (phase > 5) return fixed;
        if (!from || !to) return accent(s);
        const t = Math.cos(phase / 5 * Math.PI / 2) ** 2;
        return "\x1b[38;2;" + blend(i === 2 ? 1 - t : t) + "m" + s + "\x1b[39m";
    };
}

function modelLabel(model, level) {
    return ink(clean(model?.id || "Выберите модель")) +
        (model?.reasoning ? dim(" · ") + accent(clean(level || "off")) : "");
}

function hints(items, width, record) {
    let text = "";
    for (const [command, label] of items) {
        if (!command) continue;
        const next = text + (text ? "   " : "") + accent(command) + muted(" " + label);
        if (visibleWidth(next) <= width) {
            record?.(command, visibleWidth(text) + (text ? 3 : 0), visibleWidth(next));
            text = next;
        }
    }
    return text;
}

export class HyxemHeader {
    actions = [];
    frame = 16;
    constructor(app) {
        this.app = app;
        this.expanded = app.getStartupExpansionState();
        this.refreshSession();
    }
    refreshSession() {
        const { app } = this;
        this.sessionId = app.sessionManager?.getSessionId();
        this.resumed = app.session.state.messages?.length > 0;
        clearInterval(this.timer);
        this.frame = 16;
        if (this.resumed || reduceMotion() || app.ui.terminal.rows < 17 || app.ui.terminal.columns < 64) return;
        this.frame = 0;
        // The reveal changes only colours. Never reflow text or push scrollback during startup.
        const timer = setInterval(() => {
            if (++this.frame >= 16 || !app.isInitialized || reduceMotion()) {
                clearInterval(timer);
                this.frame = 16;
            }
            if (app.isInitialized) app.ui.requestRender();
        }, 38);
        this.timer = timer.unref();
    }
    invalidate() {}
    isExpanded() { return this.expanded; }
    setExpanded(expanded) { this.expanded = expanded; }
    handleMouse({ type, button, x, y }) {
        if (type !== "click" || button !== "left") return;
        const hit = this.actions.find(a => y === a.y && x >= a.start && x < a.end);
        if (!hit) return;
        if (hit.command.startsWith("/")) {
            // A click can prepare a command. Only Enter may submit it, and never replace a draft.
            const { editor, defaultEditor } = this.app;
            if (!editor || editor !== defaultEditor || editor.getText()) return;
            editor.setText(hit.command);
            this.app.ui.setFocus(editor);
        } else {
            this.setExpanded(!this.expanded);
        }
        this.app.ui.requestRender();
        return { handled: true };
    }
    render(width) {
        const { session, ui } = this.app;
        if (this.sessionId !== this.app.sessionManager?.getSessionId()) this.refreshSession();
        if(this.app.defaultEditor?.hxApp && !this.expanded) {
            this.actions=[];
            const messages=session.state.messages;
            if(!messages?.length || width<24)return [];
            const first=messages.find(m=>m.role==="user")?.content;
            const prompt=Array.isArray(first)?first.find(p=>p.type==="text")?.text:first;
            const title=clean(String(this.app.sessionManager?.getSessionName?.() || prompt || "Диалог").slice(0,240)).trim();
            const left=theme.bold(ink(title));
            const count=messages.reduce((n,m)=>n+Number(m.role==="user"),0);
            const noun=count%100>=11 && count%100<=14?"запросов":count%10===1?"запрос":count%10>=2 && count%10<=4?"запроса":"запросов";
            const time=messages.find(m=>m.role==="user")?.timestamp;
            const stamp=width>=84 && Number.isFinite(time) && Number.isFinite(new Date(time).getTime())
                ? dim("   ·   "+new Date(time).toLocaleTimeString("ru-RU",{timeZone:"Europe/Moscow",hour:"2-digit",minute:"2-digit"})+" МСК"):"";
            const sample=this.app.footer?.hxFirst;
            const ttft=sample?.session===this.sessionId && sample?.model===session.state.model?.id ? sample?.text : undefined;
            const latency=width>=68 ? muted("TTFT ")+accent(ttft||"—")+dim("   ·   ") : "";
            const right=width>=48 ? latency+muted(count+" "+noun)+stamp : "";
            const pad=" ".repeat(gutter(width));
            const room=width-2*pad.length;
            const row=pad+ends(left,right,room),rule=pad+dim("─".repeat(room));
            return ui.terminal.rows>=18 && !process.env.HYXEM_COMPACT ? ["",row,"",rule] : [row,rule];
        }
        const rows = ui.terminal.rows;
        const w = Math.max(0, width - 4);
        this.actions = [];
        const record = (x, y) => (command, start, end) => {
            this.actions.push({ command, y, start: x + start, end: x + end });
        };
        const name = theme.bold(ink("HY") + accent("X") + ink("EM"));
        const model = modelLabel(session.state.model, session.state.thinkingLevel);
        const actions = [["/hyxem", "меню"], ["/pilot", "автопилот"], ["/resume", "сессии"]];
        const lines = [];
        if (this.resumed || rows < 12 || width < 27) {
            const title = name + dim("   /   ") + muted(this.resumed ? "Сессия восстановлена" : greeting());
            const left = visibleWidth(title) + 5;
            lines.push(title + (w > left + 14 ? "     " + hints(actions, w-left, record(left+2,0)) : ""));
        } else if (width < 64 || rows < 17) {
            lines.push(name + dim("   /   ") + ink(greeting() + "!"), hints(actions, w, record(2, 1)));
        } else {
            const offset = text => Math.max(0, Math.floor((w - visibleWidth(text)) / 2));
            const center = text => lines.push(" ".repeat(offset(text)) + text);
            const short = rows < 22 || this.expanded;
            const space = short ? 0 : Math.min(12, Math.floor((rows - 16) * 0.48));
            for(let i=0;i<space;i++)lines.push("");
            const paint = reveal(this.frame);
            logo.forEach((letters, row) => {
                const art = letters.map((s, i) => this.frame >= 16 && i < 2 ? muted(s) : paint(s, i, row)).join(" ");
                center(art);
            });
            if(!short)lines.push("");
            if(!this.app.defaultEditor?.hxState)center(model);
            const keys = [actions[0],actions[1],["/goal","цель"],actions[2]];
            const x = offset(hints(keys,w));
            center(hints(keys,w,record(x+2,lines.length)));
            if(!short)lines.push("");
        }
        if (this.expanded) {
            const group = pairs => pairs.map(([key, text]) => [key.startsWith("app.") ? keyDisplayText(key) : key, text]);
            lines.push("");
            for (const pairs of [
                [["app.interrupt", "прервать"], ["app.clear", "очистить"], ["app.exit", "выйти"]],
                [["app.model.select", "модель"], ["app.thinking.cycle", "глубина рассуждений"]],
                [["app.tools.expand", "подробности"], ["app.thinking.toggle", "ход рассуждений"]],
                [["app.message.followUp", "в очередь"], ["app.message.dequeue", "из очереди"]],
                [["/", "команды"], ["!", "терминал"], ["@", "добавить файл"]],
            ]) {
                const keys = group(pairs);
                const line = hints(keys, w);
                if (line && keys.every(([key]) => line.includes(key))) lines.push(line);
                else for (const [key, text] of keys) if (key) lines.push(accent(key) + muted(" " + text));
            }
        }
        return lines.map(line => line && clip("  " + line, width - 1));
    }
}

// Keep pi-tui in charge of wrapping, cursor/IME placement, mouse hit tests and autocomplete.
// Side rules occupy the outermost padding cells; reserve another for a cursor at EOL.
export class HyxemEditor extends Editor {
    constructor(ui, style, options = {}) {
        super(ui, style, { ...options, paddingX: Math.max(2, options.paddingX ?? 0) });
        this.preferredPadding=this.getPaddingX();
    }
    setPaddingX(padding) {
        this.preferredPadding=Math.max(2, padding ?? 0);
        super.setPaddingX(this.preferredPadding);
    }
    renderPlainTopBorder(width, hidden) {
        return super.renderTopBorder(width, hidden).replace(" more ", " ещё  ");
    }
    renderTopBorder(width, hidden) {
        if(this.panel){
            const extra=hidden?muted("↑ ещё "+hidden):"";
            const room=width-2*this.getPaddingX();
            const status=this.embedWorkingStatus && this.workingStatusIndicator
                ? this.workingStatusIndicator.renderInBorder(Math.max(1,room-visibleWidth(extra)-2)):"";
            return this.panelRow(width,extra?ends(status,extra,room):status);
        }
        if (width < 8) return super.renderTopBorder(width, hidden);
        return this.borderColor("╭") + this.renderTopLine(width - 2, hidden) + this.borderColor("╮");
    }
    renderBottomBorder(width, hidden) {
        if(this.panel && hidden)return this.panelRow(width,muted("↓ ещё "+hidden));
        if(this.panel && !hidden){
            const state = this.hxState();
            const label = this.getText().startsWith("!") ? "Терминал" : "Агент";
            const provider = state.model?.provider;
            const meta = accent(theme.bold(label)) + "   " + modelLabel(state.model,state.thinkingLevel) +
                (provider && width > 52 ? muted("  "+clean(provider)) : "");
            if(state.messages?.length && width>=92){
                const room=width-2*this.getPaddingX();
                const keys=hints([[keyDisplayText("app.model.select"),"модель"],[keyDisplayText("app.thinking.cycle"),"глубина"],["/","команды"]],room-visibleWidth(meta)-4);
                if(keys)return this.panelRow(width,ends(meta,keys,room));
            }
            return this.panelRow(width,meta);
        }
        if (width < 8) return super.renderBottomBorder(width, hidden);
        return this.borderColor("╰") + super.renderBottomBorder(width - 2, hidden).replace(" more ", " ещё  ") + this.borderColor("╯");
    }
    panelRow(width, text) {
        const x = Math.min(this.getPaddingX(),Math.floor(width/2));
        const inner = clip(text,width-x-1);
        return surface(accent("┃")+" ".repeat(x-1)+inner+" ".repeat(width-x-visibleWidth(inner)));
    }
    handleMouse(event) {
        const pad = this.inset || 0;
        if(this.homeRows && event.y < this.homeRows)return;
        if(pad && (event.x < pad || event.x >= event.width-pad))return;
        let y=event.y-(this.homeRows||0)-(this.statusGap||0)-(this.statusTop||0);
        if(this.extraRows && y>this.renderedVisibleLineCount){
            if(y<this.renderedVisibleLineCount+4)return;
            y-=2;
        }
        return super.handleMouse({...event,y,x:event.x-pad,width:event.width-2*pad});
    }
    render(width) {
        this.homeRows = 0;
        this.extraRows=false;
        if(this.picker && !this.picker.overlay)return palette(this,width);
        this.panel = !!this.hxState && width >= 38;
        const home = this.panel && !this.hxState().messages?.length && !this.workingStatusIndicator;
        const mode=home?"home":this.workingStatusIndicator?"busy":"chat";
        if(mode!==this.hxMode){
            const animate=this.hxMode && this.panel && !reduceMotion() && this.tui?.requestRender;
            this.hxMode=mode;
            clearInterval(this.fadeTimer);
            this.fadeLevel=animate?0:1;
            if(animate){
                const start=performance.now();
                this.fadeTimer=setInterval(()=>{
                    const t=Math.min(1,(performance.now()-start)/180);
                    this.fadeLevel=1-(1-t)**3;
                    if(t>=1)clearInterval(this.fadeTimer);
                    this.tui.requestRender();
                },24).unref();
            }
        }
        this.inset = home ? Math.max(0,Math.floor((width-76)/2)) : 0;
        width -= 2*this.inset;
        // Keep enough space for wide graphemes as the terminal shrinks.
        const desired=Math.max(this.panel?gutter(width)+1:2,this.preferredPadding);
        this.paddingX=Math.min(desired,Math.max(0,Math.floor((width-4)/2)));
        const app=this.hxApp, rows=app?.ui.terminal.rows || 0;
        const commands=this.panel && this.isShowingAutocomplete() && /^\/[^\s]*$/.test(this.getText()) && this.autocompleteList;
        if(this.autocompleteList)this.autocompleteList.maxVisible=commands && rows>=20
            ? Math.min(Math.max(8,this.autocompleteMaxVisible),rows-12):this.autocompleteMaxVisible;
        const lines = super.render(width);
        if (width < 8) return lines;
        const side = this.borderColor("│");
        for (let i = 1; i <= this.renderedVisibleLineCount; i++) {
            let line = lines[i];
            if (i === 1 && !this.getText() && !this.isShowingAutocomplete()) {
                const space = width - 2 * this.getPaddingX() - 1;
                const hint = this.workingStatusIndicator ? "Уточните задачу…" :
                    this.panel && !home ? "Продолжить разговор…" :
                    this.panel ? (space >= 50 ? "С чего начнём? Например, проверь этот проект" : "Что нужно сделать?") :
                    space >= 39 ? " Опишите задачу или нажмите / для команд" : " Опишите задачу…";
                const cursor = "\x1b_pi:fc\x07 \x1b_pi:/fc\x07";
                const over = this.panel && line.includes(cursor) && space >= visibleWidth(hint);
                if(over) line=line.replace(cursor,cursor.replace(" ",hint[0]));
                const rest = over ? hint.slice(1) : hint;
                const n = visibleWidth(rest);
                const tail = space + this.getPaddingX();
                if (space >= n) line = line.slice(0, -tail) + dim(rest) + " ".repeat(tail - n);
            }
            if (line.startsWith(" ") && line.endsWith(" ")) {
                const inside = line.slice(1, -1);
                lines[i] = this.panel ? surface(accent("┃")+inside+" ") : side + inside + side;
            }
        }
        const bar=this.renderedVisibleLineCount+1;
        if(commands && lines.length>bar+1 && commands.filteredItems.length){
            const {startIndex,endIndex}=commands.getVisibleRange();
            const items=commands.filteredItems.slice(startIndex,endIndex);
            const size=Math.min(Math.floor(width*0.42),Math.max(14,...items.map(item=>visibleWidth(item.label||item.value)+2)));
            for(let j=0;j<items.length;j++){
                const item=items[j],active=startIndex+j===commands.selectedIndex;
                const name="/"+clean(item.label||item.value).replace(/^\//,"");
                const description=clean(item.description||"").replace(/^<[^>]+>\s*[–—-]\s*/,"");
                const field=clip(name,size);
                const text=(active?accent(theme.bold(field)):ink(field))+" ".repeat(size-visibleWidth(field)+2)+muted(clip(description,width-size-7));
                const body=(active?accent("┃"):" ")+"  "+text;
                const row=body+" ".repeat(Math.max(0,width-visibleWidth(body)));
                lines[bar+1+j]=active?theme.bg("selectedBg",row):surface(row);
            }
            if(lines.length>bar+1+items.length){
                const count=dim((commands.selectedIndex+1)+" / "+commands.filteredItems.length);
                const help=hints([["↑↓","выбор"],["Tab","ввод"],["Esc","закрыть"]],width-8-visibleWidth(count));
                lines[bar+1+items.length]=this.panelRow(width,ends(help,count,width-6));
            }
        }
        const busy=this.panel && this.embedWorkingStatus && this.workingStatusIndicator;
        this.statusGap=Number(!!(busy && rows>=10 && lines.length<rows-3));
        this.statusTop=Number(!!(busy && rows>=20 && lines.length<rows-8));
        if(!process.env.HYXEM_COMPACT && this.panel && rows>=18 && lines.length<rows-7 &&
            stripVTControlCharacters(lines[bar]).startsWith("┃")){
            const blank=this.panelRow(width,"");
            lines.splice(bar,1,blank,lines[bar],blank);
            this.extraRows=true;
        }
        if(this.statusGap)lines.splice(1,0,this.panelRow(width,""));
        if(this.statusTop)lines.unshift(this.panelRow(width,""));
        if(this.panel && this.fadeLevel<1 && !reduceMotion()){
            const shade=Math.round(21+11*this.fadeLevel);
            for(let i=0;i<lines.length;i++)lines[i]=lines[i].replaceAll("\x1b[48;2;32;32;32m","\x1b[48;2;"+[shade,shade,shade].join(";")+"m");
        }
        const indent = " ".repeat(this.inset);
        const content = this.inset ? lines.map(line=>indent+line+indent) : lines;
        if(!home || !app || app.builtInHeader?.expanded || rows<12 || width<38)return content;
        // Keep the welcome mark, input and shortcuts in the same layout and mouse coordinate space.
        const full=width+2*this.inset;
        const center=text=>" ".repeat(Math.max(0,Math.floor((full-visibleWidth(text))/2)))+text;
        const welcome=[];
        const paint=reveal(app.builtInHeader?.frame??16);
        const compact=!!process.env.HYXEM_COMPACT || rows<19 || lines.length>rows-14;
        if((!this.isShowingAutocomplete() || (commands && rows>=32)) && lines.length<=rows-11){
            if(compact)welcome.push(center(theme.bold(muted("HY")+accent("X")+ink("EM"))));
            else logo.forEach((letters,y)=>welcome.push(center(letters.map((s,i)=>paint(s,i,y)).join(" "))));
            welcome.push("");
        }
        const keys=hints([[keyDisplayText("app.model.select"),"модель"],[keyDisplayText("app.thinking.cycle"),"глубина"],["Ctrl+P","команды"]],width-2);
        const below=this.isShowingAutocomplete()?[]:[" ".repeat(full-this.inset-visibleWidth(keys))+keys];
        if(rows>=24 && lines.length<rows-16 && below.length)below.unshift("");
        const free=rows-welcome.length-content.length-below.length;
        const stable=commands && rows>=32 && welcome.length && this.extraRows;
        const gap=Math.max(0,Math.floor((free+(stable?this.renderedAutocompleteHeight-2:0))/2));
        const fixed=app.renderer?.mode==="fullscreen";
        const before=fixed?0:Math.max(0,gap-2);
        const after=fixed?Math.max(0,stable?free-gap-1:Math.ceil(free/2)-1):0;
        this.homeRows=before+welcome.length;
        return [...Array(before).fill(""),...welcome,...content,...below,...Array(after).fill("")];
    }
}

function ends(left, right, width) {
    const room = width - visibleWidth(right);
    if (room < 4) return clip(right, width);
    const start = clip(left, room - 2);
    return start + " ".repeat(room - visibleWidth(start)) + right;
}

export function dashboard({ width, pwd, statsParts, state, routed, percent, capacity, auto }) {
    const w = Math.max(0, width - 4);
    const value = Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : null;
    const tint = value > 90 ? "error" : value > 70 ? "warning" : "accent";
    const count = w >= 88 ? 10 : w >= 48 ? 6 : 0;
    const used = Math.round(count * value / 100);
    const bar = count ? theme.fg(tint, "━".repeat(used)) + dim("─".repeat(count - used)) + " " : "";
    const context = (w >= 74 ? muted("Контекст  ") : "") + bar +
        theme.fg(tint, value === null ? "?" : Math.round(value) + "%") +
        (w >= 48 && capacity ? dim(" / " + capacity) : "") + (w >= 95 && auto ? dim("  авто") : "");
    const provider = state.model?.provider;
    const model = (provider && w >= 88 && !routed ? muted(clean(provider)) + dim(" / ") : "") + modelLabel(state.model, state.thinkingLevel) +
        (routed ? dim(" → ") + modelLabel(routed.model, routed.thinkingLevel) : "");
    if(process.env.HYXEM_COMPACT && state.messages?.length && width>=38)
        return ["  "+ends(statsParts[0]||"",context,w)];
    const stats = statsParts.join("   ");
    if(state.messages?.length && width>=38 && !routed){
        const folder=muted(clean(pwd));
        const extra=stats && visibleWidth(folder)+visibleWidth(context)+visibleWidth(stats)+13<=w ? dim(stats)+"    "+dim("│")+"    " : "";
        const rows=["","  "+ends(folder,extra+context,w)];
        if(stats && !extra){
            let line="";
            for(const item of statsParts){
                const next=line?line+"   "+item:item;
                if(visibleWidth(next)>w)break;
                line=next;
            }
            if(line)rows.push("  "+dim(line));
        }
        return rows;
    }
    if(!state.messages?.length && width>=38 && !routed){
        if(value===0 && !stats)return [""];
        return ["  "+ends(muted(clean(pwd)),context,w)];
    }
    const first = ends(model, context, w);
    const speed=statsParts[0]?.includes("ток/с")?statsParts[0]:"";
    const second = speed && visibleWidth(speed)<=w ? ends(muted(clean(pwd)),dim(speed),w) : clip(muted(clean(pwd)), w);
    return [first, second].map(line => clip("  " + line, width));
}

export function notice(kind, message) {
    const label = { error: "Ошибка", warning: "Внимание", stop: "Остановлено" }[kind];
    const tone = kind === "stop" ? "muted" : kind;
    const text = String(message).replace(/^Ошибка:\s*/i, "");
    return theme.bold(theme.fg(tone, "│ " + label)) + (text ? dim("  ·  ") + ink(text) : "");
}

export function changeRows(source, rendered) {
    const added = source.filter(x=>x.startsWith("+")).length;
    const removed = source.filter(x=>x.startsWith("-")).length;
    if(!added && !removed)return rendered.join("\n");
    const plus = text=>theme.fg("toolDiffAdded",text);
    const minus = text=>theme.fg("toolDiffRemoved",text);
    const heading = muted("Изменения  ") + plus("+"+added) + dim("  /  ") + minus("−"+removed);
    const rows = rendered.map(line=>{
        const sign=stripVTControlCharacters(line)[0];
        if(sign==="+")return plus("▎")+theme.bg("toolSuccessBg"," "+line+" ");
        if(sign==="-")return minus("▎")+theme.bg("toolErrorBg"," "+line+" ");
        return dim("│ ")+line;
    });
    return [heading,...rows].join("\n");
}

const pulse = ["● · ·", "· ● ·", "· · ●", "· ● ·"];
export function revealAnswer(component,lines){
    const copy=lines.slice();
    if(!component.isStreaming || reduceMotion() || !component.hxUi)return copy;
    component.hxBorn??=performance.now();
    const elapsed=performance.now()-component.hxBorn;
    if(elapsed<120){
        const idx=copy.findIndex(s=>stripVTControlCharacters(s).trim());
        if(idx>=0)copy[idx]="\x1b[2m"+copy[idx]+"\x1b[22m";
        if(!component.hxFrame)component.hxFrame=setTimeout(()=>{
            component.zoneLines=undefined;
            component.hxUi?.requestRender();
        },Math.ceil(122-elapsed)).unref();
    }
    return copy;
}

export function speedLabel(footer,state){
    const sample=footer.hxSpeed;
    const last=sample && state.messages.findLast(m=>m.role==="assistant" || m.role==="user");
    const same=sample && (last===sample.message || (last?.role==="assistant" && Number.isFinite(last.timestamp) && last.timestamp===sample.message.timestamp && last.model===sample.model && last.provider===sample.provider));
    if(sample && (!same || sample.model!==state.model?.id ||
        sample.provider!==state.model?.provider))footer.hxSpeed=undefined;
    return footer.hxSpeed?.text??"— ток/с";
}

export function trackSpeed(footer,event,now=performance.now()){
    if(event.type==="agent_start"){
        footer.hxFirst={start:now,session:footer.session?.sessionManager?.getSessionId?.(),model:footer.session?.state?.model?.id};
    }
    const first=footer.hxFirst;
    if(first && !first.text && event.type==="message_update"){
        const part=event.assistantMessageEvent;
        const ms=Math.round(now-first.start);
        if(part?.delta && ["text_delta","thinking_delta","toolcall_delta"].includes(part.type) && Number.isFinite(ms) && ms>=0){
            first.text=ms<1000?ms+" мс":(ms/1000).toFixed(2).replace(".",",")+" с";
        }
    }
    if(event.type==="agent_settled" && !first?.text)footer.hxFirst=undefined;
    if(event.type==="agent_start" || event.type==="turn_start"){
        footer.hxSpeed=footer.hxStart=undefined;
        footer.hxTurn=now;
    }
    if(event.type==="message_start"){
        if(event.message.role==="user" || event.message.role==="assistant"){
            footer.hxSpeed=undefined;
            footer.hxStart=event.message.role==="assistant"?(footer.hxTurn??now):undefined;
            if(event.message.role==="assistant")footer.hxTurn=undefined;
        }
    }else if(event.type==="message_end" && event.message.role==="assistant"){
        const elapsed=now-footer.hxStart;
        footer.hxStart=undefined;
        const tokens=event.message.usage?.output;
        footer.hxSpeed=undefined;
        const hasOutput=event.message.content?.some(c=>c.text||c.thinking||c.type==="toolCall");
        if(hasOutput && Number.isFinite(elapsed) && elapsed>=100 && Number.isSafeInteger(tokens) && tokens>0 && ["stop","length","toolUse"].includes(event.message.stopReason)){
            footer.hxSpeed={message:event.message,model:event.message.model,provider:event.message.provider,
                text:"≈"+(tokens*1000/elapsed).toFixed(1).replace(".",",")+" ток/с"};
        }
    }
}

export class MotionLoader extends Loader {
    startedAt = performance.now();
    setIndicator(custom) {
        if (reduceMotion()) {
            super.setIndicator({ frames: [custom?.frames?.[0] ?? "◆"] });
        } else {
            super.setIndicator(custom ?? { frames: pulse, intervalMs: 125 });
        }
        if (!custom) {
            this.renderIndicatorVerbatim = false;
            this.updateDisplay();
        }
    }
    renderInBorder(width) {
        const seconds = Math.floor((performance.now() - this.startedAt) / 1000);
        const timer = seconds >= 1 && this.kind === "working" && !reduceMotion()
            ? muted("   ·   " + Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0")) : "";
        const spinner = this.getRenderedIndicator();
        const line = (spinner ? spinner + "   " : "") + this.messageColorFn(this.message.replace(/[\r\n\t]/g, " "));
        return clip(visibleWidth(line + timer) <= width ? line + timer : line, width);
    }
}
