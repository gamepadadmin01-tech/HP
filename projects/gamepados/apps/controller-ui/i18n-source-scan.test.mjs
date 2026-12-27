// Run: node i18n-source-scan.test.mjs        both apps, one after the other
//      node i18n-source-scan.test.mjs --app=camos | --app=gamepados     (--list: print every text it knows, translated
//      or not; --missing=<file>: write the untranslated ones as a JSON list; --src=<folder>: another copy)
// Every English text an app shows must have a translation in all 19 languages: in the shared words (kit/i18n/common) or
// in the app's own (app/i18n/locales, camos/i18n/locales), never in both. The CamOS and GamepadOS release builds run
// this and stop when a word is missing. Written 2026-12-25: more
// than 50 texts (the out-of-play-time screen, the Google Play note, "the PC does not answer") had stayed English
// since 2.1, because a new text was only translated when somebody remembered to.
//
// It reads the source, puts glued texts together ("a" + "b") and fills the holes of a text with values that can really
// stand there. A text that is not for players goes on the ALLOW list below, with the reason.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = process.argv.find((a) => a.startsWith("--src="))?.slice(6) ?? "src";
const APP = process.argv.find((a) => a.startsWith("--app="))?.slice(6);
if (!APP) {
  const runs = ["gamepados", "camos"].map((app) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), `--app=${app}`, ...process.argv.slice(2)], { stdio: "inherit" }).status);
  process.exit(runs.some((x) => x !== 0) ? 1 : 0);
}
assert.ok(APP === "gamepados" || APP === "camos", `unknown app ${APP}`);
const CAMOS = APP === "camos";
const SKIP_DIRS = CAMOS ? /^(i18n|ui)$/ : /^(i18n|camos|ui)$/;                // languages themselves, the other app, unused parts
const SKIP_FILES = CAMOS ? /^$/ : /^(TesterCard|KillLock|play|server|testers)\.tsx?$/;       // src/kit: only CamOS shows these
const COMMON = path.join(ROOT, "kit/i18n/common");
const LOCALES = path.join(ROOT, CAMOS ? "camos/i18n/locales" : "app/i18n/locales");

// CamOS uses some of GamepadOS's screens, and only parts of them. What it really uses is read from its built page: the
// files in it, and of those only the texts that are still there.
let used = null, page = "";
if (CAMOS) {
  const { build } = await import("esbuild");
  const r = await build({ entryPoints: [path.join(ROOT, "camos/main.tsx")], bundle: true, write: false, metafile: true, outdir: "x", format: "esm", platform: "browser", jsx: "automatic", charset: "utf8", logLevel: "error",
    define: { "process.env.NODE_ENV": '"production"', __PLAY__: "false" }, loader: { ".css": "empty", ".json": "empty", ".svg": "empty", ".png": "empty", ".jpg": "empty", ".webp": "empty", ".woff2": "empty" } });
  used = new Set(Object.values(r.metafile.outputs).flatMap((o) => Object.entries(o.inputs)).filter(([, v]) => v.bytesInOutput > 0).map(([f]) => path.resolve(f)));
  page = plain(r.outputFiles[0].text);
}
function plain(t) { return t.replace(/\\n/g, " ").replace(/\\(["'`])/g, "$1").replace(/\s+/g, " "); }
/** Is this text (its longest piece without holes) in the CamOS page? */
const inPage = (t) => page.includes(plain(t.split(/\u0001[^\u0002]*\u0002/).sort((x, y) => y.length - x.length)[0]).trim());

/** What a hole in a text can be, by the code that fills it. Everything else is tried as a number and as a word. */
const HOLES = [
  [/minutesShort|rewardShort/, ["30 min"]],
  [/minutesText|(words|ruleWords\(\))\.(reward|cap|welcome)|\bw\.reward/, ["30 minutes"]],
  [/^plan\.displayName$/, ["Lifetime", "The Pack"]],                // the plans on sale, as the server names them
  [/=== 1 \? "" : "s"/, ["", "s"]],
  [/^brand$/, ["GamepadOS"]],
  [/^relativeTime/, ["just now"]],   // its other answers: TabAccount.tsx relativeTime(), checked one by one below
];
/** The other answers of relativeTime(): "Last backed up …" is one entry per answer. */
const ALSO = ["just now", "5 min ago", "2 hr ago", "yesterday", "3 days ago"].map((x) => `Last backed up ${x}`)
  // the time rules can be changed in the portal: the forms minutesText() gives for 30 to 180 minutes
  .concat(["30 minutes", "1 hour", "2 hours"].flatMap((x) => [`Ads are available when your play time is below ${x}.`, `You already had ${x} or more saved, so this ad didn't add time.`]));
const ANY = ["7", "Name"];

/** Not shown to players, or deliberately the same in every language. */
const ALLOW = [
  /^(GamepadOS|CamOS|CamOS Premium|Google Play|Amazon Appstore|Indus Appstore|Wi-Fi|USB|gamepad\.space|OK)$/,   // names
  /^(LT|RT|LB|RB|LS|RS|DPAD|ABXY|L-Mod|R-Mod|L Stick|R Stick|\u0001pad\.name\u0002 \(Copy\))$/,        // as printed on the buttons; the name of a copied layout
  /^Add \u0001it\.tag\u0002$|^\u0001n\u0002 star\u0001|^Banner$/,         // read out by a screen reader only
  /^\u0001[^\u0002]*dailySeconds[^\u0002]*\u0002 hours a day$/,        // no plan by the hour is sold any more
  /^\u0001t\("(Normal|Automatic)"\)\u0002|^· Language$/,              // t() already translated it; "Language" stays readable on purpose
  /^\u0001[^\u0002]*\u0002(°C|\/10| hr| minute\u0001.*)$/,              // units; the parts of minutesText()
  /^: v\u0001|^HTTP \u0001|^Bearer \u0001|^Resets in \u0001/,           // a version; an error for the log; a request header; not shown any more
  /^(FPS Pro Layout|Fighter Arcade|Racing Layout|RPG Adventure|Blank Canvas|My Custom Pad|App User)$/,           // saved with the layout or the ticket, then the player's own words
  /^\u0001selectedBtn\.type\u0002 settings$/,                       // English only: the others show "Widget settings"
  /^\u0001\w+\u0002 (min|hr|days) ago$/,                            // relativeTime(): shown inside "Last backed up …"
  /^Lasts \u0001p\.durationMonths\u0002 months$/,                   // no plan by the month is sold any more
  /Phone details|^In-app rating: |What they told us/,               // the text of a support ticket: we read it, in English
  /^(unknown \(older app\)|ringer \u0001.*|motor yes|NO MOTOR|battery saver (ON|off)|DND (on|off)|phone vibration on|PHONE VIBRATION OFF|media vibration .*|touch feedback (on|off))$/,   // the same ticket
  /^adopt versioned storage/,                                       // the name of a storage migration
];

const read = (dir) => Object.fromEntries(fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => [f.replace(".json", ""), JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))]));
const shared = read(COMMON), own = read(LOCALES);
assert.deepEqual(Object.keys(own), Object.keys(shared), "the app and the shared words have the same languages");
const dicts = Object.fromEntries(Object.keys(own).map((l) => [l, { ...shared[l], ...own[l] }]));
for (const l of Object.keys(own)) assert.deepEqual(Object.keys(own[l]).filter((k) => k in shared[l]), [], `${l}: in the shared words AND in the app's own`);
const matcher = (dict) => {
  const pats = Object.keys(dict).filter((k) => /\{\w+\}/.test(k)).map((k) => new RegExp("^" + k.split(/(\{\w+\})/)
    .map((p) => (/^\{\w+\}$/.test(p) ? "(.+?)" : p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).join("") + "$"));
  return (t) => t in dict || pats.some((r) => r.test(t));
};
const knows = matcher(dicts["de-DE"]);

/** All values an expression can have as text, or null when it is not a text. Holes become \u0001<code>\u0002. */
function texts(n) {
  if (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isNonNullExpression(n)) return texts(n.expression);
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return [n.text];
  if (ts.isTemplateExpression(n)) return [n.head.text + n.templateSpans.map((s) => `\u0001${s.expression.getText()}\u0002${s.literal.text}`).join("")];
  if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const a = texts(n.left), b = texts(n.right);
    if (!a && !b) return null;
    const l = a ?? [`\u0001${n.left.getText()}\u0002`], r = b ?? [`\u0001${n.right.getText()}\u0002`];
    return l.flatMap((x) => r.map((y) => x + y));
  }
  return null;
}
function filled(t) {
  let out = [""];
  for (const part of t.split(/(\u0001[^\u0002]*\u0002)/)) {
    if (part[0] !== "\u0001") { out = out.map((o) => o + part); continue; }
    const code = part.slice(1, -1); const vals = HOLES.find(([re]) => re.test(code))?.[1] ?? (/: ""|\?\? ""|\|\| ""/.test(code) ? [...ANY, ""] : ANY);   // nothing only where the code can give nothing
    out = out.flatMap((o) => vals.map((v) => o + v));
  }
  return out.map((o) => o.replace(/[ \t]+/g, " ").trim());
}

/** Style sheets, workers and drawings kept in a string; class names, style values, paths, selectors. */
function looksLikeCode(t) {
  if (/^\s*(<svg|@keyframes|\/\*)|\b(translate|scale|rotate)[XYZ3d]*\(|prefers-reduced|;\s*\n/.test(t)) return true;
  if (!/^[a-z0-9\s!:\-[\]/.%#(),_&>*='"~+@|{};\u0001\u0002?A-Z]*$/.test(t)) return false;
  return (/(^|\s)[a-z]*[a-z0-9]*[-:[][^\s]*(\s|$)/.test(t.replace(/\u0001[^\u0002]*\u0002/g, "")) && !/^[A-Z“"+]/.test(t))
    || /\b\d+(px|ms|vh|vw|deg|fr|s)\b|var\(|rgba?\(|cubic-bezier|calc\(|=>|\(\)|^\s*[.#[]/.test(t);
}
const looksLikeText = (t) => { const w = t.replace(/\u0001[^\u0002]*\u0002/g, "7"); return /[A-Za-z]{2,}/.test(w) && /\s/.test(w.trim()); };

/** Attributes that hand over texts in a list or an object: <PlanCard perks={["All effects, no ads"]} />. */
const LISTS = /^(perks|copy|tag|shown)$/;
const TEXT_ATTRS = /^(aria-label|aria-valuetext|title|placeholder|alt|label|hint|detail|sub|text|summary|heading|body|description|desc|note|cta|badge|message|eyebrow|summary|signin|create)$/;
/** Straight on the screen: the child of a tag or a visible attribute. There a single word counts as a text too. */
function onScreen(n) {
  if (CAMOS && /^[A-Z][a-z]{2,}$/.test(n.text ?? "")) return true;      // one word anywhere: { hot: "Hot" }, `${x ? "Motion" : "Recording"} · 0:42`
  for (let p = n.parent, c = n; p; c = p, p = p.parent) {
    if (ts.isCallExpression(p) && c !== p.expression) return /^(t|say|showToast|setError)$/.test(p.expression.getText());                    // say("Reopen")
    if (ts.isJsxAttribute(p)) return TEXT_ATTRS.test(p.name.getText());
    if (ts.isPropertyAssignment(p) && c === p.initializer) return TEXT_ATTRS.test(p.name.getText()) && /^[A-Z]/.test(texts(n)?.[0] ?? "");   // { label: "Gyro" }
    if (ts.isJsxExpression(p)) {
      if (ts.isJsxAttribute(p.parent)) continue;
      return !(ts.isJsxElement(p.parent) && p.parent.openingElement.tagName.getText() === "style");
    }
    if (ts.isConditionalExpression(p)) { if (c === p.condition) return false; continue; }
    if (ts.isParenthesizedExpression(p) || (ts.isBinaryExpression(p) && /^(&&|\|\||\?\?)$/.test(p.operatorToken.getText()) && c === p.right)) continue;
    return false;
  }
  return false;
}

/** Places whose text never reaches a screen. */
function hidden(n) {
  for (let p = n.parent, c = n; p; c = p, p = p.parent) {
    if (ts.isCallExpression(p) && c !== p.expression) {
      const f = p.expression.getText();
      if (/^(console\.\w+|.*\.(getAttribute|setAttribute|querySelector(All)?|closest|matches|startsWith|includes|indexOf|test|split|replace|addEventListener|removeEventListener|getContext|setProperty|createElement|dispatchEvent|join)|log\w*|dbg|readString|writeString|readJson|writeJson|remove|lazy|import|matchMedia|cn|clsx)$/.test(f)) return true;
    }
    if (ts.isPropertyAssignment(p) && c === p.initializer && TEXT_ATTRS.test(p.name.getText())) return false;   // choices={[{ label: "Wide" }]}
    if (ts.isJsxAttribute(p)) return !TEXT_ATTRS.test(p.name.getText()) && !LISTS.test(p.name.getText());
    if (ts.isPropertyAssignment(p) && c === p.initializer && /^(className|style|transition|background|font|fontFamily|boxShadow|border|transform|filter|padding|margin|animation|gridTemplate\w*|viewBox|d|mask\w*|WebkitMask\w*|willChange|inset|flex|transformOrigin)$/.test(p.name.getText())) return true;
    if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isLiteralTypeNode(p) || ts.isTypeNode(p)) return true;
    if (ts.isBinaryExpression(p) && /^[=!]==?$/.test(p.operatorToken.getText())) return true;
    if (ts.isCaseClause(p) && c === p.expression) return true;
    if (ts.isFunctionLike(p) || ts.isStatement(p)) return false;
  }
  return false;
}

const found = new Map();
const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (SKIP_DIRS.test(e.name) ? [] : files(path.join(d, e.name)))
  : /\.tsx?$/.test(e.name) && !/\.d\.ts$/.test(e.name) && !SKIP_FILES.test(e.name) ? [path.join(d, e.name)] : []);
for (const f of files(ROOT)) {
  const guest = CAMOS && !/[\\/](camos|kit)[\\/]/.test(f);   // a GamepadOS screen that CamOS uses
  if (CAMOS && !used.has(path.resolve(f))) continue;
  const src = ts.createSourceFile(f, fs.readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const at = (n) => `${path.basename(f)}:${src.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
  const add = (t, n, jsx) => { if (guest && !inPage(t)) return; if (!found.has(t)) found.set(t, { at: at(n), jsx }); };
  (function visit(n) {
    if (ts.isJsxText(n)) {
      const t = n.text.replace(/\s+/g, " ").trim().replace(/&rsquo;/g, "’").replace(/&lsquo;/g, "‘").replace(/&ldquo;/g, "“").replace(/&rdquo;/g, "”").replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, "\u00a0").replace(/&amp;/g, "&");
      if (/[A-Za-z]{2,}/.test(t)) add(t, n, true);
    } else {
      const t = ts.isExpression(n) ? texts(n) : null;
      if (t) { if (!hidden(n)) for (const x of t) { const oneLine = x.includes("\n") ? x : x.replace(/\s+/g, " "); if (onScreen(n) ? /[A-Za-z]{2,}/.test(oneLine.replace(/\u0001[^\u0002]*\u0002/g, "7")) : looksLikeText(oneLine) && !looksLikeCode(oneLine.trim())) add(oneLine.trim(), n, false); } if (CAMOS && ts.isTemplateExpression(n)) n.templateSpans.forEach((x) => visit(x.expression)); return; }
    }
    ts.forEachChild(n, visit);
  })(src);
}

// CamOS's phone side sends finished English sentences to the page ("Lost the connection to your PC…").
if (CAMOS && ROOT === "src") {
  const dir = "../../../camos/apps/android/app/src";
  const NOT_SHOWN = /^(CamService|Vision|GlPipeline)\.kt$/;     // its notification is in res/values; the others only log
  for (const f of fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith(".kt") && !/^test|androidTest/i.test(f) && !NOT_SHOWN.test(path.basename(f)))) {
    const code = fs.readFileSync(path.join(dir, f), "utf8").replace(/^\s*(\*|\/\/).*$/gm, (l) => " ".repeat(l.length)).replace(/"\s*\+\s*"/g, "");
    for (const m of code.matchAll(/"((?:[^"\\\n]|\\.)*)"/g)) {
      const t = m[1].replace(/\\"/g, '"').replace(/\$\{[^}]*\}|\$\w+/g, (x) => `\u0001${x}\u0002`);
      const line = code.slice(code.lastIndexOf("\n", m.index) + 1, m.index);
      if (/^[A-Z\u0001].* .*[a-z]/.test(t) && !/Log\.|log\(|@Suppress/.test(line) && !found.has(t)) found.set(t, { at: `${path.basename(f)}:${code.slice(0, m.index).split("\n").length}`, jsx: false });
    }
  }
}

const missing = [...found].filter(([t]) => !ALLOW.some((r) => r.test(t)) && !filled(t).some((v) => v === "" || knows(v)));
if (!CAMOS) for (const t of ALSO) if (!knows(t)) missing.push([t, { at: "ALSO" }]);
if (process.argv.includes("--list")) for (const [t, w] of found) console.log(`${w.at}\t${JSON.stringify(t.replace(/\u0001([^\u0002]*)\u0002/g, "{$1}"))}`);

// the files themselves: the same entries everywhere, the same holes, nothing empty
const keys = Object.keys(dicts["de-DE"]).sort();
const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
for (const [lang, d] of Object.entries(dicts)) {
  assert.deepEqual(Object.keys(d).sort().filter((k) => !keys.includes(k)), [], `${lang} has entries German does not have`);
  assert.deepEqual(keys.filter((k) => !(k in d)), [], `${lang} lacks entries`);
  for (const [en, to] of Object.entries(d)) { assert.ok(String(to).trim(), `${lang}: empty translation of ${JSON.stringify(en)}`); assert.equal(holes(to), holes(en), `${lang}: other {holes} in ${JSON.stringify(en)}`); }
}
const listed = CAMOS ? [] : JSON.parse(fs.readFileSync(path.join(ROOT, "app/i18n/strings.en.json"), "utf8"));
assert.deepEqual(listed.filter((k) => !(k in dicts["de-DE"])), [], "listed in strings.en.json but not translated");

const list = process.argv.find((a) => a.startsWith("--missing="))?.slice(10);
if (list) fs.writeFileSync(list, JSON.stringify(missing.map(([t, w]) => [w.at, t.replace(/\u0001([^\u0002]*)\u0002/g, "{$1}")]), null, 1));
const NOT_YET = CAMOS && !Object.keys(own["de-DE"]).length;     // its own words are not translated yet: the app is English only (camos/i18n)
if (NOT_YET) console.log(`i18n source scan, camos: English only for now, ${missing.length} texts to translate before its languages switch on`);
else if (missing.length) {
  console.error(`${APP}: ${missing.length} English texts have no translation:`);
  for (const [t, w] of missing) console.error(`  ${w.at}\t${JSON.stringify(t.replace(/\u0001([^\u0002]*)\u0002/g, "{$1}"))}`);
  process.exitCode = 1;
} else console.log(`i18n source scan, ${APP}: OK (${found.size} texts in the source, ${keys.length} entries in each of ${Object.keys(dicts).length} languages)`);
