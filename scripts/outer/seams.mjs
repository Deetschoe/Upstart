// Notes where the bought model and the hand-laid quarter end, for what is baked round them:
//
//   node scripts/outer/seams.mjs SOURCES
//
// Loads the whole model, which takes a minute, and writes `content/osm/outer-seams.json`: the
// heights of its land and along its edges, the streets that cross them and how wide they are there, the
// same for Dolores and Valencia. The houses along the edge go to SOURCES, a folder of downloads
// that is not kept, where `houses.mjs` looks for them. Again after either place changes.
import { writeFileSync } from 'node:fs';

import { withCity } from '../sf-city.mjs';

const OUT = new URL('../../content/osm/outer-seams.json', import.meta.url);
/** Houses are only of interest this near the edge. */
const NEAR_M = 110;
/** A street that ends this near the edge was cut off there, and goes on. */
const SHORT_M = 42;
/** Our streets are led this far into the model at most, and a corner more. */
const REACH_M = 130;
const [sources] = process.argv.slice(2);
if (sources === undefined) throw new Error('Say which folder the downloads are in.');
const round = (value, steps = 100) => Math.round(value * steps) / steps;

await withCity(async ({ source, load }) => {
  const { MODEL_BOX, DISTRICT_BOX, isInBox } = await load('outer/ground.ts');
  const { RIM_HOUSES } = await load('world/sf-source.ts');
  const { createPlace } = await load('district/place.ts');
  const { createLand } = await load('airport/land.ts');
  const { createRoutes } = await load('airport/routes.ts');
  const { STREETS_EW, STREETS_NS, toWorld } = await load('district/plan.ts');
  const { root, survey, plan } = source;
  const offsetX = root.position.x;
  const offsetZ = root.position.z;
  const world = ({ x, y }) => ({ x: x + offsetX, z: offsetZ - y });

  const { cols, rows, heights } = survey;
  const line = (count, at) => Array.from({ length: count }, (_, n) => round(heights[at(n)], 1000));
  const model = {
    west: line(rows, (row) => row * cols),
    east: line(rows, (row) => row * cols + cols - 1),
    south: line(cols, (col) => col),
    north: line(cols, (col) => (rows - 1) * cols + col),
  };

  // All of it as well, for the bits of our streets that reach inside: whole centimetres.
  const inside = Array.from(heights, (y) => Math.round(y * 100));

  /** Where a line goes through the sides of a box. */
  const crossings = (points, { minX, maxX, minZ, maxZ }) =>
    points.slice(1).flatMap((to, index) => {
      const from = points[index];
      const found = [];
      for (const [edge, axis, along, low, high] of [
        [minX, 'x', 'z', minZ, maxZ],
        [maxX, 'x', 'z', minZ, maxZ],
        [minZ, 'z', 'x', minX, maxX],
        [maxZ, 'z', 'x', minX, maxX],
      ]) {
        if ((from[axis] - edge) * (to[axis] - edge) >= 0) continue;
        const share = (edge - from[axis]) / (to[axis] - from[axis]);
        const at = from[along] + share * (to[along] - from[along]);
        if (at < low || at > high) continue;
        const long = Math.hypot(to.x - from.x, to.z - from.z);
        found.push({
          x: round(axis === 'x' ? edge : at),
          z: round(axis === 'x' ? at : edge),
          ux: round((to.x - from.x) / long, 1000),
          uz: round((to.z - from.z) / long, 1000),
        });
      }
      return found;
    });
  // A street of the model that stops short of its edge is joined where it stops.
  const shortOf = (points) => {
    const { minX, maxX, minZ, maxZ } = MODEL_BOX;
    return [
      [points[1], points[0]],
      [points.at(-2), points.at(-1)],
    ].flatMap(([from, to]) => {
      const long = Math.hypot(to.x - from.x, to.z - from.z);
      const [ux, uz] = [(to.x - from.x) / long, (to.z - from.z) / long];
      const sides = [
        [-ux, to.x - minX],
        [ux, maxX - to.x],
        [-uz, to.z - minZ],
        [uz, maxZ - to.z],
      ];
      if (!sides.some(([towards, off]) => towards > 0.35 && off >= 0 && off < SHORT_M)) return [];
      return [{ x: round(to.x), z: round(to.z), ux: round(ux, 1000), uz: round(uz, 1000) }];
    });
  };
  const streets = plan.streets.flatMap(({ points, halfM, pavementM, footpath }) => {
    const line = points.map(world);
    const wide = { halfM: round(halfM), pavementM: round(pavementM), footpath };
    return [
      ...crossings(line, MODEL_BOX).map((at) => ({ ...at, ...wide })),
      ...shortOf(line).map((at) => ({ ...at, ...wide, isEnd: true })),
    ];
  });
  // What is driven on within reach of the edge, where a street of ours can be led to.
  const { minX: west, maxX: east, minZ: north, maxZ: south } = MODEL_BOX;
  const byEdge = ({ x, z }) => Math.min(x - west, east - x, z - north, south - z) < REACH_M;
  const driven = plan.streets.flatMap(({ points, halfM, footpath }) => {
    if (footpath) return [];
    const line = points.map(world);
    return line.slice(1).flatMap((to, n) => {
      const from = line[n];
      if (!byEdge(from) && !byEdge(to)) return [];
      return [[from.x, from.z, to.x, to.z, halfM].map((value) => round(value, 10))];
    });
  });
  const quarter = [...STREETS_NS, ...STREETS_EW]
    .flatMap(({ axis, at, half, pave, from, to }) => {
      const ends = axis === 'ns' ? [[at, from], [at, to]] : [[from, at], [to, at]]; // prettier-ignore
      const line = ends.map(([u, v]) => toWorld(u, v)).map(([x, z]) => ({ x, z }));
      const wide = { halfM: half, pavementM: pave, footpath: false };
      return crossings(line, DISTRICT_BOX).map((there) => ({ ...there, ...wide }));
    })
    .filter(({ z }) => z > DISTRICT_BOX.minZ + 1);

  // The ground of the quarter runs on past its edge as `airport/land.ts` has it.
  const land = createLand(createRoutes().grade);
  const place = createPlace(false);
  const STEP = 10;
  const { minX, maxX, minZ, maxZ } = DISTRICT_BOX;
  const groundAt = (x, z) => {
    const y = place.isHere(x, z) ? place.heightAt(x, z) : null;
    return round(y !== null && Math.abs(y - land.groundAt(x, z)) < 1 ? y : land.groundAt(x, z));
  };
  const count = (from, to) => Math.round((to - from) / STEP) + 1;
  const ring = {
    step: STEP,
    west: Array.from({ length: count(minZ, maxZ) }, (_, n) => groundAt(minX, minZ + n * STEP)),
    east: Array.from({ length: count(minZ, maxZ) }, (_, n) => groundAt(maxX, minZ + n * STEP)),
    south: Array.from({ length: count(minX, maxX) }, (_, n) => groundAt(minX + n * STEP, maxZ)),
  };

  // The roofs of the model that reach over its edge, or stand against it, as triangles. Not those
  // of `houses.mjs`, which asks here which are missing.
  const roofs = [];
  const inner = {
    minX: MODEL_BOX.minX + NEAR_M,
    maxX: MODEL_BOX.maxX - NEAR_M,
    minZ: MODEL_BOX.minZ + NEAR_M,
    maxZ: MODEL_BOX.maxZ - NEAR_M,
  };
  root.updateMatrixWorld(true);
  root.traverse((node) => {
    if (!node.isMesh || !/building/i.test(node.name) || node.name === RIM_HOUSES) return;
    const position = node.geometry.getAttribute('position');
    const normal = node.geometry.getAttribute('normal');
    const index = node.geometry.getIndex();
    const total = index?.count ?? position.count;
    for (let i = 0; i < total; i += 3) {
      const corners = [0, 1, 2].map((n) => index?.getX(i + n) ?? i + n);
      if (Math.abs(normal.getZ(corners[0])) < 0.7) continue;
      const flat = corners.flatMap((v) => [
        position.getX(v) * root.scale.x + offsetX,
        offsetZ - position.getY(v) * root.scale.x,
      ]);
      if ([0, 2, 4].every((n) => isInBox(inner, flat[n], flat[n + 1]))) continue;
      roofs.push(flat.map((value) => round(value, 10)));
    }
  });
  writeFileSync(OUT, `${JSON.stringify({ model, inside, streets, driven, quarter, ring })}\n`);
  writeFileSync(`${sources}/model-roofs.json`, JSON.stringify(roofs));
  console.log(`${streets.length} + ${quarter.length} streets, ${roofs.length} roof triangles`);
});
