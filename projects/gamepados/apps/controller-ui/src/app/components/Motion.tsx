// ─── Shared motion pieces (owner, 2026-11-08: "same kind of animation for the same set of actions") ──────────
//
// Every drop-down in the app opens and closes the same way (Collapse), every "switch what is shown" uses the
// same quick fade-up (SwapIn), and every choice bar slides its orange pill the same way (ChoiceBar). They are
// CSS-driven on purpose: the browser animates them itself (grid rows, transform, opacity), so nothing runs in
// JavaScript on every frame, which is what made the old height animations feel laggy in the phone's WebView.
// Styles: redesign.css, section 20. Reduced motion turns all of it off there.

import React, { useLayoutEffect, useRef, useState } from "react";

const REDUCED_MOTION = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const OPEN_MS = 460, CLOSE_MS = 340;
const OPEN_EASE = "cubic-bezier(.32, .72, 0, 1)", CLOSE_EASE = "cubic-bezier(.4, 0, .2, 1)";

/** The page column the drop-down sits in: the nearest ancestor that scrolls (or the body). */
function scrollRootOf(el: HTMLElement): HTMLElement {
  for (let n = el.parentElement; n; n = n.parentElement) {
    const o = getComputedStyle(n).overflowY;
    if (o === "auto" || o === "scroll") return n;
  }
  return document.body;
}

/** Everything that sits BELOW the drop-down in its page column: the later siblings of the drop-down and of each of
 *  its ancestors, up to the column. Pinned / floating things are left alone. */
function followersOf(el: HTMLElement, root: HTMLElement): HTMLElement[] {
  const out: HTMLElement[] = [];
  for (let n: HTMLElement | null = el; n && n !== root; n = n.parentElement) {
    for (let s = n.nextElementSibling; s; s = s.nextElementSibling) {
      const pos = getComputedStyle(s).position;
      if (pos !== "fixed" && pos !== "absolute" && pos !== "sticky") out.push(s as HTMLElement);
    }
  }
  return out;
}

/** The card the drop-down grows inside (the first ancestor with a background or a border), else itself. */
function cardOf(el: HTMLElement, root: HTMLElement): HTMLElement {
  for (let n = el.parentElement; n && n !== root; n = n.parentElement) {
    const cs = getComputedStyle(n);
    if (parseFloat(cs.borderBottomWidth) > 0 || !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor)) return n;
  }
  return el;
}

/** Opens and closes its content smoothly. The content stays in the page (so closing animates too) but is
 *  hidden from taps, focus and screen readers while closed.
 *
 *  How it moves (2026-12-20, measured on a 120 Hz POCO: the old way dropped up to 9 of the first 30 frames): the
 *  page is laid out ONCE, at the new size, and then nothing is measured again until the end. What is below the
 *  drop-down slides from where it was to where it now belongs (transform, run by the graphics chip), and the card
 *  it opens in is revealed downward with a clip. Closing is the same in reverse; the space is given back in one step
 *  at the very end, when nothing shows it. The old way grew the row height, which re-measured the whole page on
 *  every one of the ~55 frames. */
export function Collapse({ open, children, className = "", id }: {
  open: boolean; children: React.ReactNode; className?: string; id?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Laid out open: while open, and while a closing slide is still running.
  const [laidOut, setLaidOut] = useState(open);
  const shown = open || laidOut;
  const was = useRef(open);
  const running = useRef<Animation[]>([]);

  useLayoutEffect(() => {
    if (was.current === open) return;
    was.current = open;
    const el = ref.current;
    running.current.forEach((a) => a.cancel());
    running.current = [];
    if (open) setLaidOut(true);
    if (!el || REDUCED_MOTION || typeof el.animate !== "function") { if (!open) setLaidOut(false); return; }

    const h = el.offsetHeight;                 // open: the new full height (laid out this commit); close: the current one
    if (!h) { if (!open) setLaidOut(false); return; }
    const root = scrollRootOf(el);
    const movers = followersOf(el, root);
    const card = cardOf(el, root);
    const r = getComputedStyle(card).borderRadius || "0px";
    const opts: KeyframeAnimationOptions = open
      ? { duration: OPEN_MS, easing: OPEN_EASE }
      : { duration: CLOSE_MS, easing: CLOSE_EASE, fill: "forwards" };
    const up = `translateY(${-h}px)`, home = "translateY(0px)";
    const shut = `inset(0px 0px ${h}px 0px round ${r})`, full = `inset(0px 0px 0px 0px round ${r})`;
    const anims = movers.map((m) => m.animate({ transform: open ? [up, home] : [home, up] }, opts));
    // Inside a pop-up the box that scrolls is the pop-up card itself, and it is only as tall as what it holds: it grows
    // (or shrinks) by the drop-down's height in one step. Reveal that edge with the same clip so the card grows with
    // the text instead of jumping (owner, 2026-12-20: notifications "not opening closing correctly").
    const rs = getComputedStyle(root);
    const grow = rs.maxHeight === "none" || root === card ? 0 : Math.max(0, Math.min(h, root.clientHeight - (root.scrollHeight - h)));
    if (grow > 0) {
      const rr = rs.borderRadius || "0px";
      const rShut = `inset(0px 0px ${grow}px 0px round ${rr})`, rFull = `inset(0px 0px 0px 0px round ${rr})`;
      anims.push(root.animate({ clipPath: open ? [rShut, rFull] : [rFull, rShut] }, opts));
    }
    anims.push(card.animate({ clipPath: open ? [shut, full] : [full, shut] }, opts));
    running.current = anims;

    if (!open) {
      // Near the bottom of the page the column gets shorter at the end; scroll up now so nothing jumps then.
      const spare = root.scrollTop - (root.scrollHeight - h - root.clientHeight);
      if (spare > 0) root.scrollBy({ top: -spare, behavior: "smooth" });
      anims[anims.length - 1].onfinish = () => {
        // Give the space back and drop the slides in the same frame: the page lands exactly where it was drawn.
        el.setAttribute("data-shown", "0");
        anims.forEach((a) => a.cancel());
        running.current = [];
        setLaidOut(false);
      };
    } else {
      anims[anims.length - 1].onfinish = () => { running.current = []; };
    }
  }, [open]);

  return (
    <div ref={ref} id={id} className={`calm-collapse ${className}`} data-open={open ? "1" : "0"} data-shown={shown ? "1" : "0"}
      aria-hidden={!open} {...(!open ? { inert: "" as unknown as boolean } : {})}>
      <div className="calm-collapse-inner">{children}</div>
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
