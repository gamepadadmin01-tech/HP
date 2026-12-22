// The portal's banners for this app: a strip people swipe, one banner at a time. Same look and rules as GamepadOS's
// BannerSlider.tsx (its styles are in styles/calm-shell.css), but with no GamepadOS code behind it, so any app can use it.
import React, { useRef, useState } from "react";
import { X } from "lucide-react";
import { bannerInLanguage, closeBanner, visibleBanners, type AppBanner } from "../app/store/banners";
import type { NoticeAction } from "../app/store/notifications";
import { kit, say } from "./host";
import { useServer } from "./server";

export function Banners({ onAction }: { onAction: (a: NoticeAction) => void }) {
  const { banners } = useServer();
  const [, redraw] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const list = visibleBanners(banners);
  if (!list.length) return null;
  const run = (a: NoticeAction) => (a.kind === "link" && a.url ? kit().openUrl(a.url) : onAction(a));
  return <section className="calm-banners" data-testid="kit-banners" aria-label={say("Updates")}>
    <div ref={strip} className="calm-banner-strip" onScroll={() => { const el = strip.current; if (el?.clientWidth) setAt(Math.round(el.scrollLeft / el.clientWidth)); }}>
      {list.map((raw) => <div className="calm-banner-slot" key={raw.id}>
        <One b={bannerInLanguage(raw, kit().lang?.() || "en")} run={run} close={() => { closeBanner(raw); redraw((n) => n + 1); }} /></div>)}
    </div>
    {list.length > 1 && <div className="calm-banner-dots" aria-hidden="true">{list.map((b, i) => <span key={b.id} className={i === Math.min(at, list.length - 1) ? "is-on" : ""} />)}</div>}
  </section>;
}

function One({ b, run, close }: { b: AppBanner; run: (a: NoticeAction) => void; close: () => void }) {
  const [ok, setOk] = useState(true);
  const picture = !!b.image && ok, words = !!(b.title || b.text);
  const inside = <>
    {picture && <img className="calm-banner-img" src={b.image} alt="" onError={() => setOk(false)} />}
    {picture && words && <span className="calm-banner-shade" aria-hidden="true" />}
    {(words || b.action) && <span className={`calm-banner-words${picture ? " on-picture" : ""}`}>
      {b.title && <strong>{b.title}</strong>}{b.text && <small>{b.text}</small>}
      {b.action && <span className="calm-banner-button">{b.action.label}</span>}</span>}
  </>;
  return <div className={`calm-banner${picture ? " has-picture" : ""}${words ? "" : " picture-only"}`}>
    {b.action ? <button type="button" className="calm-banner-hit" onClick={() => run(b.action!)}>{inside}</button> : <div className="calm-banner-hit">{inside}</div>}
    {!b.pinned && <button type="button" className="calm-banner-close" onClick={close} aria-label={say("Close")}><span aria-hidden="true"><X size={14} /></span></button>}
  </div>;
}
