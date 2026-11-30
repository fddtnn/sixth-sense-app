import { useEffect, useRef, useState, useCallback } from "react";
import {
  Ear, Eye, Hand, ShieldAlert, Camera, Volume2, Sparkles, ChevronRight, ChevronLeft, Check,
  Radio, MessageCircle, Settings as Cog, Bluetooth, Send, MapPin, Smartphone, Info, X, Mic, KeyRound, ExternalLink, SwitchCamera,
} from "lucide-react";
import {
  TAGLINE, REQUIREMENT, WHO_FOR, HOW, MODES, SOS, ABOUT, CONCLUSION,
} from "./content.js";
import { DEMO_EVENTS, chatReply } from "./demo.js";
import {
  useSettings, useEarbuds, useCamera, askCameraPermission, speak, stopSpeaking,
  useShake, askMotionPermission, getLocation, useCaptions, listenOnce, snapshot, speechSupported,
} from "./device.js";
import { ask, grabFrame, grabGrid, audioPart, mode1Prompt, mode2Prompt, mode3Prompt, chatSystem, checkKey, aiLog, onAiLog, budgetText, isOpenRouter } from "./ai.js";

const MODE_ICON = { 1: Ear, 2: Eye, 3: Hand };

/* ============================================================ shell */
export default function App() {
  const [s, update, reset] = useSettings();
  const earbuds = useEarbuds(s.demoEarbuds);
  const [stage, setStage] = useState(s.onboarded && s.mode ? "app" : "welcome");
  return (
    <div className="stage">
      <div className="phone">
        <StatusBar />
        {stage === "welcome" && <Welcome onNext={() => setStage("who")} />}
        {stage === "who" && <Who onBack={() => setStage("welcome")} onNext={() => setStage("how")} />}
        {stage === "how" && <How onBack={() => setStage("who")} onNext={() => setStage("pair")} />}
        {stage === "pair" && (
          <Pair earbuds={earbuds} s={s} update={update}
            onBack={() => setStage("how")} onNext={() => setStage("permissions")} />
        )}
        {stage === "permissions" && <Permissions onBack={() => setStage("pair")} onNext={() => setStage("mode")} />}
        {stage === "mode" && (
          <ModePick value={s.mode} onBack={() => setStage("permissions")}
            onPick={(m) => { update({ mode: m, onboarded: true }); setStage("app"); }} />
        )}
        {stage === "app" && <Main s={s} update={update} earbuds={earbuds}
          onRestart={() => { reset(); setStage("welcome"); }} />}
      </div>
      <aside className="credit">
        6th Sense · prototype · UI style based on “Hearing Support Tech Product App” by tubik (Dribbble)
      </aside>
    </div>
  );
}

function StatusBar() {
  const [t, setT] = useState(() => new Date());
  useEffect(() => { const i = setInterval(() => setT(new Date()), 30000); return () => clearInterval(i); }, []);
  return (
    <div className="statusbar" aria-hidden="true">
      <span>{t.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false })}</span>
      <span className="sb-icons"><i /><i /><i /><b /></span>
    </div>
  );
}

function TopBar({ title, onBack, right }) {
  return (
    <div className="topbar">
      {onBack ? <button className="icon-btn" onClick={onBack} aria-label="Back"><ChevronLeft size={20} /></button> : <span className="icon-btn ghost" />}
      <h2>{title}</h2>
      {right || <span className="icon-btn ghost" />}
    </div>
  );
}

function Dots({ n, i }) {
  return <div className="dots">{Array.from({ length: n }, (_, k) => <span key={k} className={k === i ? "on" : ""} />)}</div>;
}

/* ============================================================ onboarding */
function Welcome({ onNext }) {
  return (
    <div className="screen welcome">
      <div className="hero">
        <img src={import.meta.env.BASE_URL + "logo-6sense.webp"} alt="6 sense logo" onError={(e) => { e.currentTarget.style.display = "none"; }} />
        <span className="tag lime t1">EARBUDS + APP</span>
        <span className="tag purple t2">INCLUSIVE</span>
        {/* the 3 modes as small glowing badges: hear, see, sign */}
        <span className="orb lime o1" title="Mode 1"><Ear size={17} /></span>
        <span className="orb purple o2" title="Mode 2"><Eye size={17} /></span>
        <span className="orb lime o3" title="Mode 3"><Hand size={17} /></span>
      </div>
      <div className="welcome-copy">
        <span className="tag lime small">6TH SENSE</span>
        <h1>6th <em>Sense</em></h1>
        <p className="lead">{TAGLINE}</p>
        <p className="muted">It uses an app that only works when the earbuds are in your ears and paired with your smartphone.</p>
      </div>
      <div className="cta">
        <button className="btn lime" onClick={onNext}>Get started</button>
        <Dots n={6} i={0} />
      </div>
    </div>
  );
}

function Who({ onBack, onNext }) {
  const icons = { hear: Ear, see: Eye, danger: ShieldAlert, sign: Hand };
  return (
    <div className="screen">
      <TopBar title="6th Sense" onBack={onBack} />
      <div className="body">
        <h1 className="h-lg">Who is it <em>meant for?</em></h1>
        <p className="muted">The app is meant for:</p>
        <div className="list">
          {WHO_FOR.map((w) => {
            const I = icons[w.key];
            return (
              <div className="card row" key={w.key}>
                <span className="round lime-soft"><I size={20} /></span>
                <div><b>{w.title}</b>{w.note && <small>{w.note}</small>}</div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="cta"><button className="btn lime" onClick={onNext}>Next</button><Dots n={6} i={1} /></div>
    </div>
  );
}

function How({ onBack, onNext }) {
  return (
    <div className="screen">
      <TopBar title="6th Sense" onBack={onBack} />
      <div className="body">
        <h1 className="h-lg">How does it <em>help?</em></h1>
        <p className="lead">{HOW.has}</p>
        <div className="pipeline big">
          {[Camera, Sparkles, Volume2].map((I, k) => (
            <div className="pipe-step" key={k}>
              <span className={`round ${k === 1 ? "purple" : "lime"}`}><I size={20} /></span>
              <small>{HOW.steps[k]}</small>
            </div>
          ))}
        </div>
        <div className="card"><p>{HOW.captures}</p></div>
        <div className="card"><p>{HOW.projects}</p></div>
      </div>
      <div className="cta"><button className="btn lime" onClick={onNext}>Next</button><Dots n={6} i={2} /></div>
    </div>
  );
}

function EarbudPills({ connected }) {
  return (
    <div className="pills">
      <span className={`pill ${connected ? "on" : ""}`}>Left <i /> {connected ? "In ear" : "—"}</span>
      <span className={`pill ${connected ? "on" : ""}`}>Right <i /> {connected ? "In ear" : "—"}</span>
    </div>
  );
}

function Pair({ earbuds, s, update, onBack, onNext }) {
  const [checking, setChecking] = useState(false);
  const [msg, setMsg] = useState("");
  const check = async () => {
    setChecking(true); setMsg("");
    // device names only become visible after audio permission
    await askCameraPermission().catch(() => {});
    const ok = await earbuds.check();
    setChecking(false);
    setMsg(ok ? "" : "No earbuds found. Put them in your ears and pair them with your phone in Bluetooth settings, then check again.");
  };
  return (
    <div className="screen">
      <TopBar title="Earbuds" onBack={onBack} />
      <div className="body">
        <h1 className="h-lg">Put your <em>earbuds</em> in</h1>
        <EarbudPills connected={earbuds.connected} />
        <div className="buds-visual">
          <img src={import.meta.env.BASE_URL + "hero-earbuds.jpg"} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} />
          <div className={`ring ${earbuds.connected ? "ok" : ""}`}><Bluetooth size={28} /></div>
        </div>
        <p className="muted center">{REQUIREMENT}</p>
        {earbuds.connected && <p className="ok-line"><Check size={16} /> Paired: {earbuds.label}</p>}
        {msg && <p className="warn-line">{msg}</p>}
      </div>
      <div className="cta">
        {earbuds.connected
          ? <button className="btn lime" onClick={onNext}>Continue</button>
          : <button className="btn lime" onClick={check} disabled={checking}>{checking ? "Checking…" : "Check my earbuds"}</button>}
        {!earbuds.connected && (
          <button className="btn ghost" onClick={() => update({ demoEarbuds: true })}>Use demo earbuds (prototype)</button>
        )}
        <Dots n={6} i={3} />
      </div>
    </div>
  );
}

function Permissions({ onBack, onNext }) {
  const [cam, setCam] = useState("ask");
  const [spk, setSpk] = useState("ask");
  const allowCam = async () => setCam(await askCameraPermission());
  const allowSpk = () => { setSpk(speak("The speaker is ready.") ? "granted" : "unavailable"); };
  const Row = ({ icon: I, title, text, state, onAllow }) => (
    <div className="card row perm">
      <span className="round lime-soft"><I size={20} /></span>
      <div><b>{title}</b><small>{text}</small></div>
      {state === "granted" ? <span className="badge ok"><Check size={14} /> Allowed</span>
        : state === "denied" ? <span className="badge bad">Blocked</span>
        : state === "unavailable" ? <span className="badge bad">Not available</span>
        : <button className="btn mini lime" onClick={onAllow}>Allow</button>}
    </div>
  );
  return (
    <div className="screen">
      <TopBar title="Permissions" onBack={onBack} />
      <div className="body">
        <h1 className="h-lg">Allow camera <em>&amp; speaker</em></h1>
        <p className="muted">{HOW.permission}</p>
        <Row icon={Camera} title="Camera" text="Captures everything around you, live." state={cam} onAllow={allowCam} />
        <Row icon={Volume2} title="Speaker" text="Projects it as sound, or as a hologram." state={spk} onAllow={allowSpk} />
        {cam === "denied" && <p className="warn-line">The camera was blocked. Allow it in your browser's site settings, then tap Allow again.</p>}
        {cam === "unavailable" && <p className="warn-line">This device has no camera. You can still try the app (prototype).</p>}
      </div>
      <div className="cta">
        <button className="btn lime" onClick={onNext} disabled={!(cam === "granted" || cam === "unavailable") || spk !== "granted"}>Continue</button>
        <Dots n={6} i={4} />
      </div>
    </div>
  );
}

function ModeCard({ m, selected, onClick }) {
  const I = MODE_ICON[m.id];
  return (
    <button className={`card mode ${selected ? "sel" : ""}`} onClick={onClick}>
      <div className="mode-head">
        <span className={`round ${m.id === 3 ? "purple" : "lime"}`}><I size={20} /></span>
        <div><small className="mono">{m.name.toUpperCase()} · {m.output.toUpperCase()}</small><b>{m.title}</b></div>
        {selected && <Check className="sel-check" size={18} />}
      </div>
      <p>{m.desc}</p>
      <small className="note">{m.note}</small>
    </button>
  );
}

function ModePick({ value, onPick, onBack }) {
  const [sel, setSel] = useState(value || 1);
  return (
    <div className="screen">
      <TopBar title="Choose your mode" onBack={onBack} />
      <div className="body">
        <h1 className="h-lg">There are <em>3 modes</em></h1>
        {[1, 2, 3].map((k) => <ModeCard key={k} m={MODES[k]} selected={sel === k} onClick={() => setSel(k)} />)}
      </div>
      <div className="cta"><button className="btn lime" onClick={() => onPick(sel)}>Start {MODES[sel].name}</button><Dots n={6} i={5} /></div>
    </div>
  );
}

/* ============================================================ main app */
function Main({ s, update, earbuds, onRestart }) {
  const [tab, setTab] = useState("live");
  const [lastEvent, setLastEvent] = useState("");
  const [sosFlash, setSosFlash] = useState(null);
  const sendSOS = useSOS(s, setSosFlash);
  useShake(!!s.sosNumber, sendSOS);
  const tabs = [
    { id: "live", icon: Radio, label: "Live" },
    { id: "chat", icon: MessageCircle, label: "AI chat" },
    { id: "sos", icon: ShieldAlert, label: "SOS" },
    { id: "settings", icon: Cog, label: "Settings" },
  ];
  return (
    <div className="screen main">
      {tab === "live" && <Live s={s} earbuds={earbuds} onEvent={setLastEvent} />}
      {tab === "chat" && <Chat s={s} earbuds={earbuds} lastEvent={lastEvent} />}
      {tab === "sos" && <SosScreen s={s} update={update} onSend={sendSOS} />}
      {tab === "settings" && <SettingsScreen s={s} update={update} earbuds={earbuds} onRestart={onRestart} />}
      {sosFlash && <SosSent info={sosFlash} onClose={() => setSosFlash(null)} />}
      <nav className="tabbar">
        {tabs.map(({ id, icon: I, label }) => (
          <button key={id} className={`tab ${tab === id ? "on" : ""} ${id === "sos" ? "sos" : ""}`} onClick={() => setTab(id)} aria-label={label}>
            <span><I size={20} /></span><small>{label}</small>
          </button>
        ))}
      </nav>
    </div>
  );
}

/* ---------------- Live ---------------- */
function Live({ s, earbuds, onEvent }) {
  const mode = MODES[s.mode];
  const ModeIcon = MODE_ICON[s.mode];
  const active = earbuds.connected;
  const realAI = !!s.geminiKey;
  const [facing, setFacing] = useState("environment");
  const { videoRef, state, level, getWav } = useCamera(active, facing);
  const [lastCheck, setLastCheck] = useState(null); // { at, found }
  const [left, setLeft] = useState(null);           // budget: free checks left today, or money left
  const [events, setEvents] = useState([]);
  const [step, setStep] = useState(-1);         // pipeline highlight 0..2
  const [reply, setReply] = useState(null);     // Mode 3 answer helper
  const [holo, setHolo] = useState(null);       // Mode 3 hologram for the other person
  const [aiStatus, setAiStatus] = useState(null); // null | "thinking" | { error, kind }
  const idx = useRef(0);
  const lastLoud = useRef(0);
  const recent = useRef([]);

  const push = useCallback((ev) => {
    setEvents((p) => [{ ...ev, id: Math.random(), at: new Date() }, ...p].slice(0, 6));
    recent.current = [ev.text, ...recent.current].slice(0, 6);
    onEvent(ev.text);
    setStep(0); setTimeout(() => setStep(1), 450); setTimeout(() => setStep(2), 900); setTimeout(() => setStep(-1), 1800);
    if (s.mode === 2) speak(ev.text);
    if (s.mode === 3) {
      if (ev.kind === "sign") { speak(`They signed: ${ev.text}`); setReply(ev.answer || null); }
      else speak(ev.text);
    }
  }, [s.mode, onEvent]);

  // start clean when the mode or the AI changes
  useEffect(() => { setEvents([]); setReply(null); setHolo(null); idx.current = 0; recent.current = []; setAiStatus(null); }, [active, s.mode, realAI]);

  // REAL: live captions of what people say (Mode 1)
  const captions = useCaptions(active && s.mode === 1 && s.captions,
    (t) => push({ kind: "speech", text: t, real: true }));
  const captionsOn = useRef(false); captionsOn.current = captions.state === "on";

  // REAL AI: when something moves or makes a sound (and at most every 6-8 s), the camera
  // pictures + the last seconds of sound go to Gemini. Saves the free daily budget.
  const askNow = useRef(false);
  const levelRef = useRef(0); levelRef.current = level;
  useEffect(() => {
    if (!active || !realAI || state !== "on") return;
    let alive = true, busy = false, stopped = false, lastCall = 0, prev = null, peak = 0;
    const key = s.geminiKey.trim();
    const paid = isOpenRouter(key);
    const minGap = paid ? (s.mode === 3 ? 4000 : 5000) : (s.mode === 3 ? 6000 : 8000);
    const small = document.createElement("canvas"); small.width = 32; small.height = 24;
    const sctx = small.getContext("2d", { willReadFrequently: true });
    const motion = () => {
      const v = videoRef.current; if (!v?.videoWidth) return 0;
      sctx.drawImage(v, 0, 0, 32, 24);
      const d = sctx.getImageData(0, 0, 32, 24).data, g = new Uint8Array(768);
      let diff = 0;
      for (let i = 0; i < 768; i++) { g[i] = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3; if (prev) diff += Math.abs(g[i] - prev[i]); }
      prev = g; return diff / 768;
    };
    budgetText(key).then((n) => alive && setLeft(n));
    const run = async () => {
      busy = true;
      try {
        setAiStatus("thinking");
        const v = videoRef.current;
        if (s.mode === 1) {
          const p = mode1Prompt({ translateGestures: s.translateGestures, captionsOn: captionsOn.current, recent: recent.current });
          const frames = s.translateGestures ? [await grabGrid(v, { n: 4, gapMs: 330 })] : [grabFrame(v)];
          const r = await ask(key, { tag: "Mode 1", system: p.system, parts: [{ text: p.text }, ...frames, audioPart(getWav())].filter(Boolean) });
          if (!alive) return;
          let found = 0;
          for (const e of (Array.isArray(r.events) ? r.events : []).slice(0, 3)) {
            const kind = String(e?.kind || "").toLowerCase();
            if (!e?.text || !["danger", "sound", "gesture"].includes(kind)) continue;
            if (kind === "gesture" && !s.translateGestures) continue;
            push({ kind, text: String(e.text), ai: true }); found++;
          }
          setLastCheck({ at: Date.now(), found });
        } else if (s.mode === 2) {
          const p = mode2Prompt({ recent: recent.current });
          const r = await ask(key, { tag: "Mode 2", system: p.system, parts: [{ text: p.text }, grabFrame(v), audioPart(getWav())].filter(Boolean) });
          if (!alive) return;
          if (r.say) push({ kind: r.danger ? "danger" : "info", text: String(r.say), ai: true });
          setLastCheck({ at: Date.now(), found: r.say ? 1 : 0 });
        } else {
          const frames = [await grabGrid(v, { n: 4, gapMs: 320, first: 1 }), await grabGrid(v, { n: 4, gapMs: 320, first: 5 })];
          const p = mode3Prompt({ recent: recent.current });
          const r = await ask(key, { tag: "Mode 3", system: p.system, parts: [{ text: p.text }, ...frames, audioPart(getWav())].filter(Boolean) });
          if (!alive) return;
          setLastCheck({ at: Date.now(), found: r.signed || r.aware ? 1 : 0 });
          if (r.signed) {
            const a = r.answer && r.answer.text ? { text: String(r.answer.text), gestures: (Array.isArray(r.answer.gestures) ? r.answer.gestures : []).map(String).slice(0, 4) } : null;
            push({ kind: "sign", text: String(r.signed), language: r.language || "", answer: a, ai: true });
          } else if (r.aware) push({ kind: "aware", text: String(r.aware), ai: true });
        }
        setAiStatus(null);
      } catch (e) {
        if (!alive) return;
        setAiStatus({ error: e.message, kind: e.kind });
        if (e.kind === "key" || e.kind === "daily" || e.kind === "credits") stopped = true;   // wait for a new key / tomorrow
        if (e.kind === "quota") lastCall = Date.now() + 15000;        // per-minute limit: pause a bit
      } finally {
        busy = false;
        budgetText(key).then((n) => alive && setLeft(n));
      }
    };
    const iv = setInterval(() => {
      if (!alive || busy || stopped || document.hidden) return;
      const mv = motion();
      peak = Math.max(peak, levelRef.current);
      const now = Date.now();
      const changed = lastCall === 0 || mv > 9 || peak > 0.3;
      if (askNow.current || (changed && now - lastCall >= minGap)) {
        askNow.current = false; lastCall = now; peak = 0; run();
      }
    }, 700);
    return () => { alive = false; clearInterval(iv); stopSpeaking(); };
  }, [active, realAI, state, s.mode, s.translateGestures, s.geminiKey, push, getWav, videoRef, facing]);

  // DEMO (no AI key yet): example interpretations every few seconds
  useEffect(() => {
    if (!active || realAI) return;
    const list = DEMO_EVENTS[s.mode].filter((e) => !(s.mode === 1 && e.kind === "gesture" && !s.translateGestures));
    const tick = () => { push(list[idx.current % list.length]); idx.current++; };
    const first = setTimeout(tick, 1500);
    const iv = setInterval(tick, s.mode === 3 ? 9000 : 6500);
    return () => { clearTimeout(first); clearInterval(iv); stopSpeaking(); };
  }, [active, realAI, s.mode, s.translateGestures, push]);

  // REAL: a loud sound picked up by the camera's microphone (Mode 1)
  useEffect(() => {
    if (s.mode !== 1 || level < 0.55) return;
    const now = Date.now();
    if (now - lastLoud.current < 5000) return;
    lastLoud.current = now;
    push({ kind: "danger", text: "A loud sound just happened near you.", real: true });
  }, [level, s.mode, push]);

  if (!active) {
    return (
      <div className="live locked">
        <EarbudPills connected={false} />
        <div className="lock-card">
          <span className="ring"><Bluetooth size={28} /></span>
          <h2>Earbuds not connected</h2>
          <p className="muted">{REQUIREMENT}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="live">
      <video ref={videoRef} className={`cam ${facing === "user" ? "mirror" : ""}`} playsInline muted />
      <button className="flip-btn" aria-label="Switch camera" title="Switch between back and front camera"
        onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))}><SwitchCamera size={18} /></button>
      {state !== "on" && (
        <div className="cam-fallback">
          <Camera size={32} />
          <p>{state === "denied" ? "Camera blocked. Allow it in your browser settings." : state === "unavailable" ? "No camera found on this device." : "Starting camera…"}</p>
        </div>
      )}
      <div className="live-top">
        <EarbudPills connected />
        <div className="mode-chip"><ModeIcon size={14} /> {mode.name} · {mode.output}</div>
      </div>

      <div className="live-bottom">
        <div className="pipeline">
          {[Camera, Sparkles, Volume2].map((I, k) => (
            <div key={k} className={`pipe-step ${step === k || (k === 1 && aiStatus === "thinking") ? "hot" : ""}`}>
              <span className="round small"><I size={14} /></span><small>{["Records", "Translates", "Projects"][k]}</small>
            </div>
          ))}
          {realAI
            ? <span className="live-chip" title="Real AI: Google Gemini">LIVE AI</span>
            : <span className="demo-chip" title="Example interpretations: add a Gemini key in Settings">DEMO AI</span>}
        </div>
        {!realAI && <p className="ai-note">Examples only. Add your free Gemini key in Settings to turn on the real AI.</p>}
        {aiStatus?.error && <p className={`ai-note ${aiStatus.kind === "key" ? "bad" : ""}`}>{aiStatus.error}</p>}
        {realAI && !["daily", "key", "credits"].includes(aiStatus?.kind) && (
          <div className="ai-row">
            {!aiStatus?.error && <AiHeartbeat last={lastCheck} thinking={aiStatus === "thinking"} facing={facing} left={left} />}
            <button className="btn mini ghost" onClick={() => { askNow.current = true; }} disabled={aiStatus === "thinking"}><Sparkles size={12} /> Check now</button>
          </div>
        )}

        {s.mode === 1 && <Hologram events={events} level={level} interim={captions.interim} captions={s.captions ? captions.state : "off"} />}
        {s.mode === 2 && <SoundOut events={events} />}
        {s.mode === 3 && (
          <Mode3Out events={events} reply={reply} replyStyle={s.mode3Reply}
            onShowHolo={(t) => setHolo(t)} />
        )}
      </div>
      {holo && <HoloForOther text={holo} onClose={() => setHolo(null)} />}
    </div>
  );
}

function AiHeartbeat({ last, thinking, facing, left }) {
  const [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(i); }, []);
  const ago = last ? Math.max(0, Math.round((Date.now() - last.at) / 1000)) : null;
  return (
    <p className="ai-note">
      {thinking ? "AI is looking…" : last ? `AI checked ${ago}s ago · ${last.found ? "found something" : "nothing new"}` : "AI starting…"}
      {!thinking && last && ago > 9 ? " · waiting for movement or sound" : ""}
      {left ? ` · ${left}` : ""}
      {" · "}{facing === "user" ? "front camera" : "back camera"}
    </p>
  );
}

function Hologram({ events, level, interim, captions }) {
  const kindName = { gesture: "Gesture", danger: "Danger", speech: "Speech", sound: "Sound" };
  return (
    <div className="holo">
      <div className="holo-head">
        <span className="mono">HOLOGRAM · TEXT</span>
        {captions === "on" && <span className="cc on">CC</span>}
        {(captions === "blocked" || captions === "unsupported") && <span className="cc" title="Live captions aren't available in this browser">CC off</span>}
        <Meter level={level} />
      </div>
      {interim && <p className="holo-line interim"><span className="kind">Speech</span>{interim}…</p>}
      {events.length === 0 && !interim && <p className="holo-line dim">Listening and watching…</p>}
      {events.slice(0, interim ? 2 : 3).map((e, k) => (
        <p key={e.id} className={`holo-line ${k === 0 && !interim ? "new" : "old"} ${e.kind}`}>
          <span className="kind">{kindName[e.kind] || "Sound"}</span>
          {e.text}
          {e.real && <span className="real">{e.kind === "speech" ? "live captions" : "live mic"}</span>}
        </p>
      ))}
    </div>
  );
}

function Meter({ level }) {
  return <span className="meter" aria-label="sound level">{[0, 1, 2, 3, 4].map((k) => <i key={k} className={level > k * 0.15 + 0.05 ? "on" : ""} />)}</span>;
}

function SoundOut({ events }) {
  const e = events[0];
  return (
    <div className="card sound">
      <div className="wave">{Array.from({ length: 28 }, (_, k) => <i key={k} style={{ animationDelay: `${(k % 7) * 0.09}s` }} className={e ? "play" : ""} />)}</div>
      <div className="sound-text">
        <span className="mono">SPEAKING IN YOUR EARBUDS</span>
        <p className={e?.kind === "danger" ? "danger" : ""}>{e ? e.text : "Looking around you…"}</p>
        {e && <button className="btn mini ghost" onClick={() => speak(e.text)}><Volume2 size={14} /> Repeat</button>}
      </div>
    </div>
  );
}

function Mode3Out({ events, reply, replyStyle, onShowHolo }) {
  const e = events[0];
  const [typing, setTyping] = useState(false);
  const [txt, setTxt] = useState("");
  const [listening, setListening] = useState(false);
  const sayIt = async () => {
    setListening(true);
    const t = await listenOnce();
    setListening(false);
    if (t) onShowHolo(t); else setTyping(true);
  };
  return (
    <div className="m3">
      <div className="card">
        <span className="mono">{e?.kind === "sign" ? `SIGN LANGUAGE${e.language ? " (" + e.language + ")" : ""} → SOUND` : "AROUND YOU"}</span>
        <p className="big-q">{e ? (e.kind === "sign" ? `“${e.text}”` : e.text) : "Watching for sign language…"}</p>
      </div>
      {reply && e?.kind === "sign" && replyStyle === "gestures" && (
        <div className="card answer">
          <span className="mono">ANSWER WITH THESE GESTURES · “{reply.text}”</span>
          <ol>{reply.gestures.map((g, k) => <li key={k}><Hand size={14} /> {g}</li>)}</ol>
        </div>
      )}
      {replyStyle === "hologram" && (
        <div className="m3-holo">
          {reply && e?.kind === "sign" && (
            <button className="btn purple" onClick={() => onShowHolo(reply.text)}>
              Show “{reply.text}” as a hologram for them
            </button>
          )}
          {typing ? (
            <form className="composer inline" onSubmit={(ev) => { ev.preventDefault(); if (txt.trim()) { onShowHolo(txt.trim()); setTxt(""); setTyping(false); } }}>
              <input autoFocus value={txt} onChange={(ev) => setTxt(ev.target.value)} placeholder="Type your answer…" aria-label="Your answer" />
              <button className="round lime" aria-label="Project"><Send size={16} /></button>
            </form>
          ) : (
            <div className="row-btns">
              {speechSupported && <button className="btn mini ghost" onClick={sayIt} disabled={listening}><Mic size={14} /> {listening ? "Listening…" : "Say my answer"}</button>}
              <button className="btn mini ghost" onClick={() => setTyping(true)}>Type my answer</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function HoloForOther({ text, onClose }) {
  return (
    <div className="holo-full" onClick={onClose}>
      <span className="mono">HOLOGRAM FOR THE OTHER PERSON</span>
      <p>{text}</p>
      <small>Tap to close</small>
    </div>
  );
}

/* ---------------- AI chat ---------------- */
const VISUAL_Q = /(around|see|front|look|describe|read|what is (this|that)|where|danger|colou?r|who|qu.est-ce|devant|vois)/i;
function Chat({ s, earbuds, lastEvent }) {
  const realAI = !!s.geminiKey;
  const [msgs, setMsgs] = useState([{ me: false, t: "Hi! I'm the 6th Sense AI chatbot. Ask me what's around you, or how a mode works." }]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);
  const ask_ = async (text) => {
    const t = (text ?? q).trim(); if (!t || busy) return;
    setQ("");
    const ctx = { lastEvent, modeName: MODES[s.mode].name, sosReady: !!s.sosNumber, earbuds: earbuds.connected };
    if (!realAI) {
      const r = chatReply(t, ctx);
      setMsgs((m) => [...m, { me: true, t }, { me: false, t: r }]);
      if (s.mode === 2) speak(r);
      return;
    }
    setMsgs((m) => [...m, { me: true, t }]);
    setBusy(true);
    let r;
    try {
      const parts = [{ text: t }];
      let cam = null;
      if (VISUAL_Q.test(t)) { cam = await snapshot(); const f = cam && grabFrame(cam.video, 640); cam?.stop(); if (f) parts.push(f); }
      const history = msgs.slice(1).slice(-8).map((m) => ({ role: m.me ? "user" : "model", parts: [{ text: m.t }] }));
      r = await ask(s.geminiKey.trim(), { tag: "Chat", system: chatSystem({ ...ctx, recent: lastEvent ? [lastEvent] : [] }), parts, history, json: false });
      if (!r) r = "Sorry, I couldn't answer that. Try again.";
    } catch (e) { r = e.message; }
    setBusy(false);
    setMsgs((m) => [...m, { me: false, t: r }]);
    if (s.mode === 2) speak(r);
  };
  return (
    <div className="chat">
      <TopBar title="AI chatbot" right={realAI ? <span className="live-chip">LIVE AI</span> : <span className="demo-chip">DEMO</span>} />
      <div className="msgs">
        {msgs.map((m, k) => <div key={k} className={`msg ${m.me ? "me" : ""}`}>{m.t}</div>)}
        {busy && <div className="msg typing">Thinking…</div>}
        {!realAI && <p className="ai-note">Demo answers. Add your free Gemini key in Settings for real answers (it can also look through the camera).</p>}
        <div ref={endRef} />
      </div>
      <div className="quick">
        {["What's around me?", "Repeat the last alert", "How do gestures work?"].map((x) => (
          <button key={x} className="chip" onClick={() => ask_(x)}>{x}</button>
        ))}
      </div>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); ask_(); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask the AI…" aria-label="Message" />
        <button className="round lime" aria-label="Send" disabled={busy}><Send size={18} /></button>
      </form>
    </div>
  );
}

/* ---------------- SOS ---------------- */
function useSOS(s, setFlash) {
  return useCallback(async () => {
    if (!s.sosNumber) { setFlash({ error: "Add an emergency number first (SOS tab)." }); return; }
    const loc = await getLocation();
    const link = loc ? `https://maps.google.com/?q=${loc.lat.toFixed(6)},${loc.lng.toFixed(6)}` : "(location unavailable)";
    const body = `${s.sosMessage} ${link}`;
    setFlash({ number: s.sosNumber, body, loc });
    const sep = /iPhone|iPad|Mac/i.test(navigator.userAgent) ? "&" : "?";
    window.location.href = `sms:${encodeURIComponent(s.sosNumber)}${sep}body=${encodeURIComponent(body)}`;
  }, [s.sosNumber, s.sosMessage, setFlash]);
}

function SosScreen({ s, update, onSend }) {
  const [motion, setMotion] = useState(null);
  return (
    <div className="sos">
      <TopBar title="SOS" />
      <div className="body">
        <p className="muted">{SOS.intro}</p>
        <label className="field"><span>Emergency number</span>
          <input type="tel" inputMode="tel" placeholder="+33 6 12 34 56 78" value={s.sosNumber}
            onChange={(e) => update({ sosNumber: e.target.value })} />
        </label>
        <label className="field"><span>Message</span>
          <textarea rows={3} value={s.sosMessage} onChange={(e) => update({ sosMessage: e.target.value })} />
        </label>
        <button className="sos-btn" onClick={onSend} disabled={!s.sosNumber}>
          <span>SOS</span><small>Press to send</small>
        </button>
        <div className="card row">
          <span className="round lime-soft"><Smartphone size={20} /></span>
          <div><b>Shake the phone</b><small>{s.sosNumber ? "Shaking sends the SOS too." : "Add a number to turn on shake to send."}</small></div>
          {motion === null && <button className="btn mini lime" onClick={async () => setMotion(await askMotionPermission())}>Enable</button>}
          {motion === true && <span className="badge ok"><Check size={14} /> On</span>}
          {motion === false && <span className="badge bad">Not available</span>}
        </div>
      </div>
    </div>
  );
}

function SosSent({ info, onClose }) {
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <button className="icon-btn close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        {info.error ? (<><h2>SOS not sent</h2><p className="muted">{info.error}</p></>) : (
          <>
            <span className="round purple big"><Send size={22} /></span>
            <h2>SOS ready for {info.number}</h2>
            <p className="muted">Your messages app opens with the message and your live location.</p>
            <div className="card"><p className="mono-sm">{info.body}</p></div>
            {info.loc && <p className="ok-line"><MapPin size={16} /> Location found (±{Math.round(info.loc.acc)} m)</p>}
          </>
        )}
      </div>
    </div>
  );
}

/* ---------------- Settings ---------------- */
function Toggle({ on, onChange, label }) {
  return <button role="switch" aria-checked={on} aria-label={label} className={`toggle ${on ? "on" : ""}`} onClick={() => onChange(!on)}><i /></button>;
}

function AIKeyCard({ s, update }) {
  const [draft, setDraft] = useState(s.geminiKey);
  const [test, setTest] = useState(null); // null | "…" | { ok, text }
  const save = async (given) => {
    const k = (typeof given === "string" ? given : draft).trim();
    if (!k) { update({ geminiKey: "" }); setTest(null); return; }
    setTest("…");
    try { const m = await checkKey(k); update({ geminiKey: k }); setTest({ ok: true, text: `Real AI is on (${m}).` }); }
    catch (e) { setTest({ ok: false, text: e.message }); }
  };
  return (
    <div className="card keycard">
      <div className="row">
        <span className="round lime-soft"><KeyRound size={20} /></span>
        <div><b>{s.geminiKey ? `Real AI is on${isOpenRouter(s.geminiKey) ? " · OpenRouter (paid)" : " · Gemini (free)"}` : "Real AI is off (demo examples)"}</b>
          <small>The AI understands the camera and the sound. Paste a free Gemini key (Google AI Studio, about 100 checks a day) or a paid OpenRouter key (starts with sk-or-). It's saved only on this phone and sent only to that service.</small></div>
      </div>
      <input type="password" autoComplete="off" spellCheck={false} placeholder="Gemini or OpenRouter key" aria-label="Gemini API key"
        value={draft} onChange={(e) => { setDraft(e.target.value); setTest(null); }}
        onPaste={(e) => { const t = e.clipboardData.getData("text").trim(); if (t) { e.preventDefault(); setDraft(t); setTimeout(() => save(t), 0); } }} />
      {draft.trim() && draft.trim() !== s.geminiKey && test === null && <p className="ai-note bad">Not saved yet: press “Save &amp; test”.</p>}
      <div className="row-btns">
        <button className="btn mini lime" onClick={save} disabled={test === "…"}>{test === "…" ? "Checking…" : "Save & test"}</button>
        {s.geminiKey && <button className="btn mini ghost" onClick={() => { setDraft(""); update({ geminiKey: "" }); setTest(null); }}>Remove</button>}
        <a className="btn mini ghost" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Free Gemini key <ExternalLink size={12} /></a>
        <a className="btn mini ghost" href="https://openrouter.ai/settings/keys" target="_blank" rel="noreferrer">OpenRouter key <ExternalLink size={12} /></a>
      </div>
      {test && test !== "…" && <p className={`ai-note ${test.ok ? "ok" : "bad"}`}>{test.text}</p>}
      {s.geminiKey && <AiLogView />}
    </div>
  );
}

function AiLogView() {
  const [open, setOpen] = useState(false);
  const [, setN] = useState(0);
  useEffect(() => onAiLog(() => setN((x) => x + 1)), []);
  return (
    <div className="ailog">
      <button className="btn mini ghost" onClick={() => setOpen((o) => !o)}>{open ? "Hide" : "Show"} AI log ({aiLog.length})</button>
      {open && (aiLog.length === 0 ? <p className="ai-note">No AI calls yet. Open Live for a few seconds.</p> :
        aiLog.map((e, k) => (
          <div key={k} className="ailog-row">
            <small className="mono">{e.at.toLocaleTimeString()} · {e.tag} · {e.model} · {e.images} pic{e.sound ? " + sound" : ""} · {e.ms} ms{e.finish ? " · " + e.finish : ""}{e.cost != null ? ` · $${e.cost.toFixed(4)}` : ""}</small>
            <code className={e.error ? "bad" : ""}>{e.error || e.reply || "(empty answer)"}</code>
          </div>
        )))}
    </div>
  );
}

function SettingsScreen({ s, update, earbuds, onRestart }) {
  const [about, setAbout] = useState(false);
  if (about) return <About onBack={() => setAbout(false)} />;
  return (
    <div className="settings">
      <TopBar title="Settings" />
      <div className="body">
        <span className="mono label">AI (GOOGLE GEMINI)</span>
        <AIKeyCard s={s} update={update} />

        <span className="mono label">MODE</span>
        <div className="seg">
          {[1, 2, 3].map((k) => {
            const I = MODE_ICON[k];
            return <button key={k} className={s.mode === k ? "on" : ""} onClick={() => update({ mode: k })}><I size={16} /> {MODES[k].name}</button>;
          })}
        </div>
        <p className="muted small">{MODES[s.mode].title}: {MODES[s.mode].output}.</p>

        <span className="mono label">MODE 1</span>
        <div className="card row">
          <div><b>Translate gestures</b><small>If you don't want gestures to be translated, turn this off.</small></div>
          <Toggle on={s.translateGestures} onChange={(v) => update({ translateGestures: v })} label="Translate gestures" />
        </div>
        <div className="card row">
          <div><b>Live captions</b><small>{speechSupported ? "Shows what people say, word by word (your phone's speech recognition)." : "Not available in this browser. The AI still reports important sounds."}</small></div>
          <Toggle on={s.captions} onChange={(v) => update({ captions: v })} label="Live captions" />
        </div>

        <span className="mono label">MODE 3 · HOW TO ANSWER</span>
        <div className="seg two">
          <button className={s.mode3Reply === "gestures" ? "on" : ""} onClick={() => update({ mode3Reply: "gestures" })}><Hand size={16} /> Tell me the gestures</button>
          <button className={s.mode3Reply === "hologram" ? "on" : ""} onClick={() => update({ mode3Reply: "hologram" })}><Sparkles size={16} /> Hologram for them</button>
        </div>

        <span className="mono label">EARBUDS</span>
        <div className="card row">
          <span className="round lime-soft"><Bluetooth size={20} /></span>
          <div><b>{earbuds.connected ? "Paired and in your ears" : "Not connected"}</b><small>{earbuds.label || "Pair them in your phone's Bluetooth settings."}</small></div>
          <button className="btn mini ghost" onClick={earbuds.check}>Check</button>
        </div>
        <div className="card row">
          <div><b>Demo earbuds</b><small>Prototype only: pretend the earbuds are paired.</small></div>
          <Toggle on={s.demoEarbuds} onChange={(v) => update({ demoEarbuds: v })} label="Demo earbuds" />
        </div>

        <span className="mono label">ABOUT</span>
        <button className="card row link" onClick={() => setAbout(true)}>
          <span className="round purple"><Info size={20} /></span>
          <div><b>About 6th Sense</b><small>UNESCO's values, and how it all works</small></div>
          <ChevronRight size={18} />
        </button>
        <button className="btn ghost" onClick={onRestart}>Start again from the beginning</button>
      </div>
    </div>
  );
}

function About({ onBack }) {
  return (
    <div className="settings">
      <TopBar title="About" onBack={onBack} />
      <div className="body about">
        <span className="tag lime small">6TH SENSE</span>
        <h1 className="h-lg">{TAGLINE}</h1>
        {ABOUT.map((p, k) => <p key={k}>{p}</p>)}
        <div className="card"><span className="mono">IN CONCLUSION</span><p>{CONCLUSION}</p></div>
      </div>
    </div>
  );
}
