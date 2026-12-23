import React, { useEffect, useId, useReducer, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { WHEEL_RANGES, vibeFactor } from "../store/prefs";
import { previewHaptic, previewRumble, pushHapticLevel } from "../platform/native";
import { Gauge, Vibrate, Cpu, Crosshair, Globe, Check, Smartphone, Gamepad2 } from "lucide-react";
import { stickFeel, setRightGain, RIGHT_GAIN_MIN, RIGHT_GAIN_MAX, setAntiDeadzone, ANTI_DZ_MAX, setGyroAim, setAimSens, AIM_SENS_MIN, AIM_SENS_MAX } from "../stickFeel";
import { Fold, Chip } from "./Fold";
import { EASE } from "../motion";
import { LANGS, setLangChoice, t, useLang, type LangChoice } from "../i18n";
import { noteSettingsChanged, onSettingsRestored } from "../store/settingsSync";
import { openPhoneSettings, readVibrationStatus, vibrationProblem, type VibrationProblem } from "../store/vibrationCheck";

// Settings (2.2.0, owner 2026-12-15): one folding card per group (Motion, Feel, Aim, Language) plus the device
// reading; closed, each card is one line with what it is set to now. Replaced the long page with "More settings". Every label is written in English here and shown through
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

/** Options that open under a switch (sliders under Tilt steering, App vibration, Game rumble): one shared move, the
 *  app's easing on the way in and the quicker accelerating curve on the way out (motion.ts EXIT), so all three open and
 *  close alike (2026-12-07; they had two different timings). */
const REVEAL = {
  initial: { opacity: 0, height: 0 },
  animate: { opacity: 1, height: 'auto' as const, transition: { duration: .26, ease: EASE } },
  exit: { opacity: 0, height: 0, transition: { duration: .18, ease: [.4, 0, 1, 1] as [number, number, number, number] } },
};

/** The vibration check (owner, 2026-12-08, from a "Vibration not working" ticket). When the phone itself is blocking
 *  vibration (battery saver, vibration switched off, silent mode…), say why in one line, with a button to the phone's
 *  page that fixes it. Read again whenever the player comes back to the app (from that page) and every few seconds
 *  while it is on screen, so it goes away as soon as the cause is fixed. Nothing shows when vibration is fine. */
export function VibrationCheck({ active }: { active: boolean }) {
  const [problem, setProblem] = useState<VibrationProblem | null>(() => vibrationProblem(readVibrationStatus()));
  useEffect(() => {
    if (!active) return;
    const check = () => {
      if (document.hidden) return;
      const next = vibrationProblem(readVibrationStatus());
      setProblem((prev) => (prev?.key === next?.key ? prev : next));
    };
    check();
    const timer = window.setInterval(check, 4000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", check); window.removeEventListener("focus", check); };
  }, [active]);
  return <AnimatePresence initial={false}>{active && problem && <motion.div key="vibration-check" {...REVEAL} style={{ overflow: 'hidden' }}>
    <div className="calm-vibe-check" role="status" data-testid="vibration-check" data-problem={problem.key}>
      <p>{t(problem.text)}</p>
      {problem.open && problem.button && <button type="button" data-testid="vibration-check-open" onClick={() => openPhoneSettings(problem.open!)}>{t(problem.button)}</button>}
    </div>
  </motion.div>}</AnimatePresence>;
}

/** `label` is the English sentence; it is shown translated. */
export function CalmSwitch({label, detail, on, onChange}: {label:string; detail?:string; on:boolean; onChange:(v:boolean)=>void}) {
  const id=useId();
  const reduced = useReducedMotion();
  return <div className="calm-setting-row"><div className="calm-grow"><span id={id} className="calm-setting-label">{t(label)}</span>
    {detail && <p id={`${id}-detail`}>{t(detail)}</p>}</div>
    <button data-testid={`${testId(label)}-switch`} className="calm-switch" role="switch" aria-checked={on} aria-labelledby={id} aria-describedby={detail ? `${id}-detail` : undefined} onClick={()=>onChange(!on)}><span><motion.i initial={false} animate={{ transform: on ? "translateX(18px)" : "translateX(0px)" }} transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 28 }} /></span></button>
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
        <div className="calm-level-clip"><div className="calm-level-fill" /></div>
        {Array.from({ length: 10 }, (_, i) => <span key={i} className={`calm-level-dot${i + 1 <= value ? " is-on" : ""}${i + 1 === 7 ? " is-default" : ""}`} style={{ left: `calc(10px + (100% - 20px) * ${i / 9})` }} />)}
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
function RightStickSensitivity({ onChanged }: { onChanged: () => void }) {
  const [pct, setPct] = useState(() => Math.round(stickFeel.rightGain * 100));
  const set = (v: number) => { setPct(v); setRightGain(v / 100); noteSettingsChanged(); onChanged(); };
  useEffect(() => onSettingsRestored(() => setPct(Math.round(stickFeel.rightGain * 100))), []);
  return <>
    <Range label="Right stick sensitivity" min={Math.round(RIGHT_GAIN_MIN * 100)} max={Math.round(RIGHT_GAIN_MAX * 100)} step={5} unit="%" value={pct} onChange={set}
      />
    <div className="calm-segment" role="group" aria-label="Right stick sensitivity presets">
      {[50, 75, 100, 150].map((v) => <button key={v} aria-pressed={pct === v} onClick={() => set(v)}>{v === 100 ? `${t("Normal")} 100%` : v + "%"}</button>)}
    </div>
  </>;
}

/** Anti-dead-zone (2.2.0): small pushes land just past the game's own dead zone. Both sticks. */
function AntiDeadzone() {
  const [pct, setPct] = useState(() => Math.round(stickFeel.antiDz * 100));
  const set = (v: number) => { setPct(v); setAntiDeadzone(v / 100); noteSettingsChanged(); };
  useEffect(() => onSettingsRestored(() => setPct(Math.round(stickFeel.antiDz * 100))), []);
  return <Range label="Anti-dead zone" detail="Raise it if small stick pushes do nothing in a game." min={0} max={Math.round(ANTI_DZ_MAX * 100)} step={1} unit="%" value={pct} onChange={set} />;
}

/** Gyro aim (2.2.0): turning the phone moves the right stick while a thumb is on the right half of the screen. */
function GyroAim({ onChanged }: { onChanged: () => void }) {
  const [on, setOn] = useState(() => stickFeel.gyroAim === 1);
  const [pct, setPct] = useState(() => Math.round(stickFeel.aimSens * 100));
  const toggle = (v: boolean) => { setOn(v); setGyroAim(v); noteSettingsChanged(); onChanged(); };
  const speed = (v: number) => { setPct(v); setAimSens(v / 100); noteSettingsChanged(); };
  useEffect(() => onSettingsRestored(() => { setOn(stickFeel.gyroAim === 1); setPct(Math.round(stickFeel.aimSens * 100)); }), []);
  return <>
    <CalmSwitch label="Gyro aim" detail="Turn the phone to aim while your thumb is on the right half of the screen." on={on} onChange={toggle} />
    {on && <Range label="Gyro aim speed" min={Math.round(AIM_SENS_MIN * 100)} max={Math.round(AIM_SENS_MAX * 100)} step={5} unit="%" value={pct} onChange={speed} />}
  </>;
}

/** The language list shows four at a time and scrolls for the rest (owner, 2026-12-16: "there are many… show only
 *  4 languages at first, later they can scroll"). On opening, the chosen one is scrolled into view; a soft fade at the
 *  bottom edge says there is more, and goes away at the end of the list. */
function LangScroller({ open, children }: { open: boolean; children: React.ReactNode }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [atEnd, setAtEnd] = useState(false);
  const check = () => { const el = ref.current; if (el) setAtEnd(el.scrollTop + el.clientHeight >= el.scrollHeight - 2); };
  useEffect(() => {
    const el = ref.current;
    if (!open || !el) return;
    const chosen = el.querySelector<HTMLElement>('[aria-checked="true"]');
    el.scrollTop = chosen ? Math.max(0, chosen.offsetTop - 4) : 0;   // offsetTop is from the list (position: relative)
    check();
  }, [open]);
  return <div ref={ref} role="radiogroup" aria-label={t("Language")} className="calm-lang-list calm-lang-scroll" data-end={atEnd ? "1" : "0"} onScroll={check}>{children}</div>;
}

export function CalmSettings(p:CalmSettingsProps) {
  const { lang, choice } = useLang();          // re-render every label when the language changes
  const [temp,setTemp]=useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [, bump] = useReducer((n: number) => n + 1, 0);   // the Aim summary reads the stick-feel store
  const toggle = (name: string) => setOpen((o) => (o === name ? null : name));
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
  useEffect(() => onSettingsRestored(bump), []);

  const On = t("On"), Off = t("Off");
  const langName = LANGS.find((l) => l.code === lang)?.name ?? "English";
  const langOptions: { code: LangChoice; name: string }[] = [{ code: "auto", name: t("Automatic (phone language)") }, ...LANGS];
  const aimPct = Math.round(stickFeel.rightGain * 100);

  return <div className="calm-settings calm-folds">
    {/* The visible intro lines were removed (owner request, 2026-10-12). The heading stays for screen readers and for the UI tests. */}
    <h1 className="sr-only" data-testid="settings-heading">{t("Settings")}</h1>
    {!bridge && <p className="calm-inline-note">{t("Browser preview · Live device readings are available in the Android app.")}</p>}

    <Fold name="motion" icon={<Gauge size={18} />} title={t("Motion")} open={open === "motion"} onToggle={toggle}
      summary={p.gyroOn ? <Chip>{On} · {p.gyroWheel ? p.gyroWheelRange : p.gyroMaxAngle}°</Chip> : <Chip off>{Off}</Chip>}>
      <CalmSwitch label="Tilt steering" on={p.gyroOn} onChange={p.setGyroOn}/>
      <AnimatePresence initial={false}>{p.gyroOn && <motion.div className="calm-setting-options" {...REVEAL} style={{ overflow: 'hidden' }}>
        {p.gyroWheel ? <div className="calm-setting-detail"><h3>{t("Lock-to-lock range")}</h3>
          <div className="calm-segment" role="group" aria-label={t("Wheel range")}>{WHEEL_RANGES.map(r=><button key={r} aria-pressed={p.gyroWheelRange===r} onClick={()=>p.setGyroWheelRange(r)}>{r}°</button>)}</div>
        </div> : <Range label="Steering sensitivity" min={1} max={90} value={p.gyroMaxAngle} onChange={p.setGyroMaxAngle}/>}
        <Range label="Ignore small tilts" min={0} max={30} value={p.gyroDeadzone} onChange={p.setGyroDeadzone}/>
        <CalmSwitch label="Wheel mode" on={p.gyroWheel} onChange={p.setGyroWheel}/>
        <div className="calm-setting-detail"><h3>{t("Motion mode")}</h3><div className="calm-segment" role="group" aria-label={t("Motion mode")}>
          <button aria-pressed={p.gyroMode==="racing"} onClick={()=>p.setGyroMode("racing")}>{t("Racing")}</button>
          <button aria-pressed={p.gyroMode==="3d"} onClick={()=>p.setGyroMode("3d")}>{t("3D aim")}</button>
        </div></div>
        <CalmSwitch label="Pause when laid flat" on={p.gyroIdleDetect} onChange={p.setGyroIdleDetect}/>
      </motion.div>}</AnimatePresence>
    </Fold>

    <Fold name="feel" icon={<Vibrate size={18} />} title={t("Feel")} open={open === "feel"} onToggle={toggle}
      summary={<>
        <Chip icon={<Smartphone size={13} />} off={!p.gyroHaptic}>{p.gyroHaptic ? `${p.hapticLevel}/10` : Off}</Chip>
        <Chip icon={<Gamepad2 size={13} />} off={!p.rumbleOn}>{p.rumbleOn ? `${p.rumbleLevel}/10` : Off}</Chip>
      </>}>
      <VibrationCheck active={p.gyroHaptic || p.rumbleOn} />
      <CalmSwitch label="App vibration" on={p.gyroHaptic} onChange={p.setGyroHaptic}/>
      <AnimatePresence initial={false}>{p.gyroHaptic && <motion.div key="haptic-level" className="calm-setting-options" {...REVEAL} style={{ overflow: 'hidden' }}>
        <LevelSlider label="Vibration strength" value={p.hapticLevel} onChange={p.setHapticLevel} onPreview={(v) => { pushHapticLevel(v); previewHaptic(); }} />
      </motion.div>}</AnimatePresence>
      <CalmSwitch label="Game rumble" on={p.rumbleOn} onChange={p.setRumbleOn}/>
      <AnimatePresence initial={false}>{p.rumbleOn && <motion.div key="rumble-level" className="calm-setting-options" {...REVEAL} style={{ overflow: 'hidden' }}>
        <LevelSlider label="Rumble strength" value={p.rumbleLevel} onChange={p.setRumbleLevel} onPreview={(v) => previewRumble(vibeFactor(v))} />
      </motion.div>}</AnimatePresence>
    </Fold>

    <Fold name="aim" icon={<Crosshair size={18} />} title={t("Aim")} open={open === "aim"} onToggle={toggle}
      summary={<>
        <Chip icon={<Gamepad2 size={13} />}>{aimPct === 100 ? t("Normal") : `${aimPct}%`}</Chip>
        <Chip icon={<Smartphone size={13} />} off={stickFeel.gyroAim !== 1}>{stickFeel.gyroAim === 1 ? On : Off}</Chip>
      </>}>
      <RightStickSensitivity onChanged={bump} />
      <AntiDeadzone />
      <GyroAim onChanged={bump} />
    </Fold>

    {/* Away from English the card also says "Language" in English, so someone who lands in a language they cannot
        read can still find it. Picking one closes the card. */}
    <Fold name="language" testId="language-row" icon={<Globe size={18} />} title={t("Language")} hint={lang !== "en" ? " · Language" : undefined}
      open={open === "language"} onToggle={toggle}
      summary={<Chip>{choice === "auto" ? `${t("Automatic")} · ${langName}` : langName}</Chip>}>
      <LangScroller open={open === "language"}>
        {langOptions.map((o) => <button key={o.code} type="button" role="radio" aria-checked={choice === o.code} lang={o.code === "auto" ? undefined : o.code}
          data-testid={`lang-${o.code}`} onClick={() => { setLangChoice(o.code); setOpen(null); noteSettingsChanged(); }}>
          <span>{o.name}</span>{choice === o.code && <Check size={18} aria-hidden="true" />}
        </button>)}
      </LangScroller>
    </Fold>

    {/* Nothing to change here, so no fold: the reading sits on the card itself. */}
    <section className="calm-fold calm-fold-static">
      <h2 className="calm-fold-h"><div className="calm-fold-head">
        <span className="calm-fold-icon" aria-hidden="true"><Cpu size={18} /></span>
        <span className="calm-fold-text"><span className="calm-fold-title">{t("Your device")}</span><span className="calm-fold-sum">{t("Temperature")}</span></span>
        <output className="calm-temperature">{temp>0?`${temp.toFixed(1)}°C`:t("Unavailable")}</output>
      </div></h2>
    </section>
    {p.children}
  </div>;
}
