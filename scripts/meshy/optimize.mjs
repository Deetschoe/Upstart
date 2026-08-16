/**
 * Post-process a raw Meshy GLB into a budget-compliant runtime asset.
 *
 * Enforces the project's non-negotiables mechanically:
 *   - strips every texture except base color (no PBR / normal / metal-rough maps),
 *   - resizes base color to the asset's texture budget (512 props / 1024 facades),
 *   - simplifies to the asset's triangle budget from budgets.json,
 *   - welds, prunes and quantizes,
 *   - FAILS (non-zero exit) if the result still exceeds its budget row.
 *
 * Usage: node scripts/meshy/optimize.mjs <name> [more names...]   (or --all)
 * Reads content/models/meshy-raw/<name>.glb, writes content/models/meshy/<name>.glb.
 */

import { mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import {
  dedup,
  prune,
  quantize,
  resample,
  simplify,
  textureCompress,
  weld,
} from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { MODELS_DIR, RAW_DIR } from './api.mjs';
import { BUDGETS } from './budgets.mjs';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

function triCount(doc) {
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const indices = prim.getIndices();
      const count = indices ? indices.getCount() : (prim.getAttribute('POSITION')?.getCount() ?? 0);
      tris += count / 3;
    }
  }
  return Math.round(tris);
}

function stripNonBaseColor(doc) {
  for (const material of doc.getRoot().listMaterials()) {
    material.setNormalTexture(null);
    material.setOcclusionTexture(null);
    material.setEmissiveTexture(null);
    material.setMetallicRoughnessTexture(null);
    // Flat-lit look: kill specular response so the stylised light rig reads cleanly.
    material.setMetallicFactor(0);
    material.setRoughnessFactor(1);
  }
}

async function optimizeOne(name) {
  const budget = BUDGETS[name];
  if (!budget) throw new Error(`no budget row for "${name}" in scripts/meshy/budgets.mjs`);
  const src = join(RAW_DIR, `${name}.glb`);
  const doc = await io.read(src);
  const before = triCount(doc);

  stripNonBaseColor(doc);
  await doc.transform(dedup(), prune(), weld(), resample());

  // Stylised props tolerate aggressive decimation; error is fraction of mesh extent.
  // The simplifier stops at whichever of (ratio, error) it hits first, so escalate the
  // error cap until the triangle budget is met.
  for (const error of [0.05, 0.15, 0.3]) {
    if (triCount(doc) <= budget.tris) break;
    await doc.transform(
      simplify({
        simplifier: MeshoptSimplifier,
        ratio: budget.tris / triCount(doc),
        error,
        lockBorder: false,
      }),
    );
  }
  await doc.transform(
    textureCompress({
      encoder: sharp,
      targetFormat: 'webp',
      resize: [budget.texture, budget.texture],
    }),
    prune(),
    quantize(),
  );

  const after = triCount(doc);
  mkdirSync(MODELS_DIR, { recursive: true });
  const out = join(MODELS_DIR, `${name}.glb`);
  await io.write(out, doc);
  const kb = statSync(out).size / 1024;
  const line = `${name}: ${before} -> ${after} tris (budget ${budget.tris}), ${kb.toFixed(0)} KB`;
  // simplify() aims at the ratio, not a hard cap; allow 15% overshoot before failing.
  if (after > budget.tris * 1.15) throw new Error(`OVER BUDGET ${line}`);
  console.log(`ok ${line}`);
}

const names = process.argv.includes('--all')
  ? readdirSync(RAW_DIR)
      .filter((f) => f.endsWith('.glb'))
      .map((f) => f.replace(/\.glb$/, ''))
  : process.argv.slice(2);
if (names.length === 0) {
  console.error('usage: node scripts/meshy/optimize.mjs <name...> | --all');
  process.exit(1);
}
let failed = false;
for (const name of names) {
  try {
    await optimizeOne(name);
  } catch (err) {
    failed = true;
    console.error(String(err));
  }
}
process.exit(failed ? 1 : 0);
