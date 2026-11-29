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
export function useCamera(active) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [state, setState] = useState("idle"); // idle | on | denied | unavailable
  const [level, setLevel] = useState(0);       // 0..1 sound level from the camera's mic
  useEffect(() => {
    if (!active) return;
    let stop = false, raf = 0, ctx = null;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setState("unavailable"); return; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } }, audio: true,
        });
        if (stop) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play().catch(() => {}); }
        setState("on");
        if (stream.getAudioTracks().length) {
          ctx = new (window.AudioContext || window.webkitAudioContext)();
          const an = ctx.createAnalyser(); an.fftSize = 512;
          ctx.createMediaStreamSource(stream).connect(an);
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
      ctx?.close?.();
    };
  }, [active]);
  return { videoRef, state, level };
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
