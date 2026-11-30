// Real AI: Google Gemini, called straight from the phone with the user's own key: a free Google AI
// Studio key, or a paid OpenRouter key (same Gemini models). Saved only on this phone; no server of ours.
const BASE = "https://generativelanguage.googleapis.com/v1beta";

export class AIError extends Error {
  constructor(kind, message) { super(message); this.kind = kind; } // kind: key | quota | network | other
}

async function call(key, path, body) {
  let r;
  try {
    r = await fetch(`${BASE}/${path}`, {
      method: body ? "POST" : "GET",
      headers: { "x-goog-api-key": key, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch { throw new AIError("network", "No internet connection to the AI."); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = j?.error?.message || `AI error ${r.status}`;
    const reason = JSON.stringify(j?.error?.details || "");
    if (r.status === 429 && /PerDay/i.test(reason)) throw new AIError("exhausted", "Today's free limit for this model is used up.");
    if (r.status === 429) throw new AIError("quota", "The free AI limit per minute was reached. Retrying in a moment…");
    if (r.status === 503 || r.status === 404 || r.status === 500 || /high demand|overloaded|no longer available|UNAVAILABLE/i.test(msg))
      throw new AIError("busy", msg);
    if (/API_KEY|API key/i.test(reason + msg) || r.status === 401 || r.status === 403) throw new AIError("key", "This Gemini key doesn't work. Check it in Settings.");
    throw new AIError("other", msg);
  }
  return j;
}

/* ---- free-tier budget: requests per model per day (Google's free tier: 20) ---- */
export const FREE_PER_MODEL = 20;
const USE_KEY = "sixth-sense-ai-use";
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }); // Google resets at midnight Pacific
function readUsage() {
  try { const u = JSON.parse(localStorage.getItem(USE_KEY) || "{}"); return u.day === today() ? u : { day: today(), used: {}, out: {} }; }
  catch { return { day: today(), used: {}, out: {} }; }
}
function saveUse(u) { try { localStorage.setItem(USE_KEY, JSON.stringify(u)); } catch {} }
function countUse(model) { const u = readUsage(); u.used[model] = (u.used[model] || 0) + 1; saveUse(u); }
function markOut(model) { const u = readUsage(); u.out[model] = 1; saveUse(u); }
export function isOut(model) { return !!readUsage().out[model]; }
export async function remainingToday(key) {
  if (!key) return null;
  const m = await listModels(key).catch(() => null); if (!m) return null;
  const u = readUsage();
  return m.ranked.slice(0, 6).reduce((n, name) => n + (u.out[name] ? 0 : Math.max(0, FREE_PER_MODEL - (u.used[name] || 0))), 0);
}

/* ---- pick the newest fast model this key can use (names change over time) ---- */
const modelCache = new Map();
export function scoreModel(name) {
  const n = name.replace(/^models\//, "");
  if (!/^gemini-/.test(n) || !/flash/.test(n)) return -1;
  if (/(tts|image|live|audio|embed|thinking|robotics|computer|native)/.test(n)) return -1;
  const v = parseFloat((n.match(/^gemini-(\d+(?:\.\d+)?)/) || [])[1] || "0");
  let s = v * 100;
  if (/lite/.test(n)) s -= 30;          // lite = cheaper but weaker
  if (/(preview|exp)/.test(n)) s -= 5;  // prefer stable
  if (/-\d{3}$|-\d{2}-\d{4}$/.test(n)) s -= 1; // pinned versions after the alias
  return s;
}
export async function listModels(key) {
  if (modelCache.has(key)) return modelCache.get(key);
  const p = (async () => {
    const j = await call(key, "models?pageSize=200");
    const ok = (j.models || []).filter((m) => (m.supportedGenerationMethods || []).includes("generateContent"));
    const ranked = ok.map((m) => [m.name.replace(/^models\//, ""), scoreModel(m.name)]).filter(([, s]) => s >= 0).sort((a, b) => b[1] - a[1]).map(([n]) => n);
    if (!ranked.length) throw new AIError("other", "No Gemini model available for this key.");
    return { ranked, i: 0 };
  })();
  modelCache.set(key, p);
  p.catch(() => modelCache.delete(key));
  return p;
}
export async function pickModel(key) {
  const m = await listModels(key);
  for (let k = 0; k < m.ranked.length && isOut(m.ranked[m.i]); k++) m.i = (m.i + 1) % m.ranked.length;
  return m.ranked[m.i];
}
// the model is overloaded or gone: use the next best one (comes back to the best after a while)
async function nextModel(key, failed) {
  const m = await listModels(key);
  if (m.ranked[m.i] === failed) m.i = (m.i + 1) % m.ranked.length;
  for (let k = 0; k < m.ranked.length && isOut(m.ranked[m.i]); k++) m.i = (m.i + 1) % m.ranked.length;
  if (isOut(m.ranked[m.i])) throw new AIError("daily", "Today's free AI limit is used up on every model (Google gives 20 requests per model per day). It comes back tomorrow, or turn on billing for your key in Google AI Studio for all-day live use.");
  clearTimeout(m.reset);
  m.reset = setTimeout(() => { m.i = 0; }, 10 * 60 * 1000);
  return m.ranked[m.i];
}

/* ---- AI log: the last calls, shown in Settings so anyone can see what the AI really answered ---- */
export const aiLog = [];
const logListeners = new Set();
export function onAiLog(fn) { logListeners.add(fn); return () => logListeners.delete(fn); }
function log(entry) {
  aiLog.unshift({ at: new Date(), ...entry });
  aiLog.length = Math.min(aiLog.length, 15);
  logListeners.forEach((f) => f());
}

// Newer Gemini models "think" before answering, and that thinking uses the same token budget:
// with a small budget the visible answer came back EMPTY. Keep thinking low and the budget big.
const noThinking = new Set(); // models that refuse a thinking setting
function thinkingFor(model) {
  if (noThinking.has(model)) return undefined;
  const v = parseFloat((model.match(/^gemini-(\d+(?:\.\d+)?)/) || [])[1] || "0");
  if (v >= 3) return { thinkingLevel: "low" };
  if (v >= 2.5 && !/pro/.test(model)) return { thinkingBudget: 0 };
  return undefined;
}

function parseJson(text) {
  const t = text.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  try { return JSON.parse(t); } catch {}
  const m = t.match(/[[{][\s\S]*[\]}]/); // JSON inside extra words
  if (m) { try { return JSON.parse(m[0]); } catch {} }
  return null;
}

/* ---- one request: text + images (+ sound), JSON answer ---- */
export async function ask(key, { system, parts, json = true, history = [], tag = "" }) {
  if (isOpenRouter(key)) return askOR(key, { system, parts, json, history, tag });
  const images = parts.filter((p) => p.inlineData?.mimeType?.startsWith("image/")).length;
  const sound = parts.some((p) => p.inlineData?.mimeType?.startsWith("audio/"));
  const t0 = performance.now();
  const body = (thinking) => ({
    systemInstruction: system ? { parts: [{ text: system }] } : undefined,
    contents: [...history, { role: "user", parts }],
    generationConfig: {
      temperature: 0.4, maxOutputTokens: 4096,
      ...(json ? { responseMimeType: "application/json" } : {}),
      ...(thinking ? { thinkingConfig: thinking } : {}),
    },
  });
  let j, model = await pickModel(key);
  const once = async (m) => {
    const th = thinkingFor(m);
    try { return await call(key, `models/${m}:generateContent`, body(th)); }
    catch (e) {
      if (th && e.kind === "other" && /think/i.test(e.message)) { noThinking.add(m); return await call(key, `models/${m}:generateContent`, body(undefined)); }
      throw e;
    }
  };
  try {
    for (let tries = 0; ; tries++) {
      try { countUse(model); j = await once(model); break; }
      catch (e) {
        if (e.kind === "exhausted") markOut(model);
        if (!(e.kind === "busy" || e.kind === "exhausted") || tries >= 8) throw e;
        log({ tag, model, images, sound, ms: Math.round(performance.now() - t0), error: (e.kind === "busy" ? "overloaded" : "daily limit used up") + ", switching model" });
        model = await nextModel(key, model);
      }
    }
  } catch (e) {
    log({ tag, model, images, sound, ms: Math.round(performance.now() - t0), error: e.message });
    throw e;
  }
  const cand = j.candidates?.[0];
  const text = (cand?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("").trim();
  const finish = cand?.finishReason || (j.promptFeedback?.blockReason ? "BLOCKED " + j.promptFeedback.blockReason : "none");
  log({ tag, model, images, sound, ms: Math.round(performance.now() - t0), finish, reply: text.slice(0, 400) });
  if (!text && finish !== "STOP") throw new AIError("other", `The AI gave no answer (${finish}).`);
  if (!json) return text;
  const out = parseJson(text);
  if (Array.isArray(out)) return { events: out };
  return out || {};
}

export async function checkKey(key) {
  const k = key.trim();
  if (isOpenRouter(k)) { await orCall(k, "key"); return "OpenRouter, paid · " + OR_MODELS[0].replace(/^google\//, ""); }
  const model = await pickModel(k);
  return model;
}

/* ---- media helpers ---- */
const canvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
export function grabFrame(video, width = 640) {
  if (!video || !video.videoWidth) return null;
  const h = Math.round((video.videoHeight / video.videoWidth) * width);
  canvas.width = width; canvas.height = h;
  canvas.getContext("2d").drawImage(video, 0, 0, width, h);
  return { inlineData: { mimeType: "image/jpeg", data: canvas.toDataURL("image/jpeg", 0.75).split(",")[1] } };
}
export function audioPart(wavBase64) {
  return wavBase64 ? { inlineData: { mimeType: "audio/wav", data: wavBase64 } } : null;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function grabFrames(video, n = 6, gapMs = 350, width = 640) {
  const out = [];
  for (let k = 0; k < n; k++) { const f = grabFrame(video, width); if (f) out.push(f); if (k < n - 1) await sleep(gapMs); }
  return out;
}

// Gemini charges about the same (~1,070 tokens) for ANY picture, big or small. So several
// moments are put side by side in ONE picture: a 2x2 grid of frames numbered in time order.
const grid = typeof document !== "undefined" ? document.createElement("canvas") : null;
export async function grabGrid(video, { n = 4, gapMs = 330, cellW = 640, first = 1 } = {}) {
  if (!video || !video.videoWidth) return null;
  const cellH = Math.round((video.videoHeight / video.videoWidth) * cellW);
  const cols = 2, rows = Math.ceil(n / cols);
  grid.width = cols * cellW; grid.height = rows * cellH;
  const g = grid.getContext("2d");
  g.fillStyle = "#000"; g.fillRect(0, 0, grid.width, grid.height);
  for (let k = 0; k < n; k++) {
    const x = (k % cols) * cellW, y = Math.floor(k / cols) * cellH;
    g.drawImage(video, x, y, cellW, cellH);
    g.fillStyle = "rgba(0,0,0,.65)"; g.fillRect(x + 8, y + 8, 46, 40);
    g.fillStyle = "#fff"; g.font = "bold 30px sans-serif"; g.fillText(String(first + k), x + 18, y + 39);
    if (k < n - 1) await sleep(gapMs);
  }
  return { inlineData: { mimeType: "image/jpeg", data: grid.toDataURL("image/jpeg", 0.75).split(",")[1] } };
}

/* ---- what we ask the AI in each mode (the prompt's 3 modes) ---- */
const RULES = "Answer in simple, short English (max 15 words per item). Only report what you can really see or hear in the inputs; never invent things that are not there. If nothing worth telling is happening, return an empty answer.";

export function mode1Prompt({ translateGestures, captionsOn, recent }) {
  return {
    system: `You are 6th Sense, an assistant for a person who can't hear. You receive ONE picture made of 4 camera frames in a 2x2 grid, numbered 1 to 4 in time order (taken over about one second), and the last few seconds of sound around them. Use the order of the frames to understand movements. ${RULES}`,
    text: `Report, as JSON {"events":[{"kind":"danger"|"sound"|"gesture","text":"..."}]}:
- danger: anything dangerous for someone who can't hear (vehicle, alarm, siren, horn, someone shouting a warning, fast object).
- sound: important sounds and where they seem to come from (someone calling, knocking, doorbell, phone ringing, announcement, dog barking…).${captionsOn ? " Do NOT transcribe speech word by word: live captions already show it." : " If someone speaks, write what they say."}
${translateGestures ? "- gesture: EVERY time a person's hands are doing something meaningful in the pictures (waving, pointing, thumbs up, stop hand, come here, counting with fingers, sign language), say what it means in words. Hand signs count even if the person is close to the camera. If it looks like sign language but you can't read it fully, give your best reading and end it with \"(?)\"." : "- Do NOT report gestures (the user turned gesture translation off)."}
Already told the user recently (don't repeat unless it changed): ${recent.join(" | ") || "nothing"}.`,
  };
}

export function mode2Prompt({ recent }) {
  return {
    system: `You are 6th Sense, the eyes of a person who can't see or has poor vision. You receive one camera picture (pointing ahead of them) and the last few seconds of sound. What you write is read aloud in their earbuds. ${RULES}`,
    text: `Return JSON {"say":"...","danger":true|false}. "say" = the single most useful thing to tell them now: first any danger (obstacle, step, hole, vehicle, traffic light state, low branch, wet floor…) with its direction and distance in metres if you can tell; otherwise what is in front of them (people, doors, signs, text you can read). Use "" if nothing changed.
Already told them (don't repeat unless it changed): ${recent.join(" | ") || "nothing"}.`,
  };
}

export function mode3Prompt({ recent }) {
  return {
    system: `You are 6th Sense, for a person with no disability (or who doesn't understand sign language) talking with someone who uses sign language. You receive two pictures, each a 2x2 grid of camera frames; the frames are numbered 1 to 8 in time order (about two and a half seconds in all), and the sound. Follow the hand movements from frame to frame. ${RULES}`,
    text: `Return JSON {"signed":"...","language":"...","aware":"...","answer":{"text":"...","gestures":["..."]}}.
- signed: what the person in the pictures is signing or gesturing, translated into English (also simple gestures like waving = "Hello", thumbs up = "OK / good"). If they are clearly signing but you can't read it fully, give your best reading and end it with "(?)". "" only if nobody is making any sign.
- language: the sign language if you can tell (e.g. LSF, ASL, BSL), else "".
- aware: one short warning about danger around the user, else "".
- answer: only if "signed" is not empty: a short natural reply, and 1-4 simple steps describing how to sign that reply in the same sign language (hand shape, place, movement).
Already said (don't repeat unless it was signed again): ${recent.join(" | ") || "nothing"}.`,
  };
}

export function chatSystem({ modeName, sosReady, earbuds, recent }) {
  return `You are the AI chatbot inside 6th Sense, an app (with earbuds, a camera and a speaker) that helps people who can't hear, can't see, can't recognize danger, or don't understand sign language. The user is in ${modeName}. Modes: Mode 1 turns sounds and gestures into text in a hologram; Mode 2 turns the world and danger into sound in the earbuds; Mode 3 turns sign language into sound and helps answer (gestures to use, or the answer shown as a hologram). SOS: shake the phone or press the button to send a custom message and live location to a custom number (${sosReady ? "set up" : "not set up yet, in the SOS tab"}). Earbuds: ${earbuds ? "paired" : "not connected (the app only works with the earbuds in)"}. Recent things the app noticed: ${recent.join(" | ") || "none"}.
If a camera picture is attached, use it to answer questions about what is around the user. Answer in 1-3 short sentences, plain text, in the user's language. Never invent what you cannot see.`;
}

/* ================= OpenRouter (paid, pay-as-you-go; same Gemini models) =================
   Keys start with "sk-or-". Called straight from the phone, like Gemini. */
export const isOpenRouter = (key) => /^sk-or-/i.test((key || "").trim());
const OR = "https://openrouter.ai/api/v1";
// best first; OpenRouter moves to the next one by itself if a model is busy
export const OR_MODELS = ["google/gemini-3.8-flash", "google/gemini-3.6-flash", "google/gemini-3.5-flash-lite"];
let spent = 0; // dollars spent by this app since it was opened (from OpenRouter's own cost numbers)

async function orCall(key, path, body) {
  let r;
  try {
    r = await fetch(`${OR}/${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${key}`,
        "X-Title": "6th Sense",
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch { throw new AIError("network", "No internet connection to the AI."); }
  const j = await r.json().catch(() => ({}));
  const msg = j?.error?.message || (r.ok ? "" : `AI error ${r.status}`);
  if (!r.ok || j?.error) {
    if (r.status === 401 || r.status === 403) throw new AIError("key", "This OpenRouter key doesn't work. Check it in Settings.");
    if (r.status === 402) throw new AIError("credits", "Your OpenRouter balance is empty (or the key's credit limit is reached). Add credits at openrouter.ai.");
    if (r.status === 429) throw new AIError("quota", "Too many requests right now. Retrying in a moment…");
    if (r.status >= 500 || /overloaded|unavailable|high demand/i.test(msg)) throw new AIError("busy", msg);
    throw new AIError("other", msg);
  }
  return j;
}

function toContent(parts) {
  return parts.map((p) => {
    if (p.text != null) return { type: "text", text: p.text };
    const { mimeType, data } = p.inlineData || {};
    if (mimeType?.startsWith("image/")) return { type: "image_url", image_url: { url: `data:${mimeType};base64,${data}` } };
    if (mimeType?.startsWith("audio/")) return { type: "input_audio", input_audio: { data, format: "wav" } };
    return null;
  }).filter(Boolean);
}

async function askOR(key, { system, parts, json, history, tag }) {
  const images = parts.filter((p) => p.inlineData?.mimeType?.startsWith("image/")).length;
  const sound = parts.some((p) => p.inlineData?.mimeType?.startsWith("audio/"));
  const t0 = performance.now();
  const messages = [
    ...(system ? [{ role: "system", content: system }] : []),
    ...history.map((h) => ({ role: h.role === "model" ? "assistant" : "user", content: (h.parts || []).map((p) => p.text || "").join("") })),
    { role: "user", content: toContent(parts) },
  ];
  const body = (extras) => ({
    model: OR_MODELS[0], models: OR_MODELS, messages,
    max_tokens: 4096, temperature: 0.4, usage: { include: true },
    ...(extras ? { reasoning: { effort: "low" }, ...(json ? { response_format: { type: "json_object" } } : {}) } : {}),
  });
  let j;
  try {
    try { j = await orCall(key, "chat/completions", body(true)); }
    catch (e) {
      if (e.kind === "other" && /response_format|reasoning|json/i.test(e.message)) j = await orCall(key, "chat/completions", body(false));
      else throw e;
    }
  } catch (e) {
    log({ tag, model: OR_MODELS[0], images, sound, ms: Math.round(performance.now() - t0), error: e.message });
    throw e;
  }
  const ch = j.choices?.[0];
  const c = ch?.message?.content;
  const text = (Array.isArray(c) ? c.map((x) => x.text || "").join("") : c || "").trim();
  const cost = Number(j.usage?.cost);
  if (Number.isFinite(cost)) spent += cost;
  log({ tag, model: (j.model || OR_MODELS[0]).replace(/^google\//, ""), images, sound, ms: Math.round(performance.now() - t0),
    finish: ch?.finish_reason || "none", reply: text.slice(0, 400), cost: Number.isFinite(cost) ? cost : undefined });
  if (!text && ch?.finish_reason !== "stop") throw new AIError("other", `The AI gave no answer (${ch?.finish_reason || "none"}).`);
  if (!json) return text;
  const out = parseJson(text);
  if (Array.isArray(out)) return { events: out };
  return out || {};
}

async function orBalance(key) {
  try {
    const j = await orCall(key, "credits");
    const d = j.data || {};
    if (d.total_credits != null) return Math.max(0, d.total_credits - (d.total_usage || 0));
  } catch {}
  try {
    const j = await orCall(key, "key");
    const d = j.data || {};
    if (d.limit_remaining != null) return d.limit_remaining;
  } catch {}
  return null;
}

/* ---- what the live screen shows about the budget ---- */
export async function budgetText(key) {
  if (!key) return null;
  if (isOpenRouter(key)) {
    const b = await orBalance(key);
    const s = spent > 0 ? ` · this session $${spent.toFixed(3)}` : "";
    return b == null ? (s ? s.slice(3) : null) : `$${b.toFixed(2)} left${s}`;
  }
  const n = await remainingToday(key);
  return n == null ? null : `${n} free checks left today`;
}
