#!/usr/bin/env node
/**
 * Headless benchmark runner for GrandEngine.
 *
 * ENGINE.md's budgets are acceptance criteria, so CI has to be able to run the bench
 * scene and read the numbers back without a human watching a tab. This does that with
 * **zero npm dependencies**: Node 22 ships a global `fetch` and a global `WebSocket`, and
 * the Chrome DevTools Protocol is just JSON over a WebSocket — so puppeteer/playwright/ws
 * would only add install weight and a browser download we already have on the machine.
 *
 * The contract with the page: the bench scene sets `window.__GRANDFUN_BENCH__` to a report
 * object once it has finished measuring. We poll for it, print it, and use its `passed`
 * flag as our exit status.
 *
 * Exit codes are deliberately three-valued. A blown budget is a *result* the caller wants
 * to see and diff; a timeout or a missing browser is not a result at all, and conflating
 * the two turns "the harness is broken" into "the frame time regressed".
 *
 *   0 — report.passed === true
 *   1 — report.passed === false (a real, measured budget failure)
 *   2 — infrastructure failure: no Chrome, no page, page crash, timeout, bad report
 *
 * Usage:
 *   node tools/bench-runner.mjs [--url URL] [--port 9222] [--timeout 180000]
 *                               [--out report.json] [--chrome PATH]
 *                               [--keep-open] [--headless | --no-headless] [--uncapped]
 */
import { spawn } from 'node:child_process';
import console from 'node:console';
import { constants as fsConstants } from 'node:fs';
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { setTimeout as scheduleTimer } from 'node:timers';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

// Pulled off globalThis rather than imported: `WebSocket` and `fetch` are globals in
// Node 22 with no module form, and destructuring here means one clear error message if
// somebody runs this on an older Node instead of a `ReferenceError` ten seconds in.
const { AbortSignal, fetch, URL, WebSocket } = globalThis;

const EXIT_PASS = 0;
const EXIT_BUDGET_FAIL = 1;
const EXIT_INFRA_FAIL = 2;

const DEFAULT_URL = 'http://127.0.0.1:5173/?scene=phase0&bench=1';
const DEFAULT_PORT = 9222;
const DEFAULT_TIMEOUT_MS = 180_000;

/** How often we ask the page whether it has published a report. */
const POLL_INTERVAL_MS = 1000;

/**
 * The one expression this whole tool exists to evaluate. Stringified in the page rather
 * than returned as an object graph so we get exactly the bytes the page meant to publish,
 * with no CDP-side serialisation of getters, cycles or class instances in between.
 */
const REPORT_EXPRESSION =
  'window.__GRANDFUN_BENCH__ ? JSON.stringify(window.__GRANDFUN_BENCH__) : null';

/**
 * Reads the real GPU string. Headless Chrome silently falls back to SwiftShader/SwANGLE
 * when it cannot get a hardware context, and a software rasteriser produces frame times
 * that look like a catastrophic regression. Reporting the renderer makes that diagnosable
 * from the CI log instead of from a bisect.
 */
const GPU_EXPRESSION = `(() => {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  if (!gl) { return 'no WebGL context'; }
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const vendor = info ? gl.getParameter(info.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
  const renderer = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  return String(vendor) + ' / ' + String(renderer);
})()`;

/** Renderer names that mean "no GPU". Matching any of these invalidates the timings. */
const SOFTWARE_RENDERER_PATTERN = /swiftshader|llvmpipe|softwarerasterizer|software rasterizer/i;

const MAC_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const MAC_BRAVE = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';

/** Chrome stderr we keep in case the launch fails; only printed when something breaks. */
const CHROME_LOG_LINES = 40;

class InfraError extends Error {}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function parseCli() {
  let values;
  try {
    ({ values } = parseArgs({
      options: {
        url: { type: 'string', default: DEFAULT_URL },
        port: { type: 'string', default: String(DEFAULT_PORT) },
        timeout: { type: 'string', default: String(DEFAULT_TIMEOUT_MS) },
        out: { type: 'string' },
        chrome: { type: 'string' },
        'keep-open': { type: 'boolean', default: false },
        // parseArgs has no built-in negation, so the off switch is its own flag.
        headless: { type: 'boolean', default: true },
        'no-headless': { type: 'boolean', default: false },
        uncapped: { type: 'boolean', default: false },
        help: { type: 'boolean', default: false },
      },
      strict: true,
      allowPositionals: false,
    }));
  } catch (error) {
    throw new InfraError(`${error instanceof Error ? error.message : String(error)}\n${usage()}`);
  }

  if (values.help) {
    console.log(usage());
    process.exit(EXIT_PASS);
  }

  const port = Number(values.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new InfraError(`--port must be a TCP port number, got "${values.port}".`);
  }
  const timeoutMs = Number(values.timeout);
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new InfraError(
      `--timeout must be a positive number of milliseconds, got "${values.timeout}".`,
    );
  }

  return {
    url: values.url,
    port,
    timeoutMs,
    outPath: values.out,
    chromePath: values.chrome,
    keepOpen: values['keep-open'],
    headless: values['no-headless'] ? false : values.headless,
    uncapped: values.uncapped,
  };
}

function usage() {
  return [
    'usage: node tools/bench-runner.mjs [options]',
    '',
    `  --url URL        page to benchmark (default ${DEFAULT_URL})`,
    `  --port N         Chrome remote debugging port (default ${DEFAULT_PORT})`,
    `  --timeout MS     give up waiting for the report (default ${DEFAULT_TIMEOUT_MS})`,
    '  --out PATH       write the raw JSON report here',
    '  --chrome PATH    explicit Chrome/Brave binary',
    '  --keep-open      leave Chrome running (and its temp profile) after the run',
    '  --headless       run headless (default)',
    '  --no-headless    run with a visible window — use this when timings look wrong',
    '  --uncapped       release vsync to measure headroom, NOT a frame-rate claim',
    '',
    'exit: 0 report passed, 1 report failed, 2 harness/browser failure',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Chrome
// ---------------------------------------------------------------------------

async function locateChrome(explicitPath) {
  const candidates = [explicitPath, process.env.CHROME_PATH, MAC_CHROME, MAC_BRAVE].filter(
    (candidate) => typeof candidate === 'string' && candidate.length > 0,
  );

  for (const candidate of candidates) {
    try {
      await access(candidate, fsConstants.X_OK);
      return candidate;
    } catch {
      // Try the next candidate; the full list is reported below if none work.
    }
  }

  throw new InfraError(
    [
      'No usable Chrome binary found. Tried, in order:',
      ...candidates.map((candidate) => `  ${candidate}`),
      '',
      'Pass --chrome /path/to/binary or set CHROME_PATH.',
    ].join('\n'),
  );
}

function launchChrome(binary, options, profileDir) {
  const args = [
    `--user-data-dir=${profileDir}`,
    `--remote-debugging-port=${options.port}`,
    '--no-first-run',
    '--no-default-browser-check',
    // A benchmark tab is, by definition, not the focused foreground tab of a human's
    // browser. Without these three Chrome throttles timers and de-prioritises rendering
    // for it, and we would be measuring Chrome's power management, not our frame time.
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    // Fixed so the render target — and therefore the fill cost — is identical run to run.
    '--window-size=1600,1000',
  ];

  if (options.uncapped) {
    // Vsync makes a fast scene indistinguishable from a barely-fast-enough one: both
    // report exactly the refresh interval. Releasing the cap turns the median frame time
    // back into a measurement of what the scene actually costs, which is the only way to
    // state how much budget is left over rather than just that the budget was met.
    //
    // An uncapped run is NOT a frame-rate claim — nothing presents at 400 fps — so the
    // report it produces is labelled as a headroom probe wherever it is quoted.
    args.push('--disable-gpu-vsync', '--disable-frame-rate-limit');
  }

  if (options.headless) {
    args.push('--headless=new');
    if (process.platform === 'darwin') {
      // The old headless path had no GPU at all; ANGLE-on-Metal is what gets headless
      // Chrome onto the Apple GPU instead of onto SwiftShader.
      args.push('--use-angle=metal');
    }
  }

  args.push(options.url);

  const child = spawn(binary, args, { stdio: ['ignore', 'ignore', 'pipe'], detached: false });

  // Chrome is chatty on stderr even on a healthy run, so we buffer it and only print it
  // when the run fails — at which point it is usually the only clue we have.
  const recentStderr = [];
  let pending = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => {
    pending += chunk;
    const lines = pending.split('\n');
    pending = lines.pop() ?? '';
    for (const line of lines) {
      recentStderr.push(line);
      if (recentStderr.length > CHROME_LOG_LINES) {
        recentStderr.shift();
      }
    }
  });

  let exited = null;
  child.on('exit', (code, signal) => {
    exited = { code, signal };
  });
  child.on('error', (error) => {
    exited = { code: null, signal: null, error };
  });

  return {
    child,
    get exited() {
      return exited;
    },
    stderrTail() {
      return recentStderr.join('\n');
    },
  };
}

/**
 * Refuse to start if something is already speaking DevTools on the port.
 *
 * We identify our browser by port alone, so a debugger already listening there would let
 * us attach to *somebody else's* Chrome and benchmark whatever it happens to be showing —
 * silently, and with plausible-looking numbers. Better to stop and make the caller choose.
 */
async function assertPortIsFree(port) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/json/version`, {
      signal: AbortSignal.timeout(1500),
    });
    if (response.ok) {
      throw new InfraError(
        `Port ${port} already has a DevTools endpoint on it — another Chrome is listening.\n` +
          'Close it, or pass a different --port.',
      );
    }
  } catch (error) {
    if (error instanceof InfraError) {
      throw error;
    }
    // Connection refused / timeout: nobody is home, which is exactly what we want.
  }
}

/**
 * Chrome writes the port it actually bound to into DevToolsActivePort, so when the file
 * exists it is the authoritative answer. Recent Chrome builds do not always write it, so
 * this is a short opportunistic peek rather than a gate — `assertPortIsFree` above already
 * ruled out the case this file was guarding against, and blocking for 20s on a file that
 * may never arrive would put that 20s on every single run.
 */
async function resolveDebuggingPort(profileDir, requestedPort, deadlineMs, chrome) {
  const portFile = join(profileDir, 'DevToolsActivePort');
  const waitUntil = Math.min(Date.now() + 3000, deadlineMs);

  while (Date.now() < waitUntil) {
    if (chrome.exited !== null) {
      throw new InfraError(
        `Chrome exited before it opened a debugging port (code ${chrome.exited.code}, signal ${chrome.exited.signal}).\n${chrome.stderrTail()}`,
      );
    }
    try {
      const contents = await readFile(portFile, 'utf8');
      const actual = Number(contents.split('\n')[0]);
      if (Number.isInteger(actual) && actual > 0) {
        if (actual !== requestedPort) {
          console.error(`note: Chrome bound ${actual}, not the requested ${requestedPort}.`);
        }
        return actual;
      }
    } catch {
      // Not written yet, or this build does not write it at all.
    }
    await sleep(100);
  }

  return requestedPort;
}

// ---------------------------------------------------------------------------
// Target discovery
// ---------------------------------------------------------------------------

function normaliseUrl(candidate) {
  try {
    const parsed = new URL(candidate);
    parsed.hash = '';
    return parsed.href;
  } catch {
    return candidate;
  }
}

async function findPageTarget(port, wantedUrl, deadlineMs, chrome) {
  const wanted = normaliseUrl(wantedUrl);
  let lastError = 'no response yet';

  while (Date.now() < deadlineMs) {
    if (chrome.exited !== null) {
      throw new InfraError(
        `Chrome exited before the benchmark page appeared (code ${chrome.exited.code}, signal ${chrome.exited.signal}).\n${chrome.stderrTail()}`,
      );
    }

    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`, {
        signal: AbortSignal.timeout(2000),
      });
      const targets = await response.json();
      const pages = Array.isArray(targets) ? targets.filter((t) => t && t.type === 'page') : [];

      const exact = pages.find((page) => normaliseUrl(page.url) === wanted);
      if (exact && typeof exact.webSocketDebuggerUrl === 'string') {
        return exact;
      }
      // Fallback: the app may have rewritten the query string or added a fragment during
      // boot, so a same-origin, same-path page is still the page we asked for.
      const wantedPrefix = wanted.split('?')[0];
      const loose = pages.find(
        (page) =>
          typeof page.webSocketDebuggerUrl === 'string' &&
          normaliseUrl(page.url).startsWith(wantedPrefix),
      );
      if (loose) {
        return loose;
      }
      lastError = `${pages.length} page target(s), none matching ${wanted}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }

    await sleep(250);
  }

  throw new InfraError(
    `Timed out waiting for a page target at ${wanted} on port ${port} (last: ${lastError}).\n` +
      'Is the dev server running? `pnpm dev` serves :5173.',
  );
}

// ---------------------------------------------------------------------------
// CDP
// ---------------------------------------------------------------------------

/**
 * The whole CDP client: a JSON-RPC-ish dialogue over one WebSocket.
 *
 * Every command carries a monotonically increasing `id`; the browser answers with the
 * same `id` and either `result` or `error`, and interleaves unsolicited `{method, params}`
 * events between them. So the only machinery needed is a Map from id to the promise that
 * is waiting for it, plus a switch over event names. Responses can arrive out of order,
 * which is exactly why the id — not arrival order — is what we match on.
 */
function connectCdp(webSocketDebuggerUrl, deadlineMs) {
  return new Promise((resolvePromise, rejectPromise) => {
    const socket = new WebSocket(webSocketDebuggerUrl);
    const pending = new Map();
    let closeReason = null;

    const client = {
      send(method, params) {
        if (closeReason !== null) {
          return Promise.reject(new InfraError(`CDP socket is closed: ${closeReason}`));
        }
        const id = client.nextId++;
        return new Promise((resolveCommand, rejectCommand) => {
          pending.set(id, { resolveCommand, rejectCommand });
          socket.send(JSON.stringify({ id, method, params: params ?? {} }));
        });
      },
      nextId: 1,
      get closed() {
        return closeReason;
      },
      close() {
        try {
          socket.close();
        } catch {
          // Already gone; nothing to do.
        }
      },
    };

    socket.addEventListener('message', (event) => {
      let message;
      try {
        message = JSON.parse(String(event.data));
      } catch {
        return;
      }

      if (typeof message.id === 'number') {
        const waiter = pending.get(message.id);
        pending.delete(message.id);
        if (!waiter) {
          return;
        }
        if (message.error) {
          waiter.rejectCommand(
            new InfraError(`CDP error ${message.error.code}: ${message.error.message}`),
          );
        } else {
          waiter.resolveCommand(message.result ?? {});
        }
        return;
      }

      forwardPageEvent(message);
    });

    socket.addEventListener('open', () => {
      resolvePromise(client);
    });

    socket.addEventListener('error', () => {
      // The browser-style WebSocket surfaces no useful detail here; `close` follows and
      // carries the code, so the message is deliberately generic.
      rejectPromise(new InfraError(`Could not open a CDP socket to ${webSocketDebuggerUrl}.`));
    });

    socket.addEventListener('close', (event) => {
      // A renderer crash tears down the target, which closes this socket. Failing every
      // in-flight command here is what turns a crash into a fast error instead of a hang.
      closeReason = `code ${event.code}${event.reason ? ` (${event.reason})` : ''}`;
      for (const waiter of pending.values()) {
        waiter.rejectCommand(new InfraError(`CDP socket closed mid-command: ${closeReason}`));
      }
      pending.clear();
      rejectPromise(new InfraError(`CDP socket closed before it opened: ${closeReason}`));
    });

    const remaining = deadlineMs - Date.now();
    if (remaining > 0) {
      const timer = scheduleTimer(() => {
        rejectPromise(new InfraError(`CDP socket to ${webSocketDebuggerUrl} never opened.`));
      }, remaining);
      // Do not hold the event loop open just for the timeout.
      timer.unref?.();
    }
  });
}

function describeRemoteObject(remote) {
  if (!remote || typeof remote !== 'object') {
    return String(remote);
  }
  if ('value' in remote) {
    return typeof remote.value === 'string' ? remote.value : JSON.stringify(remote.value);
  }
  return remote.description ?? remote.unserializableValue ?? remote.type ?? '?';
}

/**
 * Page-side console output and exceptions go to *our* stderr.
 *
 * Without this, a page that throws during boot is indistinguishable from a page that is
 * merely slow: both end in our poll timing out 180 seconds later with nothing to read.
 * Note that an exception is forwarded but does not by itself fail the run — the bench may
 * legitimately log a handled error, and if it really was fatal the poll times out anyway.
 */
function forwardPageEvent(message) {
  if (message.method === 'Runtime.consoleAPICalled') {
    const args = (message.params.args ?? []).map(describeRemoteObject).join(' ');
    console.error(`page[${message.params.type}] ${args}`);
    return;
  }
  if (message.method === 'Runtime.exceptionThrown') {
    const details = message.params.exceptionDetails ?? {};
    const description = details.exception?.description ?? details.text ?? 'unknown exception';
    console.error(
      `page[exception] ${description} (${details.url ?? '?'}:${details.lineNumber ?? '?'})`,
    );
    return;
  }
  if (message.method === 'Log.entryAdded') {
    const entry = message.params.entry ?? {};
    console.error(`page[${entry.level ?? 'log'}] ${entry.text ?? ''}`);
  }
}

async function evaluate(client, expression) {
  const result = await client.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: false,
  });
  if (result.exceptionDetails) {
    const details = result.exceptionDetails;
    throw new InfraError(
      `Page threw while evaluating: ${details.exception?.description ?? details.text}`,
    );
  }
  return result.result?.value;
}

async function waitForReport(client, deadlineMs) {
  const startedAt = Date.now();
  while (Date.now() < deadlineMs) {
    if (client.closed !== null) {
      throw new InfraError(`The benchmark page went away (${client.closed}) — renderer crash?`);
    }
    let value;
    try {
      value = await evaluate(client, REPORT_EXPRESSION);
    } catch (error) {
      // Evaluating before the document exists throws; that is normal for the first poll
      // or two, so keep going and let the overall timeout be the judge.
      console.error(`waiting: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (typeof value === 'string') {
      return value;
    }
    await sleep(POLL_INTERVAL_MS);
  }

  throw new InfraError(
    `Timed out after ${Math.round((Date.now() - startedAt) / 1000)}s waiting for ` +
      'window.__GRANDFUN_BENCH__. The page never published a report.',
  );
}

// ---------------------------------------------------------------------------
// Reporting
// ---------------------------------------------------------------------------

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fixed(value, digits) {
  return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : 'n/a';
}

function formatBytes(bytes) {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes)) {
    return 'n/a';
  }
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

function printRange(label, range) {
  if (!isRecord(range)) {
    return;
  }
  console.log(
    `  ${label.padEnd(16)} median ${fixed(range.median, 0)}   max ${fixed(range.max, 0)}`,
  );
}

/**
 * The report's exact shape is the page's business, not ours, so every field is optional
 * and anything unrecognised is dumped verbatim rather than dropped. A runner that silently
 * hides a field the bench added is worse than one that prints an ugly extra line.
 */
function printReport(report) {
  console.log('');
  console.log('=== GrandEngine benchmark ===');

  const known = new Set(['summary', 'checks', 'budgets', 'failures', 'samples', 'passed']);
  for (const [key, value] of Object.entries(report)) {
    if (known.has(key)) {
      continue;
    }
    if (value === null || typeof value !== 'object') {
      console.log(`  ${key.padEnd(16)} ${String(value)}`);
    }
  }

  const summary = report.summary;
  if (isRecord(summary)) {
    console.log('');
    console.log(
      `  frames           ${fixed(summary.frames, 0)} over ${fixed(summary.durationS, 1)}s`,
    );
    console.log(
      `  fps              median ${fixed(summary.medianFps, 1)}   worst frame ${fixed(summary.worstFrameFps, 1)}`,
    );
    console.log(
      `  frame ms         median ${fixed(summary.medianFrameMs, 2)}   p95 ${fixed(summary.p95FrameMs, 2)}   p99 ${fixed(summary.p99FrameMs, 2)}   worst ${fixed(summary.worstFrameMs, 2)}`,
    );
    if (typeof summary.fractionOver16_7ms === 'number') {
      console.log(`  over 16.7 ms     ${fixed(summary.fractionOver16_7ms * 100, 1)}% of frames`);
    }
    printRange('draw calls', summary.drawCalls);
    printRange('triangles', summary.triangles);
    printRange('programs', summary.programs);
    if (isRecord(summary.heap)) {
      console.log(
        `  heap             start ${formatBytes(summary.heap.startBytes)}   peak ${formatBytes(summary.heap.peakBytes)}   end ${formatBytes(summary.heap.endBytes)}   growth ${formatBytes(summary.heap.growthBytesPerMinute)}/min`,
      );
    }
  }

  const checks = report.checks ?? report.budgets;
  if (Array.isArray(checks) && checks.length > 0) {
    console.log('');
    for (const check of checks) {
      if (!isRecord(check)) {
        continue;
      }
      const mark = check.passed === false ? 'FAIL' : 'ok  ';
      const label = String(check.label ?? check.name ?? '?').padEnd(16);
      const unit = check.unit ? ` ${check.unit}` : '';
      console.log(`  ${mark} ${label} ${check.value ?? '?'}${unit}  (limit ${check.limit ?? '?'})`);
    }
  }

  if (Array.isArray(report.failures) && report.failures.length > 0) {
    console.log('');
    for (const failure of report.failures) {
      console.log(`  FAIL ${typeof failure === 'string' ? failure : JSON.stringify(failure)}`);
    }
  }

  if (!isRecord(summary) && !Array.isArray(checks)) {
    // Unrecognised shape: print the lot rather than pretend we understood it.
    console.log(JSON.stringify(report, null, 2));
  }

  console.log('');
  console.log(report.passed === true ? 'RESULT: PASS' : 'RESULT: FAIL');
  console.log('');
}

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

/**
 * Bootstrap steps that happen before there is anything to clean up. They get their own
 * guard so a bad flag or a missing browser exits 2 with one readable line, rather than
 * as an unhandled rejection — which Node reports with a stack trace and exit code 1, and
 * 1 is the code that means "the budget failed".
 */
async function bootstrap(step) {
  try {
    return await step();
  } catch (error) {
    console.error(error instanceof InfraError ? error.message : String(error));
    return process.exit(EXIT_INFRA_FAIL);
  }
}

const options = await bootstrap(parseCli);
const deadlineMs = Date.now() + options.timeoutMs;

if (options.headless) {
  console.error('');
  console.error('!! HEADLESS RUN — READ THE GPU LINE BEFORE TRUSTING THESE NUMBERS !!');
  console.error('!! Headless Chrome may silently fall back to a software rasteriser  !!');
  console.error('!! (SwiftShader/SwANGLE), which makes frame time meaningless.       !!');
  console.error('!! The renderer string is printed below; re-run with --no-headless  !!');
  console.error('!! if it is not the real GPU.                                       !!');
  console.error('');
}

const binary = await bootstrap(() => locateChrome(options.chromePath));
await bootstrap(() => assertPortIsFree(options.port));
console.error(`chrome:  ${binary}`);
console.error(`url:     ${options.url}`);

// mkdtemp, not a fixed path: a throwaway profile guarantees no extensions, no cached
// GPU blocklist decisions and no leftover state from a previous run skewing the timings.
const profileDir = await bootstrap(() => mkdtemp(join(tmpdir(), 'grandfun-bench-')));
let chrome = null;
let cleanedUp = false;

async function cleanUp() {
  if (cleanedUp) {
    return;
  }
  cleanedUp = true;

  if (options.keepOpen) {
    console.error(`--keep-open: Chrome left running, profile kept at ${profileDir}`);
    return;
  }
  if (chrome) {
    chrome.child.kill('SIGTERM');
    // Give Chrome a moment to flush and unlock the profile before we delete it; if it is
    // still alive after that, it is wedged and SIGKILL is the only thing left.
    for (let waited = 0; waited < 2000 && chrome.exited === null; waited += 100) {
      await sleep(100);
    }
    if (chrome.exited === null) {
      chrome.child.kill('SIGKILL');
    }
  }
  try {
    // Retries because Chrome's helper processes can still be flushing into the profile
    // for a moment after the browser process is gone.
    await rm(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch (error) {
    // Never let tidying up mask the actual result of the run.
    console.error(
      `note: could not remove ${profileDir} (${error instanceof Error ? error.message : error}).`,
    );
  }
}

process.on('SIGINT', () => {
  // finally does not run on a signal, so the temp profile needs its own exit path.
  void cleanUp().then(() => process.exit(EXIT_INFRA_FAIL));
});

// Every path through the try/catch below assigns this, so it is declared without an
// initialiser deliberately: a default would quietly survive a path that forgot to set it.
let exitCode;
try {
  chrome = launchChrome(binary, options, profileDir);
  const port = await resolveDebuggingPort(profileDir, options.port, deadlineMs, chrome);

  const target = await findPageTarget(port, options.url, deadlineMs, chrome);
  const client = await connectCdp(target.webSocketDebuggerUrl, deadlineMs);

  // Runtime gives us evaluate + console + exceptions; Log gives us the browser-side
  // warnings (WebGL context loss, blocked requests) that never reach console.*.
  await client.send('Runtime.enable');
  await client.send('Log.enable');

  try {
    const gpu = await evaluate(client, GPU_EXPRESSION);
    console.error(`gpu:     ${gpu}`);
    if (typeof gpu === 'string' && SOFTWARE_RENDERER_PATTERN.test(gpu)) {
      console.error('');
      console.error('!! SOFTWARE RASTERISER DETECTED — these timings are NOT a GPU measurement !!');
      console.error('');
    }
  } catch (error) {
    console.error(`gpu:     unavailable (${error instanceof Error ? error.message : error})`);
  }

  const rawJson = await waitForReport(client, deadlineMs);

  let report;
  try {
    report = JSON.parse(rawJson);
  } catch (error) {
    throw new InfraError(
      `window.__GRANDFUN_BENCH__ was not valid JSON: ${error instanceof Error ? error.message : error}`,
    );
  }
  if (!isRecord(report)) {
    throw new InfraError('window.__GRANDFUN_BENCH__ was not an object.');
  }

  if (options.outPath) {
    await mkdir(dirname(options.outPath), { recursive: true });
    // Written byte-for-byte as the page produced it: this file is an artefact other tools
    // diff, and reformatting it here would make every diff include our pretty-printing.
    await writeFile(options.outPath, `${rawJson}\n`, 'utf8');
    console.error(`wrote:   ${options.outPath}`);
  }

  printReport(report);
  client.close();

  if (typeof report.passed !== 'boolean') {
    throw new InfraError(
      'Report has no boolean `passed` field, so there is no verdict to report. Treating as a harness failure.',
    );
  }
  exitCode = report.passed ? EXIT_PASS : EXIT_BUDGET_FAIL;
} catch (error) {
  exitCode = EXIT_INFRA_FAIL;
  // Chrome's log first, our diagnosis last: on a failed run the reason is the line the
  // caller reads, and it must not be buried under forty lines of Crashpad noise.
  if (chrome) {
    const tail = chrome.stderrTail();
    if (tail.length > 0) {
      console.error('');
      console.error('--- chrome stderr (tail) ---');
      console.error(tail);
      console.error('--- end chrome stderr ---');
    }
  }
  console.error('');
  console.error(`bench-runner failed: ${error instanceof Error ? error.message : String(error)}`);
} finally {
  await cleanUp();
}

process.exit(exitCode);
