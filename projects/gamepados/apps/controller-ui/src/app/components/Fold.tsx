import React, { useEffect, useId, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { Collapse } from "./Motion";

/** One folding card (owner, 2026-12-15: "the settings page is very long… make them contract… folding cards with the
 *  nicest animations, no glitches"). Closed it is one line: an icon, the group's name and what it is set to now.
 *  Tapped, its settings open under it with the app's shared drop-down (Collapse: CSS only, nothing runs per frame).
 *  Only one card is open at a time; the one that opens is brought fully into view once it has finished opening. */
export function Fold({ name, icon, title, hint, summary, open, onToggle, children, testId }: {
  name: string; icon: React.ReactNode; title: string; hint?: string; summary: React.ReactNode; open: boolean;
  onToggle: (name: string) => void; children: React.ReactNode; testId?: string;
}) {
  const bodyId = useId();
  const ref = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!open) return;
    // After the open move (its time depends on the card's height, Collapse in Motion.tsx), so the page never scrolls
    // against a card that is still growing.
    const c = ref.current?.querySelector<HTMLElement>(".calm-collapse");
    const ms = c ? parseFloat(getComputedStyle(c).getPropertyValue("--collapse-open")) * 1000 || 460 : 460;
    const id = setTimeout(() => ref.current?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" }), reduced ? 0 : ms + 20);
    return () => clearTimeout(id);
  }, [open, reduced]);
  return <section ref={ref} className="calm-fold" data-open={open ? "1" : "0"} data-fold={name}>
    <h2 className="calm-fold-h">
      <button type="button" className="calm-fold-head" aria-expanded={open} aria-controls={bodyId} onClick={() => onToggle(name)} data-testid={testId ?? `settings-${name}`}>
        <span className="calm-fold-icon" aria-hidden="true">{icon}</span>
        <span className="calm-fold-text">
          <span className="calm-fold-title">{title}{hint && <span className="calm-lang-en">{hint}</span>}</span>
          <span className="calm-fold-sum">{summary}</span>
        </span>
        <span className="calm-fold-chev" aria-hidden="true"><ChevronDown size={18} /></span>
      </button>
    </h2>
    <Collapse open={open} id={bodyId}><div className="calm-fold-body">{children}</div></Collapse>
  </section>;
}

/** A small value in a card's one-line summary, with an icon so it reads at a glance ("📳 7/10"). */
export function Chip({ icon, children, off }: { icon?: React.ReactNode; children: React.ReactNode; off?: boolean }) {
  return <span className={`calm-fold-chip${off ? " is-off" : ""}`}>{icon}{children}</span>;
}

