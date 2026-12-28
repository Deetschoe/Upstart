// What the scripts in this folder share: where a place on the map is in the game, and how to fetch.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

const EARTH_M = 6_378_137;
const ORIGIN = { x: -13_627_020.152, y: 4_548_809.86 };
const { transform } = JSON.parse(
  readFileSync(
    new URL('../../content/georef/san_francisco_california_usa.json', import.meta.url),
    'utf8',
  ),
);
export const SCALE = transform.horizontalScale;
export const PLACEMENT = transform;

/** Engine metres, `x` east and `z` south. The exact fit, see `content/georef/`. */
export function toWorld(longitude, latitude) {
  const mx = EARTH_M * ((longitude * Math.PI) / 180) - ORIGIN.x;
  const my = EARTH_M * Math.log(Math.tan(Math.PI / 4 + (latitude * Math.PI) / 360)) - ORIGIN.y;
  return [mx * SCALE + transform.offsetX, -my * SCALE + transform.offsetZ];
}

/** Web Mercator, which both map servers take. */
export const toMercator = (x, z) => [
  (x - transform.offsetX) / SCALE + ORIGIN.x,
  -(z - transform.offsetZ) / SCALE + ORIGIN.y,
];

/** Fetches a file once and keeps it, so that a bake can be done again without asking the server. */
export async function kept(path, url, least) {
  if (!existsSync(path)) {
    for (let go = 1; ; go += 1) {
      try {
        const answer = await fetch(url, {
          headers: { 'user-agent': 'map-tool/1.0' },
          signal: AbortSignal.timeout(300_000),
        });
        const bytes = Buffer.from(await answer.arrayBuffer());
        if (!answer.ok || bytes.length < least) throw new Error(`${answer.status} from the server`);
        writeFileSync(`${path}.part`, bytes);
        renameSync(`${path}.part`, path);
        break;
      } catch (error) {
        if (go === 6) throw error;
        await new Promise((done) => setTimeout(done, 5000 * go));
      }
    }
  }
  return readFileSync(path);
}
