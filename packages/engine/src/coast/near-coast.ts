/**
 * The ocean coast for whoever is there. Fetched on the way (`layers/coast-layer.ts`) and put up a
 * little every frame, one stretch at a time: the point with the baths and the Cliff House, the
 * beach, and Lands End. Each goes when the player has left it behind.
 */

import type { Mesh, Scene } from 'three';

import { minutesOfDay } from '../career/day-dial.js';
import { SKY_INK } from '../render/sky-paint.js';
import type { Room, WorldHost } from '../runtime/world-layer.js';
import type { Building, Spot, Step } from '../sights/scene.js';
import type { Blocker } from '../world/blockers.js';
import type { LandSurface } from '../world/sf-landing.js';
import { beachPart } from './beach-part.js';
import { shoreAt, SURF_TO_Z } from './coast-plan.js';
import { landsEndPart } from './lands-end.js';
import { pointPart } from './point-part.js';
import type { CoastNow, CoastPart } from './part.js';
import { createWings } from './wings.js';

export interface NearCoast {
  step(now: Readonly<Step>): void;
  offer(now: Readonly<Step>): Spot | null;
  readonly room: Room | null;
  readonly inSeat: boolean;
  readonly isSittingDown: boolean;
  floorAt(x: number, z: number, y: number): number | null;
  surfaceAt(x: number, z: number): LandSurface | null;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  collectMovers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  /** Puts up what is near and takes down what is not. True while the point itself stands. */
  lookRound(x: number, z: number, isInCity: boolean): boolean;
  /** Goes on building until the clock says so. */
  build(untilMs: number): void;
  leave(): void;
  dispose(): void;
}

interface Stretch {
  readonly name: string;
  /** How far a place is from it. */
  readonly away: (x: number, z: number) => number;
  readonly build: (host: WorldHost, scene: Scene) => Building<CoastPart>;
  part: CoastPart | null;
  job: Building<CoastPart> | null;
  isShown: boolean;
}

const BUILD_FROM_M = 1100;
const SHOWN_M = 950;
const GONE_M = 1500;

export function nearCoast(host: WorldHost): NearCoast {
  const { budget, scene } = host;
  const stretches: Stretch[] = [
    { name: 'point', away: (x, z) => Math.hypot(x + 8330, Math.max(0, Math.abs(z + 100) - 120)), build: pointPart, part: null, job: null, isShown: false },
    { name: 'beach', away: (x, z) => Math.hypot(x - Math.max(-8180, shoreAt(z) - 345), Math.max(0, 90 - z, z - SURF_TO_Z)), build: beachPart, part: null, job: null, isShown: false },
    { name: 'lands-end', away: (x, z) => Math.hypot(Math.max(0, -8150 - x, x + 7360), Math.max(0, -1010 - z, z + 200)), build: landsEndPart, part: null, job: null, isShown: false },
  ]; // prettier-ignore
  // Seen from one end of the coast to the other, so they belong to none of the stretches.
  const wings = createWings(host);
  budget.addMergedStatic(wings.mesh.name, wings.mesh, 'the coast: paragliders');
  let now: CoastNow | null = null;

  const show = (stretch: Stretch, want: boolean): void => {
    if (stretch.part === null || stretch.isShown === want) return;
    stretch.isShown = want;
    stretch.part.setShown(want);
    if (!want) stretch.part.leave?.();
  };
  const drop = (stretch: Stretch): void => {
    const { part } = stretch;
    stretch.job = null;
    stretch.part = null;
    stretch.isShown = false;
    if (part === null) return;
    part.leave?.();
    part.dispose?.();
    for (const mesh of part.meshes) {
      budget.remove(mesh.name);
      mesh.geometry.dispose();
    }
  };
  const put = (stretch: Stretch, part: CoastPart): void => {
    stretch.part = part;
    const add = (mesh: Mesh): void => {
      mesh.visible = false;
      budget.addMergedStatic(mesh.name, mesh, `the coast: ${stretch.name}`);
    };
    part.meshes.forEach(add);
  };
  const shown = function* (): Generator<CoastPart> {
    for (const { part, isShown } of stretches) if (part !== null && isShown) yield part;
  };

  return {
    step(step): void {
      now = Object.assign(now ?? ({} as CoastNow), step);
      now.minute = minutesOfDay(step.skyMs);
      const { x, y, z } = SKY_INK.sunward.value;
      now.sunUp = y;
      now.sunX = x;
      now.sunZ = z;
      for (const part of shown()) part.step?.(now);
      wings.step(now);
    },
    offer(): Spot | null {
      if (now === null) return null;
      for (const part of shown()) {
        const spot = part.offer?.(now) ?? null;
        if (spot !== null) return spot;
      }
      return null;
    },
    get room() {
      for (const part of shown()) if (part.room != null) return part.room;
      return null;
    },
    get inSeat() {
      return stretches.some(({ part }) => part?.inSeat === true);
    },
    get isSittingDown() {
      return stretches.some(({ part }) => part?.isSittingDown === true);
    },
    floorAt(x, z, y): number | null {
      for (const { part } of stretches) {
        const floor = part?.floorAt?.(x, z, y) ?? null;
        if (floor !== null) return floor;
      }
      return null;
    },
    surfaceAt(x, z): LandSurface | null {
      for (const { part } of stretches) {
        const kind = part?.surfaceAt?.(x, z) ?? null;
        if (kind !== null) return kind;
      }
      return null;
    },
    collectBlockers(x, z, radiusM, out): void {
      for (const { part } of stretches) {
        for (const one of part?.solids ?? []) {
          if (one.minX > x + radiusM || one.maxX < x - radiusM) continue;
          if (one.minZ > z + radiusM || one.maxZ < z - radiusM) continue;
          out.push(one);
        }
      }
    },
    collectMovers(x, z, radiusM, out): void {
      for (const { part } of stretches) part?.collectMovers?.(x, z, radiusM, out);
      wings.collectMovers(x, z, radiusM, out);
    },
    lookRound(x, z, isInCity): boolean {
      for (const stretch of stretches) {
        const away = isInCity ? stretch.away(x, z) : Infinity;
        if (away < BUILD_FROM_M && stretch.part === null)
          stretch.job ??= stretch.build(host, scene);
        if (away > GONE_M) drop(stretch);
        show(stretch, away < SHOWN_M);
      }
      return stretches[0]!.isShown;
    },
    build(untilMs): void {
      for (const stretch of stretches) {
        while (stretch.job !== null) {
          const piece = stretch.job.next();
          if (piece.done === true) {
            stretch.job = null;
            put(stretch, piece.value);
          }
          if (performance.now() > untilMs) return;
        }
      }
    },
    leave(): void {
      for (const { part } of stretches) part?.leave?.();
    },
    dispose(): void {
      stretches.forEach(drop);
      budget.remove(wings.mesh.name);
      wings.dispose();
    },
  };
}
