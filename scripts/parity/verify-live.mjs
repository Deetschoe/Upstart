// Live-deploy gate: the Stonemill block on the production origin.
// Usage: PARITY_BASE_URL=http://... node scripts/parity/verify-live.mjs
import { setTimeout as sleep } from 'node:timers/promises';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const BASE = (
  process.env.PARITY_BASE_URL ?? 'http://paqbwmgjb3mdqa4cvj6wj1w8.5.78.111.174.sslip.io'
).replace(/\/$/, '');
const failures = [];
const ok = (name, pass) => {
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}`);
  if (!pass) failures.push(name);
};

// 1) The static contracts.
const deltas = await fetch(`${BASE}/api/deltas/sf_m001_p006`)
  .then((r) => r.json())
  .catch(() => null);
ok(
  'delta document served',
  deltas !== null && Array.isArray(deltas.deltas) && deltas.deltas.length > 100,
);
for (const folder of ['block', 'block-facades', 'block-facades-b', 'block-facades-c']) {
  const idx = await fetch(`${BASE}/content/models/${folder}/index.json`)
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  ok(
    `${folder}/index.json served`,
    idx !== null && Array.isArray(idx.models) && idx.models.length > 0,
  );
}

// 2) The world, rendered.
mkdirSync('docs/stonemill-block/live', { recursive: true });
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--window-size=1280,760', '--hide-scrollbars'],
});
const page = await browser.newPage();
await page.evaluateOnNewDocument(() => {
  globalThis.localStorage.setItem('grandfun.playerName', 'verifier');
});
await page.setViewport({ width: 1280, height: 720 });
await page.goto(`${BASE}/?spawn=-213.6,1701.6&time=13:30`, { waitUntil: 'domcontentloaded' });
try {
  await page.waitForFunction('globalThis.__grandfun !== undefined', { timeout: 30000 });
  ok('runtime booted', true);
} catch {
  // Production strips the dev hook; fall back to waiting for the canvas.
  await page.waitForSelector('canvas', { timeout: 30000 });
  ok('canvas up (no dev hook in prod, expected)', true);
}
await sleep(12000);
await page.screenshot({ path: 'docs/stonemill-block/live/stonemill-live.png' });
console.log('screenshot -> docs/stonemill-block/live/stonemill-live.png');
await browser.close();
console.log(
  failures.length === 0 ? 'LIVE VERIFY: ALL PASS' : `LIVE FAILURES: ${failures.join('; ')}`,
);
process.exit(failures.length === 0 ? 0 : 1);
