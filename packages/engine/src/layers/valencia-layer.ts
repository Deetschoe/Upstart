/**
 * Valencia Street between 18th and 24th: its real shops, and who is out on it.
 *
 * The street itself, its houses and its trees are the district's. All that is laid over it here
 * goes on the one `sights` material with a picture of its own, which nobody else wants: the famous
 * places that share the material are all more than two kilometres away.
 */

import type { Light, Texture } from 'three';

import { minutesOfDay } from '../career/day-dial.js';
import { sharedPlace } from '../district/place.js';
import { BAKE_SHIFT, toPlan, toWorld } from '../district/plan.js';
import type { WorldHost, WorldKind, WorldLayer } from '../runtime/world-layer.js';
import type { Picture } from '../sights/picture.js';
import { eyepieceStandIn } from '../valencia/eyepiece-stand-in.js';
import type { Indoors } from '../valencia/indoors.js';
import type { Out } from '../valencia/out.js';
import type { ShopRow } from '../valencia/street.js';
import type { Blocker } from '../world/blockers.js';

/** The street is put up from this far off, and forgotten a little further. */
const NEAR_M = 620;
const FORGOTTEN = 1.2;
const [TOP_X, TOP_Z] = toWorld(0, 0);
const [FOOT_X, FOOT_Z] = toWorld(0, 1100);

/** How far a point is from the line down the middle of the street. */
function awayFrom(x: number, z: number): number {
  const [dx, dz] = [FOOT_X - TOP_X, FOOT_Z - TOP_Z];
  const t = ((x - TOP_X) * dx + (z - TOP_Z) * dz) / (dx * dx + dz * dz);
  const at = Math.min(1, Math.max(0, t));
  return Math.hypot(x - TOP_X - dx * at, z - TOP_Z - dz * at);
}

const NO_SHIFT = Object.freeze({ x: 0, z: 0 });

interface Live {
  readonly world: WorldKind;
  readonly picture: Picture;
  readonly row: ShopRow;
  readonly out: Out;
  /** Its two rooms, which have no doors in the Mission's own world. */
  readonly indoors: Indoors;
  /** The picture is painted a piece at a time, before anything is seen. */
  paint: Generator<undefined, void> | null;
}

export function createValenciaLayer(host: WorldHost): WorldLayer {
  const { scene } = host;
  const material = host.materials.get('sights');
  let live: Live | null = null;
  let isComing = false;
  let isDisposed = false;
  let wanted: WorldKind | null = null;
  /** Whose picture was on the material before ours. */
  let theirs: Texture | null = null;
  let checkS = 0;
  let boost = 1;
  /** How long there has been a street. */
  let streetS = 0;

  const levelOf = (name: string): number => {
    const light = scene.getObjectByName(name) as Light | undefined;
    if (light === undefined) return 0;
    return (light.intensity * (light.color.r + light.color.g + light.color.b)) / (3 * Math.PI);
  };
  /** What paint has to be multiplied with to look lit in the light there is. */
  function boostNow(): number {
    const level = levelOf('sky-fill') + levelOf('street-light') + levelOf('sun') * 0.35;
    return Math.min(6, Math.max(1, 0.95 / Math.max(0.05, level)));
  }

  function hang(texture: Texture): void {
    if (!('map' in material) || material.map === texture) return;
    theirs = (material.map as Texture | null) ?? null;
    material.map = texture;
  }
  function unhang(texture: Texture): void {
    if ('map' in material && material.map === texture) material.map = theirs;
    theirs = null;
  }

  function forget(): void {
    if (live === null) return;
    live.row.dispose();
    live.out.dispose();
    live.indoors.dispose();
    unhang(live.picture.texture);
    live.picture.dispose();
    live = null;
  }

  function fetchStreet(world: WorldKind): void {
    isComing = true;
    void Promise.all([
      import('../valencia/street.js'),
      import('../valencia/page.js'),
      import('../sights/picture.js'),
      import('../valencia/out.js'),
      import('../valencia/indoors.js'),
    ])
      .then(
        ([
          { createShopRow },
          { PAGE_PX, paintPage },
          { createPicture },
          { createOut },
          { createIndoors },
        ]) => {
          isComing = false;
          if (isDisposed || wanted !== world) return;
          const picture = createPicture(PAGE_PX);
          const isBeside = world === 'mission';
          const place = sharedPlace(isBeside);
          const shift = isBeside ? BAKE_SHIFT : NO_SHIFT;
          live = {
            world,
            picture,
            paint: paintPage(picture),
            row: createShopRow(host, place, shift, world === 'city'),
            out: createOut(host, place, shift),
            indoors: createIndoors(host),
          };
        },
      )
      .catch((error: unknown) => {
        // Not fetched: the street has its houses all the same, and the next look asks again.
        isComing = false;
        console.warn('[upstart] Valencia Street could not be fetched:', error);
      });
  }

  /** @returns Whether all of the picture is there. */
  function painted(at: Live, forMs: number): boolean {
    if (at.paint === null) return true;
    const until = performance.now() + forMs;
    do {
      if (at.paint.next().done === true) {
        at.paint = null;
        at.picture.finish();
        return true;
      }
    } while (performance.now() < until);
    return false;
  }

  const moved = (box: Blocker): Blocker => ({
    ...box,
    minX: box.minX + BAKE_SHIFT.x,
    maxX: box.maxX + BAKE_SHIFT.x,
    minZ: box.minZ + BAKE_SHIFT.z,
    maxZ: box.maxZ + BAKE_SHIFT.z,
    ...(box.outline === undefined
      ? {}
      : { outline: box.outline.map((at, n) => at + (n % 2 === 0 ? BAKE_SHIFT.x : BAKE_SHIFT.z)) }),
  });
  function shifted(
    { world }: Live,
    collect: Out['movers'],
    x: number,
    z: number,
    radiusM: number,
    out: Blocker[],
  ): void {
    if (world === 'city') {
      collect(x, z, radiusM, out);
      return;
    }
    const from = out.length;
    collect(x - BAKE_SHIFT.x, z - BAKE_SHIFT.z, radiusM, out);
    for (let n = from; n < out.length; n += 1) {
      const box = out[n];
      if (box !== undefined) out[n] = moved(box);
    }
  }
  let solids: readonly Blocker[] = [];
  let solidsOf: ShopRow | null = null;

  return {
    id: 'valencia',
    update(frame): void {
      const { world, player, held, deltaS } = frame;
      const shift = world === 'mission' ? BAKE_SHIFT : NO_SHIFT;
      const [x, z] = [player.x - shift.x, player.z - shift.z];
      const away = awayFrom(x, z);
      if (live !== null && (live.world !== world || away > NEAR_M * FORGOTTEN)) forget();
      wanted = away < NEAR_M ? world : null;
      if (live === null) {
        if (wanted !== null && !isComing) fetchStreet(wanted);
        return;
      }
      if (!painted(live, held ? 8 : 2)) return;
      hang(live.picture.texture);
      checkS -= deltaS;
      if (checkS <= 0) {
        checkS = 0.25;
        boost = boostNow();
      }
      const minutes = minutesOfDay(host.skyMs?.() ?? 0);
      live.row.step({ deltaS, x, z, held, minutes, boost });
      const [u, v] = toPlan(x, z);
      streetS += deltaS;
      const isAfoot = player.mode === 'onFoot' && player.alive && !player.flying && host.room?.() == null; // prettier-ignore
      const speed = Math.abs(player.speedMps);
      const dark = Math.min(1, (boost - 1) / 1.6);
      live.out.step({ deltaS, t: streetS, u, v, isAfoot, speed, minutes, dark, camera: frame.camera }, boost); // prettier-ignore
      live.indoors.step({ deltaS, held, x: player.x, y: player.y, z: player.z, headingRad: player.headingRad, camera: frame.camera, boost }); // prettier-ignore
    },
    prompt: () => live?.indoors.prompt() ?? live?.out.prompt() ?? null,
    interact: () => live?.indoors.interact() === true || live?.out.interact() === true,
    get walksTo() {
      const to = live?.out.walksTo ?? null;
      if (to === null || live?.world !== 'mission') return to;
      return { x: to.x + BAKE_SHIFT.x, z: to.z + BAKE_SHIFT.z };
    },
    get isSittingDown() {
      return live?.out.isBent === true;
    },
    standIns: () => [eyepieceStandIn(host.materials)],
    collectMovers(x, z, radiusM, out): void {
      if (live !== null) shifted(live, live.out.movers, x, z, radiusM, out);
    },
    collectBlockers(x, z, radiusM, out): void {
      if (live === null) return;
      if (solidsOf !== live.row) {
        solidsOf = live.row;
        solids = live.world === 'mission' ? live.row.solids.map(moved) : live.row.solids;
      }
      for (const box of solids) {
        if (box.minX - radiusM > x || box.maxX + radiusM < x) continue;
        if (box.minZ - radiusM > z || box.maxZ + radiusM < z) continue;
        out.push(box);
      }
      shifted(live, live.out.blockers, x, z, radiusM, out);
    },
    dispose(): void {
      isDisposed = true;
      forget();
    },
  };
}
