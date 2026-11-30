import { useEffect, useRef, useState, useCallback } from "react";

/* ---------------- settings (saved on the phone) ---------------- */
const KEY = "sixth-sense-v1";
const DEFAULTS = {
  onboarded: false,
  mode: null,              // 1 | 2 | 3, chosen at the beginning
  translateGestures: true, // Mode 1 setting
  mode3Reply: "gestures",  // "gestures" | "hologram"  (Mode 3 setting)
  sosNumber: "",
  sosMessage: "I'm in distress and need help. This is my live location:",
  demoEarbuds: false,      // prototype: pretend earbuds are paired
  geminiKey: "",           // user's own free Gemini API key (real AI); stays on this phone
  captions: true,          // live captions of speech (phone's speech recognition)
};
export function useSettings() {
  const [s, setS] = useState(() => {
    try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return DEFAULTS; }
  });
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(s)); }, [s]);
  const update = useCallback((patch) => setS((p) => ({ ...p, ...patch })), []);
  const reset = useCallback(() => { localStorage.removeItem(KEY); setS(DEFAULTS); }, []);
  return [s, update, reset];
}

/* ---------------- earbuds ---------------- */
// Browsers can't read Bluetooth pairing directly. We look at the audio outputs the phone
// reports (names like "AirPods", "Buds", "Headphones" appear once audio permission is given).
const EARBUD_RE = /(bud|airpod|headphone|headset|earphone|ear|hands-free|bluetooth)/i;
export function useEarbuds(demo) {
  const [found, setFound] = useState(null); // device label or null
  const check = useCallback(async () => {
    try {
      const list = await navigator.mediaDevices?.enumerateDevices?.();
      const out = (list || []).filter((d) => d.kind === "audiooutput" || d.kind === "audioinput");
      const hit = out.find((d) => EARBUD_RE.test(d.label));
      setFound(hit ? hit.label : null);
      return !!hit;
    } catch { setFound(null); return false; }
  }, []);
  useEffect(() => {
    check();
    const md = navigator.mediaDevices;
    md?.addEventListener?.("devicechange", check);
    return () => md?.removeEventListener?.("devicechange", check);
  }, [check]);
  return { connected: demo || !!found, label: demo ? "Demo earbuds" : found, check };
}

/* ---------------- camera (+ the sound it records) ---------------- */
export function useCamera(active, facing = "environment") {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [state, setState] = useState("idle"); // idle | on | denied | unavailable
  const [level, setLevel] = useState(0);       // 0..1 sound level from the camera's mic
  const ring = useRef(null);                   // last few seconds of sound, 16 kHz mono
  useEffect(() => {
    if (!active) return;
    let stop = false, raf = 0, ctx = null;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setState("unavailable"); return; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing } }, audio: true,
        });
        if (stop) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play().catch(() => {}); }
        setState("on");
        if (stream.getAudioTracks().length) {
          ctx = new (window.AudioContext || window.webkitAudioContext)();
          const an = ctx.createAnalyser(); an.fftSize = 512;
          const src = ctx.createMediaStreamSource(stream);
          src.connect(an);
          ctx.resume?.().catch(() => {});
          // keep the last 4 s of sound so the AI can hear what happened
          try {
            const proc = ctx.createScriptProcessor(4096, 1, 1);
            const ratio = ctx.sampleRate / 16000, size = 16000 * 4;
            ring.current = { data: new Float32Array(size), pos: 0, filled: 0 };
            proc.onaudioprocess = (e) => {
              const inp = e.inputBuffer.getChannelData(0), r = ring.current; if (!r) return;
              for (let i = 0; i < inp.length / ratio; i++) {
                r.data[r.pos] = inp[Math.floor(i * ratio)];
                r.pos = (r.pos + 1) % size; if (r.filled < size) r.filled++;
              }
            };
            src.connect(proc); proc.connect(ctx.destination); // outputs silence
          } catch { ring.current = null; }
          const buf = new Uint8Array(an.fftSize);
          const tick = () => {
            an.getByteTimeDomainData(buf);
            let sum = 0; for (const v of buf) { const x = (v - 128) / 128; sum += x * x; }
            setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4));
            raf = requestAnimationFrame(tick);
          };
          tick();
        }
      } catch (e) {
        setState(e && (e.name === "NotAllowedError" || e.name === "SecurityError") ? "denied" : "unavailable");
      }
    })();
    return () => {
      stop = true; cancelAnimationFrame(raf);
      streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null;
      ctx?.close?.(); ring.current = null;
    };
  }, [active, facing]);
  const getWav = useCallback(() => ringToWav(ring.current), []);
  return { videoRef, state, level, getWav };
}

// last seconds of sound -> base64 WAV (16 kHz, 16-bit mono), a format the AI accepts
function ringToWav(r) {
  if (!r || r.filled < 8000) return null;
  const n = r.filled, size = r.data.length, start = (r.pos - n + size) % size;
  const buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const x = Math.max(-1, Math.min(1, r.data[(start + i) % size]));
    v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  const bytes = new Uint8Array(buf); let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/* ---------------- one camera picture (for the AI chatbot) ---------------- */
export async function snapshot() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.srcObject = stream;
    await v.play();
    for (let i = 0; i < 40 && !v.videoWidth; i++) await new Promise((r) => setTimeout(r, 50));
    await new Promise((r) => setTimeout(r, 400)); // let the exposure settle
    return { video: v, stop: () => stream.getTracks().forEach((t) => t.stop()) };
  } catch { return null; }
}

/* ---------------- live captions (speech recognition) ---------------- */
const SR = typeof window !== "undefined" ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
export const speechSupported = !!SR;
export function useCaptions(enabled, onFinal) {
  const cb = useRef(onFinal); cb.current = onFinal;
  const [state, setState] = useState(SR ? "idle" : "unsupported"); // idle | on | blocked | unsupported
  const [interim, setInterim] = useState("");
  useEffect(() => {
    if (!enabled || !SR) return;
    let alive = true, rec = null, fails = 0;
    const start = () => {
      if (!alive) return;
      rec = new SR();
      rec.continuous = true; rec.interimResults = true; rec.lang = navigator.language || "en-US";
      rec.onstart = () => setState("on");
      rec.onresult = (e) => {
        fails = 0; let tmp = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const t = e.results[i][0].transcript.trim();
          if (e.results[i].isFinal) { if (t) cb.current(t); } else tmp += t + " ";
        }
        setInterim(tmp.trim());
      };
      rec.onerror = (e) => {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") { alive = false; setState("blocked"); }
        else fails++;
      };
      rec.onend = () => { setInterim(""); if (alive && fails < 5) setTimeout(start, 300); else if (alive) setState("blocked"); };
      try { rec.start(); } catch { setState("blocked"); }
    };
    start();
    return () => { alive = false; try { rec?.abort(); } catch {} setInterim(""); setState("idle"); };
  }, [enabled]);
  return { state, interim };
}

// one sentence from the user's voice (Mode 3: their answer becomes a hologram)
export function listenOnce() {
  return new Promise((resolve) => {
    if (!SR) return resolve(null);
    const rec = new SR(); rec.lang = navigator.language || "en-US"; rec.interimResults = false;
    let done = false; const end = (t) => { if (!done) { done = true; resolve(t); } };
    rec.onresult = (e) => end(e.results[0][0].transcript.trim());
    rec.onerror = () => end(null); rec.onend = () => end(null);
    try { rec.start(); } catch { end(null); }
  });
}

export async function askCameraPermission() {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    s.getTracks().forEach((t) => t.stop());
    return "granted";
  } catch (e) {
    return e && e.name === "NotAllowedError" ? "denied" : "unavailable";
  }
}

/* ---------------- speaker ---------------- */
export function speak(text, { rate = 1 } = {}) {
  try {
    const synth = window.speechSynthesis; if (!synth) return false;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US"; u.rate = rate;
    synth.speak(u);
    return true;
  } catch { return false; }
}
export function stopSpeaking() { try { window.speechSynthesis?.cancel(); } catch {} }

/* ---------------- shake to send SOS ---------------- */
export function useShake(enabled, onShake) {
  const cb = useRef(onShake); cb.current = onShake;
  useEffect(() => {
    if (!enabled) return;
    let last = 0, hits = 0, windowStart = 0;
    const h = (e) => {
      const a = e.accelerationIncludingGravity || e.acceleration; if (!a) return;
      const g = Math.sqrt((a.x || 0) ** 2 + (a.y || 0) ** 2 + (a.z || 0) ** 2);
      const now = Date.now();
      if (g > 25) {
        if (now - windowStart > 1200) { windowStart = now; hits = 0; }
        hits++;
        if (hits >= 3 && now - last > 4000) { last = now; hits = 0; cb.current(); }
      }
    };
    window.addEventListener("devicemotion", h);
    return () => window.removeEventListener("devicemotion", h);
  }, [enabled]);
}
export async function askMotionPermission() {
  const D = window.DeviceMotionEvent;
  if (D && typeof D.requestPermission === "function") {
    try { return (await D.requestPermission()) === "granted"; } catch { return false; }
  }
  return "ondevicemotion" in window;
}

/* ---------------- live location ---------------- */
export function getLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  });
}
