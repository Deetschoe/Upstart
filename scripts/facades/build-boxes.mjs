/**
 * Builds one UV'd box GLB per block-fronting building, sized from the bake's own
 * measurements (docs/stonemill-block/buildings.json), plus a per-building brief
 * (business names from the census, palette pick, storey count) for the retexture step.
 *
 * Box: origin at base centre, +z local faces the street (the replace delta's yaw turns
 * it). UV layout, one [0,1] sheet per building — the retexture paints it, the atlas step
 * later folds it into a cell:
 *
 *   front  u 0..1    v 0.00..0.80   (street face gets 80% of the cell: it is the game)
 *   back   u 0..1    v 0.80..0.88
 *   sides  u 0..0.5 / 0.5..1  v 0.88..0.96
 *   roof   u 0..1    v 0.96..1.00
 *
 * Output: content/models/facade-src/<sanitised-id>.glb + docs/stonemill-block/facade-briefs.json
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..', '..');
const buildings = JSON.parse(
  readFileSync(join(ROOT, 'docs', 'stonemill-block', 'buildings.json'), 'utf8'),
);
const census = JSON.parse(
  readFileSync(join(ROOT, 'docs', 'stonemill-block', 'census.json'), 'utf8'),
);
const SRC_DIR = join(ROOT, 'content', 'models', 'facade-src');
mkdirSync(SRC_DIR, { recursive: true });

// Block frame (author-block.mjs).
const A16 = { x: -230.5, z: 1585.0 };
const A17 = { x: -216.8, z: 1765.3 };
const len = Math.hypot(A17.x - A16.x, A17.z - A16.z);
const d = { x: (A17.x - A16.x) / len, z: (A17.z - A16.z) / len };
const east = { x: d.z, z: -d.x };

// Businesses projected into the street frame, then matched to the building whose span
// covers them on the same side.
const businesses = census.elements
  .filter((e) => e.tags?.name && (e.tags.amenity || e.tags.shop))
  .map((e) => {
    const sx = e.local.x - A16.x,
      sz = e.local.z - A16.z;
    return {
      name: e.tags.name,
      t: sx * d.x + sz * d.z,
      side: sx * east.x + sz * east.z > 0 ? 'east' : 'west',
    };
  })
  .filter((b) => b.t > -8 && b.t < len + 8);

const FACADE_STYLES = [
  'pale sage green painted Victorian facade with cream trim',
  'warm cream Edwardian facade with dark green trim',
  'brick red painted facade with white cornice',
  'light grey Victorian facade with charcoal trim',
  'butter yellow facade with white bay windows',
  'dusty blue Victorian facade with cream detail',
  'terracotta stucco facade with deep brown trim',
  'off-white facade with olive accents',
];

const io = new NodeIO();
const briefs = [];

function slug(featureId) {
  return featureId.replace(/[^a-z0-9]/gi, '').toLowerCase();
}

for (const b of buildings) {
  const w = b.alongM,
    h = b.heightM,
    dp = b.deepM;
  const hw = w / 2,
    hd = dp / 2;

  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  // Each face is an 8x8 vertex grid, not two triangles: Meshy's retexture pipeline
  // consistently fails (server_error at 70%) on a bare 10-triangle box, and succeeds
  // once the mesh has ordinary vertex density.
  const GRID = 8;
  function quad(v0, v1, v2, v3, n, uv0, uv1, uv2, uv3) {
    const base = positions.length / 3;
    const lerp = (a, b, s) => a.map((value, axis) => value + (b[axis] - value) * s);
    for (let row = 0; row <= GRID; row += 1) {
      const s = row / GRID;
      const left = lerp(v0, v3, s);
      const right = lerp(v1, v2, s);
      const uvLeft = lerp(uv0, uv3, s);
      const uvRight = lerp(uv1, uv2, s);
      for (let colIndex = 0; colIndex <= GRID; colIndex += 1) {
        const u = colIndex / GRID;
        positions.push(...lerp(left, right, u));
        normals.push(...n);
        uvs.push(...lerp(uvLeft, uvRight, u));
      }
    }
    for (let row = 0; row < GRID; row += 1) {
      for (let colIndex = 0; colIndex < GRID; colIndex += 1) {
        const a = base + row * (GRID + 1) + colIndex;
        const b = a + 1;
        const c = a + GRID + 2;
        indices.push(a, b, c, a, c, a + GRID + 1);
      }
    }
  }
  // Front (+z), CCW from outside, v grows downward in glTF image space so the TOP of
  // the wall maps to the LOW v of the band.
  quad(
    [-hw, 0, hd],
    [hw, 0, hd],
    [hw, h, hd],
    [-hw, h, hd],
    [0, 0, 1],
    [0, 0.62],
    [1, 0.62],
    [1, 0.0],
    [0, 0.0],
  );
  // Back (-z)
  quad(
    [hw, 0, -hd],
    [-hw, 0, -hd],
    [-hw, h, -hd],
    [hw, h, -hd],
    [0, 0, -1],
    [0, 0.8],
    [1, 0.8],
    [1, 0.62],
    [0, 0.62],
  );
  // Left (-x)
  quad(
    [-hw, 0, -hd],
    [-hw, 0, hd],
    [-hw, h, hd],
    [-hw, h, -hd],
    [-1, 0, 0],
    [0, 0.92],
    [0.5, 0.92],
    [0.5, 0.8],
    [0, 0.8],
  );
  // Right (+x)
  quad(
    [hw, 0, hd],
    [hw, 0, -hd],
    [hw, h, -hd],
    [hw, h, hd],
    [1, 0, 0],
    [0.5, 0.92],
    [1, 0.92],
    [1, 0.8],
    [0.5, 0.8],
  );
  // Roof (+y)
  quad(
    [-hw, h, hd],
    [hw, h, hd],
    [hw, h, -hd],
    [-hw, h, -hd],
    [0, 1, 0],
    [0, 1],
    [1, 1],
    [1, 0.92],
    [0, 0.92],
  );

  const doc = new Document();
  const buffer = doc.createBuffer();
  const prim = doc
    .createPrimitive()
    .setAttribute(
      'POSITION',
      doc.createAccessor().setType('VEC3').setArray(new Float32Array(positions)).setBuffer(buffer),
    )
    .setAttribute(
      'NORMAL',
      doc.createAccessor().setType('VEC3').setArray(new Float32Array(normals)).setBuffer(buffer),
    )
    .setAttribute(
      'TEXCOORD_0',
      doc.createAccessor().setType('VEC2').setArray(new Float32Array(uvs)).setBuffer(buffer),
    )
    .setIndices(
      doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(indices)).setBuffer(buffer),
    );
  // Retexture needs a material slot to paint into.
  prim.setMaterial(doc.createMaterial('facade').setBaseColorFactor([0.8, 0.78, 0.74, 1]));
  const mesh = doc.createMesh('building').addPrimitive(prim);
  doc.createScene('building').addChild(doc.createNode('building').setMesh(mesh));

  const id = slug(b.featureId);
  await io.write(join(SRC_DIR, `${id}.glb`), doc);

  // Nearest building wins each business: footprint bboxes overlap along the street, and
  // a span test alone painted the same sign on two neighbouring facades.
  const names = businesses
    .filter((biz) => {
      if (biz.side !== b.side) return false;
      const nearest = buildings
        .filter((candidate) => candidate.side === biz.side)
        .reduce((best, candidate) =>
          Math.abs(candidate.t - biz.t) < Math.abs(best.t - biz.t) ? candidate : best,
        );
      return nearest.featureId === b.featureId;
    })
    .map((biz) => biz.name);
  const storeys = Math.max(1, Math.round(b.heightM / 3.4));
  const style = FACADE_STYLES[(parseInt(id.slice(-3), 10) || 0) % FACADE_STYLES.length];
  briefs.push({
    ...b,
    slug: id,
    businesses: names,
    storeys,
    prompt:
      `san francisco mission district ${String(storeys)}-story ${style}, ` +
      (names.length > 0
        ? `ground floor retail storefront with large windows and dark storefront frame, `
        : `ground floor with tall windows, `) +
      `upper floors with evenly spaced sash windows, flat stylized game texture, clean colors, no text, no lettering`,
  });
}

writeFileSync(
  join(ROOT, 'docs', 'stonemill-block', 'facade-briefs.json'),
  JSON.stringify(briefs, null, 2) + '\n',
);
console.log(`${briefs.length} boxes -> ${SRC_DIR}`);
