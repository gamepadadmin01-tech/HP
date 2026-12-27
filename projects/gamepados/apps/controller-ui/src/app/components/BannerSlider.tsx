// The banner slider at the bottom of Home (owner, 2026-12-09: "a slim strip at the bottom … a banner slider which can
// have multiple banners sliding about updates"). The banners, their order and their rules come from the portal
// (store/banners.ts). Nothing is drawn, and no space is taken, while no banner is switched On.
//
// Motion, kept simple (feedback-app-motion-rules): the strip is a native horizontal scroller with snap points, so a
// swipe is the phone's own scrolling. Every 6 s it glides to the next banner, never while the player's finger is on
// it, never with "reduce motion" on, and not while the app is in the background. Closing a banner fades it out.

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { EXIT, FADE } from "../motion";
import { useLang } from "../../kit/i18n";
import { openUrl } from "../platform/native";
import { getAppConfig, onAppConfigChange } from "../store/appConfig";
import { bannerInLanguage, closeBanner, visibleBanners, type AppBanner } from "../store/banners";
import type { NoticeAction } from "../store/notifications";

const NEXT_EVERY_MS = 6000;
const PAUSE_AFTER_TOUCH_MS = 8000;

/** A banner's button goes where a notification's button would: links open here, the rest is handled by App.tsx. */
function runAction(a: NoticeAction) {
  if (a.kind === "link" && a.url) { openUrl(a.url); return; }
  window.dispatchEvent(new CustomEvent("gamepados:notice-action", { detail: a }));
}

export function BannerSlider() {
  const cfg = useSyncExternalStore(onAppConfigChange, getAppConfig, getAppConfig);
  const { t, lang } = useLang();
  const reduced = useReducedMotion();
  const [closedNow, setClosedNow] = useState(0);         // bumps when the player closes one
  const banners = useMemo(() => visibleBanners(cfg.banners).map((b) => bannerInLanguage(b, lang)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cfg.banners, lang, closedNow]);
  const strip = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const touchedAt = useRef(0);

  // Which banner is in view, from the scroll position.
  const onScroll = () => {
    const el = strip.current;
    if (!el || !el.clientWidth) return;
    setAt(Math.max(0, Math.min(banners.length - 1, Math.round(el.scrollLeft / el.clientWidth))));
  };
  const goTo = (i: number, smooth = true) => {
    const el = strip.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: smooth && !reduced ? "smooth" : "auto" });
  };
  useEffect(() => { if (at > banners.length - 1) goTo(Math.max(0, banners.length - 1), false); }, [banners.length]);

  // The automatic glide to the next banner.
  useEffect(() => {
    if (banners.length < 2 || reduced) return;
    const id = window.setInterval(() => {
      if (document.hidden || Date.now() - touchedAt.current < PAUSE_AFTER_TOUCH_MS) return;
      const el = strip.current;
      if (!el || !el.clientWidth) return;
      const now = Math.round(el.scrollLeft / el.clientWidth);
      goTo(now + 1 >= banners.length ? 0 : now + 1);
    }, NEXT_EVERY_MS);
    return () => window.clearInterval(id);
  }, [banners.length, reduced]);

  const close = (b: AppBanner) => { closeBanner(cfg.banners.find((x) => x.id === b.id) ?? b); setClosedNow((n) => n + 1); };
  const touched = () => { touchedAt.current = Date.now(); };

  return <AnimatePresence initial={false}>
    {banners.length > 0 && <motion.section key="banners" className="calm-banners" data-testid="home-banners"
      aria-roledescription="carousel" aria-label={t("Updates")}
      initial={{ opacity: 0 }} animate={{ opacity: 1, transition: FADE }} exit={{ opacity: 0, transition: EXIT, pointerEvents: "none" } as any}>
      <div ref={strip} className="calm-banner-strip" onScroll={onScroll} onPointerDown={touched} onTouchStart={touched}>
        <AnimatePresence initial={false}>
          {banners.map((b, i) => <motion.div key={b.id} className="calm-banner-slot" role="group"
            aria-roledescription="slide" aria-label={`${i + 1} / ${banners.length}`}
            exit={{ opacity: 0, transition: EXIT, pointerEvents: "none" } as any}>
            <Banner b={b} onClose={() => close(b)} closeLabel={t("Close")} />
          </motion.div>)}
        </AnimatePresence>
      </div>
      {banners.length > 1 && <div className="calm-banner-dots" aria-hidden="true">
        {banners.map((b, i) => <span key={b.id} className={i === at ? "is-on" : ""} />)}
      </div>}
    </motion.section>}
  </AnimatePresence>;
}

function Banner({ b, onClose, closeLabel }: { b: AppBanner; onClose: () => void; closeLabel: string }) {
  const [imageOk, setImageOk] = useState(true);
  const picture = !!b.image && imageOk;
  const words = !!(b.title || b.text);
  const body = <>
    {picture && <img className="calm-banner-img" src={b.image} alt="" loading="lazy" decoding="async" onError={() => setImageOk(false)} />}
    {picture && words && <span className="calm-banner-shade" aria-hidden="true" />}
    {words || b.action ? <span className={`calm-banner-words${picture ? " on-picture" : ""}`}>
      {b.title && <strong>{b.title}</strong>}
      {b.text && <small>{b.text}</small>}
      {b.action && <span className="calm-banner-button">{b.action.label}</span>}
    </span> : null}
  </>;
  return <div className={`calm-banner${picture ? " has-picture" : ""}${words ? "" : " picture-only"}`} data-testid="home-banner" data-pinned={b.pinned || undefined}>
    {b.action
      ? <button type="button" className="calm-banner-hit" onClick={() => runAction(b.action!)} aria-label={[b.title, b.text, b.action.label].filter(Boolean).join(". ")}>{body}</button>
      : <div className="calm-banner-hit" role={words ? undefined : "img"} aria-label={words ? undefined : b.title || "Banner"}>{body}</div>}
    {!b.pinned && <button type="button" className="calm-banner-close" data-testid="home-banner-close" onClick={onClose} aria-label={closeLabel}>
      <span aria-hidden="true"><X size={14} /></span>
    </button>}
  </div>;
}
