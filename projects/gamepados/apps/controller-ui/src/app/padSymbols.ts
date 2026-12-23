// The first controller open after launch froze for a moment (2026-12-23). Measured: most of the pad's first layout was the
// browser finding a font for the symbols our own fonts do not have (the HOME gamepad picture, the menu sign, the arrows);
// the second open was instant. So those are looked up once while Home is idle, one per step, in a hidden element.
// They are drawn exactly as on the pad (same svg scale and sizes as the standard layout): fonts are prepared per size.
const INTER = "Inter,sans-serif";
const SYMBOLS: [text: string, size: number, weight: number, font: string, spacing: number][] = [
  ["🎮", 24, 800, INTER, -0.48], ["≡", 28, 800, INTER, -0.56],
  ["▲", 38.7, 700, "monospace", 0], ["▶", 38.7, 700, "monospace", 0], ["▼", 38.7, 700, "monospace", 0], ["◀", 38.7, 700, "monospace", 0],
];
const START_MS = 1200;

/** Prepare the pad's symbols in idle moments. Returns a stop function. */
export function preparePadSymbols(): () => void {
  let stopped = false, timer = 0, idle = 0;
  const w = window as any;
  const next = (i: number) => {
    if (stopped || i >= SYMBOLS.length) return;
    const step = () => {
      if (stopped) return;
      const [text, size, weight, font, spacing] = SYMBOLS[i];
      const long = Math.max(window.innerWidth, window.innerHeight), short = Math.min(window.innerWidth, window.innerHeight);
      const el = document.createElement("div");
      el.setAttribute("aria-hidden", "true");
      el.style.cssText = "position:fixed;left:0;top:0;visibility:hidden;pointer-events:none";
      el.innerHTML = `<svg viewBox="0 0 1280 570" width="${long}" height="${short}"><text font-size="${size}" font-weight="${weight}" `
        + `style="font-family:${font};letter-spacing:${spacing}px">${text}</text></svg>`;
      document.body.appendChild(el);
      el.getBoundingClientRect();
      el.remove();
      timer = window.setTimeout(() => next(i + 1), 60);
    };
    if (w.requestIdleCallback) idle = w.requestIdleCallback(step, { timeout: 1500 }); else step();
  };
  timer = window.setTimeout(() => next(0), START_MS);
  return () => { stopped = true; window.clearTimeout(timer); if (idle) w.cancelIdleCallback?.(idle); };
}
