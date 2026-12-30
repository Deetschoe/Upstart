/**
 * The freeways on columns, for the whole of the city: fetched when the city is there
 * (`layers/freeway-layer.ts`), a silhouette at once and everything else on the way to it.
 */

import type { Mixer } from '../audio/mixer.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import { streetFurniture, takeAway } from '../world/street-standing.js';
import type { SfFurniture } from '../world/sf-furniture.js';
import { deckCars } from './cars.js';
import { policeCars } from '../wanted/bus.js';
import { reportDeckCars } from './aloft.js';
import { createFlow, type InWay, type Viewer } from './flow.js';
import { letOut } from './let-out.js';
import { ROADS, askDeck, awayFrom, decksAt, depthOf, floorAt, placeOn } from './plan.js';
import { isInLot, lots, solidsOf } from './lots.js';
import { parkedPool } from './parked.js';
import { addSolids } from './solids.js';
import { layFreeways } from './spans.js';
import { reportDecks } from './us-101.js';

/** From farther than this nobody sees a car on them. */
const FLOWS_M = 900;
const LOOK_S = 0.25;
const HEARD_M = 120;
const BODY_M = 0.42;
/** Whoever has just been run into is left in peace for so long. */
const PEACE_S = 1.6;
/** A tree or a lamp needs so much air, metres. */
const TALL_M = 9.5;

/** On US-101 just south of the decks, in front of whoever comes down from them. */
const isPastSeam = ({ x, z }: { readonly x: number; readonly z: number }): boolean =>
  z > 1636 && z < 1740 && Math.abs(x - 1242) < 24;

export interface Now {
  readonly deltaS: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly headingRad: number;
  readonly speedMps: number;
  readonly onFoot: boolean;
  readonly isFlying: boolean;
  readonly boost: number;
  readonly eye: { readonly x: number; readonly y: number; readonly z: number };
  readonly forwardX: number;
  readonly forwardZ: number;
  /** Their car, and how high it stands. */
  readonly car: { readonly x: number; readonly y: number; readonly z: number; readonly headingRad: number } | null; // prettier-ignore
}

export interface NearFreeway {
  step(now: Now, untilMs: number): void;
  setVisible(isVisible: boolean): void;
  collectMovers(x: number, z: number, radiusM: number, y: number, out: Blocker[]): void;
  dispose(): void;
}

const smooth = (from: number, to: number, at: number): number => {
  const t = Math.min(1, Math.max(0, (at - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Tyres overhead, from the nearest place on the freeway. */
function createHum(mixer: Mixer): { look(x: number, y: number, z: number): void; stop(): void } {
  let loop: ReturnType<Mixer['cueLoop']> | null = null;
  const stop = (): void => {
    loop?.stop();
    loop = null;
  };
  return {
    look(x, y, z): void {
      let least = HEARD_M;
      let [hx, hz] = [0, 0];
      for (const { stations, isMain } of ROADS) {
        if (!isMain) continue;
        for (let i = 0; i < stations.length; i += 2) {
          const at = stations[i];
          if (at === undefined) continue;
          const away = Math.hypot(at.x - x, at.z - z, (at.y - y) * 0.8);
          if (away < least) [least, hx, hz] = [away, at.x, at.z];
        }
      }
      if (least >= HEARD_M) {
        stop();
        return;
      }
      loop ??= mixer.cueLoop('ambTraffic', { at: { x: hx, z: hz }, strength: 1.5, fadeInS: 1 });
      loop.setAt(hx, hz);
    },
    stop,
  };
}

export function* nearFreeway(host: WorldHost): Generator<void, NearFreeway, void> {
  const { budget, materials, mixer, scene } = host;
  const spans = yield* layFreeways(materials.get('landmarks'));
  const [far, near, paper] = spans.meshes;
  budget.addBatched(far.name, far, { triangles: 18_400, instances: 198 }, 'the freeways from afar');
  budget.addBatched(near.name, near, { triangles: 30_000, instances: 20 }, 'the freeways near by');
  budget.addBatched(paper.name, paper, { triangles: 1200, instances: 20 }, 'their signs, fences and murals'); // prettier-ignore
  yield;
  const flow = createFlow(letOut);
  reportDeckCars(flow.cars);
  reportDecks(flow.side);
  yield;
  addSolids(solidsOf(lots()));
  yield;
  const parked = parkedPool();
  yield;
  const cars = yield* deckCars(materials.get('car-body'), materials.get('car-glass'), [
    ...flow.cars,
    ...parked.cars,
  ]);
  const [body, glass] = cars.meshes;
  budget.addBatched(body.name, body, cars.cost, 'cars on the freeways');
  budget.addBatched(
    glass.name,
    glass,
    { triangles: 400, instances: 200 },
    'their glass and shades',
  );
  const all = [far, near, paper, body, glass];
  for (const mesh of all) if (mesh.parent === null) scene.add(mesh);

  const hum = createHum(mixer);
  const deck = askDeck();
  const inWay: InWay[] = [];
  let cleared: SfFurniture | null = null;
  let lookS = 0;
  let peaceS = 0;
  let isNear = false;

  /** Trees and lamps of the city that stand where a deck, a column or a ramp is now. */
  function clear(): void {
    const furniture = streetFurniture();
    if (furniture === null || furniture === cleared) return;
    cleared = furniture;
    const { x, z } = furniture;
    for (let i = 0; i < x.length; i += 1) {
      const [px = 0, pz = 0] = [x[i], z[i]];
      let isBad = false;
      decksAt(
        px,
        pz,
        ({ road, s, y, ground }) => {
          const air = y - depthOf(placeOn(road, s)) - ground;
          isBad ||= air < TALL_M && y > ground - 1;
        },
        1.6,
      );
      if (isBad || isInLot(px, pz)) takeAway(i);
    }
  }

  function gather(now: Now): void {
    inWay.length = 0;
    const add = (
      at: { x: number; y: number; z: number },
      mps: number,
      half: readonly [number, number],
    ): void => {
      // prettier-ignore
      if ((floorAt(at.x, at.z, at.y, deck) === null || deck.y < at.y - 2.5) && !isPastSeam(at)) return; // prettier-ignore
      inWay.push({ x: at.x, y: at.y, z: at.z, halfLongM: half[0], halfWideM: half[1], mps });
    };
    if (now.isFlying) return;
    if (now.onFoot) add(now, 0, [0.4, 0.4]);
    for (const police of policeCars()) add(police, police.speedMps, [2.4, 1]);
    const { car } = now;
    if (car === null) return;
    const isMine = !now.onFoot && Math.hypot(car.x - now.x, car.z - now.z) < 3;
    const along = floorAt(car.x, car.z, car.y, deck);
    const way = along === null ? null : placeOn(along.road, along.s);
    const cos = way === null ? 1 : Math.sin(car.headingRad) * way.hx + Math.cos(car.headingRad) * way.hz; // prettier-ignore
    add(car, isMine ? now.speedMps * cos : 0, Math.abs(cos) > 0.7 ? [2.4, 1] : [1.2, 2.2]);
  }

  return {
    step(now, untilMs): void {
      const { x, y, z, deltaS } = now;
      lookS -= deltaS;
      if (lookS <= 0) {
        lookS = LOOK_S;
        spans.look(now.eye);
        isNear = awayFrom(x, z, FLOWS_M) < FLOWS_M;
        hum.look(x, y, z);
        clear();
        parked.look(x, y, z);
      }
      const night = smooth(0.15, 0.7, CITY_UNIFORMS.night.value);
      spans.light(now.boost * night, night);
      spans.work(x, z, untilMs);
      body.visible = far.visible && isNear;
      glass.visible = body.visible;
      if (!isNear) return;
      gather(now);
      const viewer: Viewer = { x: now.eye.x, y: now.eye.y, z: now.eye.z, forwardX: now.forwardX, forwardZ: now.forwardZ }; // prettier-ignore
      flow.step(deltaS, viewer, inWay);
      cars.draw(now.eye, CITY_UNIFORMS.night.value > 0.3);
      peaceS -= deltaS;
      if (!now.onFoot || now.isFlying || peaceS > 0) return;
      const mps = cars.hitting(x, y, z, BODY_M);
      if (mps === null) return;
      peaceS = PEACE_S;
      host.hurt(Math.round(Math.min(60, Math.max(4, mps * 2))));
      mixer.play('impact1', { gain: 0.6 });
    },
    setVisible(isVisible): void {
      for (const mesh of all) mesh.visible = isVisible;
      if (!isVisible) hum.stop();
    },
    collectMovers(x, z, radiusM, y, out): void {
      if (isNear) cars.collectMovers(x, z, radiusM, y, out);
    },
    dispose(): void {
      hum.stop();
      reportDeckCars([]);
      reportDecks(null);
      for (const mesh of all) {
        budget.remove(mesh.name);
        mesh.removeFromParent();
        mesh.dispose();
      }
      spans.dispose();
    },
  };
}
