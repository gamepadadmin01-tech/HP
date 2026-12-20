// The notifications bell and its list (owner, 2026-12-01), shared by GamepadOS (AppControl.tsx NoticeBell) and
// CamOS (camos/CamOSApp.tsx). Several notifications at once, pinned first. A pinned one stays: the player can't
// clear it. Every other one has a clear button, and "Clear all" clears every one that isn't pinned. A dot on the
// bell while there is one the player hasn't opened; opening the list counts them all as seen.
// The list and the memory of what was opened/cleared: store/notifications.ts.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Bell, ChevronDown, Pin, X } from "lucide-react";

import { EXIT, FADE } from "../motion";
import { Sheet, SheetIcon, PrimaryButton, QuietButton } from "./SheetParts";
import { inLanguage, noteButtons, readNoteMemory, rememberCleared, rememberSeen, visibleNotes, type AppNote, type NoticeAction } from "../store/notifications";

const ACCENT = "var(--calm-accent)";
const MUTED = "var(--calm-muted)";

export function NotificationsBell({ notes, brand, prefix, lang = "en", onAction, openLink, alsoSeen = [] }: {
  /** The list for this app, pinned first (from the server). */
  notes: AppNote[];
  /** "GamepadOS" or "CamOS", for the empty-list line. */
  brand: string;
  /** Where this phone remembers what was opened/cleared: "gp" or "camos". */
  prefix: string;
  /** The app's language, for the portal's translations. */
  lang?: string;
  /** A button that goes somewhere inside the app (plans, connect, settings…). */
  onAction?: (action: NoticeAction) => void;
  /** A link button (https only, checked in store/notifications.ts). */
  openLink: (url: string) => void;
  /** Ids already opened somewhere else (GamepadOS's single notice before 2.2), so they don't come back as new. */
  alsoSeen?: string[];
}) {
  const [open, setOpen] = useState(false);
  // Practice run after the phone wakes (owner, 2026-12-20: "laggy when the phone is idle and used again"). With the
  // screen off Android tells the WebView to free memory: it drops its compiled copy of our code and its drawn picture
  // of the page, so the FIRST animation after waking froze for 58 ms (measured on a 120 Hz POCO) while it rebuilt
  // them. 0.3 s after the page is shown again the pop-up is drawn once, invisibly, so that rebuild happens unseen.
  const [ghost, setGhost] = useState(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const woke = () => {
      if (document.visibilityState !== "visible") return;
      clearTimeout(t);
      t = setTimeout(() => { setGhost(true); t = setTimeout(() => setGhost(false), 450); }, 300);
    };
    document.addEventListener("visibilitychange", woke);
    return () => { document.removeEventListener("visibilitychange", woke); clearTimeout(t); };
  }, []);
  const [mem, setMem] = useState(() => readNoteMemory(prefix));
  const shown = useMemo(() => {
    const m = { ...mem, seen: [...mem.seen, ...alsoSeen] };
    const v = visibleNotes(notes, m);
    return { list: v.list.map((n) => inLanguage(n, lang)), unread: v.unread };
  }, [notes, mem, lang, alsoSeen]);
  // Which ones were new when the list was opened: they keep their "New" mark until it closes.
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  // Which ones are opened up (owner, 2026-12-16: "show the 1st line of the notification like the Android notification,
  // with a drop-down button to read the full notification"). Closed, a notification is its first line; open, the
  // rest of the text and its buttons drop down under it (the shared Collapse). Reset each time the list opens.
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const toggleOne = (id: string, from?: HTMLElement) => {
    const opening = !expanded.has(id);
    setExpanded((cur) => { const x = new Set(cur); if (x.has(id)) x.delete(id); else x.add(id); return x; });
    // Like a Settings card: once it has finished opening (.46 s), bring the whole notification into view.
    const row = from?.closest<HTMLElement>(".calm-note");
    if (opening && row) setTimeout(() => row.scrollIntoView({ block: "nearest", behavior: "smooth" }), 480);
  };

  const show = () => {
    const seen = new Set([...mem.seen, ...alsoSeen]);
    setFreshIds(new Set(shown.list.filter((n) => !seen.has(n.id)).map((n) => n.id)));
    setExpanded(new Set());
    setOpen(true);
    if (shown.list.length) setMem(rememberSeen(prefix, shown.list.map((n) => n.id)));
  };
  const close = () => setOpen(false);
  const clear = (list: AppNote[]) => setMem(rememberCleared(prefix, list));
  const act = (a: NoticeAction) => {
    setOpen(false);
    if (a.kind === "link") { if (a.url) openLink(a.url); }
    else onAction?.(a);
  };
  const clearable = shown.list.filter((n) => !n.pinned);

  const sheetBody = <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <SheetIcon><Bell size={22} /></SheetIcon>
        <button aria-label="Close" onClick={close} style={{ background: "none", border: "none", color: MUTED, padding: 4 }}><X size={18} /></button>
      </div>
      <div style={{ fontSize: 14, fontWeight: 600, color: ACCENT, marginBottom: 10 }}>Notifications</div>

      {shown.list.length === 0 && <motion.p key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={FADE}
        style={{ fontSize: 15, lineHeight: 1.6, color: MUTED }}>Nothing new right now. News from {brand} will show up here.</motion.p>}

      <div data-testid="notice-list" style={{ display: "flex", flexDirection: "column" }}>
        <AnimatePresence initial={false}>
          {shown.list.map((n) => (
            <motion.div key={n.id} data-testid="notice-item" data-pinned={n.pinned ? "1" : "0"}
              initial={{ opacity: 0 }} animate={{ opacity: 1, height: "auto" }} transition={FADE}
              exit={{ opacity: 0, height: 0, transition: EXIT }} style={{ overflow: "hidden" }}>
              <div className="calm-note" data-open={expanded.has(n.id) ? "1" : "0"}>
                {(n.pinned || freshIds.has(n.id)) && <div style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 12, fontWeight: 600, color: ACCENT, marginBottom: 4 }}>
                  {n.pinned && <span style={{ display: "inline-flex", gap: 4, alignItems: "center" }}><Pin size={12} aria-hidden="true" />Pinned</span>}
                  {freshIds.has(n.id) && <span>New</span>}
                </div>}
                {(() => {
                  const nl = n.text.indexOf("\n");
                  const first = nl < 0 ? n.text : n.text.slice(0, nl);
                  const rest = nl < 0 ? "" : n.text.slice(nl + 1).replace(/^\s+/, "");
                  const btns = noteButtons(n);
                  // Worth a drop-down only when there is more than one short line to see.
                  const more = !!rest || btns.length > 0 || first.length > 34;
                  const isOpen = !more || expanded.has(n.id);
                  // Works like a Settings card (owner, 2026-12-20): the first line stays one line, and the whole
                  // message drops down under it, so nothing jumps before the drop-down moves.
                  const long = first.length > 34;
                  const body = rest;
                  return <>
                    {/* ONE box grows and shrinks (owner, 2026-12-20: "open from the text with …", then "closing gets double
                        animation"): the cut first line, the rest and the buttons all live in it, so there is one move. */}
                    <GrowBox open={isOpen}>{(cut) => <>
                    <button type="button" className="calm-note-head" data-testid="notice-toggle" aria-expanded={isOpen} disabled={!more}
                      onClick={(e) => toggleOne(n.id, e.currentTarget)} style={{ paddingRight: n.pinned ? 34 : 70 }}>
                      <span data-testid="notice-text" className="calm-note-first" data-open={cut && (long || more) ? "0" : "1"}>{first}</span>
                    </button>
                    {more && <button type="button" className="calm-note-chev" data-open={isOpen ? "1" : "0"} onClick={(e) => toggleOne(n.id, e.currentTarget)}
                      aria-label={isOpen ? "Show less" : "Show the full notification"} style={{ right: n.pinned ? 6 : 42 }}>
                      <ChevronDown size={18} aria-hidden="true" /></button>}
                    <div className="calm-note-extra" {...(!isOpen ? { inert: "" as unknown as boolean } : {})}>
                      {body && <p className="calm-note-rest" onClick={(e) => toggleOne(n.id, e.currentTarget)}>{body}</p>}
                      {btns.length === 1 && <button type="button" onClick={() => act(btns[0])} style={{
                        marginTop: 10, minHeight: 40, padding: "8px 18px", borderRadius: 999, border: "none", fontSize: 14, fontWeight: 500,
                        background: ACCENT, color: "var(--calm-on-accent)",
                      }}>{btns[0].label}</button>}
                      {/* 2 or 3 buttons (2026-12-07): the same width side by side; a long label wraps to a second line. */}
                      {btns.length > 1 && <div data-testid="notice-buttons" style={{ display: "flex", gap: 8, marginTop: 10 }}>
                        {btns.map((b, i) => <button key={i} type="button" data-testid="notice-button" onClick={() => act(b)} style={{
                          flex: "1 1 0", minWidth: 0, minHeight: 40, padding: "6px 8px", borderRadius: 999, border: "none", fontSize: 13.5, fontWeight: 500,
                          lineHeight: 1.2, textAlign: "center", overflowWrap: "anywhere", background: ACCENT, color: "var(--calm-on-accent)",
                        }}>{b.label}</button>)}
                      </div>}
                    </div>
                    </>}</GrowBox>
                  </>;
                })()}
                {!n.pinned && <button type="button" data-testid="notice-clear" aria-label="Clear this notification" onClick={() => clear([n])}
                  style={{ position: "absolute", top: 6, right: 6, width: 36, height: 36, display: "grid", placeItems: "center",
                    background: "none", border: "none", color: MUTED, padding: 0 }}><X size={16} aria-hidden="true" /></button>}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <div style={{ marginTop: 8 }}>
        <PrimaryButton onClick={close}>Done</PrimaryButton>
        {clearable.length > 1 && <QuietButton onClick={() => clear(clearable)}>Clear all</QuietButton>}
      </div>
  </>;

  return <>
    <button type="button" data-testid="notice-bell" className="calm-notice-bell" onClick={show}
      aria-label={shown.unread ? `Notifications, ${shown.unread} new` : "Notifications"}>
      <Bell size={18} aria-hidden="true" />
      {shown.unread > 0 && <span className="calm-notice-dot" aria-hidden="true" />}
    </button>
    <Sheet open={open} onClose={close} label="Notifications">{sheetBody}</Sheet>
    {/* A separate, invisible copy for the practice run, so the real one always animates in normally. */}
    <Sheet open={ghost && !open} ghost label="Notifications">{sheetBody}</Sheet>
  </>;
}

/** A notification that grows and shrinks as ONE box (owner, 2026-12-20). Closed: only its first line, cut with "…".
 *  Opening: the "…" goes, the same line wraps, and the box grows to show the whole message, the rest and the buttons.
 *  Closing: the box shrinks back to one line, then the "…" returns. Same pace as every drop-down (Motion.tsx Collapse:
 *  0.46 s per ~230 px, 0.46-0.8 s). Only the box height moves; the content inside never moves on its own. */
/** Runs `fn` once when THIS element's height move ends (a child's fade also sends "transitionend" up to it). */
function onHeightEnd(el: HTMLElement, fn: () => void) {
  const h = (e: TransitionEvent) => { if (e.target !== el || e.propertyName !== "height") return; el.removeEventListener("transitionend", h); fn(); };
  el.addEventListener("transitionend", h);
}
function GrowBox({ open, children }: { open: boolean; children: (cut: boolean) => React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [cut, setCut] = useState(!open);
  const mounted = useRef(false);
  const lineOf = (el: HTMLElement) => {
    const s = el.querySelector<HTMLElement>(".calm-note-first");
    return s ? s.offsetHeight || parseFloat(getComputedStyle(s).lineHeight) || 22 : 22;
  };
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!mounted.current) { mounted.current = true; if (!open) el.style.height = `${lineOf(el)}px`; return; }
    const pace = (d: number) => Math.min(0.8, Math.max(0.46, 0.46 * Math.abs(d) / 230));
    if (open) {
      const from = el.offsetHeight;
      setCut(false);
      el.classList.add("calm-note-uncut");                 // wrap the line now so the full height can be measured
      el.style.transition = "none"; el.style.height = "auto";
      const full = el.scrollHeight;
      el.style.height = `${from}px`; void el.offsetHeight;
      el.style.transition = reduced ? "none" : `height ${pace(full - from)}s cubic-bezier(.32, .72, 0, 1)`;
      el.style.height = `${full}px`;
      const done = () => { if (el.style.height === `${full}px`) { el.style.transition = "none"; el.style.height = "auto"; } };
      if (reduced) done(); else onHeightEnd(el, done);
    } else {
      const from = el.offsetHeight;
      el.style.transition = "none"; el.style.height = `${from}px`; void el.offsetHeight;
      const s = el.querySelector<HTMLElement>(".calm-note-first");
      const line = s ? parseFloat(getComputedStyle(s).lineHeight) || 22 : 22;
      el.style.transition = reduced ? "none" : "height .34s cubic-bezier(.4, 0, .2, 1)";
      el.style.height = `${line}px`;
      const done = () => { if (el.style.height !== `${line}px`) return; el.classList.remove("calm-note-uncut"); setCut(true); };   // reopened meanwhile: keep it open
      if (reduced) done(); else onHeightEnd(el, done);
    }
  }, [open]);
  return <div ref={ref} className="calm-note-box">{children(cut)}</div>;
}
