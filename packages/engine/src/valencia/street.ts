/**
 * Valencia Street from 18th to 24th, as it stands in one of the two worlds: the fronts of its
 * shops, and what is in the windows of the nearest ones.
 *
 * Everything here is in the city's metres. Beside the baked blocks it is all drawn `shift` away.
 */

import { Mesh, type BufferGeometry } from 'three';

import { toPlan, toWorld } from '../district/plan.js';
import type { Place } from '../district/place.js';
import { PlaceBuilder } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';

import { frontagesOf, frontSolid, type Frontage } from './frontage.js';
import { dress } from './goods.js';
import { Lamps, type Evening } from './lit.js';
import { buildFront, type Lit } from './shopfront.js';
import type { Shop } from './shops.js';

/** Where one mesh of fronts ends and the next begins, along the street. */
const ROWS_V: readonly number[] = Object.freeze([-60, 404, 757, 1200]);
/** From this near there is something in the window, and up to there it stays. */
const DRESSED_M = 40;
const UNDRESSED_M = 50;
const MOST_DRESSED = 6;
const RELIGHT_S = 0.5;
/** The corner of Lexington is the farthest east that a shop of ours stands. */
const SHOPS_TO_U = 125;
/** Of a frame, for putting things up. */
const BUILD_MS = 1.4;
const HURRY_MS = 5;

export interface Shift {
  readonly x: number;
  readonly z: number;
}

export interface Moment extends Evening {
  readonly deltaS: number;
  /** The player, in the city's metres. */
  readonly x: number;
  readonly z: number;
  readonly held: boolean;
}

interface Piece {
  readonly mesh: Mesh;
  readonly lamps: Lamps;
}

export interface ShopRow {
  readonly solids: readonly Blocker[];
  step(now: Moment): void;
  dispose(): void;
}

/** @param hasRooms Whether there are rooms behind the doors that lead somewhere, to hang them. */
export function createShopRow(
  host: WorldHost,
  place: Place,
  shift: Shift,
  hasRooms: boolean,
): ShopRow {
  const { budget } = host;
  const material = host.materials.get('sights');
  const all = frontagesOf(place);
  const rows: Piece[] = [];
  const dressed = new Map<Frontage, Piece>();
  let job: { readonly work: Generator<undefined, void>; readonly of: Frontage | null } | null = {
    work: putUpRows(),
    of: null,
  };
  let lookS = 0;
  let lightS = 0;

  function show(name: string, geometry: BufferGeometry, x: number, y: number, z: number): Mesh {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x + shift.x, y, z + shift.z);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return budget.addMergedStatic(name, mesh, 'the shops of Valencia Street');
  }

  function* putUpRows(): Generator<undefined, void> {
    for (let n = 0; n + 1 < ROWS_V.length; n += 1) {
      const [from, to] = [ROWS_V[n] ?? 0, ROWS_V[n + 1] ?? 0];
      const row = all.filter(({ v }) => v >= from && v < to);
      const [ox, oz] = toWorld(0, (Math.max(0, from) + Math.min(1110, to)) / 2);
      const b = new PlaceBuilder();
      const shops: { readonly shop: Shop; readonly spans: readonly Lit[] }[] = [];
      for (const { shop, x, y, z, yawRad, wide, high } of row) {
        b.at(x - ox, y, z - oz, yawRad, () => {
          shops.push({
            shop,
            spans: buildFront(b, shop, wide, high, hasRooms && shop.room !== undefined),
          });
        });
        yield;
      }
      const { body, art } = b.finish();
      body.dispose();
      yield;
      if (art === null) continue;
      rows.push({ mesh: show(`valencia-row-${String(n)}`, art, ox, 0, oz), lamps: new Lamps(art, shops) }); // prettier-ignore
      lightS = 0;
      yield;
    }
  }

  function* putIn(one: Frontage): Generator<undefined, void> {
    const b = new PlaceBuilder();
    yield* dress(b, one.shop, one.wide);
    const { body, art } = b.finish();
    body.dispose();
    yield;
    if (art === null) return;
    const lamps = new Lamps(art, [{ shop: one.shop, spans: [{ from: 0, to: b.triangles }] }]);
    const mesh = show(`valencia-window-${String(one.shop.at)}`, art, one.x, one.y, one.z);
    mesh.rotation.y = one.yawRad;
    mesh.updateMatrix();
    dressed.set(one, { mesh, lamps });
    lightS = 0;
  }

  function drop({ mesh }: Piece): void {
    budget.remove(mesh.name);
    mesh.geometry.dispose();
  }

  /** Takes the far ones out, and names the nearest that is still bare. */
  function choose(x: number, z: number): Frontage | null {
    const away = (one: Frontage): number => Math.hypot(one.x - x, one.z - z);
    for (const [one, piece] of dressed) {
      if (away(one) < UNDRESSED_M) continue;
      drop(piece);
      dressed.delete(one);
    }
    if (dressed.size >= MOST_DRESSED) return null;
    let best: Frontage | null = null;
    for (const one of all) {
      if (dressed.has(one) || away(one) > DRESSED_M) continue;
      if (best === null || away(one) < away(best)) best = one;
    }
    return best;
  }

  return {
    solids: all.map(frontSolid),
    step(now): void {
      lookS -= now.deltaS;
      if (job === null && lookS <= 0) {
        lookS = 0.3;
        const next = Math.abs(toPlan(now.x, now.z)[0]) < SHOPS_TO_U ? choose(now.x, now.z) : null;
        if (next !== null) job = { work: putIn(next), of: next };
      }
      const until = performance.now() + (now.held ? HURRY_MS : BUILD_MS);
      while (job !== null && performance.now() < until) {
        if (job.work.next().done === true) job = null;
      }
      lightS -= now.deltaS;
      if (lightS > 0) return;
      lightS = RELIGHT_S;
      for (const { lamps } of rows) lamps.light(now);
      for (const { lamps } of dressed.values()) lamps.light(now);
    },
    dispose(): void {
      for (const piece of [...rows, ...dressed.values()]) drop(piece);
      rows.length = 0;
      dressed.clear();
      job = null;
    },
  };
}
