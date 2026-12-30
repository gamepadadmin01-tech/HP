// ─── "Create a layout": pick a layout, start a custom pad, or import one ───────
//
// This pop-up used to live inside the dashboard component with its eleven pieces of state, so opening it
// and every key typed into it re-rendered the WHOLE dashboard while the pop-up was trying to animate. That
// was the lag. Now:
//   • it owns all of its own state, so only this small tree re-renders;
//   • open/closed lives in a tiny store (like navIntent), so tapping "Create a layout" does not re-render
//     the dashboard at all;
//   • its content is keyed per opening, so it always starts fresh and unmounts after it has animated out.
// Looks come from the app's own tokens (".calm-lay-*" in calm-shell.css / redesign.css).
//
// 2026-11-08 (owner): one list, text only, full names, and nothing else. Since 2026-11-09: "Standard Controller",
// "Standard Racing Controller" (the owner's shared layout HS2EMN, built in), "Create custom pad", "Import from
// code"; the Touchpad Camera layout is gone, there are no arrows on the rows, and the card is about half the size. Tapping a layout or "Create custom pad" goes
// straight into the editor with that name (no name/colour step; it can be renamed in the editor's toolbar).
// "Make with AI" (owner, 2026-12-30) sits right under "Import from code": the player adds our link to their own AI
// (website/backend/mcp.js), asks it for a gamepad and types the code it answers with. Only one of the two is unfolded.
// "Import from code" unfolds a code box under its row (the shared Collapse); a valid code adds the layout to
// the list on Home and says "Added" here, and the pop-up stays open.

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { X, Check } from "lucide-react";
import { SPRING_SNAP, EASE, cardIn, backdropIn } from "../motion";
import { useOverlayFocus } from "./useOverlayFocus";
import { Collapse } from "./Motion";
import { API_ORIGIN } from "../api/account";
import { t } from "../i18n";

/** Accent colours a new layout can take (also used by the editor's default for a fresh pad). */
export const PAD_COLORS = ["#6366f1", "#e11d48", "#d97706", "#22c55e", "#64748B", "#3b82f6"];

/** What each row makes: the template it starts from and the name it opens with in the editor. */
const LAYOUTS = [
  { key: "standard", name: "Standard Controller", color: PAD_COLORS[0] },
  { key: "standardRacing", name: "Standard Racing Controller", color: PAD_COLORS[1] },
];
const CUSTOM = { key: "blank", name: "Custom Pad", color: PAD_COLORS[0] };

/** What a player adds to their AI, and what they can ask it. */
const AI_LINK = `${API_ORIGIN}/mcp`;
const AI_EXAMPLE = "Use GamepadOS to make a gamepad for a racing game with big pedals, and give me the code.";

/** True only when the text really is on the clipboard. The second way is for a WebView that refuses the first. */
async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* try the older way */ }
  const box = document.createElement("textarea");
  const focused = document.activeElement as HTMLElement | null;
  try {
    box.value = text; box.readOnly = true; box.style.cssText = "position:fixed;top:0;left:0;opacity:0;user-select:text;-webkit-user-select:text";
    (focused?.parentElement ?? document.body).appendChild(box); box.select();   // inside the pop-up, which keeps the focus to itself
    return document.execCommand("copy");
  } catch { return false; } finally { box.remove(); focused?.focus?.({ preventScroll: true }); }
}

// ── open / closed, outside React ─────────────────────────────────────────────
let isOpen = false;
let openCount = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export function openLayoutDialog() { if (isOpen) return; isOpen = true; openCount++; emit(); }
export function closeLayoutDialog() { if (!isOpen) return; isOpen = false; emit(); }
export function isLayoutDialogOpen() { return isOpen; }

type Props = {
  /** Make the pad and open it in the editor. */
  onCreate: (template: string, name: string, color: string) => void;
  /** Fetch a shared pad by code and add it to the list. */
  onImport: (code: string) => Promise<{ error: string } | { name: string }>;
};

export function LayoutDialog({ onCreate, onImport }: Props) {
  const open = useSyncExternalStore(subscribe, isLayoutDialogOpen, isLayoutDialogOpen);
  return createPortal(
    <AnimatePresence>
      {open && <Inner key={openCount} onCreate={onCreate} onImport={onImport} />}
    </AnimatePresence>,
    document.body,
  );
}

function Inner({ onCreate, onImport }: Props) {
  const [panel, setPanel] = useState<"import" | "ai" | null>(null);
  const [copied, setCopied] = useState<{ what: "link" | "example"; ok: boolean } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [added, setAdded] = useState("");
  const reduced = useReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);
  useOverlayFocus(true, cardRef, closeLayoutDialog);

  // Track the visible viewport (keyboard open, native pan) so the card stays centred over what is visible.
  const readVp = () => { const vv = window.visualViewport; return { top: vv ? Math.round(vv.offsetTop) : 0, h: vv ? Math.round(vv.height) : window.innerHeight }; };
  const [vp, setVp] = useState(readVp);
  useEffect(() => {
    const vv = window.visualViewport;
    const update = () => { const n = readVp(); setVp((o) => (o.top === n.top && o.h === n.h ? o : n)); };
    vv?.addEventListener("resize", update); vv?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => { vv?.removeEventListener("resize", update); vv?.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, []);

  const create = (l: { key: string; name: string; color: string }) => { onCreate(l.key, l.name, l.color); closeLayoutDialog(); };
  const doImport = async () => {
    if (busy) return;
    const c = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (c.length < 4) { setAdded(""); setError("Enter the code from the person who shared the layout."); return; }
    setBusy(true); setError(""); setAdded("");
    const result = await onImport(c);
    setBusy(false);
    if ("error" in result) setError(result.error);
    else { setAdded(result.name); setCode(""); }
  };

  // A plain function (not a component), so rows are never re-created and keep their pressed state and focus.
  const row = (label: string, onClick: () => void, expanded?: boolean, controls?: string) => (
    <button key={label} type="button" className="calm-lay-option" onClick={onClick}
      {...(expanded !== undefined ? { "aria-expanded": expanded, "aria-controls": controls } : {})}>
      <strong>{label}</strong>
    </button>
  );

  const toggle = (which: "import" | "ai") => { setPanel((v) => (v === which ? null : which)); setError(""); setAdded(""); setCopied(null); };

  // The steps are long: once they have unfolded, slide their row to the top, or on a phone held sideways nothing seems to happen.
  useEffect(() => {
    if (panel !== "ai") return;
    const id = window.setTimeout(() => {
      const step = cardRef.current?.querySelector(".calm-lay-step"), head = cardRef.current?.querySelector('[aria-controls="calm-lay-ai"]');
      if (step && head) step.scrollBy({ top: head.getBoundingClientRect().top - step.getBoundingClientRect().top - 8, behavior: reduced ? "auto" : "smooth" });
    }, reduced ? 0 : 320);
    return () => window.clearTimeout(id);
  }, [panel, reduced]);

  // The same code box under both rows; only one of them is ever unfolded.
  const codeBox = (
    <>
      <div className="calm-lay-import-row">
        <input className="calm-lay-input calm-lay-code" value={code} maxLength={12} autoCapitalize="characters" aria-label="Share code"
          placeholder="Enter code" onChange={(e) => { setCode(e.target.value.toUpperCase()); setError(""); setAdded(""); }}
          onKeyDown={(e) => { if (e.key === "Enter") void doImport(); }} />
        <button type="button" className="calm-lay-primary" disabled={busy} onClick={() => void doImport()}>{busy ? "Adding…" : "Import"}</button>
      </div>
      {error && <p role="alert" className="calm-lay-error">{error}</p>}
      {added && <p role="status" className="calm-lay-added"><Check size={16} strokeWidth={3} aria-hidden="true" />{`Added “${added}” to your layouts`}</p>}
    </>
  );

  const copy = async (what: "link" | "example", text: string) => setCopied({ what, ok: await copyText(text) });
  const copyRow = (what: "link" | "example", text: string, label: string) => (
    <div className="calm-lay-ai-copy">
      <p className="calm-lay-ai-text" data-what={what} data-no-translate="">{text}</p>
      <button type="button" className="calm-lay-ai-btn" onClick={() => void copy(what, text)}>{copied?.what === what && copied.ok ? "Copied" : label}</button>
      {copied?.what === what && !copied.ok && <p role="alert" className="calm-lay-error">Could not copy. Press and hold the text to copy it.</p>}
    </div>
  );

  return (
    <motion.div className="gp-shell calm-dialog calm-lay-scrim" {...backdropIn} transition={{ duration: reduced ? 0 : 0.14, ease: EASE }}
      style={{ top: vp.top, height: vp.h }}>
      <motion.div ref={cardRef} className="calm-lay-card" role="dialog" aria-modal="true" aria-label="Create or import a layout"
        {...cardIn} transition={reduced ? { duration: 0 } : SPRING_SNAP}
        onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()} onTouchEnd={(e) => e.stopPropagation()}>
        <div className="calm-lay-step">
          <div className="calm-lay-head">
            <div className="calm-lay-headtext"><h3 className="calm-lay-title">Create a layout</h3></div>
            <button type="button" className="calm-lay-iconbtn" aria-label="Close" onClick={closeLayoutDialog}><X size={18} aria-hidden="true" /></button>
          </div>
          <div className="calm-lay-list">
            {LAYOUTS.map((l) => row(l.name, () => create(l)))}
            {row("Create custom pad", () => create(CUSTOM))}
            {row("Import from code", () => toggle("import"), panel === "import", "calm-lay-import")}
            <Collapse open={panel === "import"} id="calm-lay-import">
              <div className="calm-lay-import">
                {codeBox}
              </div>
            </Collapse>
            {row("Make with AI", () => toggle("ai"), panel === "ai", "calm-lay-ai")}
            <Collapse open={panel === "ai"} id="calm-lay-ai">
              <ol className="calm-lay-import calm-lay-ai">
                <li>
                  <p>Add this link to your AI, such as Claude or ChatGPT, as a custom connector (MCP).</p>
                  {copyRow("link", AI_LINK, "Copy link")}
                </li>
                <li>
                  <p>Ask it for the gamepad you want.</p>
                  {copyRow("example", t(AI_EXAMPLE), "Copy example")}
                </li>
                <li>
                  <p>Type the code it gives you.</p>
                  {codeBox}
                </li>
              </ol>
            </Collapse>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
