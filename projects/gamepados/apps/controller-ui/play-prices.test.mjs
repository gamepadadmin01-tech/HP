// Run: node play-prices.test.mjs
// Google Play's own prices on the plan cards (the REAL src/app/store/playPrices.ts). Until 2026-12-24 every product was
// asked for once per run of the app: if Google Play could not answer at that moment, the plan had no price until the app
// was restarted.
import assert from "node:assert/strict";
import { build } from "esbuild";

const out = await build({
  entryPoints: ["src/app/store/playPrices.ts"], bundle: true, write: false, format: "esm", platform: "node", logLevel: "silent",
  plugins: [{ name: "stubs", setup(b) {
    b.onResolve({ filter: /platform.native$/ }, () => ({ path: "native", namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: `export const queryPlayPrices = (ids) => { globalThis.asked.push(ids.join()); return globalThis.hasPlay; };`, loader: "js" }));
  } }],
});
globalThis.window = globalThis; globalThis.asked = []; globalThis.hasPlay = false;
let now = 1000; performance.now = () => now;
const m = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
const app = "gpos_lifetime", pack = "gpos_pack";
let told = 0; m.onPlayPricesChange(() => { told++; });

m.requestPlayPrices([app, pack]); m.requestPlayPrices([app, pack]);
assert.equal(asked.length, 2, "a build without Play Billing says no: nothing is remembered");
hasPlay = true; asked = [];
m.requestPlayPrices([app, undefined, pack]); assert.deepEqual(asked, ["gpos_lifetime,gpos_pack"]);
now += 5000; m.requestPlayPrices([app, pack]); assert.equal(asked.length, 1, "not again while the answer may still come");
onPlayPrices(JSON.stringify({ [app]: "\u20b929.00" }));                    // the second plan's question got no answer
assert.equal(m.getPlayPrice(app), "\u20b929.00"); assert.equal(m.getPlayPrice(pack), null); assert.equal(told, 1);
now += 30_000; m.requestPlayPrices([app, pack]); assert.equal(asked.at(-1), pack, "asked again, only for the missing one");
onPlayPrices(JSON.stringify({ [pack]: "\u20b939.00" })); assert.equal(m.getPlayPrice(pack), "\u20b939.00");
now += 1e6; const n = asked.length; m.requestPlayPrices([app, pack]); assert.equal(asked.length, n, "both known: never again");
onPlayPrices("not json"); assert.equal(m.getPlayPrice(app), "\u20b929.00", "an unreadable answer changes nothing");
console.log("play-prices.test.mjs - all assertions passed");
