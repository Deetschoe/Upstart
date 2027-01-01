/**
 * Chinatown: Grant Avenue from the Dragon Gate to Broadway, the markets on Stockton Street, and
 * the lanes between them.
 *
 * The streets and houses are the city's own. What makes them Chinatown comes with code of its own,
 * fetched on the way there, and goes on the one `sights` material with a picture of its own: the
 * nearest place that shares it, Coit Tower, is out of sight from here.
 */

import type { Texture } from 'three';

import type { Life } from '../chinatown/life.js';
import type { NearChinatown } from '../chinatown/near-chinatown.js';
import { lightLevel } from '../render/light-level.js';
import type { WorldHost, WorldLayer } from '../runtime/world-layer.js';
import type { Picture } from '../sights/picture.js';

/** Grant Avenue from end to end; Stockton Street is a block beside it. */
const LINE = Object.freeze({ x0: 1185, z0: -1320, x1: 1040, z1: -2030 });
const FETCH_M = 520;
const FORGOTTEN_M = 700;
const BUILD_MS = 1.2;
/** For somebody who has jumped into the middle of it. */
const LATE_MS = 4;
const CHECK_S = 0.3;

interface Live {
  readonly near: NearChinatown;
  readonly life: Life;
  readonly picture: Picture;
  /** The picture is painted a piece at a time, before anything is seen. */
  paint: Generator<undefined, void> | null;
}

function awayFrom(x: number, z: number): number {
  const [dx, dz] = [LINE.x1 - LINE.x0, LINE.z1 - LINE.z0];
  const t = ((x - LINE.x0) * dx + (z - LINE.z0) * dz) / (dx * dx + dz * dz);
  const at = Math.min(1, Math.max(0, t));
  return Math.hypot(x - LINE.x0 - dx * at, z - LINE.z0 - dz * at);
}

export function createChinatownLayer(host: WorldHost): WorldLayer {
  const material = host.materials.get('sights');
  let live: Live | null = null;
  let isComing = false;
  let isDisposed = false;
  let checkS = 0;
  /** Whose picture was on the material before ours. */
  let theirs: Texture | null = null;

  function hang({ texture }: Picture): void {
    if (!('map' in material) || material.map === texture) return;
    theirs = (material.map as Texture | null) ?? null;
    material.map = texture;
  }
  function unhang({ texture }: Picture): void {
    if ('map' in material && material.map === texture) material.map = theirs;
    theirs = null;
  }

  function forget(): void {
    if (live === null) return;
    live.near.dispose();
    live.life.dispose();
    unhang(live.picture);
    live.picture.dispose();
    live = null;
  }

  function fetchIt(): void {
    isComing = true;
    void Promise.all([
      import('../chinatown/near-chinatown.js'),
      import('../chinatown/life.js'),
      import('../chinatown/page.js'),
      import('../sights/picture.js'),
    ])
      .then(([{ nearChinatown }, { createLife }, { PAGE_PX, paintPage }, { createPicture }]) => {
        isComing = false;
        if (isDisposed) return;
        const picture = createPicture(PAGE_PX);
        live = {
          near: nearChinatown(host),
          life: createLife(host),
          picture,
          paint: paintPage(picture),
        };
      })
      .catch((error: unknown) => {
        // The streets are there without it, and it is asked for again.
        isComing = false;
        console.warn('[upstart] Chinatown could not be fetched:', error);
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

  return {
    id: 'chinatown',
    update(frame): void {
      const { deltaS, player, world, held } = frame;
      const isInCity = world === 'city';
      const away = isInCity ? awayFrom(player.x, player.z) : Infinity;
      if (live === null) {
        if (away < FETCH_M && !isComing) fetchIt();
        return;
      }
      if (away > FORGOTTEN_M) {
        forget();
        return;
      }
      if (!painted(live, held ? 8 : 2)) return;
      checkS -= deltaS;
      if (checkS <= 0) {
        checkS = CHECK_S;
        live.near.lookRound(player.x, player.z, isInCity);
        const boost = Math.min(6, Math.max(1, 0.95 / Math.max(0.05, lightLevel(host.scene))));
        live.near.light(boost);
        live.life.light(boost);
      }
      if (live.near.isUp) hang(live.picture);
      live.near.build(performance.now() + (held ? 8 : live.near.isLate ? LATE_MS : BUILD_MS));
      const isAbout = isInCity && live.near.isUp && (host.room?.() ?? null) === null;
      live.life.step(frame, live.near.sellers, isAbout);
    },
    prompt: () => live?.life.offer?.prompt ?? null,
    interact(): boolean {
      const offer = live?.life.offer ?? null;
      offer?.run();
      return offer !== null;
    },
    collectMovers(x, z, radiusM, out): void {
      live?.life.movers(x, z, radiusM, out);
    },
    collectBlockers(x, z, radiusM, out): void {
      live?.near.collectBlockers(x, z, radiusM, out);
    },
    dispose(): void {
      isDisposed = true;
      forget();
    },
  };
}
