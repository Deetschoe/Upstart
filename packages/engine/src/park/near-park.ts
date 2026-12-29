/**
 * Golden Gate Park for whoever is in it. Its code is fetched on the way there
 * (`layers/park-layer.ts`); after that every place is put up when the player comes within sight
 * of it, one at a time and a little every frame, and taken away again a good way behind him.
 */

import { minutesOfDay } from '../career/day-dial.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Spot, Step } from '../sights/scene.js';
import type { Blocker } from '../world/blockers.js';
import type { LandSurface } from '../world/sf-landing.js';
import { createCritters, type Critters } from './critters.js';
import { createFerns } from './ferns.js';
import { createFolk, type Folk } from './folk.js';
import { createMist, mistAt } from './mist.js';
import type { ParkPlace, ParkSite, ParkTools } from './parts.js';
import { PARK_POSTS, PARK_SITES, PARK_TRAILS } from './places.js';
import { createTosser } from './toss.js';

/** Of every frame, for putting places up. */
const BUILD_MS = 1.3;
const LOOK_S = 0.3;
/** Started this much before it is to be seen, and kept this much longer. */
const AHEAD_M = 60;
const KEEP_M = 160;
/** Between twelve and four there is a band in the shell. */
const MUSIC = Object.freeze({ from: 12 * 60, to: 16 * 60 });

export interface NearPark {
  step(now: Readonly<Step>): void;
  offer(now: Readonly<Step>): Spot | null;
  readonly inSeat: boolean;
  /** A floor of the park's own there, for feet at `y` or thereabouts. */
  landAt(x: number, z: number, y: number): number | null;
  surfaceAt(x: number, z: number, y: number): LandSurface | null;
  collectBlockers(x: number, z: number, y: number, radiusM: number, out: Blocker[]): void;
  collectMovers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  leave(): void;
  dispose(): void;
}

interface Lot {
  readonly site: ParkSite;
  place: ParkPlace | null;
  away: number;
  isShown: boolean;
}

export function* nearPark(host: WorldHost, moveTo: ParkTools['moveTo']): Building<NearPark> {
  const { budget } = host;
  const tosser = createTosser(host);
  for (const mesh of tosser.meshes) budget.addMergedStatic(mesh.name, mesh, 'thrown in the park');
  let isMusic = false;
  const tools: ParkTools = {
    toss: tosser.toss,
    moveTo,
    isMusic: () => isMusic,
  };
  yield;
  const folk: Folk = yield* createFolk(host, PARK_POSTS, PARK_TRAILS, tools.isMusic);
  budget.addMergedStatic(folk.puppets.mesh.name, folk.puppets.mesh, 'the people of the park');
  yield;
  const critters: Critters = yield* createCritters(host, folk, tools);
  budget.addMergedStatic(critters.puppets.mesh.name, critters.puppets.mesh, 'its animals');
  yield;
  const ferns = createFerns(host);
  budget.addInstanced(ferns.mesh.name, ferns.mesh, 'ferns under the trees of the park');
  const mist = createMist(host.materials.get('tyre-smoke'), (x, z) => host.groundAt(x, z));
  budget.addMergedStatic(mist.mesh.name, mist.mesh, 'mist in the park before the sun is up');
  let mistNow = 0;
  yield;
  const lots: readonly Lot[] = PARK_SITES.map((site) => ({
    site,
    place: null,
    away: Infinity,
    isShown: false,
  }));
  let job: { lot: Lot; work: Building<ParkPlace> } | null = null;
  let lookS = 0;

  function show(lot: Lot, want: boolean): void {
    if (lot.place === null || lot.isShown === want) return;
    lot.isShown = want;
    for (const mesh of lot.place.meshes) mesh.visible = want;
    if (!want) lot.place.leave?.();
  }

  function takeDown(lot: Lot): void {
    const { place } = lot;
    if (place === null) return;
    place.leave?.();
    for (const mesh of place.meshes) {
      budget.remove(mesh.name);
      mesh.geometry.dispose();
    }
    lot.place = null;
    lot.isShown = false;
  }

  function lookRound(now: Readonly<Step>): void {
    const minute = minutesOfDay(now.skyMs);
    isMusic = minute >= MUSIC.from && minute < MUSIC.to;
    mistNow = mistAt(minute);
    for (const lot of lots) {
      const { site } = lot;
      lot.away = Math.hypot(site.x - now.x, site.z - now.z);
      if (lot.away > site.seenM + KEEP_M) takeDown(lot);
      show(lot, lot.away < site.seenM);
    }
    if (job !== null) return;
    let next: Lot | null = null;
    for (const lot of lots) {
      if (lot.place !== null || lot.away > lot.site.seenM + AHEAD_M) continue;
      if (next === null || lot.away < next.away) next = lot;
    }
    if (next !== null) job = { lot: next, work: next.site.build(host, tools) };
  }

  function build(): void {
    if (job === null) return;
    const until = performance.now() + BUILD_MS;
    do {
      const piece = job.work.next();
      if (piece.done !== true) continue;
      const { lot } = job;
      job = null;
      lot.place = piece.value;
      for (const mesh of lot.place.meshes) {
        budget.addMergedStatic(mesh.name, mesh, `Golden Gate Park: ${lot.site.name}`);
        mesh.visible = false;
      }
      show(lot, lot.away < lot.site.seenM);
      return;
    } while (performance.now() < until);
  }

  const seated = (): ParkPlace | null => lots.find(({ place }) => place?.inSeat === true)?.place ?? null; // prettier-ignore

  return {
    step(now): void {
      lookS -= now.deltaS;
      if (lookS <= 0) {
        lookS = LOOK_S;
        lookRound(now);
      }
      build();
      folk.step(now);
      critters.step(now);
      ferns.step(now);
      mist.step(now.elapsedS, mistNow, now.x, now.z, now.camera);
      tosser.step(now);
      for (const lot of lots) if (lot.isShown) lot.place?.step?.(now);
    },
    offer(now): Spot | null {
      const mine = seated();
      if (mine !== null) return mine.offer?.(now) ?? null;
      for (const lot of lots) {
        const spot = lot.isShown ? lot.place?.offer?.(now) : null;
        if (spot !== null && spot !== undefined) return spot;
      }
      return critters.offer(now);
    },
    get inSeat() {
      return seated() !== null;
    },
    landAt(x, z, y): number | null {
      for (const { place } of lots) {
        const floor = place?.landAt?.(x, z, y) ?? null;
        if (floor !== null) return floor;
      }
      return null;
    },
    surfaceAt(x, z, y): LandSurface | null {
      for (const { place } of lots)
        if ((place?.landAt?.(x, z, y) ?? null) !== null) return place?.surface ?? 'pavement';
      return null;
    },
    collectBlockers(x, z, y, radiusM, out): void {
      for (const { place, away, site } of lots) {
        if (place === null || away > site.seenM) continue;
        const isAbove = place.above !== undefined && place.landAt?.(x, z, y) !== null;
        for (const one of (isAbove ? place.above : place.solids) ?? []) {
          if (one.minX > x + radiusM || one.maxX < x - radiusM) continue;
          if (one.minZ > z + radiusM || one.maxZ < z - radiusM) continue;
          out.push(one);
        }
      }
    },
    collectMovers: folk.collectBlockers,
    leave(): void {
      for (const { place } of lots) place?.leave?.();
    },
    dispose(): void {
      job = null;
      for (const lot of lots) takeDown(lot);
      budget.remove(folk.puppets.mesh.name);
      folk.puppets.dispose();
      budget.remove(critters.puppets.mesh.name);
      critters.puppets.dispose();
      budget.remove(ferns.mesh.name);
      ferns.dispose();
      budget.remove(mist.mesh.name);
      mist.mesh.geometry.dispose();
      for (const mesh of tosser.meshes) {
        budget.remove(mesh.name);
        mesh.geometry.dispose();
      }
    },
  };
}
