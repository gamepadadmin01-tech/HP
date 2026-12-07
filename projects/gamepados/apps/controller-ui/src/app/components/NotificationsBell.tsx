// The notifications bell and its list (owner, 2026-12-01), shared by GamepadOS (AppControl.tsx NoticeBell) and
// CamOS (camos/CamOSApp.tsx). Several notifications at once, pinned first. A pinned one stays: the player can't
// clear it. Every other one has a clear button, and "Clear all" clears every one that isn't pinned. A dot on the
// bell while there is one the player hasn't opened; opening the list counts them all as seen.
// The list and the memory of what was opened/cleared: store/notifications.ts.
import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Bell, Pin, X } from "lucide-react";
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
  const [mem, setMem] = useState(() => readNoteMemory(prefix));
  const shown = useMemo(() => {
    const m = { ...mem, seen: [...mem.seen, ...alsoSeen] };
    const v = visibleNotes(notes, m);
    return { list: v.list.map((n) => inLanguage(n, lang)), unread: v.unread };
  }, [notes, mem, lang, alsoSeen]);
  // Which ones were new when the list was opened: they keep their "New" mark until it closes.
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());

  const show = () => {
    const seen = new Set([...mem.seen, ...alsoSeen]);
    setFreshIds(new Set(shown.list.filter((n) => !seen.has(n.id)).map((n) => n.id)));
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

  return <>
    <button type="button" data-testid="notice-bell" className="calm-notice-bell" onClick={show}
      aria-label={shown.unread ? `Notifications, ${shown.unread} new` : "Notifications"}>
      <Bell size={18} aria-hidden="true" />
      {shown.unread > 0 && <span className="calm-notice-dot" aria-hidden="true" />}
    </button>
    <Sheet open={open} onClose={close} label="Notifications">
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
            <motion.div key={n.id} layout="position" data-testid="notice-item" data-pinned={n.pinned ? "1" : "0"}
              initial={{ opacity: 0 }} animate={{ opacity: 1, height: "auto" }} transition={FADE}
              exit={{ opacity: 0, height: 0, transition: EXIT }} style={{ overflow: "hidden" }}>
              <div style={{ position: "relative", marginBottom: 10, padding: "12px 14px", borderRadius: 16, background: "var(--calm-soft)" }}>
                {(n.pinned || freshIds.has(n.id)) && <div style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 12, fontWeight: 600, color: ACCENT, marginBottom: 4 }}>
                  {n.pinned && <span style={{ display: "inline-flex", gap: 4, alignItems: "center" }}><Pin size={12} aria-hidden="true" />Pinned</span>}
                  {freshIds.has(n.id) && <span>New</span>}
                </div>}
                <p data-testid="notice-text" style={{ fontSize: 14.5, lineHeight: 1.55, whiteSpace: "pre-wrap", paddingRight: n.pinned ? 0 : 26, margin: 0 }}>{n.text}</p>
                {noteButtons(n).length === 1 && <button type="button" onClick={() => act(noteButtons(n)[0])} style={{
                  marginTop: 10, minHeight: 40, padding: "8px 18px", borderRadius: 999, border: "none", fontSize: 14, fontWeight: 500,
                  background: ACCENT, color: "var(--calm-on-accent)",
                }}>{noteButtons(n)[0].label}</button>}
                {/* 2 or 3 buttons (2026-12-07): the same width side by side; a long label wraps to a second line. */}
                {noteButtons(n).length > 1 && <div data-testid="notice-buttons" style={{ display: "flex", gap: 8, marginTop: 10 }}>
                  {noteButtons(n).map((b, i) => <button key={i} type="button" data-testid="notice-button" onClick={() => act(b)} style={{
                    flex: "1 1 0", minWidth: 0, minHeight: 40, padding: "6px 8px", borderRadius: 999, border: "none", fontSize: 13.5, fontWeight: 500,
                    lineHeight: 1.2, textAlign: "center", overflowWrap: "anywhere", background: ACCENT, color: "var(--calm-on-accent)",
                  }}>{b.label}</button>)}
                </div>}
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
    </Sheet>
  </>;
}
