// The shared pop-up and its buttons, used by AppControl.tsx (free time, kill switch) and the notifications bell
// (NotificationsBell.tsx, GamepadOS and CamOS). Moved out of AppControl.tsx on 2026-12-01 so CamOS can use them
// without loading GamepadOS's ad and guest-time code.
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { SPRING, FADE, cardIn, backdropIn } from "../motion";

const ACCENT = "var(--calm-accent)";
const CARD_BG = "var(--calm-surface)";
const CARD_LINE = "var(--calm-line)";
const INK = "var(--calm-ink)";

export function Sheet({ open, onClose, children, label, z = 2000, fit, ghost }: {
  open: boolean; onClose?: () => void; children: React.ReactNode; label: string; z?: number;
  /** Drawn at 1% opacity for a moment (never seen or tapped) so the graphics chip rebuilds after the phone wakes (NotificationsBell). */
  ghost?: boolean;
  /** The visible part of the screen (visualViewport), for a pop-up with a text box: it stays above the keyboard. */
  fit?: { top: number; height: number };
}) {
  useEffect(() => {
    if (!open || !onClose) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, onClose]);
  // The card opens centred and then STAYS there (owner, 2026-12-20): when something inside it opens, it grows downward
  // only. Centred by flexbox it jumped up by half of every change while the inside slid, which read as two motions.
  const boxRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!open) { setTop(null); return; }
    const place = () => {
      const box = boxRef.current, card = cardRef.current;
      if (!box || !card) return;
      const cs = getComputedStyle(box);
      const free = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - card.offsetHeight;
      setTop(Math.max(0, Math.round(free / 2)));
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, fit?.height]);
  if (typeof document === "undefined") return null;
  // AnimatePresence stays mounted so the sheet can animate OUT as well as in (it used to vanish the
  // instant `open` went false). Same fade + card motion as every other pop-up (../motion), and a
  // plain darker scrim instead of a 14px backdrop blur, which repaints every frame it animates.
  return createPortal(
    <div className="gp-shell" style={ghost ? { opacity: 0.01, pointerEvents: "none" } : { background: "transparent" }} aria-hidden={ghost || undefined}>
      <AnimatePresence>
        {open && (
          <motion.div key="sheet" ref={boxRef} role={ghost ? undefined : "dialog"} aria-modal={ghost ? undefined : "true"} aria-label={ghost ? undefined : label}
            {...backdropIn} transition={FADE}
            onClick={onClose ? (e) => { if (e.target === e.currentTarget) onClose(); } : undefined}
            style={{
              position: "fixed", ...(fit ? { left: 0, right: 0, top: fit.top, height: fit.height } : { inset: 0 }), zIndex: z, display: "flex", alignItems: top === null ? "center" : "flex-start", justifyContent: "center",
              padding: "max(20px, env(safe-area-inset-top)) 20px max(20px, env(safe-area-inset-bottom))",
              background: "rgba(0,0,0,0.68)",
            }}>
            <motion.div ref={cardRef} {...cardIn} transition={SPRING} style={{
              ...(top !== null ? { marginTop: top, maxHeight: `calc(100% - ${top}px)` } : {}),
              width: "100%", maxWidth: 380, ...(top === null ? { maxHeight: "100%" } : {}), overflowY: "auto", borderRadius: 28, padding: "24px 24px 22px",
              background: CARD_BG, border: "none", color: INK,
              fontFamily: "var(--calm-body)",
            }}>
              {children}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>,
    document.body,
  );
}

export function PrimaryButton({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return <button onClick={onClick} disabled={disabled} style={{
    display: "block", margin: "0 auto", minWidth: "60%", minHeight: 48, padding: "12px 28px", borderRadius: 999, border: "none", fontSize: 15, fontWeight: 500,
    background: ACCENT, color: "var(--calm-on-accent)", opacity: disabled ? 0.5 : 1,
  }}>{children}</button>;
}

export function QuietButton({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return <button onClick={onClick} style={{
    display: "block", margin: "8px auto 0", minWidth: "60%", minHeight: 48, padding: "12px 28px", borderRadius: 999, fontSize: 15, fontWeight: 500,
    background: "transparent", color: INK, border: `1px solid ${CARD_LINE}`,
  }}>{children}</button>;
}

export function SheetIcon({ children, tint = "var(--calm-tint)", color = ACCENT }: { children: React.ReactNode; tint?: string; color?: string }) {
  void tint;   // the flat look has no tinted square behind the icon (2026-11-08); the colour stays
  return <div style={{ display: "grid", placeItems: "center", color, marginBottom: 12 }}>{children}</div>;
}
