// Real AI: Google Gemini, called straight from the phone with the user's own API key
// (free key from Google AI Studio, saved only on this phone). Nothing goes through our server.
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
    if (r.status === 429) throw new AIError("quota", "The free AI limit was reached. Retrying in a moment…");
    if (/API_KEY|API key/i.test(reason + msg) || r.status === 401 || r.status === 403) throw new AIError("key", "This Gemini key doesn't work. Check it in Settings.");
    throw new AIError("other", msg);
  }
  return j;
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
export async function pickModel(key) {
  if (modelCache.has(key)) return modelCache.get(key);
  const p = (async () => {
    const j = await call(key, "models?pageSize=200");
    const ok = (j.models || []).filter((m) => (m.supportedGenerationMethods || []).includes("generateContent"));
    const best = ok.map((m) => [m.name, scoreModel(m.name)]).filter(([, s]) => s >= 0).sort((a, b) => b[1] - a[1])[0];
    if (!best) throw new AIError("other", "No Gemini model available for this key.");
    return best[0].replace(/^models\//, "");
  })();
  modelCache.set(key, p);
  p.catch(() => modelCache.delete(key));
  return p;
}

/* ---- one request: text + images (+ sound), JSON answer ---- */
export async function ask(key, { system, parts, json = true, history = [] }) {
  const model = await pickModel(key);
  const j = await call(key, `models/${model}:generateContent`, {
    systemInstruction: system ? { parts: [{ text: system }] } : undefined,
    contents: [...history, { role: "user", parts }],
    generationConfig: { temperature: 0.3, maxOutputTokens: 800, ...(json ? { responseMimeType: "application/json" } : {}) },
  });
  const text = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("").trim();
  if (!json) return text;
  try { return JSON.parse(text.replace(/^```(json)?|```$/g, "")); } catch { return {}; }
}

export async function checkKey(key) {
  const model = await pickModel(key.trim());
  return model;
}

/* ---- media helpers ---- */
const canvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
export function grabFrame(video, width = 512) {
  if (!video || !video.videoWidth) return null;
  const h = Math.round((video.videoHeight / video.videoWidth) * width);
  canvas.width = width; canvas.height = h;
  canvas.getContext("2d").drawImage(video, 0, 0, width, h);
  return { inlineData: { mimeType: "image/jpeg", data: canvas.toDataURL("image/jpeg", 0.6).split(",")[1] } };
}
export function audioPart(wavBase64) {
  return wavBase64 ? { inlineData: { mimeType: "audio/wav", data: wavBase64 } } : null;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function grabFrames(video, n = 6, gapMs = 330, width = 384) {
  const out = [];
  for (let k = 0; k < n; k++) { const f = grabFrame(video, width); if (f) out.push(f); if (k < n - 1) await sleep(gapMs); }
  return out;
}

/* ---- what we ask the AI in each mode (the prompt's 3 modes) ---- */
const RULES = "Answer in simple, short English (max 15 words per item). Only report what you can really see or hear in the inputs; never guess or invent. If nothing important or new is happening, return an empty list.";

export function mode1Prompt({ translateGestures, captionsOn, recent }) {
  return {
    system: `You are 6th Sense, an assistant for a person who can't hear. You receive one camera picture and the last few seconds of sound around them. ${RULES}`,
    text: `Report, as JSON {"events":[{"kind":"danger"|"sound"|"gesture","text":"..."}]}:
- danger: anything dangerous for someone who can't hear (vehicle, alarm, siren, horn, someone shouting a warning, fast object).
- sound: important sounds and where they seem to come from (someone calling, knocking, doorbell, phone ringing, announcement, dog barking…).${captionsOn ? " Do NOT transcribe speech word by word: live captions already show it." : " If someone speaks, write what they say."}
${translateGestures ? "- gesture: gestures or sign language from people in the picture, translated into words (waving, pointing, stop sign, thumbs up…)." : "- Do NOT report gestures (the user turned gesture translation off)."}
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
    system: `You are 6th Sense, for a person with no disability (or who doesn't understand sign language) talking with someone who uses sign language. You receive several camera pictures taken in order over about two seconds, and the sound. ${RULES}`,
    text: `Return JSON {"signed":"...","language":"...","aware":"...","answer":{"text":"...","gestures":["..."]}}.
- signed: the sentence the person in the pictures is signing, translated into English. "" if nobody is signing or you can't read it with confidence.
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
