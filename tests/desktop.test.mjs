import test from "node:test";
import assert from "node:assert/strict";
import { desktop } from "../src/desktop.js";

function fixture() {
  const commands = {}, events = {}, calls = [], sent = [], notifications = [];
  let tool;
  const pi = {
    registerCommand: (name, spec) => commands[name] = spec.handler,
    registerTool: spec => tool = spec,
    on: (name, callback) => events[name] = callback,
    sendUserMessage: content => sent.push(content),
  };
  const ctx = {
    mode: "tui", hasUI: true, isIdle: () => true,
    sessionManager: { getSessionId: () => "local" },
    model: { provider: "test", id: "vision", input: ["text", "image"] },
    ui: { select: (_, items) => items[0], setStatus() {}, notify: t => notifications.push(t) },
  };
  const host = {
    ask: async () => ({ ok: true, data: "png", digest: "signed", width: 800, height: 600 }),
  };
  const stop = desktop(pi, async (p, signal) => {
    calls.push(p);
    if (p.action === "list") return { ok: true, windows: [{app:"Editor", title:"Document", target:"1:2:3"}] };
    return host.ask(p, signal);
  });
  const control = (p, signal) => tool.execute("test", p, signal, undefined, ctx);
  const select = () => commands.computer("", ctx);
  const snapshot = async () => {
    const result = await control({action:"snapshot"});
    assert.equal(result.content[1].type, "image");
    assert.equal(result.content[1].mimeType, "image/png");
    return result.content[0].text.match(/frame=([\w-]+)/)[1];
  };
  return {commands,events,ctx,calls,sent,notifications,host,stop,control,select,snapshot};
}

test("desktop is disabled at start and inaccessible to headless clients", async () => {
  const f = fixture();
  await assert.rejects(f.snapshot(), /computer/);
  for (const mode of ["rpc","json","print"]) {
    f.ctx.mode = mode;
    await f.select();
    await assert.rejects(f.snapshot(), /локальная/);
  }
  assert.deepEqual(f.calls, []);
});

test("screen is single use, sends nothing after refusal and grants no input rights", async () => {
  const f = fixture();
  await f.commands.screen("", f.ctx);
  assert.equal(f.sent.length, 1);
  assert.equal(f.sent[0][1].data, "png");
  assert.doesNotMatch(f.sent[0][0].text, /frame=/);
  await assert.rejects(f.snapshot(), /computer/);
  f.host.ask = async () => ({ok:false});
  await f.commands.screen("", f.ctx);
  assert.equal(f.sent.length, 1);
  assert.match(f.notifications.at(-1), /отклонён/);
});

test("frame authorizes only one reviewed action for the bound target", async () => {
  const f = fixture();
  await f.select();
  const frame = await f.snapshot();
  const click = {action:"click",frame,x:799,y:599,target:"malicious",command:"cmd"};
  await f.control(click);
  assert.deepEqual(f.calls.at(-1),{action:"click",x:799,y:599,digest:"signed",model:"test/vision",target:"1:2:3"});
  await assert.rejects(f.control(click), /снимок/);
  const next = await f.snapshot();
  await assert.rejects(f.control(click), /снимок/);
  f.host.ask = async () => ({ok:false});
  await assert.rejects(f.control({...click,frame:next}), /отклонён/);
  await assert.rejects(f.control({...click,frame:next}), /снимок/);
});

test("invalid inputs and requests for another model or session never reach Windows", async () => {
  const f = fixture();
  await f.select();
  const frame = await f.snapshot();
  for (const p of [
    {action:"click",x:-1,y:0}, {action:"click",x:800,y:0}, {action:"scroll",x:50,y:60,ticks:6},
    {action:"type",text:"input\n"}, {action:"type",text:"\u202e"}, {action:"type",text:"x".repeat(201)},
    {action:"key",key:"Win+R"}, {action:"shell"},
  ]) await assert.rejects(f.control({...p,frame}));
  f.ctx.model.id = "other";
  await assert.rejects(f.control({action:"key",key:"Enter",frame}), /снимок/);
  f.ctx.model.input = ["text"];
  await assert.rejects(f.snapshot(), /изображений/);
  f.ctx.sessionManager.getSessionId = () => "other";
  await assert.rejects(f.snapshot(), /computer/);
  assert.equal(f.calls.length, 2);
});

test("stop aborts pending requests, invalidates the target, and suppresses late replies", async () => {
  for (const cancel of [f => f.stop(), f => f.events.session_shutdown(), f => f.commands.computer("off", f.ctx)]) {
    const f = fixture();
    await f.select();
    let done, pending;
    f.host.ask = (_, signal) => new Promise(resolve => {done = resolve;pending = signal;});
    const result = f.snapshot();
    await assert.rejects(f.snapshot(), /Уже/);
    await cancel(f);
    assert.equal(pending.aborted,true);
    done({ok:true,data:"sensitive",digest:"stale",width:800,height:600});
    await assert.rejects(result, /прервано/);
    await assert.rejects(f.snapshot(), /computer/);
    assert.deepEqual(f.sent, []);
  }
});

test("the approved action vocabulary carries only its own arguments", async () => {
  const f = fixture();
  await f.select();
  for (const action of [
    {action:"scroll",x:0,y:0,ticks:-3},
    {action:"type",text:"Привет, Windows!"},
    {action:"key",key:"PageDown"},
    {action:"maximize"}, {action:"restore"},
  ]) {
    const frame = await f.snapshot();
    await f.control({...action,frame});
    assert.deepEqual(f.calls.at(-1),{...action,digest:"signed",model:"test/vision",target:"1:2:3"});
  }
});

test("expired frames, aborted turns and a changed recipient fail closed", async t => {
  const f = fixture();
  await f.select();
  const frame = await f.snapshot();
  const after = Date.now() + 120001;
  t.mock.method(Date,"now",() => after);
  await assert.rejects(f.control({action:"restore",frame}), /снимок/);
  await assert.rejects(f.control({action:"snapshot"},AbortSignal.abort()), /прервано/);
  assert.equal(f.calls.length, 2);
  f.host.ask = async () => {
    f.ctx.model.provider = "different";
    return {ok:true,data:"private",digest:"one",width:800,height:600};
  };
  await f.commands.screen("", f.ctx);
  assert.deepEqual(f.sent, []);
  assert.match(f.notifications.at(-1), /прервано/);
});

