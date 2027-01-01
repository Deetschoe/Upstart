/**
 * The baked streets of each world, unpacked once for everybody who asks: traffic, which drives on
 * them, and the way that is drawn along them.
 */

import { overTheBay } from '../freeway/bay-streets.js';
import type { RoadLine, WorldKind } from '../runtime/world-layer.js';
import { decodeStreets, withRoadLines, type StreetMap } from './streets.js';

const unpacked = new Map<WorldKind, Promise<StreetMap>>();

/** The model's streets and all that lie round it, as one map. Too much to be in the game's code. */
export const WHOLE_CITY_URL = '/content/sf/outer/lanes.txt';
/** Those of the model alone, for when the other file is not there. */
export const MODEL_CITY_URL = '/content/sf/lanes.txt';

/** One lost request on the way is asked for again at once; a server that says no has said it. */
async function textAt(url: string): Promise<string> {
  // Never a copy from before a release: these lanes lie on the ground that came with this one.
  const ask = (): Promise<Response> => fetch(url, { cache: 'no-cache' });
  const response = await ask().catch(ask);
  if (!response.ok) throw new Error(`${url}: ${String(response.status)}`);
  return response.text();
}

async function city(): Promise<StreetMap> {
  try {
    // A server without the file may well answer with a page, and that does not unpack.
    return decodeStreets(await textAt(WHOLE_CITY_URL));
  } catch {
    // The streets of the model alone are better than none.
    return decodeStreets(await textAt(MODEL_CITY_URL));
  }
}

async function unpack(world: WorldKind): Promise<StreetMap> {
  if (world === 'mission') {
    return decodeStreets((await import('./lanes-mission.js')).LANES);
  }
  return overTheBay(await city());
}

export function loadStreetMap(world: WorldKind): Promise<StreetMap> {
  const known = unpacked.get(world);
  if (known !== undefined) return known;
  const made = unpack(world);
  unpacked.set(world, made);
  // One lost request must not mean no streets for the rest of the visit.
  made.catch(() => unpacked.delete(world));
  return made;
}

/** Roads a layer lays come and go with it, a few seconds after the world does. */
const LOOK_AGAIN_MS = 1000;

/**
 * The streets of the world the player is in now, with the roads that layers have laid joined on.
 * `null` until they are there. Asking starts it, so nobody pays for streets nobody asked for.
 */
export function createStreetsHere(
  worldNow: () => WorldKind,
  roadsNow: () => readonly RoadLine[],
  nowMs: () => number = () => performance.now(),
): () => StreetMap | null {
  let bare: { readonly world: WorldKind; readonly streets: StreetMap } | null = null;
  let asked: WorldKind | null = null;
  let joined: { readonly key: string; readonly streets: StreetMap } | null = null;
  let lookedMs = -Infinity;

  return () => {
    const world = worldNow();
    if (bare?.world !== world) {
      if (asked === world) return null;
      asked = world;
      joined = null;
      void loadStreetMap(world).then(
        (streets) => {
          if (asked === world) bare = { world, streets };
        },
        (error: unknown) => {
          asked = null;
          console.warn('[upstart] no way along the streets today:', error);
        },
      );
      return null;
    }
    asked = null;
    if (joined !== null && nowMs() - lookedMs < LOOK_AGAIN_MS) return joined.streets;
    lookedMs = nowMs();
    const roads = world === 'city' ? roadsNow() : [];
    const key = `${world} ${String(roads.length)} ${roads.map(({ points }) => points.length).join()}`;
    if (joined?.key !== key) {
      joined = {
        key,
        // Only where they run matters here, and not how high.
        streets: roads.length === 0 ? bare.streets : withRoadLines(bare.streets, roads, () => 0),
      };
    }
    return joined.streets;
  };
}
