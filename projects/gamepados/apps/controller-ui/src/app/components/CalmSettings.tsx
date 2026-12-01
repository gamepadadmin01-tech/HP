import React, { useEffect, useId, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { WHEEL_RANGES, vibeFactor } from "../store/prefs";
import { previewHaptic, previewRumble, pushHapticLevel, openUrl } from "../platform/native";
import { introRated } from "../FeatureIntroOverlay";
import { Gauge, Vibrate, Cpu, Crosshair, Globe, ChevronRight, Check, Star } from "lucide-react";
import { stickFeel, setRightGain, RIGHT_GAIN_MIN, RIGHT_GAIN_MAX } from "../stickFeel";
import { Collapse } from "./Motion";
import { LANGS, setLangChoice, t, useLang, type LangChoice } from "../i18n";
import { noteSettingsChanged, onSettingsRestored } from "../store/settingsSync";

// Settings (2.1, owner 2026-11-18): the settings most players use are always on the page; the extra, rarely used
// ones sit under "More settings" (closed by default). Every label is written in English here and shown through
// t(), so test ids and the smoke tests keep working in every language.

export interface CalmSettingsProps {
  children?: React.ReactNode;
  gyroOn: boolean; setGyroOn: (v: boolean) => void;
  gyroMaxAngle: number; setGyroMaxAngle: (v: number) => void;
  gyroWheel: boolean; setGyroWheel: (v: boolean) => void;
  gyroWheelRange: number; setGyroWheelRange: (v: number) => void;
  gyroMode: string; setGyroMode: (v: string) => void;
  gyroDeadzone: number; setGyroDeadzone: (v: number) => void;
  gyroHaptic: boolean; setGyroHaptic: (v: boolean) => void;
  gyroThrottle: boolean; setGyroThrottle: (v: boolean) => void;
  gyroIdleDetect: boolean; setGyroIdleDetect: (v: boolean) => void;
  rumbleOn: boolean; setRumbleOn: (v: boolean) => void;
  hapticLevel: number; setHapticLevel: (v: number) => void;
  rumbleLevel: number; setRumbleLevel: (v: number) => void;
}

const testId = (en: string) => en.toLowerCase().replace(/\s+/g, '-');

/** `label` is the English sentence; it is shown translated. */
export function CalmSwitch({label, detail, on, onChange}: {label:string; detail?:string; on:boolean; onChange:(v:boolean)=>void}) {
  const id=useId();
  const reduced = useReducedMotion();
  return <div className="calm-setting-row"><div className="calm-grow"><span id={id} className="calm-setting-label">{t(label)}</span>
    {detail && <p id={`${id}-detail`}>{t(detail)}</p>}</div>
    <button data-testid={`${testId(label)}-switch`} className="calm-switch" role="switch" aria-checked={on} aria-labelledby={id} aria-describedby={detail ? `${id}-detail` : undefined} onClick={()=>onChange(!on)}><span><motion.i animate={{ x: on ? 18 : 0 }} transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 28 }} /></span></button>
  </div>;
}

function Range({label, detail, min, max, value, onChange, step = 1, unit = "°"}: {label:string;detail?:string;min:number;max:number;value:number;onChange:(n:number)=>void;step?:number;unit?:string}) {
  const id=useId();
  return <div className="calm-range"><div><label htmlFor={id}>{t(label)}</label><output htmlFor={id}>{value}{unit}</output></div>
    <input data-testid={`${testId(label)}-slider`} id={id} type="range" min={min} max={max} step={step} value={value} aria-describedby={detail ? `${id}-detail` : undefined} aria-valuetext={unit === "°" ? t("{n} degrees", { n: value }) : `${value}${unit}`} style={{ "--pct": `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties} onChange={e=>onChange(Number(e.target.value))} />
    {detail && <p id={`${id}-detail`}>{t(detail)}</p>}</div>;
}

/** A 10-point strength slider (2.1.2: App vibration and Game rumble). The orange knob GLIDES to a tapped point (one
 *  element moved with transform, like the choice pills) and follows the finger exactly while dragging. A real range
 *  input sits on top, invisible, so dragging, keys and screen readers work as usual. `onPreview` lets the player feel
 *  each point as they reach it. Point 7 (the default) has a small mark. */
function LevelSlider({ label, value, onChange, onPreview }: { label: string; value: number; onChange: (n: number) => void; onPreview?: (n: number) => void }) {
  const id = useId();
  const [dragging, setDragging] = useState(false);
  const f = (value - 1) / 9;
  return <div className="calm-range calm-level">
    <div><label htmlFor={id}>{t(label)}</label><output htmlFor={id}>{value}<span className="calm-level-of">/10</span></output></div>
    <div className={`calm-level-track${dragging ? " is-dragging" : ""}`} style={{ "--f": f } as React.CSSProperties}>
      <div className="calm-level-rail">
        <div className="calm-level-fill" />
        {Array.from({ length: 10 }, (_, i) => <span key={i} className={`calm-level-dot${i + 1 <= value ? " is-on" : ""}${i + 1 === 7 ? " is-default" : ""}`} style={{ left: `${(i / 9) * 100}%` }} />)}
        <div className="calm-level-knob-path"><div className="calm-level-knob" /></div>
      </div>
      <input id={id} type="range" min={1} max={10} step={1} value={value} data-testid={`${testId(label)}-slider`}
        aria-valuetext={`${value} / 10`}
        onPointerDown={() => setDragging(true)} onPointerUp={() => setDragging(false)} onPointerCancel={() => setDragging(false)} onBlur={() => setDragging(false)}
        onChange={(e) => { const v = Number(e.target.value); if (v !== value) { onChange(v); onPreview?.(v); } }} />
    </div>
  </div>;
}

/** Right stick sensitivity (a customer asked for it). Talks to the shared stick-feel store directly, so the
 *  page's packet builder and the phone's touch engine both pick the new value up (see stickFeel.ts). */
function RightStickSensitivity() {
  const [pct, setPct] = useState(() => Math.round(stickFeel.rightGain * 100));
  const set = (v: number) => { setPct(v); setRightGain(v / 100); noteSettingsChanged(); };
  useEffect(() => onSettingsRestored(() => setPct(Math.round(stickFeel.rightGain * 100))), []);
  return <>
    <Range label="Right stick sensitivity" min={Math.round(RIGHT_GAIN_MIN * 100)} max={Math.round(RIGHT_GAIN_MAX * 100)} step={5} unit="%" value={pct} onChange={set}
      />
    <div className="calm-segment" role="group" aria-label="Right stick sensitivity presets">
      {[50, 75, 100, 150].map((v) => <button key={v} aria-pressed={pct === v} onClick={() => set(v)}>{v === 100 ? `${t("Normal")} 100%` : v + "%"}</button>)}
    </div>
  </>;
}

/** "Rate GamepadOS" (2.1.2, owner 2026-12-01): a permanent, voluntary way to rate, so players who like the app do not
 *  have to wait for the popup. Google Play build: opens the app's Play page (Google's own guidance: a button must not
 *  trigger the in-app rating card, because Play limits that card and may show nothing). Other builds: our own rating
 *  popup (App.tsx listens for the event); hidden once that popup was answered. */
function RateRow() {
  if (!__PLAY__ && introRated()) return null;
  const go = () => {
    if (__PLAY__) openUrl("market://details?id=com.gamepad.client");
    else window.dispatchEvent(new Event("gamepados:rate"));
  };
  return <button type="button" className="calm-setting-row calm-lang-row" onClick={go} data-testid="rate-row">
    <Star size={18} className="calm-lang-icon" aria-hidden="true" />
    <div className="calm-grow"><span className="calm-setting-label">{t("Rate GamepadOS")}</span></div>
    <span className="calm-help-chevron" aria-hidden="true"><ChevronRight size={16} /></span>
  </button>;
}

/** Language: Automatic (follows the phone) or one of LANGS, each in its own name. Away from English the row also
 *  says "Language" in English, so someone who lands in a language they cannot read can still find it. */
function LanguageRow() {
  const { lang, choice } = useLang();
  const [open, setOpen] = useState(false);
  const id = useId();
  const current = LANGS.find((l) => l.code === lang)?.name ?? "English";
  const options: { code: LangChoice; name: string }[] = [{ code: "auto", name: t("Automatic (phone language)") }, ...LANGS];
  return <div className="calm-lang">
    <button type="button" className="calm-setting-row calm-lang-row" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)} data-testid="language-row">
      <Globe size={18} className="calm-lang-icon" aria-hidden="true" />
      <div className="calm-grow"><span className="calm-setting-label">{t("Language")}{lang !== "en" && <span className="calm-lang-en"> · Language</span>}</span></div>
      <span className="calm-lang-value">{choice === "auto" ? `${t("Automatic")} · ${current}` : current}</span>
      <span className="calm-help-chevron" aria-hidden="true"><ChevronRight size={16} /></span>
    </button>
    <Collapse open={open} id={id}>
      <div role="radiogroup" aria-label={t("Language")} className="calm-lang-list">
        {options.map((o) => <button key={o.code} type="button" role="radio" aria-checked={choice === o.code} lang={o.code === "auto" ? undefined : o.code}
          data-testid={`lang-${o.code}`} onClick={() => { setLangChoice(o.code); setOpen(false); noteSettingsChanged(); }}>
          <span>{o.name}</span>{choice === o.code && <Check size={18} aria-hidden="true" />}
        </button>)}
      </div>
    </Collapse>
  </div>;
}

export function CalmSettings(p:CalmSettingsProps) {
  useLang();                                   // re-render every label when the language changes
  const [temp,setTemp]=useState(0);
  const [more, setMore] = useState(false);
  const moreId = useId();
  const bridge=(window as any).AndroidBridge;
  useEffect(()=>{
    if (!bridge?.getSystemStatsJson) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const update=()=>{try {const t=JSON.parse(bridge.getSystemStatsJson()||"{}");if(typeof t.temp==="number")setTemp(t.temp);}catch { /* Preserve unavailable readings. */ }};
    const syncVisibility=()=>{
      clearInterval(timer);
      if (!document.hidden) { update(); timer=setInterval(update,1500); }
    };
    syncVisibility(); document.addEventListener('visibilitychange',syncVisibility);
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',syncVisibility);};
  },[bridge]);
  return <div className="calm-settings">
    {/* The visible intro lines were removed (owner request, 2026-10-12). The heading stays for screen readers and for the UI tests. */}
    <h1 className="sr-only" data-testid="settings-heading">{t("Settings")}</h1>
    {!bridge && <p className="calm-inline-note">{t("Browser preview · Live device readings are available in the Android app.")}</p>}

    {/* ── Used most: always on the page ── */}
    <section data-tone="blue" className="calm-settings-section"><h2><Gauge size={15} />{t("Motion")}</h2><div className="calm-settings-panel">
      <CalmSwitch label="Tilt steering" on={p.gyroOn} onChange={p.setGyroOn}/>
      <AnimatePresence initial={false}>{p.gyroOn && <motion.div className="calm-setting-options" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: .22 }} style={{ overflow: 'hidden' }}>
        {p.gyroWheel ? <div className="calm-setting-detail"><h3>{t("Lock-to-lock range")}</h3>
          <div className="calm-segment" role="group" aria-label={t("Wheel range")}>{WHEEL_RANGES.map(r=><button key={r} aria-pressed={p.gyroWheelRange===r} onClick={()=>p.setGyroWheelRange(r)}>{r}°</button>)}</div>
        </div> : <Range label="Steering sensitivity" min={1} max={90} value={p.gyroMaxAngle} onChange={p.setGyroMaxAngle}/>}
        <Range label="Ignore small tilts" min={0} max={30} value={p.gyroDeadzone} onChange={p.setGyroDeadzone}/>
      </motion.div>}</AnimatePresence>
    </div></section>
    <section data-tone="violet" className="calm-settings-section"><h2><Vibrate size={15} />{t("Feel")}</h2><div className="calm-settings-panel">
      <CalmSwitch label="App vibration" on={p.gyroHaptic} onChange={p.setGyroHaptic}/>
      <AnimatePresence initial={false}>{p.gyroHaptic && <motion.div key="haptic-level" className="calm-setting-options" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: .26, ease: [.16, 1, .3, 1] }} style={{ overflow: 'hidden' }}>
        <LevelSlider label="Vibration strength" value={p.hapticLevel} onChange={p.setHapticLevel} onPreview={(v) => { pushHapticLevel(v); previewHaptic(); }} />
      </motion.div>}</AnimatePresence>
      <CalmSwitch label="Game rumble" on={p.rumbleOn} onChange={p.setRumbleOn}/>
      <AnimatePresence initial={false}>{p.rumbleOn && <motion.div key="rumble-level" className="calm-setting-options" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: .26, ease: [.16, 1, .3, 1] }} style={{ overflow: 'hidden' }}>
        <LevelSlider label="Rumble strength" value={p.rumbleLevel} onChange={p.setRumbleLevel} onPreview={(v) => previewRumble(vibeFactor(v))} />
      </motion.div>}</AnimatePresence>
    </div></section>
    <section className="calm-settings-section calm-lang-section"><div className="calm-settings-panel">
      <LanguageRow />
      <RateRow />
    </div></section>

    {/* ── Used rarely: under "More settings" ── */}
    <div className="calm-help calm-more">
      <button type="button" className="calm-help-toggle" aria-expanded={more} aria-controls={moreId} onClick={() => setMore((v) => !v)} data-testid="more-settings">
        <span className="calm-help-chevron" aria-hidden="true"><ChevronRight size={16} /></span>{t("More settings")}
      </button>
      <Collapse open={more} id={moreId}>
        <section data-tone="blue" className="calm-settings-section"><h2><Crosshair size={15} />{t("Aim")}</h2><div className="calm-settings-panel">
          <RightStickSensitivity />
        </div></section>
        {p.gyroOn && <section data-tone="blue" className="calm-settings-section"><h2><Gauge size={15} />{t("Tilt steering")}</h2><div className="calm-settings-panel">
          <CalmSwitch label="Wheel mode" on={p.gyroWheel} onChange={p.setGyroWheel}/>
          <div className="calm-setting-detail"><h3>{t("Motion mode")}</h3><div className="calm-segment" role="group" aria-label={t("Motion mode")}>
            <button aria-pressed={p.gyroMode==="racing"} onClick={()=>p.setGyroMode("racing")}>{t("Racing")}</button>
            <button aria-pressed={p.gyroMode==="3d"} onClick={()=>p.setGyroMode("3d")}>{t("3D aim")}</button>
          </div></div>
          <CalmSwitch label="Pause when laid flat" on={p.gyroIdleDetect} onChange={p.setGyroIdleDetect}/>
        </div></section>}
        <section className="calm-settings-section"><h2><Cpu size={15} />{t("Your device")}</h2><div className="calm-settings-panel"><div className="calm-setting-row"><div className="calm-grow"><span className="calm-setting-label">{t("Temperature")}</span></div><output className="calm-temperature">{temp>0?`${temp.toFixed(1)}°C`:t("Unavailable")}</output></div></div></section>
      </Collapse>
    </div>
    {p.children}
  </div>;
}
