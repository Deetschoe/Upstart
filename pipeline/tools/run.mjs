#!/usr/bin/env node
/**
 * The pipeline entry point.
 *
 * `pipeline/` is Node-only and deliberately has **zero npm dependencies of its own** — no
 * bundler, no ts-node, no gdal, no osmium. Everything it needs already ships with Node 22:
 * type stripping runs the TypeScript directly, `node:crypto` hashes, `node:zlib` is not
 * even required because nothing is compressed.
 *
 * The one gap Node leaves is that the repo writes relative imports with a `.js` extension
 * (the correct ESM spelling for code that will one day be compiled) while the files on
 * disk are `.ts`. A single synchronous resolve hook bridges that, which is cheaper and far
 * more predictable than adding a build step to a program whose entire job is to be
 * reproducible.
 *
 * Usage:
 *   node pipeline/tools/run.mjs fetch [--relock]
 *   node pipeline/tools/run.mjs bake [--base-uri <uri>] [--allow-over-budget]
 *   node pipeline/tools/run.mjs validate [dir]
 *   node pipeline/tools/run.mjs serve [--port 8787] [dir]
 *   node pipeline/tools/run.mjs companies fetch [--relock] | build | check
 */

import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

registerHooks({
  resolve(specifier, context, nextResolve) {
    const relative = specifier.startsWith('./') || specifier.startsWith('../');
    if (relative && specifier.endsWith('.js') && context.parentURL) {
      const candidate = new URL(`${specifier.slice(0, -3)}.ts`, context.parentURL);
      if (existsSync(fileURLToPath(candidate))) {
        return { url: candidate.href, format: 'module-typescript', shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
});

const { main } = await import('../src/cli.ts');

try {
  await main(process.argv.slice(2));
} catch (error) {
  // A bake failure is data telling you something. Print the chain rather than a stack:
  // "DataSF feature 412 has a null shape" is actionable, a V8 trace through the ear
  // clipper is not.
  const lines = [];
  let current = error;
  let depth = 0;
  while (current instanceof Error && depth < 8) {
    lines.push(`${depth === 0 ? '' : '  caused by: '}${current.name}: ${current.message}`);
    current = current.cause;
    depth += 1;
  }
  if (lines.length === 0) {
    lines.push(String(error));
  }
  process.stderr.write(`\n${lines.join('\n')}\n\n`);
  process.exitCode = 1;
}
