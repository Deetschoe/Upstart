/**
 * Chinatown, put up a street at a time on the way there and taken down again behind the player.
 * Every part is one draw on the page of `page.ts`.
 */

import type { Mesh } from 'three';

import { parkBuilder } from '../park/parts.js';
import { dice } from '../places/sheet.js';
import { CHINATOWN_DOORS } from '../places/eateries/slots/chinatown.doors.js';
import { CHINATOWN_SLOTS } from '../places/eateries/slots/chinatown.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import { meshOf } from '../sights/shapes.js';
import { turned, type Site } from '../squares/kit.js';
import type { Blocker } from '../world/blockers.js';

import { dragonGate } from './gate.js';
import { bazaarFront, BAZAARS, cornerTower, isBank, isBazaar, SING_FAT_MORE, telephoneExchange, temple, TEMPLE } from './landmarks.js'; // prettier-ignore
import type { Post } from './people.js';
import { awayFrom, PARTS, partOf, wallsOf, type Part, type StreetName, type Wall } from './plan.js';
import { dressWall, newSigns, type Fronts } from './shops.js';
import { dragonLamps, strings } from './strung.js';

const LATE_M = 90;
const FORGET = 1.15;
/** Out here the hill has no more of the house in it. */
const PAST_WALL_M = 2.4;

interface Up {
  readonly mesh: Mesh;
  readonly solids: readonly Blocker[];
  readonly sellers: readonly Post[];
  light(boost: number): void;
}

export interface NearChinatown {
  /** Where the player is. */
  lookRound(x: number, z: number, isInCity: boolean): void;
  build(untilMs: number): void;
  light(boost: number): void;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  readonly isUp: boolean;
  /** Who stands by the crates of the streets that are up. */
  readonly sellers: readonly Post[];
  /** Something is missing right in front of the player, who has jumped here. */
  readonly isLate: boolean;
  dispose(): void;
}

const STREETS: readonly StreetName[] = ['grant', 'stockton', 'waverly', 'ross', 'cross'];

/** Doors that keep the front they have, and how far to each side. */
export const KEEP: Fronts['keep'] = Object.freeze([
  ...CHINATOWN_SLOTS.flatMap(({ id, frontM }) => {
    const foot = CHINATOWN_DOORS[id];
    return foot === undefined ? [] : [[foot.x, foot.z, frontM / 2] as const];
  }),
  // The lobbies at 717 and 650 California, 445 Bush and 333 Kearny Street.
  [1165.1, -1461.3, 3],
  [1230.5, -1537.8, 3],
  [1260.3, -1302.1, 3],
  [1308.2, -1385, 3],
]);

export function* buildPart(site: Site, part: Part, sellers: Post[]): Generator<undefined, void> {
  if (part.name === 'gate') {
    yield* dragonGate(site);
  }
  const signs = newSigns();
  for (const street of STREETS)
    for (const wall of wallsOf(street)) {
      if (partOf(wall.x, wall.z) !== part) continue;
      if (isBank(wall)) {
        telephoneExchange(site, wall);
        yield;
        continue;
      }
      const isOwn = isBazaar(wall) || (wall.x === TEMPLE[0] && wall.z === TEMPLE[1]);
      yield* dressWall(site, wall, { street, signs, keep: KEEP, sellers, isBare: isOwn });
      if (isBazaar(wall)) bazaarFront(site, wall);
      else if (isOwn) temple(site, wall);
      yield;
    }
  for (const corner of Object.values(BAZAARS)) {
    if (partOf(...corner.at) !== part) continue;
    cornerTower(site, corner);
    yield;
  }
  if (partOf(...BAZAARS.singFat.at) === part)
    for (const wall of SING_FAT_MORE) {
      yield* dressWall(site, wall, { street: 'cross', signs, keep: KEEP, sellers, isBare: true });
      bazaarFront(site, wall);
      yield;
    }
  const isOurs = (x: number, z: number): boolean => partOf(x, z) === part;
  yield* strings(site, isOurs);
  yield* dragonLamps(site, isOurs);
}

export function nearChinatown(host: WorldHost): NearChinatown {
  const up = new Map<Part, Up>();
  let job: { readonly part: Part; readonly steps: Building<Up> } | null = null;
  let boosted = 1;
  let isLate = false;
  let sellers: readonly Post[] = [];
  const count = (): void => {
    sellers = [...up.values()].flatMap((one) => one.sellers);
  };
  /**
   * Up against a wall the hill already has the roof of the house in it, so the height that is
   * looked for there is the one of the street in front of it.
   */
  const beside = ({ x, z, w, yaw }: Wall, px: number, pz: number): number => {
    const along = (px - x) * Math.cos(yaw) - (pz - z) * Math.sin(yaw);
    const [sx, sz] = turned([x, z], yaw, Math.max(-w / 2, Math.min(w / 2, along)), PAST_WALL_M);
    return host.groundAt(sx, sz);
  };
  const groundOf = (part: Part): Site['ground'] => {
    const walls = [...STREETS.flatMap(wallsOf), ...SING_FAT_MORE].filter(
      ({ x, z }) => partOf(x, z) === part,
    );
    return (x, z) => {
      let nearest: Wall | null = null;
      let best = 3.2;
      for (const wall of walls) {
        const [dx, dz] = [x - wall.x, z - wall.z];
        const out = Math.abs(dx * Math.sin(wall.yaw) + dz * Math.cos(wall.yaw));
        const along = Math.abs(dx * Math.cos(wall.yaw) - dz * Math.sin(wall.yaw));
        const away = Math.max(out, along - wall.w / 2);
        if (away >= best) continue;
        best = away;
        nearest = wall;
      }
      // A shop on a slope stands higher or lower than the foot of its house: the street knows.
      const y = nearest === null ? host.groundAt(x, z) : beside(nearest, x, z);
      return host.pavementAt?.(x, z, y) ?? y;
    };
  };

  function* raise(part: Part): Building<Up> {
    const b = parkBuilder();
    const solids: Blocker[] = [];
    const seed = PARTS.indexOf(part) * 131 + 1906;
    const sellers: Post[] = [];
    yield* buildPart({ b, ground: groundOf(part), solids, roll: dice(seed) }, part, sellers);
    const built = b.finish();
    built.body.dispose();
    const geometry = built.art ?? built.body;
    const mesh = meshOf(host, `chinatown-${part.name}`, geometry, { x: 0, y: 0, z: 0 }, 'sights');
    mesh.receiveShadow = true;
    let lit = 1;
    return {
      mesh,
      solids,
      sellers,
      light(boost): void {
        if (Math.abs(boost - lit) < 0.04) return;
        lit = boost;
        built.light(boost);
      },
    };
  }

  const down = (part: Part, { mesh }: Up): void => {
    host.budget.remove(mesh.name);
    mesh.geometry.dispose();
    up.delete(part);
    count();
  };

  return {
    lookRound(x, z, isInCity): void {
      const away = (part: Part): number => (isInCity ? awayFrom(part, x, z) : Infinity);
      for (const [part, it] of up) if (away(part) > part.seenM * FORGET) down(part, it);
      if (job !== null) return;
      const next = PARTS.filter((one) => !up.has(one) && away(one) < one.seenM).sort(
        (one, other) => away(one) - away(other),
      )[0];
      isLate = next !== undefined && away(next) < LATE_M;
      if (next !== undefined) job = { part: next, steps: raise(next) };
    },
    build(untilMs): void {
      while (job !== null && performance.now() < untilMs) {
        const piece = job.steps.next();
        if (piece.done !== true) continue;
        const { part } = job;
        job = null;
        up.set(part, piece.value);
        count();
        host.budget.addMergedStatic(piece.value.mesh.name, piece.value.mesh, part.note);
        piece.value.light(boosted);
      }
    },
    light(boost): void {
      boosted = boost;
      for (const it of up.values()) it.light(boost);
    },
    collectBlockers(x, z, radiusM, out): void {
      for (const { solids } of up.values())
        for (const solid of solids)
          if (
            solid.minX < x + radiusM &&
            solid.maxX > x - radiusM &&
            solid.minZ < z + radiusM &&
            solid.maxZ > z - radiusM
          )
            out.push(solid);
    },
    get isUp() {
      return up.size > 0;
    },
    get sellers() {
      return sellers;
    },
    get isLate() {
      return isLate && job !== null;
    },
    dispose(): void {
      job = null;
      for (const [part, it] of up) down(part, it);
    },
  };
}
