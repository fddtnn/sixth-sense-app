// End-to-end check of the REAL-AI path (no real key needed): headless Chrome with a fake
// camera/mic, a fake speech-recognition engine, and Gemini answered by a local mock that
// also checks what the app sends (pictures, sound, prompts).
// usage: node tools/e2e-ai.mjs http://localhost:5180  -> screenshots in tools/shots/ai-*.png
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const APP = process.argv[2] || "http://localhost:5180";
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9334;
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "shots");
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const dir = path.join(os.tmpdir(), "sixth-e2e-ai-" + Date.now());
const proc = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars", "--remote-debugging-port=" + PORT,
  "--user-data-dir=" + dir, "--no-first-run", "--no-default-browser-check",
  "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required",
  "about:blank",
], { stdio: "ignore" });

/* ---------------- mock Gemini ---------------- */
const seen = { models: 0, gen: [], badKey: 0 };
let quotaOnce = false, busyOnce = false, dayOnce = false;
function mockGemini(url, method, headers, body) {
  const key = headers["x-goog-api-key"] || headers["X-Goog-Api-Key"];
  if (key === "bad-key") { seen.badKey++; return [400, { error: { code: 400, message: "API key not valid. Please pass a valid API key.", details: [{ reason: "API_KEY_INVALID" }] } }]; }
  if (/\/models\?/.test(url) && method === "GET") {
    seen.models++;
    return [200, { models: [
      { name: "models/gemini-9.9-flash-tts", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-9.9-flash-lite", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-9.9-flash", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-9.0-pro", supportedGenerationMethods: ["generateContent"] },
      { name: "models/text-embedding-9", supportedGenerationMethods: ["embedContent"] },
    ] }];
  }
  if (/:generateContent$/.test(url)) {
    const j = JSON.parse(body);
    const sys = j.systemInstruction?.parts?.[0]?.text || "";
    const parts = j.contents.at(-1).parts;
    const imgs = parts.filter((p) => p.inlineData?.mimeType === "image/jpeg");
    const wav = parts.find((p) => p.inlineData?.mimeType === "audio/wav");
    const wavOk = wav ? Buffer.from(wav.inlineData.data, "base64").subarray(0, 4).toString() === "RIFF" : false;
    const kind = /AI chatbot/.test(sys) ? "chat" : /can.t hear/.test(sys) ? "m1" : /eyes of/.test(sys) ? "m2" : /uses sign language/.test(sys) ? "m3" : "?";
    if (imgs.length && !fs.existsSync(path.join(OUT, `grid-${kind}.jpg`))) fs.writeFileSync(path.join(OUT, `grid-${kind}.jpg`), Buffer.from(imgs[0].inlineData.data, "base64"));
    seen.gen.push({ kind, model: url.match(/models\/([^:]+)/)[1], imgs: imgs.length, wav: !!wav, wavOk, json: j.generationConfig?.responseMimeType, thinking: j.generationConfig?.thinkingConfig, maxTok: j.generationConfig?.maxOutputTokens, text: parts[0].text, history: j.contents.length - 1 });
    if (kind === "m1" && !busyOnce) { busyOnce = true; return [503, { error: { code: 503, status: "UNAVAILABLE", message: "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later." } }]; }
    if (kind === "chat" && !dayOnce) { dayOnce = true; return [429, { error: { code: 429, message: "You exceeded your current quota", details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", quotaValue: "20" }] }] } }]; }
    if (kind === "m2" && !quotaOnce) { quotaOnce = true; return [429, { error: { code: 429, message: "Resource exhausted" } }]; }
    const reply = {
      m1: { events: [{ kind: "danger", text: "A car horn is honking on your left." }, { kind: "gesture", text: "The man is waving at you." }] },
      m2: { say: "Careful: a step down, one metre ahead.", danger: true },
      m3: { signed: "Where is the library?", language: "LSF", aware: "", answer: { text: "It's on the second floor.", gestures: ["Point up", "Show two fingers"] } },
      chat: "In front of you there is a test pattern on a screen.",
    }[kind] ?? {};
    const text = typeof reply === "string" ? reply : JSON.stringify(reply);
    return [200, { candidates: [{ content: { role: "model", parts: [{ text }] } }] }];
  }
  return [404, { error: { message: "unknown" } }];
}

/* ---------------- mock OpenRouter ---------------- */
const orSeen = { calls: [], balance: 0 };
let orEmpty = false;
function mockOpenRouter(url, method, headers, body) {
  const auth = headers.Authorization || headers.authorization || "";
  if (!/Bearer sk-or-test/.test(auth)) return [401, { error: { code: 401, message: "No auth credentials found" } }];
  if (/\/credits$/.test(url)) { orSeen.balance++; return [200, { data: { total_credits: 5, total_usage: 0.5 } }]; }
  if (/\/key$/.test(url)) return [200, { data: { label: "test", usage: 0.5, limit: null } }];
  if (/\/chat\/completions$/.test(url)) {
    if (orEmpty) return [402, { error: { code: 402, message: "Insufficient credits" } }];
    const j = JSON.parse(body);
    const sys = j.messages.find((m) => m.role === "system")?.content || "";
    const user = j.messages.at(-1).content;
    const kind = /AI chatbot/.test(sys) ? "chat" : /can't hear/.test(sys) ? "m1" : /eyes of/.test(sys) ? "m2" : /uses sign language/.test(sys) ? "m3" : "?";
    orSeen.calls.push({ kind, model: j.model, models: j.models, effort: j.reasoning?.effort, rf: j.response_format?.type,
      imgs: user.filter((c) => c.type === "image_url" && /^data:image\/jpeg;base64,/.test(c.image_url.url)).length,
      audio: user.filter((c) => c.type === "input_audio" && c.input_audio.format === "wav").length });
    const content = kind === "m1" ? JSON.stringify({ events: [{ kind: "gesture", text: "He is giving a thumbs up (OK)." }] }) : kind === "chat" ? "OpenRouter answer." : "{}";
    return [200, { model: "google/gemini-3.6-flash", choices: [{ message: { role: "assistant", content }, finish_reason: "stop" }], usage: { prompt_tokens: 3000, completion_tokens: 80, cost: 0.00261 } }];
  }
  return [404, { error: { message: "unknown" } }];
}

/* ---------------- CDP plumbing ---------------- */
let ws, id = 0; const pending = new Map(); const logs = [];
async function connect() {
  for (let i = 0; i < 60; i++) { await sleep(250); try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} }
  const page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page");
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = async (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
    else if (m.method === "Fetch.requestPaused") {
      const { requestId, request } = m.params;
      const cors = [
        { name: "Access-Control-Allow-Origin", value: new URL(APP).origin },
        { name: "Access-Control-Allow-Headers", value: "content-type,x-goog-api-key,authorization,x-title" },
        { name: "Access-Control-Allow-Methods", value: "GET,POST,OPTIONS" },
        { name: "Content-Type", value: "application/json" },
      ];
      if (request.method === "OPTIONS") { send("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: cors, body: "" }); return; }
      let body = request.postData || "";
      if (!body && request.postDataEntries) body = request.postDataEntries.map((e) => Buffer.from(e.bytes || "", "base64").toString()).join("");
      let code, json;
      try { [code, json] = /openrouter\.ai/.test(request.url) ? mockOpenRouter(request.url, request.method, request.headers, body) : mockGemini(request.url, request.method, request.headers, body); } catch (e) { code = 500; json = { error: { message: String(e) } }; logs.push("mock error: " + e); }
      send("Fetch.fulfillRequest", { requestId, responseCode: code, responseHeaders: cors, body: Buffer.from(JSON.stringify(json)).toString("base64") });
    }
    else if (m.method === "Runtime.consoleAPICalled" && (m.params.type === "error" || m.params.type === "warning")) logs.push(m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" "));
    else if (m.method === "Runtime.exceptionThrown") logs.push("exception: " + m.params.exceptionDetails.exception?.description);
  };
}
const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params })); });
const ev = async (expr) => (await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result.value;
const text = () => ev("document.body.innerText");
let n = 0;
async function shot(name) {
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(OUT, `ai-${String(++n).padStart(2, "0")}-${name}.png`), Buffer.from(data, "base64"));
}
async function click(t) {
  const ok = await ev(`(() => { const t=${JSON.stringify(t)}; const el=[...document.querySelectorAll('button,a')].find(b => b.innerText.trim().startsWith(t) || b.getAttribute('aria-label')===t); if(!el) return false; el.click(); return true; })()`);
  if (!ok) throw new Error("button not found: " + t);
  await sleep(600);
}
async function type(selector, value) {
  await ev(`(()=>{const i=document.querySelector(${JSON.stringify(selector)});const s=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;s.call(i,${JSON.stringify(value)});i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await sleep(200);
}
async function waitFor(expr, ms = 8000) { for (let t = 0; t < ms; t += 250) { if (await ev(expr)) return true; await sleep(250); } return false; }
const results = [];
const check = (name, cond, extra = "") => results.push(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  (" + extra + ")" : ""}`);

// fake speech recognition: "hears" one sentence shortly after it starts
const FAKE_SR = `
class FakeSR { constructor(){ this.continuous=false; this.interimResults=false; this.lang=''; }
  start(){ window.__srStarts=(window.__srStarts||0)+1; setTimeout(()=>this.onstart&&this.onstart(),50);
    if(this.continuous){ this._t=setTimeout(()=>{ const r=[{transcript:'Hello, can you hear me?'}]; r.isFinal=true; this.onresult&&this.onresult({resultIndex:0,results:[r]}); },900); }
    else { this._t=setTimeout(()=>{ const r=[{transcript:'Yes, follow me please.'}]; r.isFinal=true; this.onresult&&this.onresult({resultIndex:0,results:[r]}); this.onend&&this.onend(); },500); } }
  stop(){ clearTimeout(this._t); this.onend&&this.onend(); } abort(){ clearTimeout(this._t); } }
window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;`;

try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable");
  await send("Fetch.enable", { patterns: [{ urlPattern: "https://generativelanguage.googleapis.com/*", requestStage: "Request" }, { urlPattern: "https://openrouter.ai/*", requestStage: "Request" }] });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: FAKE_SR });
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send("Browser.grantPermissions", { origin: new URL(APP).origin, permissions: ["geolocation", "videoCapture", "audioCapture"] });
  await send("Page.navigate", { url: APP }); await sleep(1200);
  await ev(`localStorage.setItem('sixth-sense-v1', JSON.stringify({onboarded:true, mode:1, demoEarbuds:true}))`);
  await send("Page.reload"); await sleep(1800);

  // Settings: wrong key, then a working key
  await click("Settings");
  check("settings shows AI key card (off)", (await text()).includes("Real AI is off"));
  await type('input[aria-label="Gemini API key"]', "bad-key"); await click("Save & test");
  check("wrong key is reported", await waitFor("document.body.innerText.includes(\"This Gemini key doesn't work\")"));
  await type('input[aria-label="Gemini API key"]', "test-key-e2e"); await click("Save & test");
  check("good key accepted, best flash model picked", await waitFor("document.body.innerText.includes('Real AI is on (gemini-9.9-flash)')"));
  await shot("settings-key");

  // Mode 1
  await click("Live");
  check("LIVE AI chip shown", await waitFor("!!document.querySelector('.live-chip')"));
  check("live captions show speech", await waitFor("document.body.innerText.includes('Hello, can you hear me?')"));
  check("shows free checks left today", await waitFor("document.body.innerText.includes('free checks left today')", 10000));
  check("AI danger + gesture in hologram", await waitFor("document.body.innerText.includes('A car horn is honking on your left.')", 10000));
  await sleep(300); await shot("live-mode1-real");
  const m1 = seen.gen.find((g) => g.kind === "m1");
  check("mode 1 request: 1 grid picture (4 frames) + WAV sound, JSON, right model", !!m1 && m1.imgs === 1 && m1.wav && m1.wavOk && m1.json === "application/json" && m1.model === "gemini-9.9-flash", JSON.stringify(m1 && { imgs: m1.imgs, wav: m1.wav, wavOk: m1.wavOk, model: m1.model }));
  check("busy model (503) -> switches to the next model by itself", seen.gen.some((g) => g.kind === "m1" && g.model === "gemini-9.9-flash-lite"), seen.gen.filter((g) => g.kind === "m1").map((g) => g.model).join(","));
  check("low thinking + big token budget (empty-answer fix)", !!m1 && m1.thinking?.thinkingLevel === "low" && m1.maxTok >= 4096, JSON.stringify(m1 && { t: m1.thinking, max: m1.maxTok }));
  check("mode 1 prompt says captions handle speech", !!m1 && /Do NOT transcribe speech/.test(m1.text));
  check("no demo examples while real AI is on", !(await text()).includes("A dog is barking nearby"));

  // Mode 2 (first call gets a 429 from the mock -> retry message)
  await click("Settings"); await click("Mode 2"); await click("Live");
  check("free-limit (429) message shown", await waitFor("document.body.innerText.includes('free AI limit')", 8000));
  check("mode 2 speaks AI answer after retry", await waitFor("document.body.innerText.includes('Careful: a step down, one metre ahead.')", 30000));
  await shot("live-mode2-real");

  // Mode 3, gestures
  await click("Settings"); await click("Mode 3"); await click("Live");
  check("mode 3 shows signed sentence + language", await waitFor("document.body.innerText.includes('Where is the library?') && document.body.innerText.includes('(LSF)')", 10000));
  check("mode 3 shows the gestures to answer", (await text()).includes("ANSWER WITH THESE GESTURES") && (await text()).includes("Show two fingers"));
  const m3 = seen.gen.find((g) => g.kind === "m3");
  check("mode 3 request: 2 grid pictures (8 frames)", !!m3 && m3.imgs === 2, "imgs=" + (m3 && m3.imgs));
  await shot("live-mode3-real");

  // Mode 3, hologram: say my answer
  await click("Settings"); await click("Hologram for them"); await click("Live");
  await waitFor("document.body.innerText.includes('Where is the library?')", 10000);
  await click("Say my answer");
  check("spoken answer projected as hologram", await waitFor("document.querySelector('.holo-full')?.innerText.includes('Yes, follow me please.')", 4000));
  await shot("live-mode3-holo-voice");
  await ev("document.querySelector('.holo-full')?.click()"); await sleep(300);
  await click("Type my answer"); await type('input[aria-label="Your answer"]', "Nice to meet you");
  await ev("document.querySelector('.composer.inline').requestSubmit()"); await sleep(300);
  check("typed answer projected as hologram", await ev("document.querySelector('.holo-full')?.innerText.includes('Nice to meet you')"));
  await ev("document.querySelector('.holo-full')?.click()");

  // Chat with camera
  await click("AI chat");
  await click("What's around me?");
  check("chat answers from AI", await waitFor("document.body.innerText.includes('test pattern on a screen')", 8000));
  check("daily limit on one model -> next model answers", new Set(seen.gen.filter((g) => g.kind === "chat").map((g) => g.model)).size >= 2, seen.gen.filter((g) => g.kind === "chat").map((g) => g.model).join(","));
  const ch = seen.gen.filter((g) => g.kind === "chat").at(-1);
  check("chat sent a camera picture, plain text", !!ch && ch.imgs === 1 && !ch.json, JSON.stringify(ch && { imgs: ch.imgs, json: ch.json }));
  await type('input[aria-label="Message"]', "How do I send an SOS?");
  await ev("document.querySelector('form.composer').requestSubmit()");
  await waitFor(`document.querySelectorAll('.msg').length>=5`, 8000);
  const ch2 = seen.gen.filter((g) => g.kind === "chat").at(-1);
  check("chat keeps the conversation, no picture for non-visual question", !!ch2 && ch2.history >= 2 && ch2.imgs === 0, JSON.stringify(ch2 && { history: ch2.history, imgs: ch2.imgs }));
  await shot("chat-real");

  await click("Settings"); await click("Show AI log");
  check("AI log shows the real replies", (await text()).toLowerCase().includes("mode 1 · gemini-9.9-flash") && (await text()).includes("A car horn is honking"));
  await shot("ai-log");
  check("model list fetched once (cached)", seen.models === 1, "models=" + seen.models);
  const genBefore = seen.gen.length;

  // ---- OpenRouter (paid) key ----
  await type('input[aria-label="Gemini API key"]', "sk-or-test-123"); await click("Save & test");
  check("OpenRouter key accepted", await waitFor("document.body.innerText.includes('Real AI is on (OpenRouter, paid')", 6000));
  check("settings says OpenRouter (paid)", (await text()).includes("OpenRouter (paid)"));
  await click("Mode 1"); await click("Live");
  check("OpenRouter: gesture shown in hologram", await waitFor("document.body.innerText.includes('He is giving a thumbs up (OK).')", 12000));
  check("OpenRouter: balance + session cost shown", await waitFor("/\\$4\\.50 left · this session \\$0\\.00/.test(document.body.innerText)", 8000));
  await shot("live-openrouter");
  const oc = orSeen.calls.find((c) => c.kind === "m1");
  check("OpenRouter request: 1 grid picture + WAV, low reasoning, JSON, model fallbacks", !!oc && oc.imgs === 1 && oc.audio === 1 && oc.effort === "low" && oc.rf === "json_object" && oc.model === "google/gemini-3.8-flash" && oc.models?.length === 3, JSON.stringify(oc));
  check("no Gemini calls once OpenRouter key is set", !seen.gen.slice(-1)[0] || seen.gen.length === genBefore, "gemini calls after: " + (seen.gen.length - genBefore));
  orEmpty = true;
  await click("Check now").catch(() => {});
  check("empty OpenRouter balance is reported", await waitFor("document.body.innerText.includes('OpenRouter balance is empty')", 8000));
  orEmpty = false;
  await click("Settings"); await click("Show AI log");
  check("AI log shows cost per check", /\$0\.0026/.test(await text()));
} catch (e) {
  results.push("ERROR " + e.message);
  try { await shot("error"); } catch {}
} finally {
  console.log(results.join("\n"));
  console.log("AI requests:", seen.gen.map((g) => g.kind).join(" "));
  console.log("console errors/warnings:", logs.length ? "\n  " + logs.join("\n  ") : "none");
  try { ws?.close(); } catch {}
  proc.kill();
}
