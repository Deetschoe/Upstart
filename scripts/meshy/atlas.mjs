/**
 * Final packaging step: optimized textured GLBs -> runtime block assets.
 *
 * The engine draws all delta-placed props with ONE shared material and ONE 1024px atlas
 * (the project caps materials at 20 and textures at 1K), so this step:
 *
 *   1. rescales each model so bbox height == HEIGHTS_M[name], base at y=0, centred XZ;
 *   2. packs every model's base-color texture into a 4x4 grid of 256px cells in one
 *      1024x1024 webp, and remaps each model's UVs into its cell;
 *   3. strips materials, textures and vertex colors from the GLBs (geometry only);
 *   4. writes content/models/block/<name>.glb + atlas.webp + index.json.
 *
 * index.json is the runtime's manifest: { atlas, models: [{ name, file, modelId, heightM }] }.
 * ModelIds mirror packages/editor dropFolderModelId('block/<name>.glb') so a prop placed
 * from the editor palette and one authored by script share geometry.
 */

import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import sharp from 'sharp';
import { MODELS_DIR } from './api.mjs';
import { HEIGHTS_M } from './budgets.mjs';

const BLOCK_DIR = join(MODELS_DIR, '..', 'block');
const ATLAS_SIZE = 1024;
const GRID = 4;
const CELL = ATLAS_SIZE / GRID;

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

const names = readdirSync(MODELS_DIR)
  .filter((f) => f.endsWith('.glb'))
  .map((f) => f.replace(/\.glb$/, ''))
  .sort();
if (names.length > GRID * GRID)
  throw new Error(`more than ${GRID * GRID} models; grow the atlas grid`);

mkdirSync(BLOCK_DIR, { recursive: true });

const composites = [];
const index = [];

for (let slot = 0; slot < names.length; slot += 1) {
  const name = names[slot];
  const doc = await io.read(join(MODELS_DIR, `${name}.glb`));
  const root = doc.getRoot();

  // --- texture into the atlas cell ---
  const texture = root.listTextures().find((t) => t.getImage());
  const col = slot % GRID;
  const row = Math.floor(slot / GRID);
  if (texture) {
    const png = await sharp(Buffer.from(texture.getImage())).resize(CELL, CELL).png().toBuffer();
    composites.push({ input: png, left: col * CELL, top: row * CELL });
  }

  // --- measure, rescale to real height, re-origin; remap UVs ---
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  const prims = [];
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      prims.push(prim);
      const pos = prim.getAttribute('POSITION');
      const el = [0, 0, 0];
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
  // Convention: a prop's long/forward axis is +Z (the engine's heading convention).
  // These Meshy models came out long-in-X; rotating here keeps every delta yaw simple.
  const ROTATE_TO_Z = new Set(['city-bike', 'bike-rack', 'parklet']);
  const heightM = HEIGHTS_M[name];
  if (!heightM) throw new Error(`no HEIGHTS_M row for ${name}`);
  const scale = heightM / (maxY - minY);
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;

  for (const prim of prims) {
    const pos = prim.getAttribute('POSITION');
    const normal = prim.getAttribute('NORMAL');
    const rotate = ROTATE_TO_Z.has(name);
    const el = [0, 0, 0];
    for (let i = 0; i < pos.getCount(); i += 1) {
      pos.getElement(i, el);
      let x = (el[0] - cx) * scale;
      const y = (el[1] - minY) * scale;
      let z = (el[2] - cz) * scale;
      if (rotate) [x, z] = [z, -x];
      pos.setElement(i, [x, y, z]);
    }
    if (rotate && normal) {
      for (let i = 0; i < normal.getCount(); i += 1) {
        normal.getElement(i, el);
        normal.setElement(i, [el[2], el[1], -el[0]]);
      }
    }
    const uv = prim.getAttribute('TEXCOORD_0');
    if (uv) {
      const t = [0, 0];
      for (let i = 0; i < uv.getCount(); i += 1) {
        uv.getElement(i, t);
        // Wrap into [0,1] first: out-of-range UVs would bleed into neighbouring cells.
        const u = t[0] - Math.floor(t[0]);
        const v = t[1] - Math.floor(t[1]);
        uv.setElement(i, [(col + u) / GRID, (row + v) / GRID]);
      }
    }
    const color = prim.getAttribute('COLOR_0');
    if (color) prim.setAttribute('COLOR_0', null);
    prim.setMaterial(null);
  }

  // Any node scaling from the source would double-apply on top of the vertex rewrite.
  for (const node of root.listNodes()) {
    node.setScale([1, 1, 1]);
  }

  for (const material of root.listMaterials()) material.dispose();
  for (const tex of root.listTextures()) tex.dispose();
  await doc.transform(prune());

  await io.write(join(BLOCK_DIR, `${name}.glb`), doc);
  index.push({
    name,
    file: `${name}.glb`,
    modelId: `mdl_${('block' + name).toLowerCase().replace(/[^a-z0-9]/g, '')}`,
    heightM,
    atlasCell: { col, row },
  });
  console.log(`packed ${name} -> cell (${col},${row}), height ${heightM} m`);
}

// --- procedural road-paint models: a unit quad each, UV'd to a solid atlas cell ---
// Road markings need no Meshy credits: they are flat paint, authored as 1x1 m quads at
// y=0.03 (above the asphalt, under any wheel) and stretched per-instance by the delta's
// non-uniform scale. Two reserved cells past the generated props hold their colors.
import { Document } from '@gltf-transform/core';

const PAINT = [
  { name: 'paint-white', rgb: { r: 232, g: 232, b: 228 } },
  { name: 'paint-green', rgb: { r: 46, g: 122, b: 66 } },
];
for (let paintIndex = 0; paintIndex < PAINT.length; paintIndex += 1) {
  const { name, rgb } = PAINT[paintIndex];
  const slot = names.length + paintIndex;
  if (slot >= GRID * GRID) throw new Error('atlas full; grow the grid');
  const col = slot % GRID;
  const row = Math.floor(slot / GRID);
  const cell = await sharp({
    create: { width: CELL, height: CELL, channels: 4, background: { ...rgb, alpha: 1 } },
  })
    .png()
    .toBuffer();
  composites.push({ input: cell, left: col * CELL, top: row * CELL });

  const doc = new Document();
  const buffer = doc.createBuffer();
  // Centre of the cell so bilinear filtering never samples a neighbour.
  const u = (col + 0.5) / GRID;
  const v = (row + 0.5) / GRID;
  const half = 0.5;
  const y = 0.03;
  const position = doc
    .createAccessor()
    .setType('VEC3')
    .setArray(new Float32Array([-half, y, -half, half, y, -half, half, y, half, -half, y, half]))
    .setBuffer(buffer);
  const normal = doc
    .createAccessor()
    .setType('VEC3')
    .setArray(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]))
    .setBuffer(buffer);
  const uv = doc
    .createAccessor()
    .setType('VEC2')
    .setArray(new Float32Array([u, v, u, v, u, v, u, v]))
    .setBuffer(buffer);
  const indices = doc
    .createAccessor()
    .setType('SCALAR')
    .setArray(new Uint16Array([0, 2, 1, 0, 3, 2]))
    .setBuffer(buffer);
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', position)
    .setAttribute('NORMAL', normal)
    .setAttribute('TEXCOORD_0', uv)
    .setIndices(indices);
  const mesh = doc.createMesh(name).addPrimitive(prim);
  const node = doc.createNode(name).setMesh(mesh);
  doc.createScene(name).addChild(node);
  await io.write(join(BLOCK_DIR, `${name}.glb`), doc);
  index.push({
    name,
    file: `${name}.glb`,
    modelId: `mdl_${('block' + name).toLowerCase().replace(/[^a-z0-9]/g, '')}`,
    heightM: 0.03,
    atlasCell: { col, row },
  });
  console.log(`packed ${name} -> cell (${col},${row}) (procedural paint quad)`);
}

const atlas = await sharp({
  create: {
    width: ATLAS_SIZE,
    height: ATLAS_SIZE,
    channels: 4,
    background: { r: 128, g: 128, b: 128, alpha: 1 },
  },
})
  .composite(composites)
  .webp({ quality: 85 })
  .toBuffer();
writeFileSync(join(BLOCK_DIR, 'atlas.webp'), atlas);
writeFileSync(
  join(BLOCK_DIR, 'index.json'),
  JSON.stringify({ atlas: 'atlas.webp', models: index }, null, 2) + '\n',
);
console.log(
  `atlas.webp ${(atlas.length / 1024).toFixed(0)} KB, index.json ${index.length} models -> ${BLOCK_DIR}`,
);
