/**
 * Packages the PAINTED facades (scripts/facades/paint.mjs) into the runtime folders,
 * replacing the earlier Meshy-retexture pass — see paint.mjs for why. Geometry comes
 * straight from the metre-accurate source boxes (facade-src), so there is no rescale
 * step and no dependency on the retexture output at all.
 *
 *   content/models/block-facades/    4 hero buildings   2x2 grid, 512 px cells
 *   content/models/block-facades-b/  9 nearest others   3x3 grid, 340 px cells
 *   content/models/block-facades-c/  the remaining 13   4x4 grid, 256 px cells
 *
 * Buildings are ranked by distance from the Stonemill standpoint (t≈114), so texel
 * density goes where the player stands. Also authors/updates the replace deltas.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import sharp from 'sharp';
import { paintFacade } from './paint.mjs';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..', '..');
const SRC = join(ROOT, 'content', 'models', 'facade-src');
const briefs = JSON.parse(
  readFileSync(join(ROOT, 'docs', 'stonemill-block', 'facade-briefs.json'), 'utf8'),
);

const HEROES = ['osmway260359369', 'osmway260359365', 'osmway260359378', 'osmway260359377'];
const STAND_T = 114;
const others = briefs
  .filter((b) => !HEROES.includes(b.slug))
  .sort((a, b) => Math.abs(a.t - STAND_T) - Math.abs(b.t - STAND_T))
  .map((b) => b.slug);

const FOLDERS = [
  { dir: 'block-facades', grid: 2, size: 1024, materialKey: 'facades', slugs: HEROES },
  {
    dir: 'block-facades-b',
    grid: 3,
    size: 1020,
    materialKey: 'facades-b',
    slugs: others.slice(0, 9),
  },
  { dir: 'block-facades-c', grid: 4, size: 1024, materialKey: 'facades-c', slugs: others.slice(9) },
];

// Block frame (author-block.mjs) for the replace transforms.
const A16 = { x: -230.5, z: 1585.0 };
const A17 = { x: -216.8, z: 1765.3 };
const len = Math.hypot(A17.x - A16.x, A17.z - A16.z);
const d = { x: (A17.x - A16.x) / len, z: (A17.z - A16.z) / len };

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const replaceDeltas = [];

for (const folder of FOLDERS) {
  const outDir = join(ROOT, 'content', 'models', folder.dir);
  mkdirSync(outDir, { recursive: true });
  const cell = Math.floor(folder.size / folder.grid);
  const composites = [];
  const index = [];

  for (let slot = 0; slot < folder.slugs.length; slot += 1) {
    const slug = folder.slugs[slot];
    const brief = briefs.find((b) => b.slug === slug);
    const col = slot % folder.grid;
    const row = Math.floor(slot / folder.grid);

    composites.push({ input: await paintFacade(brief, cell), left: col * cell, top: row * cell });

    const doc = await io.read(join(SRC, `${slug}.glb`));
    const root = doc.getRoot();
    // Re-origin: slide the box back so the FRONT face passes through the origin. The
    // delta position then sits on the frontage line, and the ground snap samples the
    // terrain exactly where wall meets sidewalk — sampling at the box centre landed in
    // block-interior dips and buried every storefront ~2.5 m.
    for (const mesh of root.listMeshes()) {
      for (const prim of mesh.listPrimitives()) {
        const pos = prim.getAttribute('POSITION');
        const el = [0, 0, 0];
        for (let i = 0; i < pos.getCount(); i += 1) {
          pos.getElement(i, el);
          pos.setElement(i, [el[0], el[1], el[2] - brief.deepM / 2]);
        }
      }
    }
    for (const mesh of root.listMeshes()) {
      for (const prim of mesh.listPrimitives()) {
        const uv = prim.getAttribute('TEXCOORD_0');
        if (uv) {
          const t = [0, 0];
          for (let i = 0; i < uv.getCount(); i += 1) {
            uv.getElement(i, t);
            uv.setElement(i, [
              (col + Math.min(1, Math.max(0, t[0]))) / folder.grid,
              (row + Math.min(1, Math.max(0, t[1]))) / folder.grid,
            ]);
          }
        }
        prim.setMaterial(null);
      }
    }
    for (const material of root.listMaterials()) material.dispose();
    await doc.transform(prune());
    await io.write(join(outDir, `${slug}.glb`), doc);

    const modelId = `mdl_fac${slug.replace(/[^0-9]/g, '')}`;
    index.push({
      name: slug,
      file: `${slug}.glb`,
      modelId,
      heightM: brief.heightM,
      atlasCell: { col, row },
    });

    const facing = brief.side === 'east' ? { x: -d.z, z: d.x } : { x: d.z, z: -d.x };
    const yaw = Math.atan2(facing.x, facing.z);
    const sideSign = brief.side === 'east' ? 1 : -1;
    const eastDir = { x: d.z, z: -d.x };
    const frontageOffset = sideSign * brief.frontOffsetM;
    replaceDeltas.push({
      tileId: brief.tileId,
      delta: {
        deltaId: `fc-${slug.slice(-9)}`,
        op: 'replace',
        author: 'claude',
        ts: 1755310000000 + HEROES.length + others.indexOf(slug) + 1,
        baseBakeRevision: 1,
        target: brief.featureId,
        modelId,
        transform: {
          position: {
            x: Number((A16.x + d.x * brief.t + eastDir.x * frontageOffset).toFixed(1)),
            // y=0 -> the delta layer snaps the base to the terrain it can see. The bake's own
            // minY dips ~3 m below grade (basements), which buried every storefront.
            y: 0,
            z: Number((A16.z + d.z * brief.t + eastDir.z * frontageOffset).toFixed(1)),
          },
          rotation: { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) },
          scale: { x: 1, y: 1, z: 1 },
        },
      },
    });
    console.log(`${folder.dir}: ${slug} -> cell (${col},${row})`);
  }

  const atlas = await sharp({
    create: {
      width: cell * folder.grid,
      height: cell * folder.grid,
      channels: 4,
      background: { r: 200, g: 196, b: 188, alpha: 1 },
    },
  })
    .composite(composites)
    .webp({ quality: 90 })
    .toBuffer();
  writeFileSync(join(outDir, 'atlas.webp'), atlas);
  writeFileSync(
    join(outDir, 'index.json'),
    JSON.stringify({ atlas: 'atlas.webp', models: index }, null, 2) + '\n',
  );
  console.log(
    `${folder.dir}/atlas.webp ${(atlas.length / 1024).toFixed(0)} KB, ${index.length} buildings`,
  );
}

// Update the replace deltas in place (machine-authored fc-* rows; see facade-atlas.mjs).
for (const tileId of [...new Set(replaceDeltas.map((r) => r.tileId))]) {
  const path = join(ROOT, 'content', 'deltas', `${tileId}.json`);
  const docJson = JSON.parse(readFileSync(path, 'utf8'));
  let touched = 0;
  for (const { tileId: rowTile, delta } of replaceDeltas) {
    if (rowTile !== tileId) continue;
    const existing = docJson.deltas.findIndex((row) => row.deltaId === delta.deltaId);
    if (existing >= 0) docJson.deltas[existing] = delta;
    else docJson.deltas.push(delta);
    touched += 1;
  }
  writeFileSync(path, JSON.stringify(docJson, null, 2) + '\n');
  console.log(`${tileId}: ${touched} replace deltas`);
}
