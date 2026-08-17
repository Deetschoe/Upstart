/**
 * The 360° parity harness for the Stonemill block.
 *
 * Boots the game headless (system Chrome via puppeteer-core), stands the camera at eye
 * height on the sidewalk outside 561 Valencia (Stonemill Matcha), and captures the 8
 * compass headings plus a stats.json of renderer numbers against the budgets.
 *
 *   node scripts/parity/capture.mjs                # -> docs/stonemill-block/shots/
 *   node scripts/parity/capture.mjs --golden       # -> docs/stonemill-block/goldens/
 *   node scripts/parity/capture.mjs --compare      # shots vs goldens, SSIM >= 0.98 gate
 *
 * Deterministic on purpose: fixed viewport, fixed poses, sky fixed by the engine's own
 * defaults, and the capture waits for streaming to go idle before the first frame.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..', '..');
const BASE = process.env.PARITY_BASE_URL ?? 'http://localhost:5174/';
const OUT_DIR = join(
  ROOT,
  'docs',
  'stonemill-block',
  process.argv.includes('--golden') ? 'goldens' : 'shots',
);
const GOLDEN_DIR = join(ROOT, 'docs', 'stonemill-block', 'goldens');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// Sidewalk outside 561 Valencia, from the authored block frame (see author-block.mjs).
const STAND = { x: -213.6, z: 1701.6 };
const EYE_M = 1.65;
const HEADINGS = [0, 45, 90, 135, 180, 225, 270, 315];

/** Mean SSIM over 8x8 luma windows — small, dependency-free, good enough as a gate. */
async function ssim(pathA, pathB) {
  const [a, b] = await Promise.all(
    [pathA, pathB].map((p) => sharp(p).greyscale().raw().toBuffer({ resolveWithObject: true })),
  );
  if (a.info.width !== b.info.width || a.info.height !== b.info.height) return 0;
  const W = 8;
  const c1 = (0.01 * 255) ** 2;
  const c2 = (0.03 * 255) ** 2;
  let total = 0;
  let windows = 0;
  for (let y = 0; y + W <= a.info.height; y += W) {
    for (let x = 0; x + W <= a.info.width; x += W) {
      let sa = 0,
        sb = 0,
        saa = 0,
        sbb = 0,
        sab = 0;
      for (let j = 0; j < W; j += 1) {
        for (let i = 0; i < W; i += 1) {
          const idx = (y + j) * a.info.width + (x + i);
          const va = a.data[idx];
          const vb = b.data[idx];
          sa += va;
          sb += vb;
          saa += va * va;
          sbb += vb * vb;
          sab += va * vb;
        }
      }
      const n = W * W;
      const ma = sa / n,
        mb = sb / n;
      const va = saa / n - ma * ma,
        vb = sbb / n - mb * mb;
      const cov = sab / n - ma * mb;
      total += ((2 * ma * mb + c1) * (2 * cov + c2)) / ((ma * ma + mb * mb + c1) * (va + vb + c2));
      windows += 1;
    }
  }
  return total / windows;
}

if (process.argv.includes('--compare')) {
  const shots = join(ROOT, 'docs', 'stonemill-block', 'shots');
  let failed = false;
  for (const h of HEADINGS) {
    const name = `h${String(h).padStart(3, '0')}.png`;
    const score = await ssim(join(shots, name), join(GOLDEN_DIR, name));
    const ok = score >= 0.98;
    if (!ok) failed = true;
    console.log(`${name}: SSIM ${score.toFixed(4)} ${ok ? 'ok' : 'FAIL (< 0.98)'}`);
  }
  process.exit(failed ? 1 : 0);
}

mkdirSync(OUT_DIR, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--window-size=1280,760', '--hide-scrollbars', '--force-device-scale-factor=1'],
});
const page = await browser.newPage();
// Skip the first-run character screen: a stored name auto-joins with the default look.
await page.evaluateOnNewDocument(() => {
  globalThis.localStorage.setItem('grandfun.playerName', 'parity');
});
await page.setViewport({ width: 1280, height: 720 });
page.on('console', (msg) => {
  if (msg.type() === 'error') console.log('[page]', msg.text());
});
await page.goto(BASE + '?time=13:30', { waitUntil: 'domcontentloaded' });

await page.waitForFunction('globalThis.__grandfun !== undefined', { timeout: 20000 });

// Wait until streaming settles AND the delta layer has fully applied: the feature count
// must be substantial (the block places ~135) and stable across two polls, otherwise a
// golden can freeze the street mid-load, without its facades.
await page.waitForFunction(
  () => {
    const rt = globalThis.__grandfun;
    if (rt.city === null || rt.city.stats().resident < 6 || rt.city.stats().pending !== 0) {
      return false;
    }
    const count = rt.deltas?.features().length ?? 0;
    const stable = count >= 100 && count === globalThis.__lastDeltaCount;
    globalThis.__lastDeltaCount = count;
    return stable;
  },
  { timeout: 90000, polling: 700 },
);
await sleep(2000);

// Camera override: frame listeners run after the follow camera and before the draw.
await page.evaluate(() => {
  const rt = globalThis.__grandfun;
  globalThis.__pose = null;
  rt.onFrame(() => {
    const p = globalThis.__pose;
    if (!p) return;
    rt.camera.position.set(p.x, p.y, p.z);
    rt.camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
  });
});

const stats = { poses: [], renderer: null };
for (const heading of HEADINGS) {
  const pose = await page.evaluate(
    (stand, eye, h) => {
      const rt = globalThis.__grandfun;
      const y = rt.groundHeightAt(stand.x, stand.z) + eye;
      // Compass heading h° clockwise from North (-z): camera yaw = -h (see capture.mjs).
      globalThis.__pose = { x: stand.x, y, z: stand.z, yaw: (-h * Math.PI) / 180, pitch: 0 };
      return globalThis.__pose;
    },
    STAND,
    EYE_M,
    heading,
  );
  await sleep(400);
  const name = `h${String(heading).padStart(3, '0')}.png`;
  await page.screenshot({ path: join(OUT_DIR, name) });
  stats.poses.push({ heading, ...pose });
  console.log(`captured ${name}`);
}

stats.renderer = await page.evaluate(() => {
  const rt = globalThis.__grandfun;
  const info = rt.renderer.info;
  return {
    drawCalls: info.render.calls,
    triangles: info.render.triangles,
    programs: info.programs.length,
    textures: info.memory.textures,
    geometries: info.memory.geometries,
    city: rt.city.stats(),
  };
});
writeFileSync(join(OUT_DIR, 'stats.json'), JSON.stringify(stats, null, 2) + '\n');
console.log('stats:', JSON.stringify(stats.renderer));

await browser.close();
