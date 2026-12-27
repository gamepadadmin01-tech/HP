import React, { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { LANGS, setLangChoice, t, useLang, type LangChoice } from "./index";

/** The list of languages for an app's Settings. Shows four at a time and scrolls for the rest (owner, 2026-12-16: "there
 *  are many… show only 4 languages at first, later they can scroll"). On opening, the chosen one is scrolled into view; a
 *  soft fade at the bottom edge says there is more, and goes away at the end of the list. */
export function LanguageList({ open, onPick }: { open: boolean; onPick?: () => void }) {
  const { choice } = useLang();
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
  const options: { code: LangChoice; name: string }[] = [{ code: "auto", name: t("Automatic (phone language)") }, ...LANGS];
  return <div ref={ref} role="radiogroup" aria-label={t("Language")} className="calm-lang-list calm-lang-scroll" data-end={atEnd ? "1" : "0"} onScroll={check}>
    {options.map((o) => <button key={o.code} type="button" role="radio" aria-checked={choice === o.code} lang={o.code === "auto" ? undefined : o.code}
      data-testid={`lang-${o.code}`} onClick={() => { setLangChoice(o.code); onPick?.(); }}>
      <span>{o.name}</span>{choice === o.code && <Check size={18} aria-hidden="true" />}
    </button>)}
  </div>;
}
