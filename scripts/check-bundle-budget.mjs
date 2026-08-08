#!/usr/bin/env node
/**
 * Hard gate on the initial-payload budget from ENGINE.md.
 *
 * "Initial download <= 8 MB (engine + character + car + spawn tile)". City tiles are
 * fetched from a CDN and are not part of this bundle, so the client shell has the whole
 * 8 MB to itself and should use a small fraction of it. Exceeding the budget is a
 * failing build, not a warning.
 */
import { readdir, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST = join(ROOT, 'dist');
const BUDGET_BYTES = 8 * 1024 * 1024;

async function collect(dir) {
  const out = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await collect(full)));
    } else if (entry.isFile()) {
      const info = await stat(full);
      out.push({ path: relative(DIST, full), bytes: info.size });
    }
  }
  return out;
}

function format(bytes) {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

let files;
try {
  files = await collect(DIST);
} catch {
  console.error('check:budget — no dist/ directory. Run `pnpm build` first.');
  process.exit(1);
}

const total = files.reduce((sum, file) => sum + file.bytes, 0);

for (const file of [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 10)) {
  console.error(`  ${format(file.bytes).padStart(9)}  ${file.path}`);
}
console.error(`  ${'-'.repeat(40)}`);
console.error(`  ${format(total).padStart(9)}  total across ${files.length} file(s)`);
console.error(`  ${format(BUDGET_BYTES).padStart(9)}  budget`);

if (total > BUDGET_BYTES) {
  console.error(
    `\ncheck:budget FAILED — initial payload is ${format(total)}, over the ${format(BUDGET_BYTES)} budget.`,
  );
  process.exit(1);
}

console.error(
  `\ncheck:budget OK — ${format(total)} of ${format(BUDGET_BYTES)} (${((total / BUDGET_BYTES) * 100).toFixed(1)}% used).`,
);
