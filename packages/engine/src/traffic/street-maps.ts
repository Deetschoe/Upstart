/**
 * The baked streets of each world, unpacked once for everybody who asks: traffic, which drives on
 * them, and the way that is drawn along them.
 */

import type { RoadLine, WorldKind } from '../runtime/world-layer.js';
import { decodeStreets, SLIP_ROAD, withRoadLines, type StreetMap } from './streets.js';

const unpacked = new Map<WorldKind, Promise<StreetMap>>();

async function unpack(world: WorldKind): Promise<StreetMap> {
  const { LANES } =
    world === 'mission' ? await import('./lanes-mission.js') : await import('./lanes-city.js');
  return decodeStreets(LANES);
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
        streets:
          roads.length === 0
            ? bare.streets
            : withRoadLines(bare.streets, [...roads, SLIP_ROAD], () => 0),
      };
    }
    return joined.streets;
  };
}
