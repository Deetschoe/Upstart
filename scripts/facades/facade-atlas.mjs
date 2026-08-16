/**
 * Packages retextured facades into the two runtime folders:
 *
 *   content/models/block-facades/    4 hero buildings, 2x2 grid of 512px cells
 *   content/models/block-facades-b/  the rest, 5x5 grid of 204px cells
 *
 * Per building: extract Meshy's texture, composite a clean signage band (generated
 * lettering is unreliable, so business names are drawn with sharp/SVG at the exact UV
 * rect of the storefront), pack into the cell, remap UVs, strip materials, and write a
 * geometry-only GLB. Then author one `replace` delta per building, appended (by
 * deltaId identity) into the tile delta documents.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import sharp from 'sharp';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..', '..');
const RAW = join(ROOT, 'content', 'models', 'facade-raw');
const briefs = JSON.parse(
  readFileSync(join(ROOT, 'docs', 'stonemill-block', 'facade-briefs.json'), 'utf8'),
);

const HEROES = ['osmway260359369', 'osmway260359365', 'osmway260359378', 'osmway260359377'];
const FOLDERS = [
  { dir: 'block-facades', grid: 2, size: 1024, slugs: HEROES },
  {
    dir: 'block-facades-b',
    grid: 5,
    size: 1020,
    slugs: briefs.map((b) => b.slug).filter((s) => !HEROES.includes(s)),
  },
];

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

function escapeXml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Draws the signage band(s) for a building onto its cell-sized texture. */
async function withSignage(pngBuffer, brief, cellPx) {
  const names = brief.businesses.slice(0, 3);
  if (names.length === 0) return pngBuffer;
  // Front face occupies u 0..1, v 0..0.62 of the sheet; wall top is v=0. The sign band
  // sits at the top of the ground floor.
  const groundFrac = Math.min(0.45, 3.4 / brief.heightM);
  const bandTopV = 0.62 * (1 - groundFrac);
  const bandH = Math.max(10, Math.round(0.62 * (1.0 / brief.heightM) * cellPx));
  const bandY = Math.round(bandTopV * cellPx);
  const slotW = Math.floor(cellPx / names.length);
  const fontPx = Math.max(8, Math.round(bandH * 0.52));
  const spans = names
    .map((name, i) => {
      const cx = Math.round(slotW * i + slotW / 2);
      return (
        `<rect x="${String(slotW * i + 2)}" y="0" width="${String(slotW - 4)}" height="${String(bandH)}" rx="2" fill="#2b2620"/>` +
        `<text x="${String(cx)}" y="${String(Math.round(bandH * 0.68))}" font-family="Helvetica, Arial" font-size="${String(fontPx)}" font-weight="bold" fill="#f3ead9" text-anchor="middle" textLength="${String(Math.min(slotW - 12, name.length * fontPx * 0.62))}" lengthAdjust="spacingAndGlyphs">${escapeXml(name.toUpperCase())}</text>`
      );
    })
    .join('');
  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(cellPx)}" height="${String(bandH)}">${spans}</svg>`,
  );
  return sharp(pngBuffer)
    .composite([{ input: svg, left: 0, top: bandY }])
    .png()
    .toBuffer();
}

const replaceDeltas = [];

// Block frame for the replace transforms (author-block.mjs).
const A16 = { x: -230.5, z: 1585.0 };
const A17 = { x: -216.8, z: 1765.3 };
const len = Math.hypot(A17.x - A16.x, A17.z - A16.z);
const d = { x: (A17.x - A16.x) / len, z: (A17.z - A16.z) / len };

for (const folder of FOLDERS) {
  const outDir = join(ROOT, 'content', 'models', folder.dir);
  mkdirSync(outDir, { recursive: true });
  const cell = folder.size / folder.grid;
  const composites = [];
  const index = [];

  for (let slot = 0; slot < folder.slugs.length; slot += 1) {
    const slug = folder.slugs[slot];
    const brief = briefs.find((b) => b.slug === slug);
    const rawPath = join(RAW, `${slug}.glb`);
    if (!existsSync(rawPath)) {
      console.warn(`missing raw ${slug}, skipped`);
      continue;
    }
    const doc = await io.read(rawPath);
    const root = doc.getRoot();
    const texture = root.listTextures().find((t) => t.getImage());
    const col = slot % folder.grid;
    const row = Math.floor(slot / folder.grid);
    if (texture) {
      let png = await sharp(Buffer.from(texture.getImage())).resize(cell, cell).png().toBuffer();
      png = await withSignage(png, brief, cell);
      composites.push({ input: png, left: col * cell, top: row * cell });
    }
    // Meshy normalises the model during retexture, so the geometry comes back at unit
    // scale: measure the vertex bbox and stretch it back to the bake's measured metres,
    // base at y=0, centred in x/z. Node transforms are reset for the same reason.
    for (const node of root.listNodes()) node.setScale([1, 1, 1]);
    {
      let minX = Infinity,
        minY = Infinity,
        minZ = Infinity;
      let maxX = -Infinity,
        maxY = -Infinity,
        maxZ = -Infinity;
      const el = [0, 0, 0];
      for (const mesh of root.listMeshes()) {
        for (const prim of mesh.listPrimitives()) {
          const pos = prim.getAttribute('POSITION');
          for (let i = 0; i < pos.getCount(); i += 1) {
            pos.getElement(i, el);
            minX = Math.min(minX, el[0]);
            maxX = Math.max(maxX, el[0]);
            minY = Math.min(minY, el[1]);
            maxY = Math.max(maxY, el[1]);
            minZ = Math.min(minZ, el[2]);
            maxZ = Math.max(maxZ, el[2]);
          }
        }
      }
      const sx = brief.alongM / Math.max(1e-6, maxX - minX);
      const sy = brief.heightM / Math.max(1e-6, maxY - minY);
      const sz = brief.deepM / Math.max(1e-6, maxZ - minZ);
      const cx = (minX + maxX) / 2,
        cz = (minZ + maxZ) / 2;
      for (const mesh of root.listMeshes()) {
        for (const prim of mesh.listPrimitives()) {
          const pos = prim.getAttribute('POSITION');
          for (let i = 0; i < pos.getCount(); i += 1) {
            pos.getElement(i, el);
            pos.setElement(i, [(el[0] - cx) * sx, (el[1] - minY) * sy, (el[2] - cz) * sz]);
          }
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
            const u = Math.min(1, Math.max(0, t[0]));
            const v = Math.min(1, Math.max(0, t[1]));
            uv.setElement(i, [(col + u) / folder.grid, (row + v) / folder.grid]);
          }
        }
        prim.setMaterial(null);
      }
    }
    for (const material of root.listMaterials()) material.dispose();
    for (const tex of root.listTextures()) tex.dispose();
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

    // The replace delta: hide the baked box, stand the facade with its street face on
    // the measured frontage line (bbox-centre placement shoved storefronts into the
    // road wherever a building has deep rear additions).
    const facing = brief.side === 'east' ? { x: -d.z, z: d.x } : { x: d.z, z: -d.x };
    const yaw = Math.atan2(facing.x, facing.z);
    const sideSign = brief.side === 'east' ? 1 : -1;
    const eastDir = { x: d.z, z: -d.x };
    const centreOffset = sideSign * (brief.frontOffsetM + brief.deepM / 2);
    const px = A16.x + d.x * brief.t + eastDir.x * centreOffset;
    const pz = A16.z + d.z * brief.t + eastDir.z * centreOffset;
    replaceDeltas.push({
      tileId: brief.tileId,
      delta: {
        deltaId: `fc-${slug.slice(-9)}`,
        op: 'replace',
        author: 'claude',
        ts: 1755310000000 + slot + (folder.dir === 'block-facades' ? 0 : 100),
        baseBakeRevision: 1,
        target: brief.featureId,
        modelId,
        transform: {
          position: { x: Number(px.toFixed(1)), y: brief.groundY, z: Number(pz.toFixed(1)) },
          rotation: { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) },
          scale: { x: 1, y: 1, z: 1 },
        },
      },
    });
    console.log(`${folder.dir}: ${slug} -> cell (${col},${row})`);
  }

  const atlas = await sharp({
    create: {
      width: folder.size,
      height: folder.size,
      channels: 4,
      background: { r: 120, g: 116, b: 110, alpha: 1 },
    },
  })
    .composite(composites)
    .webp({ quality: 88 })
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

// Append the replace deltas into the tile documents, idempotent on deltaId.
for (const tileId of [...new Set(replaceDeltas.map((r) => r.tileId))]) {
  const path = join(ROOT, 'content', 'deltas', `${tileId}.json`);
  const docJson = JSON.parse(readFileSync(path, 'utf8'));
  // These fc-* rows are machine-authored by this script and no human has edited them,
  // so re-running updates them in place (append-only discipline starts once they are).
  let appended = 0;
  for (const { tileId: rowTile, delta } of replaceDeltas) {
    if (rowTile !== tileId) continue;
    const existing = docJson.deltas.findIndex((row) => row.deltaId === delta.deltaId);
    if (existing >= 0) {
      docJson.deltas[existing] = delta;
    } else {
      docJson.deltas.push(delta);
    }
    appended += 1;
  }
  writeFileSync(path, JSON.stringify(docJson, null, 2) + '\n');
  console.log(`${tileId}: +${appended} replace deltas`);
}
