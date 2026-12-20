// ─── Shared motion pieces (owner, 2026-11-08: "same kind of animation for the same set of actions") ──────────
//
// Every drop-down in the app opens and closes the same way (Collapse), every "switch what is shown" uses the
// same quick fade-up (SwapIn), and every choice bar slides its orange pill the same way (ChoiceBar). They are
// CSS-driven on purpose: the browser animates them itself (grid rows, transform, opacity), so nothing runs in
// JavaScript on every frame, which is what made the old height animations feel laggy in the phone's WebView.
// Styles: redesign.css, section 20. Reduced motion turns all of it off there.

import React, { useLayoutEffect, useRef, useState } from "react";

/** Opens and closes its content smoothly (CSS: the row grows from 0 to its height). Back to this simple way on
 *  2026-12-20: the transform/clip version dropped fewer frames but opened and closed wrongly inside pop-ups. */
//
// One opening SPEED for every drop-down (owner, 2026-12-20: "the language opens very good… set the speed to language…
// same with notifications and every drop down"). A fixed .46 s made tall ones (Motion) rush; now the time grows with
// the content's height at Language's pace (~230 px per .46 s), never under .46 s nor over .8 s. The height is read
// while CLOSED (content is in the page, just folded), so the right time is already on the element in the same render
// that opens it; reading it at the open would start the move with the old time.
const BASE_S = 0.46, BASE_PX = 230, MAX_S = 0.8;
export function Collapse({ open, children, className = "", id }: {
  open: boolean; children: React.ReactNode; className?: string; id?: string;
}) {
  const inner = useRef<HTMLDivElement>(null);
  const [dur, setDur] = useState(BASE_S);
  useLayoutEffect(() => {
    if (open) return;
    const h = inner.current?.scrollHeight ?? 0;
    if (h <= 0) return;                                   // hidden tab: keep the last time
    const d = Math.round(Math.min(MAX_S, Math.max(BASE_S, BASE_S * h / BASE_PX)) * 100) / 100;
    if (d !== dur) setDur(d);
  });
  return (
    <div id={id} className={`calm-collapse ${className}`} data-open={open ? "1" : "0"} aria-hidden={!open}
      style={{ ["--collapse-open" as any]: `${dur}s` }}
      {...(!open ? { inert: "" as unknown as boolean } : {})}>
      <div ref={inner} className="calm-collapse-inner">{children}</div>
    </div>
  );
}

/** Content that should fade up when it changes: give it a different `swapKey` for each version. */
export function SwapIn({ swapKey, children, className = "" }: { swapKey: string; children: React.ReactNode; className?: string }) {
  return <div key={swapKey} className={`calm-swap-in ${className}`}>{children}</div>;
}

export type Choice<T extends string> = { value: T; label: React.ReactNode; testId: string };

/** A row of options; the chosen one gets an orange pill that GLIDES to it (one element moved with transform). */
export function ChoiceBar<T extends string>({ label, value, choices, onChoose, className = "" }: {
  label: string; value: T; choices: Choice<T>[]; onChoose: (v: T) => void; className?: string;
}) {
  const barRef = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number; h: number; y: number } | null>(null);
  const [ready, setReady] = useState(false);       // no glide on the very first paint
  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const measure = () => {
      const btn = bar.querySelector<HTMLElement>(`button[aria-pressed="true"]`);
      if (!btn) return;
      setPill({ x: btn.offsetLeft, y: btn.offsetTop, w: btn.offsetWidth, h: btn.offsetHeight });
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(bar);
    return () => ro?.disconnect();
  }, [value]);
  useLayoutEffect(() => { if (pill && !ready) requestAnimationFrame(() => setReady(true)); }, [pill, ready]);
  return (
    <div ref={barRef} className={`calm-segment calm-segment-slide ${className}`} aria-label={label}>
      {pill && <span aria-hidden="true" className={`calm-seg-pill${ready ? " calm-seg-pill-ready" : ""}`}
        style={{ width: pill.w, height: pill.h, transform: `translate(${pill.x}px, ${pill.y}px)` }} />}
      {choices.map((c) => (
        <button key={c.value} type="button" data-testid={c.testId} aria-pressed={value === c.value} onClick={() => onChoose(c.value)}>
          <span className="calm-seg-label">{c.label}</span>
        </button>
      ))}
    </div>
  );
}
