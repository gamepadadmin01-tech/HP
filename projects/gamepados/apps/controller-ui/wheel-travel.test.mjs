// Run: node wheel-travel.test.mjs   (Node 24 runs the .ts file directly)
// The same table lives in android-client/.../WheelTravelTest.kt: keep them in step.
import assert from "node:assert/strict";
import { WheelTravel, shortestTurn } from "./src/app/wheelTravel.ts";

// [ms, fresh start number, reading, wheel angle expected]; "restart" = CALIBRATE, tilt off, controller opened.
const T = {
  "two and a half turns and back": [[0, 1, 0, 0], [5, 1, 170, 170], [10, 1, 340, 340], [15, 1, 450, 450], [20, 1, 300, 300], [25, 1, 140, 140], [30, 1, 0, 0], [35, 1, -170, -170], [40, 1, -340, -340]],
  "the sensor drops its own turns": [[0, 1, 0, 0], [5, 1, 170, 170], [10, 1, 340, 340], [15, 1, 40, 400], [20, 1, -720, 360], [25, 1, 1, 361]],
  "a saved middle one turn away": [[0, 1, 361, 1], [5, 1, 460, 100]],
  "opened with the phone turned round, then brought upright either way": [[0, 1, 170, 170], [5, 1, 190, -170], [10, 1, 320, -40], [15, 1, 360, 0], [20, 1, 460, 100],
    "restart", [25, 1, 530, 170], [30, 1, 440, 80], [35, 1, 360, 0]],
  "no turn is counted while it was never upright": [[0, 1, 179, 179], [5, 1, 181, -179], [10, 1, 179, 179], [15, 1, 181, -179], [20, 1, 0, 0]],
  "a fresh start while turned: upright is the middle again, whichever way it goes back": [[0, 1, 0, 0], [5, 1, 170, 170], [10, 1, 270, 270], [15, 2, 270, -90], [20, 2, 170, 170], [25, 2, 0, 0],
    [30, 2, 170, 170], [35, 2, 270, 270], [40, 3, 270, -90], [45, 3, 360, 0]],
  "silent for a moment: goes on counting; for longer than a second: starts again": [[0, 1, 0, 0], [5, 1, 150, 150], [10, 1, 270, 270], [900, 1, 300, 300], [2000, 1, 300, -60], [2005, 1, 360, 0]],
  "CALIBRATE while turned": [[0, 1, 0, 0], [5, 1, 150, 150], [10, 1, 270, 270], "restart", [15, 1, 0, 0], [20, 1, 100, 100]],
};
for (const [name, steps] of Object.entries(T)) {
  const w = new WheelTravel();
  for (const s of steps) {
    if (s === "restart") { w.restart(); continue; }
    const [ms, frame, delta, want] = s, got = w.next(delta, frame, ms + 5000);
    assert.ok(Math.abs(got - want) < 0.01, `${name}: at ${ms} ms, reading ${delta}: ${got}, expected ${want}`);
  }
}

// Any continuous turning from upright is followed exactly, whatever whole turns the sensor adds or drops.
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
for (let run = 0; run < 200; run++) {
  const w = new WheelTravel(); let a = (rnd() - 0.5) * 80;
  for (let i = 0; i < 400; i++) {
    a = Math.max(-1000, Math.min(1000, a + (rnd() - 0.5) * 300));
    if (!i) a = (rnd() - 0.5) * 80;
    const got = w.next(a + 360 * Math.floor((rnd() - 0.5) * 6), 1, 5000 + i * 8);
    assert.ok(Math.abs(got - a) < 1e-6, `run ${run} step ${i}: ${got}, wheel really at ${a}`);
  }
}
assert.equal(shortestTurn(540), -180); assert.equal(shortestTurn(-190), 170); assert.equal(shortestTurn(720.5), 0.5);
console.log("wheel travel: all good");
