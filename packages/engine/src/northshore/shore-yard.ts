/**
 * What goes on out of doors at any of the places along the northern shore: whatever stands there
 * is cut into pieces, people walk about, flags fly, gulls sail, and whoever falls in can climb out.
 */

import type { Mesh } from 'three';

import type { CueName } from '../audio/cues.js';
import { PlaceBuilder } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { createGulls, type Flight } from '../sights/gulls.js';
import type { Building, Spot, Step, Yard } from '../sights/scene.js';
import { meshesOf, type Laid, type Origin } from '../sights/shapes.js';
import { isNear } from '../sights/street-doors.js';
import { type Crowd, createCrowd, type Role } from '../wharf/crowd.js';
import { turnedBy } from '../wharf/decking.js';
import { createLively, type Flag, type Hung, type Pot } from '../wharf/lively.js';
import { inPieces } from '../wharf/pieces.js';
import { isInWater, wayOut } from '../wharf/shore.js';
import type { Blocker } from '../world/blockers.js';
import type { LandSurface } from '../world/sf-landing.js';
import { WATER_Y } from './shore-plan.js';

const WET_Y = WATER_Y - 0.15;
const LOOK_S = 0.25;

/** Something that moves or can be done, besides what every place has. */
export interface Extra {
  readonly meshes: readonly Mesh[];
  /** He has it in his hands: nothing else is offered, and the stick is its own. */
  readonly isOn?: boolean;
  offer?(now: Readonly<Step>): Spot | null;
  step?(now: Readonly<Step>): void;
  light?(boost: number): void;
  collectBlockers?(x: number, z: number, radiusM: number, into: Blocker[]): void;
  leave?(): void;
}

export interface Company {
  readonly laid: Laid;
  readonly roles: readonly Role[];
  readonly pieceOf?: (role: Role) => number;
  readonly floorAt?: (x: number, z: number) => number;
}

/** Everything in metres of the city. */
export interface ShorePlan {
  readonly name: string;
  readonly here: Origin;
  build(b: PlaceBuilder): Generator<void, void, void>;
  /** Which piece something there is drawn with. */
  partOf(x: number, z: number, y: number): number;
  readonly companies: readonly Company[];
  readonly flags: readonly Flag[];
  readonly pots: readonly Pot[];
  readonly hung: readonly Hung[];
  readonly gulls: readonly Flight[];
  readonly solids: readonly Blocker[];
  readonly extras: readonly Extra[];
  /** What was built to stand on, for feet as high as these. */
  landAt(x: number, z: number, feetY: number): number | null;
  readonly surface?: LandSurface;
  /** How high the quay is where one climbs out onto the ground of the city. */
  readonly quayY: number;
  /** What is heard there besides the city. */
  hears(x: number, z: number): CueName | null;
}

/** The survey, or what is known of the place as long as that is still on its way. */
export function groundOr(host: WorldHost, x: number, z: number, known: number, off = 4): number {
  const y = host.groundAt(x, z);
  return Math.abs(y - known) < off ? y : known;
}

export function* shoreYard(host: WorldHost, plan: ShorePlan): Building<Yard> {
  const { here, name } = plan;
  const b = new PlaceBuilder();
  yield* turnedBy(b, [-here.x, -here.y, -here.z], 0, plan.build(b));
  const built = b.finish();
  yield;
  const meshes: Mesh[] = [];
  for (const one of meshesOf(host, name, built, here)) {
    one.receiveShadow = true;
    const pieces = inPieces(one, (x, y, z) => plan.partOf(x + here.x, z + here.z, y + here.y));
    for (const piece of pieces) piece.receiveShadow = true;
    meshes.push(...pieces);
    yield;
  }
  const crowds: Crowd[] = [];
  for (const [i, { laid, roles, pieceOf, floorAt }] of plan.companies.entries()) {
    crowds.push(
      yield* createCrowd(
        host,
        `${name}-people-${String(i)}`,
        here,
        laid,
        roles,
        pieceOf,
        floorAt,
        'shore',
      ),
    );
    yield;
  }
  const lively = createLively(host, `${name}-lively`, here, {
    flags: plan.flags,
    pots: plan.pots,
    juggler: null,
    hung: plan.hung,
  });
  yield;
  const gulls = createGulls(host, `${name}-gulls`, here, plan.gulls);
  yield;

  let feetY = plan.quayY;
  let boosted = 1;
  let heard: CueName | null = null;
  let noise: ReturnType<typeof host.mixer.cueLoop> | null = null;
  let lookS = 0;
  let climb: ReturnType<typeof wayOut> = null;
  const out: Spot = {
    prompt: 'to climb out',
    run: () => {
      if (climb === null) return;
      host.movePlayer(climb.to, climb.y);
      host.mixer.cue('splash', { strength: 0.6, rate: 1.3 });
      climb = null;
    },
  };
  const hear = (cue: CueName | null): void => {
    if (cue === heard) return;
    heard = cue;
    noise?.stop(0.8);
    noise = cue === null ? null : host.mixer.cueLoop(cue, { fadeInS: 1 });
  };
  const landAt = (x: number, z: number): number | null => plan.landAt(x, z, feetY);
  const dryAt = (x: number, z: number): number | null =>
    landAt(x, z) ?? host.pavementAt?.(x, z, plan.quayY) ?? null;
  const busy = (): Extra | undefined => plan.extras.find((one) => one.isOn === true);

  return {
    meshes: [
      ...meshes,
      ...crowds.flatMap((one) => one.meshes),
      ...lively.meshes,
      gulls.mesh,
      ...plan.extras.flatMap((one) => one.meshes),
    ],
    get isSteering(): boolean {
      return busy() !== undefined;
    },
    landAt,
    surfaceAt: (x, z) => (landAt(x, z) === null ? null : (plan.surface ?? 'pavement')),
    collectBlockers(x, z, radiusM, into): void {
      for (const one of plan.solids) if (isNear(one, x, z, radiusM)) into.push(one);
      for (const one of crowds) one.collectBlockers(x, z, radiusM, into);
      for (const one of plan.extras) one.collectBlockers?.(x, z, radiusM, into);
    },
    offer(now): Spot | null {
      const held = busy();
      if (held !== undefined) return held.offer?.(now) ?? null;
      if (climb !== null) return out;
      for (const one of plan.extras) {
        const spot = one.offer?.(now) ?? null;
        if (spot !== null) return spot;
      }
      return null;
    },
    step(now): void {
      feetY = now.y;
      lookS -= now.deltaS;
      if (lookS <= 0) {
        lookS = LOOK_S;
        climb = isInWater(now.y, WET_Y) ? wayOut(dryAt, now.x, now.z) : null;
        hear(plan.hears(now.x, now.z));
      }
      for (const one of crowds) one.step(now);
      lively.step(now);
      gulls.step(now);
      for (const one of plan.extras) one.step?.(now);
      if (Math.abs(now.boost - boosted) > 0.04) {
        boosted = now.boost;
        built.light(boosted);
        for (const one of plan.extras) one.light?.(boosted);
      }
    },
    leave(): void {
      hear(null);
      for (const one of plan.extras) one.leave?.();
    },
  };
}
