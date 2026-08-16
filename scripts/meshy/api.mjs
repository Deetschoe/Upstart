/**
 * Shared Meshy API plumbing for the Stonemill-block asset pipeline.
 *
 * Node-only (scripts/ is one of the three places Node code may live). The API key comes
 * from .env at the repo root — never from source, never shipped to the browser.
 *
 * Every credit-spending task is appended to scripts/meshy/ledger.json with the balance
 * before and after, because Meshy does not return per-task cost: the balance delta IS
 * the cost record. The ledger is the audit trail for the goal's $20 hard budget.
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const LEDGER_PATH = join(ROOT, 'scripts', 'meshy', 'ledger.jsonl');
export const MODELS_DIR = join(ROOT, 'content', 'models', 'meshy');
export const RAW_DIR = join(ROOT, 'content', 'models', 'meshy-raw');

process.loadEnvFile(join(ROOT, '.env'));
const KEY = process.env.MESHY_API_KEY;
if (!KEY) throw new Error('MESHY_API_KEY missing from .env');

const BASE = 'https://api.meshy.ai';

export async function meshyFetch(path, init = {}) {
  const res = await fetch(BASE + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = { raw: text };
  }
  if (!res.ok) {
    throw new Error(`Meshy ${init.method ?? 'GET'} ${path} -> ${res.status}: ${text}`);
  }
  return body;
}

export async function balance() {
  const b = await meshyFetch('/openapi/v1/balance');
  return b.balance;
}

/** Poll a task endpoint until SUCCEEDED, throwing on FAILED/CANCELED. */
export async function pollTask(pathPrefix, taskId, { label = taskId, intervalMs = 10_000 } = {}) {
  for (;;) {
    const task = await meshyFetch(`${pathPrefix}/${taskId}`);
    const status = task.status;
    process.stdout.write(`\r[${label}] ${status} ${task.progress ?? 0}%   `);
    if (status === 'SUCCEEDED') {
      process.stdout.write('\n');
      return task;
    }
    if (status === 'FAILED' || status === 'CANCELED') {
      process.stdout.write('\n');
      throw new Error(
        `[${label}] task ${taskId} ${status}: ${JSON.stringify(task.task_error ?? task)}`,
      );
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}

export async function download(url, destPath) {
  mkdirSync(dirname(destPath), { recursive: true });
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download ${url} -> ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(destPath, buf);
  return buf.length;
}

export function readLedger() {
  if (!existsSync(LEDGER_PATH)) return [];
  return readFileSync(LEDGER_PATH, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

// One JSON line per task, appendFileSync — safe under concurrent generators. When tasks
// run in parallel the per-entry creditsSpent overlaps; (3100 - final balance) is the truth.
export function appendLedger(entry) {
  mkdirSync(dirname(LEDGER_PATH), { recursive: true });
  appendFileSync(LEDGER_PATH, JSON.stringify(entry) + '\n');
}

/**
 * Run a credit-spending task with balance bookkeeping. `fn` receives nothing and returns
 * { taskId, output } — its cost is measured as the balance delta around it.
 */
export async function withLedger(kind, name, detail, fn) {
  const before = await balance();
  const started = new Date().toISOString();
  const { taskId, output } = await fn();
  const after = await balance();
  appendLedger({
    started,
    kind,
    name,
    detail,
    taskId,
    creditsSpent: before - after,
    balanceAfter: after,
    output,
  });
  console.log(`[ledger] ${kind}:${name} cost ${before - after} credits, ${after} remaining`);
  return output;
}
