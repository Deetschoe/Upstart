/**
 * Counts what one visit downloads: node scripts/parity/visit.mjs [BASE_URL] [secondsPerMode]
 *
 * Opens the menu, then free roam, then free roam again with the cache warm, headless.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import puppeteer from 'puppeteer-core';

const base = process.argv[2] ?? 'https://playupstart.pages.dev/';
const stayS = Number(process.argv[3] ?? 40);
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--window-size=1280,760'],
});
try {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(() => {
    // The site may still be the build from before the game was renamed.
    for (const game of ['upstart', 'grandfun']) {
      globalThis.localStorage.setItem(`${game}.playerName`, 'visit');
    }
  });
  const client = await page.createCDPSession();
  await client.send('Network.enable');
  const host = new URL(base).host;
  const wanted = new Set();
  let requests = 0;
  let bytes = 0;
  let failed = 0;
  client.on('Network.responseReceived', ({ requestId, response }) => {
    if (!response.url.startsWith('http') || new URL(response.url).host !== host) return;
    if (response.fromDiskCache || response.fromPrefetchCache) return;
    requests += 1;
    if (response.status >= 400) failed += 1;
    wanted.add(requestId);
  });
  client.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
    if (wanted.has(requestId)) bytes += encodedDataLength;
  });
  for (const [name, query] of [
    ['menu', ''],
    ['free roam', '?mode=free&time=13:30'],
    ['free roam again', '?mode=free&time=13:30'],
  ]) {
    requests = 0;
    bytes = 0;
    failed = 0;
    await page.goto(`${base}${query}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await sleep(stayS * 1000);
    console.log(`${name}: ${requests} requests, ${(bytes / 1e6).toFixed(1)} MB, ${failed} failed`);
  }
} finally {
  await browser.close();
}
