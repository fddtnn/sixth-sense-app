// End-to-end check of the 6th Sense prototype in headless Chrome (no dependencies, Node 22+).
// Fake camera + microphone (Chrome test feed), auto-allowed permissions, fake GPS.
// usage: node tools/e2e.mjs http://localhost:5180  -> screenshots in tools/shots/
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const APP = process.argv[2] || "http://localhost:5180";
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9333;
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "shots");
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const dir = path.join(os.tmpdir(), "sixth-e2e-" + Date.now());
const proc = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars", "--remote-debugging-port=" + PORT,
  "--user-data-dir=" + dir, "--no-first-run", "--no-default-browser-check",
  "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required",
  "about:blank",
], { stdio: "ignore" });

let ws, id = 0; const pending = new Map(); const logs = [];
async function connect() {
  for (let i = 0; i < 60; i++) { await sleep(250); try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} }
  const page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page");
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
    else if (m.method === "Runtime.consoleAPICalled" && (m.params.type === "error" || m.params.type === "warning")) logs.push(m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" "));
    else if (m.method === "Runtime.exceptionThrown") logs.push("exception: " + m.params.exceptionDetails.exception?.description);
  };
}
const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params })); });
const ev = async (expr) => (await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result.value;
let n = 0;
async function shot(name) {
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  const f = path.join(OUT, `${String(++n).padStart(2, "0")}-${name}.png`);
  fs.writeFileSync(f, Buffer.from(data, "base64"));
  return f;
}
async function click(text) {
  const ok = await ev(`(() => { const t=${JSON.stringify(text)}; const el=[...document.querySelectorAll('button')].find(b => b.innerText.trim().startsWith(t) || b.getAttribute('aria-label')===t); if(!el) return false; el.click(); return true; })()`);
  if (!ok) throw new Error("button not found: " + text);
  await sleep(600);
}
const results = [];
const check = (name, cond, extra = "") => { results.push(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  (" + extra + ")" : ""}`); };

try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await send("Browser.grantPermissions", { origin: new URL(APP).origin, permissions: ["geolocation", "videoCapture", "audioCapture"] });
  await send("Emulation.setGeolocationOverride", { latitude: 48.8584, longitude: 2.2945, accuracy: 12 });
  await send("Page.navigate", { url: APP }); await sleep(1500);
  await ev("localStorage.clear()"); await send("Page.reload"); await sleep(1800);

  check("welcome shows tagline", await ev("document.body.innerText.includes('A solution for a better and more inclusive community.')"));
  check("hero image loaded", await ev("(()=>{const i=document.querySelector('.hero img');return !!i && i.naturalWidth>0})()"));
  await shot("welcome");
  await click("Get started");
  check("who-for lists 4 groups", await ev("document.querySelectorAll('.list .card').length===4"));
  await shot("who");
  await click("Next");
  check("how: camera/AI/speaker steps", await ev("document.body.innerText.includes('The AI translates')"));
  await shot("how");
  await click("Next");
  check("pair screen blocks without earbuds", await ev("!![...document.querySelectorAll('button')].find(b=>b.innerText.includes('Check my earbuds'))"));
  await shot("pair");
  await click("Check my earbuds"); await sleep(1200);
  await shot("pair-checked");
  await click("Use demo earbuds");
  check("demo earbuds pair", await ev("document.body.innerText.includes('Paired: Demo earbuds')"));
  await click("Continue");
  await click("Allow"); await sleep(1500);
  check("camera permission granted", await ev("document.body.innerText.includes('Allowed')"));
  await click("Allow"); await sleep(500);
  await shot("permissions");
  await click("Continue");
  check("3 modes offered", await ev("document.querySelectorAll('.card.mode').length===3"));
  await shot("modes");

  // Mode 1
  await click("Start Mode 1"); await sleep(4000);
  check("live camera running (mode 1)", await ev("(()=>{const v=document.querySelector('video.cam');return !!v && v.videoWidth>0 && !v.paused})()"));
  check("hologram shows a translated line", await ev("document.querySelectorAll('.holo-line.new').length>0"));
  await shot("live-mode1");

  // Mode 2 via settings
  await click("Settings"); await shot("settings");
  await click("Mode 2"); await click("Live"); await sleep(4500);
  check("mode 2 speaks in earbuds", await ev("!!document.querySelector('.card.sound') && !document.body.innerText.includes('Looking around you…')"));
  await shot("live-mode2");

  // Mode 3, gestures
  await click("Settings"); await click("Mode 3"); await click("Live"); await sleep(4500);
  check("mode 3 shows signed sentence + gestures", await ev("document.body.innerText.includes('ANSWER WITH THESE GESTURES')"));
  await shot("live-mode3-gestures");
  // Mode 3, hologram for the other person
  await click("Settings"); await click("Hologram for them"); await click("Live"); await sleep(4500);
  const holoBtn = await ev("!![...document.querySelectorAll('button')].find(b=>b.innerText.startsWith('Show'))");
  check("mode 3 offers hologram for the other person", holoBtn);
  if (holoBtn) { await click("Show"); await shot("live-mode3-hologram"); check("hologram overlay opens", await ev("!!document.querySelector('.holo-full')")); await click("Show").catch(()=>{}); await ev("document.querySelector('.holo-full')?.click()"); }

  // Mode 1 with gestures off
  await click("Settings"); await click("Mode 1");
  await ev("[...document.querySelectorAll('[role=switch]')][0].click()");
  check("translate-gestures toggle off", await ev("document.querySelector('[role=switch]').getAttribute('aria-checked')==='false'"));

  // AI chat
  await click("AI chat"); await click("What's around me?"); await sleep(300);
  check("AI chat answers", await ev("document.querySelectorAll('.msg').length>=3"));
  await shot("chat");

  // SOS
  await click("SOS");
  check("SOS button disabled without number", await ev("document.querySelector('.sos-btn').disabled"));
  await ev(`(()=>{const i=document.querySelector('input[type=tel]');const s=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;s.call(i,'+33612345678');i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await sleep(300); await shot("sos");
  await ev("document.querySelector('.sos-btn').click()"); await sleep(2500);
  check("SOS sheet with live location", await ev("document.body.innerText.includes('maps.google.com/?q=48.858400,2.294500')"));
  await shot("sos-sent");
  await ev("document.querySelector('.sheet-bg')?.click()");

  // earbuds removed -> app locks
  await click("Settings");
  await ev("[...document.querySelectorAll('[role=switch]')].pop().click()"); await click("Live"); await sleep(800);
  check("app locks when earbuds are not in", await ev("document.body.innerText.includes('Earbuds not connected')"));
  await shot("locked");

  // About
  await click("Settings"); await click("About 6th Sense");
  check("about has UNESCO + conclusion", await ev("document.body.innerText.includes('UNESCO') && document.body.innerText.includes('IN CONCLUSION')"));
  await shot("about");
} catch (e) {
  results.push("ERROR " + e.message);
  try { await shot("error"); } catch {}
} finally {
  console.log(results.join("\n"));
  console.log("console errors/warnings:", logs.length ? "\n  " + logs.join("\n  ") : "none");
  console.log("screenshots:", OUT);
  try { ws?.close(); } catch {}
  proc.kill();
}
