/**
 * Being waited on: sit down, point at a picture, wait a moment, and somebody comes out of the
 * kitchen with it. Then it is eaten bite by bite, and is gone from the plate as it goes.
 *
 * At the counter the same menu is sold to take along, into the bag.
 */

import { Vector3, type BufferGeometry, type Mesh } from 'three';

import type { WorldFrame, WorldHost, WorldPose } from '../../runtime/world-layer.js';
import { createTasting, type Morsel } from '../../sights/bite.js';
import { ball, meshOf, type Origin } from '../../sights/shapes.js';
import { playSound } from '../../sights/sounds.js';
import { createSteam } from '../../valencia/steam.js';
import type { CafePlan } from '../cafe-plan.js';
import type { PlacePanel } from '../panel.js';
import { PlaceBuilder } from '../place-builder.js';
import { bakeFor, type Seat, type SelfService } from '../room-kit.js';
import { createShopPanel } from '../shop-panel.js';
import { createWardrobe } from '../wardrobe.js';
import { serve, type Dish, type Served } from './dish.js';
import { isDrink, itemOf, type Restaurant } from './restaurant.js';
import { along, findRoutes, lastSteps, type Routes, type Spot } from './routes.js';

/** What a show has to work with. Everything is in the room's own metres. */
export interface Stage {
  readonly host: WorldHost;
  /** A mesh that moves, built round its own origin and lit for where it is put. */
  piece(name: string, build: (b: PlaceBuilder) => void, x: number, y: number, z: number): Mesh;
  /** Steam, or smoke. */
  puff(x: number, y: number, z: number, size?: number, alpha?: number): void;
  /** Quieter the further he is from it. */
  play(samples: Float32Array, gain: number, x: number, z: number): void;
}

export interface Scene {
  /** @param at The player. @param t Seconds since he came in. */
  step(deltaS: number, t: number, at: Spot): void;
  /** What the button would do, or `null` away from it. */
  prompt?(at: Spot): string | null;
  use?(): void;
  /** Whether what he set going there is still under way. */
  isUnderWay?(at: Spot): boolean;
  dispose?(): void;
}

export type Show = (stage: Stage) => Scene;

/** Long enough to look round, short enough to stay. */
const COOKS_S = 2.6;
const WALK_MPS = 1.5;
/** How the waiter keeps up with where he is wanted. The same as in `street-life.ts`. */
const FOLLOWS = 2.2;
const CARRY = Object.freeze({ aheadM: 0.36, upM: 1.08 });
const SET_DOWN_S = 0.45;
const EATER_M = 0.34;

/** A cold glass goes to the mouth whole. A hot cup and a bowl stay on the table. */
const isLifted = (dish: Dish): boolean => isDrink(dish) && dish.steams !== true;

type Course = 'none' | 'cooking' | 'coming' | 'served';

export function createTableService({
  host,
  origin,
  what,
  plan,
}: {
  readonly host: WorldHost;
  readonly origin: Origin;
  readonly what: Restaurant;
  readonly plan: CafePlan;
}): SelfService {
  const { budget, materials, mixer, haptics } = host;
  const steam = createSteam(materials.get('tyre-smoke'), 'table-steam');
  budget.addMergedStatic('table-steam', steam.mesh, 'steam over the food');
  const tasting = createTasting(host, 'table');
  for (const mesh of tasting.meshes) {
    budget.addMergedStatic(mesh.name, mesh, 'what is on its way to the mouth');
  }
  const wardrobe = createWardrobe({ dress: () => {} });

  const pieces: Mesh[] = [];
  const stage: Stage = {
    host,
    piece(name, build, x, y, z): Mesh {
      const bake = bakeFor(plan, []);
      const b = new PlaceBuilder((at, normal, out) => {
        bake([at[0] + x, at[1] + y, at[2] + z], normal, out);
      });
      build(b);
      const at = { x: origin.x + x, y: origin.y + y, z: origin.z + z };
      const mesh = meshOf(host, `table-${name}`, b.build(), at);
      mesh.receiveShadow = false;
      budget.addMergedStatic(mesh.name, mesh, `something that moves at ${plan.name}`);
      pieces.push(mesh);
      return mesh;
    },
    puff(x, y, z, size, alpha): void {
      steam.puff(origin.x + x, origin.y + y, origin.z + z, size, alpha);
    },
    play(samples, gain, x, z): void {
      const away = Math.hypot(x - here.x, z - here.z);
      playSound(mixer, samples, gain / (1 + away * away * 0.12));
    },
  };

  let here: Spot = { x: 0, z: 1 };
  let clockS = 0;
  let routes: Routes | null = null;
  let seat: Seat | null = null;
  /** Where the plate is, or is going. He may get up and come back to it. */
  let place: Seat | null = null;
  let course: Course = 'none';
  let sinceS = 0;
  let way: readonly Spot[] = [];
  let walkedM = 0;
  let isGoingBack = false;
  let dish: Dish | null = null;
  let served: Served | null = null;
  let plate: Mesh | null = null;
  let eaten = 0;
  let steamS = 0;
  let morsel: BufferGeometry | null = null;

  const passSpot = { x: origin.x + what.pass.x, z: origin.z + what.pass.z };
  const idle = Math.atan2(-what.pass.x, 1 - what.pass.z);
  const lead: { x: number; z: number; headingRad: number } & WorldPose = { ...passSpot, headingRad: idle }; // prettier-ignore
  const walker = { ...passSpot, headingRad: idle };
  host.stage('table', [
    { id: what.waiter.id, at: { ...passSpot, headingRad: idle }, y: origin.y, lead, serves: true, says: what.waiter.says }, // prettier-ignore
  ]);

  const show = what.show?.(stage) ?? null;

  function clearPlate(): void {
    if (plate !== null) {
      budget.remove(plate.name);
      plate.geometry.dispose();
    }
    plate = null;
    served = null;
    dish = null;
    place = null;
    course = 'none';
  }

  function order(name: string): void {
    const wanted = what.dishes.find((each) => each.name === name);
    if (wanted === undefined || seat === null) return;
    clearPlate();
    dish = wanted;
    served = serve(wanted);
    place = seat;
    eaten = 0;
    plate = meshOf(host, 'table-dish', served.geometry, origin);
    plate.receiveShadow = false;
    plate.frustumCulled = false;
    plate.visible = false;
    budget.addMergedStatic('table-dish', plate, 'what was ordered');
    [course, sinceS] = ['cooking', 0];
  }

  /** The last bite is what counts as having eaten: the same as out of the bag. */
  function bite(): void {
    if (plate === null || served === null || dish === null || place === null) return;
    const hex = served.hexes[eaten] ?? 0xffffff;
    eaten += 1;
    const drinks = isLifted(dish);
    morsel?.dispose();
    if (drinks) morsel = served.geometry.clone();
    else {
      const b = new PlaceBuilder();
      ball(b, 0, 0, 0, [0.026, 0.018, 0.022], { hex }, 7, 4);
      morsel = b.build();
    }
    const { x, y, z } = place.table;
    const what: Morsel = { shape: morsel, crumbs: hex, how: dish.sips === true ? 'sip' : 'bite' };
    tasting.start(what, [origin.x + x, origin.y + y + 0.03, origin.z + z]);
    served.geometry.setDrawRange(0, served.left[eaten] ?? 0);
    haptics.play('eat');
    if (eaten < served.hexes.length) return;
    host.eat?.({ item: itemOf(dish), name: dish.name, dollars: dish.price });
  }

  function walk(deltaS: number): void {
    if (course === 'coming' || isGoingBack) walkedM += deltaS * WALK_MPS;
    const at = way.length > 0 ? along(way, walkedM) : null;
    if (at !== null) {
      [lead.x, lead.z, lead.headingRad] = [origin.x + at.x, origin.z + at.z, at.headingRad];
      if (at.isThere && isGoingBack) {
        way = [];
        isGoingBack = false;
        lead.headingRad = idle;
      }
    }
    // Where he is by now, a step behind where he is going: the plate is in his hands.
    const [dx, dz] = [lead.x - walker.x, lead.z - walker.z];
    const off = Math.hypot(dx, dz);
    const step = Math.min(off, Math.min(6.5, off * FOLLOWS) * deltaS);
    if (off > 0.15) {
      walker.x += (dx / off) * step;
      walker.z += (dz / off) * step;
      const turn = Math.atan2(dx, dz) - walker.headingRad;
      walker.headingRad += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, deltaS * 8);
    }
  }

  const from = new Vector3();
  function bring(deltaS: number): void {
    sinceS += deltaS;
    if (course === 'cooking' && sinceS > COOKS_S && !isGoingBack && place !== null) {
      way = routes?.to(place.table, place) ?? [];
      walkedM = 0;
      [course, sinceS] = ['coming', 0];
      mixer.cue('crockery', { strength: 0.35 });
    }
    if (plate === null || place === null || course === 'none') return;
    const { x, y, z } = place.table;
    const [tx, ty, tz] = [origin.x + x, origin.y + y + 0.002, origin.z + z];
    if (course === 'coming') {
      plate.visible = true;
      const [sin, cos] = [Math.sin(walker.headingRad), Math.cos(walker.headingRad)];
      plate.position.set(walker.x + sin * CARRY.aheadM, origin.y + CARRY.upM, walker.z + cos * CARRY.aheadM); // prettier-ignore
      plate.rotation.y = walker.headingRad;
      const isThere = along(way, walkedM).isThere && Math.hypot(lead.x - walker.x, lead.z - walker.z) < 0.2; // prettier-ignore
      if (isThere || sinceS > 20) {
        from.copy(plate.position);
        lead.headingRad = Math.atan2(tx - lead.x, tz - lead.z);
        [course, sinceS] = ['served', 0];
      }
      return;
    }
    if (course !== 'served') return;
    const t = Math.min(1, sinceS / SET_DOWN_S);
    const ease = t * t * (3 - 2 * t);
    plate.position.set(from.x + (tx - from.x) * ease, from.y + (ty - from.y) * ease, from.z + (tz - from.z) * ease); // prettier-ignore
    plate.rotation.y = place.headingRad + Math.PI;
    plate.visible = !(tasting.busy && dish !== null && isLifted(dish));
    if (t < 1) return;
    if (sinceS - deltaS < SET_DOWN_S) {
      mixer.cue('crockery', { strength: 0.6 });
      haptics.play('slotTick');
      way = [...way].reverse();
      walkedM = 0;
      isGoingBack = true;
    }
    if (dish?.steams === true && served !== null && eaten < served.hexes.length) {
      steamS -= deltaS;
      if (steamS < 0) {
        steamS = 0.22;
        stage.puff(x + (Math.random() - 0.5) * 0.08, y + 0.08, z, 0.05, 0.24);
      }
    }
    // The empty plate is there for a moment, and then the table is free for another.
    if (served !== null && eaten >= served.hexes.length && !tasting.busy) clearPlate();
  }

  const isAtPlate = (): boolean =>
    seat !== null && place !== null && Math.hypot(seat.x - place.x, seat.z - place.z) < 0.1;
  const canEat = (): boolean =>
    course === 'served' && sinceS > SET_DOWN_S && isAtPlate() && !tasting.busy && served !== null && eaten < served.hexes.length; // prettier-ignore

  return {
    prompt(): string | null {
      if (canEat()) return dish !== null && isDrink(dish) ? 'to drink' : 'to eat';
      if (seat !== null) return null;
      return show?.prompt?.(here) ?? null;
    },
    use(): void {
      if (canEat()) bite();
      else show?.use?.();
    },
    get isUnderWay(): boolean {
      return seat === null && show?.isUnderWay?.(here) === true;
    },
    get canPay(): boolean {
      return seat === null || course === 'none' || (course === 'served' && !isAtPlate());
    },
    step(frame: WorldFrame, at, isBusy, sat): void {
      const deltaS = frame.held ? 0 : frame.deltaS;
      here = at;
      seat = sat;
      clockS += deltaS;
      if (routes === null) {
        const room = host.room?.() ?? null;
        // In a chair nothing is solid, and before the first frame there is no room yet.
        if (room !== null && sat === null && room.blockers.length > 0) {
          routes = findRoutes(room.blockers, origin, plan.size, what.pass);
        }
      }
      walk(deltaS);
      bring(deltaS);
      if (!isBusy) show?.step(deltaS, clockS, at);
      const { player, camera } = frame;
      const y = player.y - (sat === null ? 0 : EATER_M);
      tasting.step({ deltaS, elapsedS: clockS, held: frame.held, x: player.x, y, z: player.z, headingRad: player.headingRad, steerX: 0, steerZ: 0, speedMps: 0, onFoot: true, night: false, boost: 1, skyMs: 0, camera }); // prettier-ignore
      steam.step(deltaS, camera);
    },
    openTill(onClose): PlacePanel {
      const sits = seat !== null;
      const menu = sits ? plan.menu.map((ware) => ({ ...ware, eatenHere: true as const })) : plan.menu; // prettier-ignore
      return createShopPanel({
        host,
        plan: { ...plan, menu },
        wardrobe,
        onSold: ({ name }) => {
          if (sits) order(name);
        },
        onClose,
      });
    },
    hands: null,
    comesBy: (at) => (routes === null ? [] : lastSteps(routes.to(at.table, at))),
    leave(): void {},
    dispose(): void {
      show?.dispose?.();
      clearPlate();
      tasting.stop();
      morsel?.dispose();
      host.stage('table', []);
      for (const mesh of [steam.mesh, ...tasting.meshes, ...pieces]) budget.remove(mesh.name);
      for (const mesh of [...tasting.meshes, ...pieces]) mesh.geometry.dispose();
      steam.dispose();
    },
  };
}
