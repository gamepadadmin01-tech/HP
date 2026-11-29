// Run: node camos-heat.test.mjs
// CamOS Heat Manager governor (src/camos/heat.ts, owner 2026-11-29). Pure logic, no browser needed.
import assert from "node:assert/strict";
import { govern, startGov, pressure, saverMask, UP_GAP, DOWN_AFTER, COOLEST_HOT, COOLEST_RESTORE } from "./src/camos/heat.ts";

const ALL = { preview: true, dim: true, hide: true };
const S60 = { fps: 60, quality: 1080 };
let ok = 0;
const t = (name, fn) => { fn(); ok++; console.log("ok -", name); };

/** Run the governor for `ms` with one tick a second. */
function run(g, reading, rule, steps, stream, from, ms) {
  for (let now = from; now <= from + ms; now += 1000) g = govern(g, reading, rule, steps, stream, now);
  return g;
}

t("pressure: levels and minutes left", () => {
  assert.equal(pressure({ heat: "cool" }), 0);
  assert.equal(pressure({ heat: "warm" }), 1);
  assert.equal(pressure({ heat: "hot" }), 2);
  assert.equal(pressure({ heat: "veryhot" }), 3);
  assert.equal(pressure({ heat: "cool", minutesLeft: 7 }), 2, "under 8 minutes left counts as hot");
  assert.equal(pressure({ heat: "warm", minutesLeft: 2.5 }), 3, "under 3 minutes left counts as very hot");
  assert.equal(pressure({ heat: "cool", minutesLeft: -1 }), 0, "unknown minutes changes nothing");
});

t("mask follows the user's order and skips switched-off steps", () => {
  assert.equal(saverMask(0, ALL), 0);
  assert.equal(saverMask(1, ALL), 1);
  assert.equal(saverMask(2, ALL), 3);
  assert.equal(saverMask(3, ALL), 7);
  assert.equal(saverMask(1, { preview: false, dim: true, hide: true }), 2, "first ALLOWED step is the dim");
  assert.equal(saverMask(3, { preview: true, dim: false, hide: false }), 1);
});

t("keep quality: steps go up one at a time, at most every 15 s", () => {
  let g = startGov(0);
  g = govern(g, { heat: "veryhot" }, "quality", ALL, S60, 0);
  assert.equal(g.phone, 1, "first step at once");
  g = run(g, { heat: "veryhot" }, "quality", ALL, S60, 1000, UP_GAP - 2000);
  assert.equal(g.phone, 1, "no second step before 15 s");
  g = run(g, { heat: "veryhot" }, "quality", ALL, S60, UP_GAP, 2 * UP_GAP);
  assert.equal(g.phone, 3, "all three after ~30 s");
  assert.equal(g.fpsDown, false); assert.equal(g.qualityDown, false, "keep quality never touches the stream");
});

t("keep quality: steps come back down slowly (90 s each)", () => {
  let g = run(startGov(0), { heat: "veryhot" }, "quality", ALL, S60, 0, 40_000);
  assert.equal(g.phone, 3);
  g = run(g, { heat: "cool" }, "quality", ALL, S60, 41_000, DOWN_AFTER - 2000);
  assert.equal(g.phone, 3, "still on before 90 s of cool");
  g = run(g, { heat: "cool" }, "quality", ALL, S60, 41_000 + DOWN_AFTER - 1000, DOWN_AFTER * 2 + 5000);
  assert.equal(g.phone, 0, "all off after ~3 × 90 s of cool");
});

t("short cool moment does not undo a step", () => {
  let g = run(startGov(0), { heat: "hot" }, "quality", ALL, S60, 0, 30_000);
  assert.equal(g.phone, 2);
  g = run(g, { heat: "warm" }, "quality", ALL, S60, 31_000, 30_000);
  g = run(g, { heat: "hot" }, "quality", ALL, S60, 62_000, 5_000);
  g = run(g, { heat: "warm" }, "quality", ALL, S60, 68_000, 60_000);
  assert.equal(g.phone, 2, "the calm timer restarts when heat comes back");
});

t("user switching a step off takes effect at once", () => {
  let g = run(startGov(0), { heat: "veryhot" }, "quality", ALL, S60, 0, 40_000);
  g = govern(g, { heat: "veryhot" }, "quality", { preview: true, dim: true, hide: false }, S60, 41_000);
  assert.equal(g.phone, 2);
});

t("coolest: 60 → 30 after a minute hot, then 1080 → 720 when very hot; balanced never does", () => {
  let g = run(startGov(0), { heat: "hot" }, "coolest", ALL, S60, 0, COOLEST_HOT + 1000);
  assert.equal(g.fpsDown, true); assert.equal(g.qualityDown, false);
  const b = run(startGov(0), { heat: "veryhot" }, "balanced", ALL, S60, 0, 600_000);
  assert.equal(b.fpsDown || b.qualityDown, false, "balanced keeps the stream");
  g = run(g, { heat: "veryhot" }, "coolest", ALL, S60, COOLEST_HOT + 2000, 200_000);
  assert.equal(g.qualityDown, true, "resolution only after the frame rate, and 3 minutes after the last restart");
});

t("coolest: no frame-rate step for a 30 fps stream, and restores one step per 3 cool minutes", () => {
  const g30 = run(startGov(0), { heat: "hot" }, "coolest", ALL, { fps: 30, quality: 720 }, 0, 300_000);
  assert.equal(g30.fpsDown, false);
  let g = run(startGov(0), { heat: "veryhot" }, "coolest", ALL, S60, 0, 400_000);
  assert.equal(g.fpsDown && g.qualityDown, true);
  g = run(g, { heat: "cool" }, "coolest", ALL, S60, 401_000, COOLEST_RESTORE + 1000);
  assert.equal(g.qualityDown, false, "1080p back first"); assert.equal(g.fpsDown, true);
  g = run(g, { heat: "cool" }, "coolest", ALL, S60, 401_000 + COOLEST_RESTORE + 2000, COOLEST_RESTORE + 1000);
  assert.equal(g.fpsDown, false, "then 60 fps");
});

t("switching away from coolest puts the stream back", () => {
  let g = run(startGov(0), { heat: "hot" }, "coolest", ALL, S60, 0, COOLEST_HOT + 1000);
  assert.equal(g.fpsDown, true);
  g = govern(g, { heat: "hot" }, "quality", ALL, S60, COOLEST_HOT + 2000);
  assert.equal(g.fpsDown, false);
});

console.log(`\n${ok} checks passed`);
