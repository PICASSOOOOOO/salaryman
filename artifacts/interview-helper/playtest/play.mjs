// Plays the SALARYMAN sim on its own and reports what a player would meet: errors, cost per frame, covered buttons.
//   node play.mjs                 desktop + phone + small phone
//   node play.mjs desktop         one of: desktop, phone, small
//   node play.mjs desktop --hour 22   the tower at 10 PM (1 PM unless said)
//   node play.mjs desktop --save save.json   start from saved localStorage ({key: string})
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const here = dirname(fileURLToPath(import.meta.url));
const app = resolve(here, "..");
const out = join(here, ".build"), shots = join(here, "shots");
mkdirSync(out, { recursive: true }); mkdirSync(shots, { recursive: true });
const args = process.argv.slice(2);
const saveAt = args.indexOf("--save");
const hourAt = args.indexOf("--hour"); // the tower lives by the real clock, so every run starts at the same hour to be comparable
const hour = hourAt >= 0 ? Number(args[hourAt + 1]) : 13;
const save = saveAt >= 0 ? JSON.parse(readFileSync(args[saveAt + 1], "utf8")) : {};
const SCREENS = {
  desktop: { viewport: { width: 1440, height: 900 } },
  phone: { viewport: { width: 440, height: 956 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1" },
  small: { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1" },
};
const picked = args.filter((a) => a in SCREENS);
const names = picked.length ? picked : Object.keys(SCREENS);

await build({
  entryPoints: [join(here, "entry.tsx")], outfile: join(out, "game.js"), bundle: true, jsx: "automatic", format: "esm", logLevel: "error",
  nodePaths: [join(here, "node_modules")], sourcemap: "inline", keepNames: true,
alias: { "@": join(app, "src") },
  // one copy of each library, even when the app's own packages are installed next door
  plugins: [{ name: "one-copy", setup(b) {
    b.onResolve({ filter: /^(react|react-dom|three)(\/|$)/ }, (a) => a.pluginData === "done" ? undefined
      : b.resolve(a.path === "react-dom/client" ? "react-dom/profiling" : a.path, { kind: a.kind, resolveDir: here, pluginData: "done" }));
  } }],
  define: { "import.meta.env": JSON.stringify({ BASE_URL: "/", DEV: false, PROD: true, MODE: "playtest" }), "process.env.NODE_ENV": '"production"' },
});
// same styles as the app, minus the web fonts (this has to work offline)
writeFileSync(join(here, ".build/in.css"), readFileSync(join(app, "src/index.css"), "utf8").replace(/^@import url\(.*$/m, "").replace(/@import "tailwindcss";/, '@import "tailwindcss" source("../../src/salaryman-sim");'));
execFileSync(process.execPath, [join(here, "node_modules/@tailwindcss/cli/dist/index.mjs"), "-i", join(out, "in.css"), "-o", join(out, "game.css")], { cwd: here, stdio: "pipe" });
writeFileSync(join(out, "index.html"), '<!doctype html><html class="dark"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><link rel="stylesheet" href="/game.css"><body><div id="root"></div><script type="module" src="/game.js"></script></body></html>');

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".mp3": "audio/mpeg", ".glb": "model/gltf-binary", ".json": "application/json" };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "");
  if (path.startsWith("api")) { res.writeHead(404, { "content-type": "application/json" }); res.end("{}"); return; } // signed out, no server
  const file = [join(out, path || "index.html"), join(app, "public", path)].find((f) => extname(f) && existsSync(f));
  if (!file) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }); res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" }), args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let bad = 0;
for (const name of names) {
  const ctx = await browser.newContext(SCREENS[name]);
  await ctx.addInitScript(({ s, hour }) => {
    const Real = Date, from = Real.now(), start = new Real(2026, 11, 21, hour, 5).getTime();
    const now = () => start + (Real.now() - from);
    window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(now()); } static now() { return now(); } };
    let seed = 7; Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);
    const d = (window.__draw = { calls: 0, tris: 0, frames: 0 });
    for (const P of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) for (const [fn, at] of [["drawElements", 1], ["drawArrays", 2], ["drawElementsInstanced", 1], ["drawArraysInstanced", 2]]) {
      const was = P?.prototype[fn]; if (!was) continue;
      P.prototype[fn] = function (...a) { d.calls++; d.tris += (a[at] / 3) * (fn.endsWith("Instanced") ? a[a.length - 1] : 1); return was.apply(this, a); };
    }
    const seen = (window.__scenes = []); const dev = (window.__THREE_DEVTOOLS__ = new EventTarget());
    dev.addEventListener("observe", (e) => { if (e.detail?.isScene) seen.push(e.detail); });
    const tick = () => { d.frames++; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  }, { s: save, hour });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`${e.message}\n${(e.stack ?? "").split("\n").slice(1, 4).join("\n")}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(url);
  const shot = (n) => page.screenshot({ path: join(shots, `${name}-${n}.png`), timeout: 90_000 });
  await page.waitForTimeout(9000); await shot("1-arrive");

  // the intro, the way a new player taps through it: the walk-in button, first replies, default picks, last button
  for (let i = 0; i < 40; i++) {
    if (!(await page.$("[data-testid=salaryman-sim-intro],[data-testid=salaryman-sim-character-select],[data-testid=salaryman-sim-work],[data-testid=salaryman-sim-kit]"))) break;
    const b = await page.evaluate(() => { const all = [...document.querySelectorAll("#root button")].filter((x) => x.offsetParent && !x.disabled); const x = all.find((e) => /reply/.test(e.dataset.testid ?? "")) ?? all[all.length - 1]; if (!x) return null; x.click(); return x.dataset.testid ?? x.textContent.slice(0, 40); });
    if (args.includes("--trace")) console.log("   intro:", b);
    await page.waitForTimeout(1200);
  }
  await page.waitForTimeout(8000); await shot("2-inside");

  // one still stretch, one walking stretch
  const measure = async (label, during) => {
    const read = () => page.evaluate(() => ({ t: performance.now(), draw: { ...window.__draw }, react: { ...window.__react }, dom: document.querySelectorAll("#root *").length, heap: performance.memory?.usedJSHeapSize ?? 0 }));
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Profiler.enable"); await cdp.send("Profiler.start");
    const a = await read(); await during(); const b = await read();
    const { profile } = await cdp.send("Profiler.stop");
    const s = (b.t - a.t) / 1000, f = Math.max(1, b.draw.frames - a.draw.frames);
    const self = new Map(); const byId = new Map(profile.nodes.map((n) => [n.id, n]));
    profile.samples.forEach((id, i) => { const n = byId.get(id).callFrame; const k = `${n.functionName || "(anonymous)"}:${n.lineNumber}`; self.set(k, (self.get(k) ?? 0) + profile.timeDeltas[i] / 1000); });
    const top = [...self].filter(([k]) => !/^\((idle|program|garbage)/.test(k)).sort((x, y) => y[1] - x[1]).slice(0, 12).map(([k, ms]) => `${k} ${(ms / s).toFixed(1)}ms/s`);
    console.log(`  ${label}: ${(f / s).toFixed(1)} fps (software GPU, compare runs only) · ${Math.round((b.draw.calls - a.draw.calls) / f)} draws/frame · ${Math.round((b.draw.tris - a.draw.tris) / f / 1000)}k tris/frame`);
    console.log(`    react ${((b.react.commits - a.react.commits) / s).toFixed(1)} renders/s, ${((b.react.ms - a.react.ms) / s).toFixed(0)} ms/s, worst ${b.react.worst.toFixed(0)} ms · ${b.dom} elements · ${Math.round(b.heap / 1e6)} MB`);
    console.log(`    busiest: ${top.join(" | ")}`);
  };
  console.log(`\n${name.toUpperCase()}`);
  await measure("standing", () => page.waitForTimeout(6000));
  await measure("walking", async () => { for (const k of ["KeyW", "KeyD", "KeyS", "KeyA"]) { await page.keyboard.down(k); await page.waitForTimeout(1500); await page.keyboard.up(k); } });
  await shot("3-walked");
  const scene = await page.evaluate(() => {
    const big = window.__scenes.map((s) => { let all = 0, on = 0, lights = 0; s.traverse((o) => { all++; if (o.isLight) lights++; }); s.traverseVisible(() => on++); return { roots: s.children.length, all, on, lights }; }).sort((a, b) => b.all - a.all)[0];
    return big;
  });
  if (scene?.all > 5) console.log(`  scene: ${scene.all} objects in ${scene.roots} things, ${scene.on} switched on, ${scene.lights} lights`);

  // any button whose middle belongs to something else, sits off the screen, or is too small for a thumb
  const touch = name !== "desktop";
  const trouble = await page.evaluate((touch) => [...document.querySelectorAll("button,[role=button]")].flatMap((b) => {
    const r = b.getBoundingClientRect(), cs = getComputedStyle(b); if (!r.width || cs.visibility === "hidden" || cs.pointerEvents === "none" || +cs.opacity === 0) return [];
    const id = b.dataset.testid || b.getAttribute("aria-label") || b.textContent.trim().slice(0, 30), x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return [`off screen: ${id}`];
    const hit = document.elementFromPoint(x, y), over = hit && hit !== b && !b.contains(hit) && !hit.contains(b);
    return [...(over ? [`covered: ${id} by ${hit.dataset?.testid || hit.className?.toString().slice(0, 50) || hit.tagName}`] : []), ...(touch && Math.min(r.width, r.height) < 32 ? [`small: ${id} ${Math.round(r.width)}x${Math.round(r.height)}`] : [])];
  }), touch);
  for (const t of trouble) console.log(`  ${t}`);
  for (const e of new Set(errors)) console.log(`  ERROR ${e}`);
  bad += new Set(errors).size;
  await ctx.close();
}
await browser.close(); server.close();
console.log(`\nPictures: ${shots}\nErrors: ${bad}`);
process.exit(bad ? 1 : 0);
