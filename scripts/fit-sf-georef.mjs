/**
 * Fits the San Francisco terrain export's georeference and writes it down.
 *
 * `san_francisco_california_usa.glb` carries no georeference at all — no CESIUM_RTC, no
 * EPSG, no extras. Its horizontal units are **Web Mercator** metres, which at San
 * Francisco's latitude are 26.5% too long, while its vertical units are true metres. Imported
 * at face value the city is a quarter too wide and every hill a fifth too shallow. See
 * `docs/SF-TERRAIN-IMPORT.md` §2 for the measurement that establishes this.
 *
 * This script turns that into a **similarity transform in the engine's own frame** — one
 * uniform horizontal scale and an ENU offset — so the browser can place the model without
 * ever seeing a geodetic coordinate. That is the point of doing it here: `CLAUDE.md` forbids
 * raw lat/lon in browser packages, and the way to honour that is to convert once, offline,
 * and ship the result as data.
 *
 * ## Why a similarity transform is enough
 *
 * Mercator-to-ENU is not linear, so a single scale cannot be exact. Over this bbox it is
 * very nearly exact: the scale factor varies as sec(latitude), which across the model's
 * 4.8 km of north-south extent changes by 0.15%. The fit below reports the worst residual it
 * leaves, and that number is the honest answer to "how wrong is this" — compare it against
 * the ±130 m accuracy of the landmark fit that produced X0/Y0 in the first place before
 * deciding it matters.
 *
 * ## Why the geodesy is duplicated here
 *
 * `geodeticToLocal` in `@grandfun/shared` is the canonical conversion, and this file
 * reimplements it. That is a deliberate, checked duplication, not an oversight: the shared
 * package is TypeScript whose relative imports carry `.js` extensions, which plain Node
 * cannot resolve, and there is no TS runner in this repo's toolchain. So
 * `scripts/fit-sf-georef.test.ts` imports *both* and asserts they agree to sub-millimetre
 * across the whole bbox. If the two ever drift, that test fails. Do not delete it.
 *
 * Usage: `node scripts/fit-sf-georef.mjs [--write]`
 */

import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..');
const SOURCE = resolve(REPO, 'san_francisco_california_usa.glb');
const OUTPUT = resolve(REPO, 'content/georef/san_francisco_california_usa.json');

// ---------------------------------------------------------------------------
// Geodesy — mirrored from packages/shared/src/coords.ts, checked by its test
// ---------------------------------------------------------------------------

/** WGS84. */
const SEMI_MAJOR_M = 6378137;
const FLATTENING = 1 / 298.257223563;
const ECCENTRICITY_SQ = FLATTENING * (2 - FLATTENING);

/** Spherical radius EPSG:3857 is defined on. Not the ellipsoid — that is the whole point. */
const MERCATOR_RADIUS_M = 6378137;

/**
 * Origin of the engine's local ENU frame: San Francisco City Hall.
 *
 * These must be byte-identical to `SF_LOCAL_ORIGIN` in `packages/shared/src/coords.ts`, not
 * merely close to it. That constant is baked into every tile in the city and a re-fit of it
 * requires a `TILE_SCHEMA_VERSION` bump; quietly carrying four more decimal places here
 * would place this asset several metres off the city it is supposed to line up with. The
 * cross-check test asserts the agreement rather than trusting this comment.
 */
const ORIGIN_LAT_DEG = 37.7793;
const ORIGIN_LON_DEG = -122.4193;
const ORIGIN_HEIGHT_M = 0;

const toRad = (deg) => (deg * Math.PI) / 180;
const toDeg = (rad) => (rad * 180) / Math.PI;

/** EPSG:3857 metres back to geodetic degrees. */
function inverseWebMercator(x, y) {
  return {
    lonDeg: toDeg(x / MERCATOR_RADIUS_M),
    latDeg: toDeg(2 * Math.atan(Math.exp(y / MERCATOR_RADIUS_M)) - Math.PI / 2),
  };
}

function geodeticToEcef(latDeg, lonDeg, heightM) {
  const lat = toRad(latDeg);
  const lon = toRad(lonDeg);
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const prime = SEMI_MAJOR_M / Math.sqrt(1 - ECCENTRICITY_SQ * sinLat * sinLat);
  return {
    x: (prime + heightM) * cosLat * Math.cos(lon),
    y: (prime + heightM) * cosLat * Math.sin(lon),
    z: (prime * (1 - ECCENTRICITY_SQ) + heightM) * sinLat,
  };
}

const ORIGIN_ECEF = geodeticToEcef(ORIGIN_LAT_DEG, ORIGIN_LON_DEG, ORIGIN_HEIGHT_M);

/**
 * Geodetic to the engine frame: `+x` East, `+y` Up, `+z` **South**.
 *
 * The south-facing third axis is the engine's convention, not a geodesy convention, so the
 * north component is negated on the way out.
 */
export function geodeticToEngineLocal(latDeg, lonDeg, heightM) {
  const ecef = geodeticToEcef(latDeg, lonDeg, heightM);
  const dx = ecef.x - ORIGIN_ECEF.x;
  const dy = ecef.y - ORIGIN_ECEF.y;
  const dz = ecef.z - ORIGIN_ECEF.z;

  const lat = toRad(ORIGIN_LAT_DEG);
  const lon = toRad(ORIGIN_LON_DEG);
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const sinLon = Math.sin(lon);
  const cosLon = Math.cos(lon);

  const east = -sinLon * dx + cosLon * dy;
  const north = -sinLat * cosLon * dx - sinLat * sinLon * dy + cosLat * dz;
  const up = cosLat * cosLon * dx + cosLat * sinLon * dy + sinLat * dz;

  return { x: east, y: up, z: -north };
}

// ---------------------------------------------------------------------------
// glTF — enough of it to get a scene bounding box
// ---------------------------------------------------------------------------

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;

function readGlbJson(path) {
  const bytes = readFileSync(path);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== GLB_MAGIC) {
    throw new Error(`${path} is not a GLB`);
  }
  let offset = 12;
  while (offset < view.byteLength) {
    const length = view.getUint32(offset, true);
    const kind = view.getUint32(offset + 4, true);
    if (kind === CHUNK_JSON) {
      return JSON.parse(new TextDecoder().decode(bytes.subarray(offset + 8, offset + 8 + length)));
    }
    offset += 8 + length + ((4 - (length % 4)) % 4);
  }
  throw new Error('GLB has no JSON chunk');
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** Column-major 4x4 multiply, matching glTF's `matrix` layout. */
function multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let col = 0; col < 4; col += 1) {
    for (let row = 0; row < 4; row += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) {
        sum += a[k * 4 + row] * b[col * 4 + k];
      }
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

function nodeMatrix(node) {
  if (Array.isArray(node.matrix)) {
    return node.matrix;
  }
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  const [qx, qy, qz, qw] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  const x2 = qx + qx;
  const y2 = qy + qy;
  const z2 = qz + qz;
  const rotation = [
    1 - (qy * y2 + qz * z2),
    qx * y2 + qw * z2,
    qx * z2 - qw * y2,
    0,
    qx * y2 - qw * z2,
    1 - (qx * x2 + qz * z2),
    qy * z2 + qw * x2,
    0,
    qx * z2 + qw * y2,
    qy * z2 - qw * x2,
    1 - (qx * x2 + qy * y2),
    0,
    tx,
    ty,
    tz,
    1,
  ];
  for (let row = 0; row < 3; row += 1) {
    rotation[row] *= sx;
    rotation[4 + row] *= sy;
    rotation[8 + row] *= sz;
  }
  return rotation;
}

function transformPoint(matrix, x, y, z) {
  return {
    x: matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
    y: matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
    z: matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14],
  };
}

/**
 * Scene bounding box in model space, from accessor min/max rather than from vertices.
 *
 * Every primitive's POSITION accessor is required by the spec to carry min and max, so the
 * box is exact without decoding 2.8 million vertices — and the eight corners have to be
 * transformed individually because a node's matrix can rotate.
 */
function sceneBounds(gltf) {
  const bounds = {
    minX: Infinity,
    minY: Infinity,
    minZ: Infinity,
    maxX: -Infinity,
    maxY: -Infinity,
    maxZ: -Infinity,
  };
  const nodes = gltf.nodes ?? [];
  const scene = gltf.scenes?.[gltf.scene ?? 0];

  const visit = (index, parent) => {
    const node = nodes[index];
    if (node === undefined) {
      return;
    }
    const world = multiply(parent, nodeMatrix(node));
    if (node.mesh !== undefined) {
      for (const primitive of gltf.meshes?.[node.mesh]?.primitives ?? []) {
        const accessor = gltf.accessors?.[primitive.attributes?.POSITION];
        if (accessor?.min === undefined || accessor.max === undefined) {
          continue;
        }
        const [lx, ly, lz] = accessor.min;
        const [hx, hy, hz] = accessor.max;
        for (const corner of [
          [lx, ly, lz],
          [hx, ly, lz],
          [lx, hy, lz],
          [lx, ly, hz],
          [hx, hy, lz],
          [hx, ly, hz],
          [lx, hy, hz],
          [hx, hy, hz],
        ]) {
          const point = transformPoint(world, corner[0], corner[1], corner[2]);
          bounds.minX = Math.min(bounds.minX, point.x);
          bounds.minY = Math.min(bounds.minY, point.y);
          bounds.minZ = Math.min(bounds.minZ, point.z);
          bounds.maxX = Math.max(bounds.maxX, point.x);
          bounds.maxY = Math.max(bounds.maxY, point.y);
          bounds.maxZ = Math.max(bounds.maxZ, point.z);
        }
      }
    }
    for (const child of node.children ?? []) {
      visit(child, world);
    }
  };

  for (const root of scene?.nodes ?? []) {
    visit(root, IDENTITY);
  }
  return bounds;
}

// ---------------------------------------------------------------------------
// The fit
// ---------------------------------------------------------------------------

/**
 * EPSG:3857 offset of the model's origin, from the two-landmark fit in
 * `docs/SF-TERRAIN-IMPORT.md` §2.1. Accurate to roughly ±130 m, which is the dominant error
 * in everything below — the residual this script reports is two orders of magnitude smaller.
 */
const MERCATOR_ORIGIN_X = -13627035.5;
const MERCATOR_ORIGIN_Y = 4548870.3;

/** Samples per axis across the bbox. 9 × 9 is far more than three unknowns need. */
const FIT_SAMPLES = 9;

/** Model space to ENU, exactly, for one point. Model `+z` is South; Mercator `+Y` is North. */
function modelToEngineExact(mx, my, mz) {
  const { latDeg, lonDeg } = inverseWebMercator(MERCATOR_ORIGIN_X + mx, MERCATOR_ORIGIN_Y - mz);
  return geodeticToEngineLocal(latDeg, lonDeg, my);
}

/**
 * Least squares for a single shared horizontal scale plus an offset per axis.
 *
 * One scale, not two: the projection's distortion is isotropic at a point, so letting east
 * and south scale independently would fit the sampling grid's aspect ratio rather than the
 * projection, and would shear the city by however much the two happened to disagree.
 */
function fitSimilarity(bounds) {
  const samples = [];
  for (let i = 0; i < FIT_SAMPLES; i += 1) {
    for (let j = 0; j < FIT_SAMPLES; j += 1) {
      const mx = bounds.minX + ((bounds.maxX - bounds.minX) * i) / (FIT_SAMPLES - 1);
      const mz = bounds.minZ + ((bounds.maxZ - bounds.minZ) * j) / (FIT_SAMPLES - 1);
      samples.push({ mx, mz, enu: modelToEngineExact(mx, 0, mz) });
    }
  }

  const mean = (pick) => samples.reduce((sum, s) => sum + pick(s), 0) / samples.length;
  const meanMx = mean((s) => s.mx);
  const meanMz = mean((s) => s.mz);
  const meanEx = mean((s) => s.enu.x);
  const meanEz = mean((s) => s.enu.z);

  let covariance = 0;
  let variance = 0;
  for (const s of samples) {
    covariance += (s.mx - meanMx) * (s.enu.x - meanEx) + (s.mz - meanMz) * (s.enu.z - meanEz);
    variance += (s.mx - meanMx) ** 2 + (s.mz - meanMz) ** 2;
  }
  const scale = covariance / variance;
  const offsetX = meanEx - scale * meanMx;
  const offsetZ = meanEz - scale * meanMz;

  let worst = 0;
  for (const s of samples) {
    worst = Math.max(
      worst,
      Math.hypot(scale * s.mx + offsetX - s.enu.x, scale * s.mz + offsetZ - s.enu.z),
    );
  }

  // Height passes through unscaled — the vertical is already true metres — but the frame's
  // origin is at City Hall, so a point at ellipsoid height zero is not at engine y zero.
  const centre = modelToEngineExact(
    (bounds.minX + bounds.maxX) / 2,
    0,
    (bounds.minZ + bounds.maxZ) / 2,
  );

  return { scale, offsetX, offsetY: centre.y, offsetZ, residualM: worst, samples: samples.length };
}

// ---------------------------------------------------------------------------

function main() {
  const gltf = readGlbJson(SOURCE);
  const bounds = sceneBounds(gltf);
  const fit = fitSimilarity(bounds);

  const corners = [
    [bounds.minX, bounds.minZ],
    [bounds.maxX, bounds.minZ],
    [bounds.minX, bounds.maxZ],
    [bounds.maxX, bounds.maxZ],
  ].map(([mx, mz]) => ({
    x: fit.scale * mx + fit.offsetX,
    z: fit.scale * mz + fit.offsetZ,
  }));

  const document = {
    asset: 'san_francisco_california_usa.glb',
    attribution: {
      author: 'jack.simmons',
      licence: 'CC-BY-4.0',
      source: 'Sketchfab',
      generator: gltf.asset?.generator ?? 'unknown',
    },
    source: {
      horizontalCrs: 'EPSG:3857',
      verticalCrs: 'true metres, ellipsoid height',
      mercatorOriginX: MERCATOR_ORIGIN_X,
      mercatorOriginY: MERCATOR_ORIGIN_Y,
      landmarks: ['Palace of Fine Arts rotunda', 'Randall Museum, Corona Heights'],
      landmarkAccuracyM: 130,
    },
    // What the runtime applies: engineX = scale*modelX + offsetX, engineY = modelY + offsetY,
    // engineZ = scale*modelZ + offsetZ. Horizontal only — the vertical is already correct.
    transform: {
      horizontalScale: fit.scale,
      offsetX: fit.offsetX,
      offsetY: fit.offsetY,
      offsetZ: fit.offsetZ,
    },
    fit: {
      samples: fit.samples,
      residualM: fit.residualM,
      note: 'Worst-case error of the uniform-scale approximation across the bbox. Dominated by the +/-130 m landmark accuracy above, not by this.',
    },
    modelBounds: bounds,
    engineBounds: {
      minX: Math.min(...corners.map((c) => c.x)),
      maxX: Math.max(...corners.map((c) => c.x)),
      minZ: Math.min(...corners.map((c) => c.z)),
      maxZ: Math.max(...corners.map((c) => c.z)),
    },
  };

  const spanX = bounds.maxX - bounds.minX;
  const spanZ = bounds.maxZ - bounds.minZ;
  console.log(`model bbox      ${spanX.toFixed(1)} x ${spanZ.toFixed(1)} units`);
  console.log(
    `ground extent   ${(spanX * fit.scale).toFixed(1)} x ${(spanZ * fit.scale).toFixed(1)} m`,
  );
  console.log(`scale           ${fit.scale.toFixed(6)}  (1 / ${(1 / fit.scale).toFixed(4)})`);
  console.log(`offset          ${fit.offsetX.toFixed(1)}, ${fit.offsetZ.toFixed(1)} m`);
  console.log(`height offset   ${fit.offsetY.toFixed(2)} m`);
  console.log(`worst residual  ${fit.residualM.toFixed(3)} m over ${String(fit.samples)} samples`);
  console.log(
    `engine bounds   x ${document.engineBounds.minX.toFixed(0)} .. ${document.engineBounds.maxX.toFixed(0)}, ` +
      `z ${document.engineBounds.minZ.toFixed(0)} .. ${document.engineBounds.maxZ.toFixed(0)}`,
  );

  if (process.argv.includes('--write')) {
    mkdirSync(dirname(OUTPUT), { recursive: true });
    writeFileSync(OUTPUT, `${JSON.stringify(document, null, 2)}\n`);
    console.log(`\nwrote ${OUTPUT}`);
  } else {
    console.log('\n(dry run — pass --write to save)');
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
