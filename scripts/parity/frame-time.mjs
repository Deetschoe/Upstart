/**
 * What a frame costs on the real GPU: node scripts/parity/frame-time.mjs OUT_DIR
 *
 * Stands in each place at 1440x900 and twice the pixels, which is what the budget is stated at. First
 * it draws the same picture over and over and waits for the last pixel (`drawMs`, the honest cost of
 * drawing), then lets the game run (`gameFps`), and prints the draw calls and the triangles. Takes a
 * picture of each. PLACES picks some of them by name, QUERY adds to the address (`&picture=...`).
 * Needs the dev server. Run it twice and with nothing else on the GPU before believing a number.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import puppeteer from 'puppeteer-core';

const BASE = process.env.PARITY_BASE_URL ?? 'http://localhost:5173/';
const QUERY = process.env.QUERY ?? '';
const RATIO = Number(process.env.RATIO ?? 2);
const outDir = process.argv[2];
if (outDir === undefined) throw new Error('Usage: node scripts/parity/frame-time.mjs OUT_DIR');
mkdirSync(outDir, { recursive: true });

const PLACES = [
  { name: 'downtown-day', query: 'mode=free&time=13:30', at: [1650, -1200] },
  { name: 'downtown-night', query: 'mode=free&time=21:30', at: [1650, -1200] },
  { name: 'homes-dusk', query: 'mode=free&time=17:10', at: [-900, 900] },
  { name: 'mission-day', query: 'spawn=-213.6,1701.6&time=13:30' },
  { name: 'mission-night', query: 'spawn=-213.6,1701.6&time=21:30' },
];
const wanted = process.env.PLACES?.split(',');

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  protocolTimeout: 60000,
  args: ['--window-size=1440,940'],
});
// A browser left behind keeps drawing, and spoils every number measured after it.
const stop = () => {
  browser.process()?.kill();
  process.exit(1);
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
setTimeout(stop, Number(process.env.LIMIT ?? 100) * 1000).unref();
try {
  for (const place of PLACES) {
    if (wanted !== undefined && !wanted.includes(place.name)) continue;
    const began = Date.now();
    const step = (what) => {
      if (process.env.VERBOSE) console.log(place.name, what, `${Date.now() - began} ms`);
    };
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: RATIO });
    page.on('pageerror', (error) => console.log('[pageerror]', String(error)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.log('[page]', msg.text().slice(0, 1500));
    });
    await page.evaluateOnNewDocument(() => {
      globalThis.localStorage.setItem('upstart.playerName', 'parity');
      const Real = globalThis.WebSocket;
      globalThis.WebSocket = function (url, protocols) {
        return protocols === 'vite-hmr'
          ? Object.assign(new globalThis.EventTarget(), { send: () => undefined })
          : new Real(url, protocols);
      };
    });
    await page.goto(`${BASE}?${place.query}${QUERY}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction('globalThis.__upstart !== undefined', { timeout: 60000 });
    await page.waitForFunction(() => globalThis.document.querySelector('.gfm-load') === null, {
      timeout: 120000,
      polling: 500,
    });
    step('loaded');
    if (place.at !== undefined) {
      await sleep(2000);
      await page.evaluate(([x, z]) => globalThis.__upstart.applyNetRespawn(x, z), place.at);
    }
    await sleep(6000);
    step('settled');
    const result = await page.evaluate(async () => {
      const rt = globalThis.__upstart;
      const { renderer } = rt;
      const gl = renderer.getContext();
      const pixel = new Uint8Array(4);
      const wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const draw = () => (rt.redraw ? rt.redraw() : renderer.render(rt.scene, rt.camera));
      const runs = [];
      for (let run = 0; run < 7; run += 1) {
        draw();
        wait();
        const from = globalThis.performance.now();
        for (let i = 0; i < 15; i += 1) draw();
        wait();
        runs.push((globalThis.performance.now() - from) / 15);
        await new Promise((resolve) => globalThis.setTimeout(resolve, 30));
      }
      runs.sort((a, b) => a - b);
      const seen = await new Promise((resolve) => {
        const from = globalThis.performance.now();
        let frames = 0;
        let calls = 0;
        let triangles = 0;
        const tick = () => {
          frames += 1;
          calls = Math.max(calls, renderer.info.render.calls);
          triangles = Math.max(triangles, renderer.info.render.triangles);
          const ms = globalThis.performance.now() - from;
          if (ms < 4000) globalThis.requestAnimationFrame(tick);
          else resolve({ gameFps: Math.round((frames * 1000) / ms), calls, triangles });
        };
        globalThis.requestAnimationFrame(tick);
      });
      return {
        drawMs: Number(runs[3].toFixed(2)),
        bestMs: Number(runs[0].toFixed(2)),
        ...seen,
        ratio: renderer.getPixelRatio(),
      };
    });
    console.log(place.name, JSON.stringify(result));
    await page.screenshot({ path: join(outDir, `${place.name}.jpg`), type: 'jpeg', quality: 80 });
    await page.close();
  }
} finally {
  await browser.close();
}
