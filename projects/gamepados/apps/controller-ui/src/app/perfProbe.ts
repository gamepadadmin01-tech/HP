// Frame probe for TEST builds only (built with VITE_PERF=1; never in a store build). Writes to the phone's log through
// AndroidBridge.logMetric (logcat, tag "GPM"), so frame problems can be read on a real phone:
//  • every slow frame (over 12 ms) with what it spent the time on: script (which function), style + layout, paint;
//  • every 5 s while nothing is touched: which animations are still running, and who keeps asking for frames.
const tag = "[GPPERF]";
const log = (o: unknown) => { const line = tag + " " + JSON.stringify(o); const b = (window as any).AndroidBridge; if (b?.logMetric) b.logMetric(line); else console.log(line); };

try {
  new PerformanceObserver((list) => {
    for (const e of list.getEntries() as any[]) {
      if (e.duration < 12) continue;
      const styleLayout = e.styleAndLayoutStart ? Math.round(e.startTime + e.duration - e.styleAndLayoutStart) : null;
      log({ k: "slow", ms: Math.round(e.duration), block: Math.round(e.blockingDuration ?? 0),
        styleLayoutPaint: styleLayout, render: e.renderStart ? Math.round(e.startTime + e.duration - e.renderStart) : null,
        scripts: (e.scripts || []).filter((s: any) => s.duration > 2).slice(0, 4).map((s: any) => ({
          ms: Math.round(s.duration), fn: s.sourceFunctionName, inv: String(s.invoker).slice(0, 60), layout: Math.round(s.forcedStyleAndLayoutDuration || 0) })) });
    }
  }).observe({ type: "long-animation-frame", buffered: false });
} catch (err) { log({ k: "no-loaf", err: String(err) }); }

// Who asks for frames: count requestAnimationFrame callers (first app frame in the stack) per 5 s.
const counts = new Map<string, number>();
const raf = window.requestAnimationFrame.bind(window);
window.requestAnimationFrame = (cb: FrameRequestCallback) => {
  const st = (new Error().stack || "").split("\n").slice(2, 5).map((l) => l.trim().replace(/https?:\/\/[^)]*\//, "")).join(" < ");
  counts.set(st, (counts.get(st) || 0) + 1);
  return raf(cb);
};
let lastTouch = 0;
addEventListener("pointerdown", () => { lastTouch = performance.now(); }, true);
setInterval(() => {
  const idle = performance.now() - lastTouch > 5000;
  const anims = document.getAnimations().filter((a) => a.playState === "running").map((a: any) => {
    const t = a.effect?.target as Element | undefined;
    return `${a.constructor.name}:${a.animationName || a.transitionProperty || a.id || "waapi"}@${t ? t.tagName.toLowerCase() + "." + String(t.className).split(" ").slice(0, 2).join(".") : "?"}`;
  });
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  counts.clear();
  if (idle) log({ k: "idle", anims: anims.slice(0, 8), raf: top });
}, 5000);
log({ k: "probe-on", ua: navigator.userAgent.slice(-40) });

// Each tap: how long until the screen changed, split into waiting, our handler (React), and drawing.
try {
  new PerformanceObserver((list) => {
    for (const e of list.getEntries() as any[]) {
      if (!/click|pointerup|pointerdown/.test(e.name)) continue;
      log({ k: "tap", ev: e.name, total: Math.round(e.duration), wait: Math.round(e.processingStart - e.startTime),
        handler: Math.round(e.processingEnd - e.processingStart), draw: Math.round(e.startTime + e.duration - e.processingEnd),
        on: e.target ? (e.target as Element).tagName.toLowerCase() + "." + String((e.target as Element).className).split(" ")[0] : "?" });
    }
  }).observe({ type: "event", durationThreshold: 16, buffered: false } as any);
} catch (err) { log({ k: "no-event-timing", err: String(err) }); }

// For 0.8 s after each tap: the main thread's frame gaps (ms). A gap over 9 ms at 120 Hz is a missed frame.
addEventListener("pointerup", () => {
  const t0 = performance.now(); let last = t0; const gaps: number[] = [];
  const step = (now: number) => { gaps.push(Math.round((now - last) * 10) / 10); last = now; if (now - t0 < 800) raf(step); else log({ k: "gaps", n: gaps.length, missed: gaps.filter((g) => g > 9.5).length, gaps: gaps.slice(0, 30) }); };
  raf(step);
}, true);
export {};
