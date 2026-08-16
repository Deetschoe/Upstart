/**
 * Reads the baked tiles' lod0 GLBs and reports every building fronting the Stonemill
 * block: feature id, centroid, footprint extent in the street frame, height.
 *
 * The bake merges each building into a BatchedMesh part whose node carries
 * `extras.grandfunFeatureId` — the same id an edit delta targets — so this is the one
 * source that cannot disagree with the runtime about which building is which.
 *
 * Output: docs/stonemill-block/buildings.json
 */

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..', '..');
const BAKE = join(ROOT, 'pipeline', 'out', 'mission16th', 'bake', 'tiles');

// Block frame, from author-block.mjs output.
const A16 = { x: -230.5, z: 1585.0 };
const A17 = { x: -216.8, z: 1765.3 };
const len = Math.hypot(A17.x - A16.x, A17.z - A16.z);
const d = { x: (A17.x - A16.x) / len, z: (A17.z - A16.z) / len };
const east = { x: d.z, z: -d.x };

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const out = [];

for (const tileId of ['sf_m001_p006', 'sf_m001_p007']) {
  const manifest = JSON.parse(
    await import('node:fs/promises').then((fs) =>
      fs.readFile(join(BAKE, tileId, 'manifest.json'), 'utf8'),
    ),
  );
  const origin = manifest.originLocal;
  const doc = await io.read(join(BAKE, tileId, 'lod0.glb'));
  for (const node of doc.getRoot().listNodes()) {
    const extras = node.getExtras();
    const featureId = extras?.grandfunFeatureId;
    const mesh = node.getMesh();
    if (!featureId || !mesh) continue;
    let minX = Infinity,
      minY = Infinity,
      minZ = Infinity,
      maxX = -Infinity,
      maxY = -Infinity,
      maxZ = -Infinity;
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (!pos) continue;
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
    if (!Number.isFinite(minX)) continue;
    // Vertices are tile-relative; rebase to absolute local metres.
    const cx = origin.x + (minX + maxX) / 2;
    const cz = origin.z + (minZ + maxZ) / 2;
    const sx = cx - A16.x,
      sz = cz - A16.z;
    const t = sx * d.x + sz * d.z;
    const offset = sx * east.x + sz * east.z;
    if (t < -8 || t > len + 8 || Math.abs(offset) < 7 || Math.abs(offset) > 42) continue;
    // Footprint extent along/across the street: project the AABB corners.
    const corners = [
      [minX, minZ],
      [minX, maxZ],
      [maxX, minZ],
      [maxX, maxZ],
    ].map(([x, z]) => {
      const ax = origin.x + x - A16.x,
        az = origin.z + z - A16.z;
      return { t: ax * d.x + az * d.z, o: ax * east.x + az * east.z };
    });
    const tMin = Math.min(...corners.map((c) => c.t)),
      tMax = Math.max(...corners.map((c) => c.t));
    const oMin = Math.min(...corners.map((c) => c.o)),
      oMax = Math.max(...corners.map((c) => c.o));
    const side = offset > 0 ? 'east' : 'west';
    // The face nearest the centreline is the frontage; the replace transform must put
    // the box's street face THERE, not centre the box on a bbox that includes deep rear
    // additions — centring shoved Stonemill's storefront nine metres into the roadway.
    const frontOffsetM =
      side === 'east'
        ? Math.min(Math.abs(oMin), Math.abs(oMax))
        : Math.min(Math.abs(oMin), Math.abs(oMax));
    out.push({
      featureId,
      tileId,
      centroid: { x: Number(cx.toFixed(1)), z: Number(cz.toFixed(1)) },
      groundY: Number((origin.y + minY).toFixed(1)),
      heightM: Number((maxY - minY).toFixed(1)),
      t: Number(((tMin + tMax) / 2).toFixed(1)),
      side,
      alongM: Number((tMax - tMin).toFixed(1)),
      deepM: Number((oMax - oMin).toFixed(1)),
      frontOffsetM: Number(frontOffsetM.toFixed(1)),
    });
  }
}

out.sort((a, b) => (a.side === b.side ? a.t - b.t : a.side.localeCompare(b.side)));
writeFileSync(
  join(ROOT, 'docs', 'stonemill-block', 'buildings.json'),
  JSON.stringify(out, null, 2) + '\n',
);
console.log(`${out.length} buildings front the block`);
for (const b of out) {
  console.log(
    `${b.side} t=${String(b.t).padStart(6)} ${b.featureId}  ${b.alongM}x${b.deepM}m h=${b.heightM}m`,
  );
}
