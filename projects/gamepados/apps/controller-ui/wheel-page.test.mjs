// Run: node wheel-page.test.mjs   (needs the preview server on port 5187)
// Wheel mode on the real page with a pretend phone: the tilt bar must show where the wheel is, also after the sensor lost
// its turns, after CALIBRATE while turned, after an app restart, and after a pop-up over the game (2026-12-24).
import puppeteer from "puppeteer";
import assert from "node:assert/strict";
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const page = await browser.newPage(), errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await page.setViewport({ width: 915, height: 412 });
  await page.setRequestInterception(true);
  page.on("request", (r) => (/^(http:\/\/127\.0\.0\.1:5187\/|data:)/.test(r.url()) ? r.continue() : r.abort()));
  await page.evaluateOnNewDocument(() => {
    if (!localStorage.getItem("gyro_on")) for (const [k, v] of Object.entries({ gyro_on: "1", gyro_wheel: "1", gyro_wheel_range: "900", gyro_deadzone: "0" })) localStorage.setItem(k, v);
    const s = (window.__phone = { angle: 0, turns: 0, frame: 1, age: 4, idle: false });      // angle = how the phone really is, turns = the sensor's own count
    window.AndroidBridge = {
      onUiReady() {}, getNetworkTelemetryJson: () => "{}", getSafeAreaTop: () => 0, getSafeAreaBottom: () => 0, getSafeAreaLeft: () => 0, getSafeAreaRight: () => 0,
      getGyroscopeDataJson: () => JSON.stringify({ nx: s.angle + 360 * s.turns, ny: 0, frame: s.frame, idle: s.idle, age: s.age }),
      nativeGyroCalibrate: () => JSON.stringify({ x: s.angle + 360 * s.turns, y: 0 }), setNativeGyroConfig: (j) => { window.__cfg = JSON.parse(j); },
    };
  });
  const open = async () => {
    await page.goto("http://127.0.0.1:5187/"); await page.waitForSelector('button[aria-label^="Play "]');
    await page.$eval('button[aria-label^="Play "]', (e) => e.click()); await page.waitForSelector('[data-screen="pad"]');
    await page.waitForFunction(() => !document.querySelector('[data-testid="curtain"]'), { timeout: 15000 });
  };
  // Turn the phone, a little every frame, as a hand does.
  const turn = (to) => page.evaluate((to) => new Promise((done) => { const s = window.__phone, step = () => { const d = to - s.angle; s.angle += Math.abs(d) < 25 ? d : Math.sign(d) * 25; s.angle === to ? setTimeout(done, 150) : requestAnimationFrame(step); }; step(); }), to);
  const set = (o) => page.evaluate((o) => { Object.assign(window.__phone, o); }, o).then(() => sleep(200));
  /** What the bar shows, in degrees of the wheel. */
  const shown = () => page.evaluate(() => { const v = (o) => { const e = [...document.querySelectorAll('[data-screen="pad"] div')].find((x) => x.style.transformOrigin === o && x.style.willChange === "transform"); return Number(/scaleX\(([-\d.e]+)\)/.exec(e.style.transform)[1]); };
    return Math.round((v("right center") - v("left center")) * 450); });
  const check = async (want, what) => { const got = await shown(); assert.ok(Math.abs(got - want) <= 3, `${what}: the bar shows ${got} degrees, the wheel is at ${want}`); console.log("ok  " + what); };

  await open();
  await check(0, "straight when opened");
  await turn(270); await check(270, "three quarters of a turn");
  await set({ turns: -2 }); await check(270, "the sensor lost its own turns");
  await turn(420); await check(420, "further, over a whole turn");
  await turn(-300); await check(-300, "all the way to the other side");
  await turn(270); await page.evaluate(() => { [...document.querySelectorAll("button")].find((b) => /^\s*CALIBRATE\s*$/i.test(b.textContent)).dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); }); await sleep(200);
  await check(0, "CALIBRATE while turned: this is straight now");
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("gp_gyro_zero"))), { x: -90, y: 0 }, "remembered without the whole turns");
  await open(); await set({ angle: 270, turns: 1 }); await check(0, "and still straight after the app was started again");
  assert.equal((await page.evaluate(() => window.__cfg)).zx, -90, "the phone's engine gets the same middle");

  await page.evaluate(() => localStorage.setItem("gp_gyro_zero", JSON.stringify({ x: 0, y: 0 }))); await open();
  await turn(270); await set({ age: 900 }); await check(0, "a silent sensor steers nothing");
  await set({ age: 4, frame: 2 }); await turn(360); await check(0, "pop-up while turned, phone brought back straight one way");
  await turn(270); await turn(180); await set({ frame: 3 }); await turn(0); await check(0, "and the other way");
  await turn(420); await check(420, "over a whole turn"); await set({ idle: true }); await sleep(1100); await check(0, "resting on a table (IDLE): the bar is empty, as no tilt is sent"); await set({ idle: false }); await turn(360); await check(0, "rested on a table while turned, then picked up straight");
  assert.deepEqual(errors, []);
  console.log("PASS wheel mode on the page");
} finally { await browser.close(); }
