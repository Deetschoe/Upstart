/**
 * Reads what the city round the model is made of, and plans its streets.
 *
 * Both what is drawn (`bake.mjs`) and what is driven on (`../traffic/bake-lanes.mjs`) come from
 * here, so that no car can be sent down a street that is not there.
 */
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';

import { PLACEMENT, SCALE } from './lib.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (name) => readFile(new URL(`content/osm/${name}`, ROOT));

/** @param load Loads a module of the engine, which is TypeScript: Vite does it. */
export async function readOuter(load) {
  const { withAreas } = await load('outer/areas/index.ts');
  const { readHeights, withModel } = await load('outer/bake/survey.ts');
  const { buildHouses, readHouses, reaches } = await load('outer/bake/houses.ts');
  const { MODEL_BOX, isInBox } = await load('outer/ground.ts');
  const { besideQuarter, clearsAt, quarterPlots, readQuarter } = await load('world/quarter.ts');
  const { planOuter } = await load('outer/bake/plan.ts');
  const { frameOf } = await load('outer/bake/frame.ts');
  const { readWays } = await load('world/sf-ways.ts');
  const { readLandUse } = await load('world/sf-land-use.ts');

  const heights = gunzipSync(await read('outer-heights.bin'));
  const seams = JSON.parse(await read('outer-seams.json'));
  const buildings = readQuarter(String(await read('mission-bay.txt')));
  const isGone = clearsAt(buildings);
  const isOurs = ({ centre: { x, z } }) => !isInBox(MODEL_BOX, x, z);
  const plots = quarterPlots(buildings);
  const source = withAreas({
    survey: withModel(readHeights(new Int16Array(new Uint8Array(heights).buffer)), seams.inside),
    houses: besideQuarter(
      [
        ...readHouses(String(await read('outer-houses.txt'))),
        ...readHouses(String(await read('new-houses.txt'))),
      ],
      isGone,
    ),
    rim: [
      ...besideQuarter(readHouses(String(await read('rim-houses.txt'))), isGone),
      ...plots.filter((plot) => !isOurs(plot)),
    ].filter((house) => reaches(house, (x, z) => !isInBox(MODEL_BOX, x, z))),
    quarter: { buildings: buildings.filter(isOurs), plots: plots.filter(isOurs) },
    shapes: readLandUse(String(await read('outer-land.txt')), SCALE),
    ways: readWays(String(await read('outer-ways.txt')), SCALE),
    placement: PLACEMENT,
  });
  const anchors = [...seams.streets, ...seams.quarter];
  const roofs = buildHouses([...source.houses, ...source.quarter.plots], null, PLACEMENT);
  const frame = frameOf(PLACEMENT);
  const plan = planOuter(source.ways, source.shapes, roofs, anchors, frame, seams.driven);
  return { source, plan, frame, anchors };
}
