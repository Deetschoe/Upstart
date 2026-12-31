/** Pier 39 and Fisherman's Wharf, as one of the famous places: `layers/sights-layer.ts` runs it. */

import type { Mesh } from 'three';

import { PlaceBuilder } from '../places/place-builder.js';
import { createGulls } from '../sights/gulls.js';
import type { Building, Sight, SightDoor, SightHost, Spot, Step, Yard } from '../sights/scene.js';
import { layOut, meshesOf, solid, type Origin } from '../sights/shapes.js';
import { isNear } from '../sights/street-doors.js';
import type { Blocker } from '../world/blockers.js';
import { arcadeHall } from './arcade.js';
import { CARS_HUNG, createBigWheel, standWheel } from './big-wheel.js';
import { createCarousel } from './carousel.js';
import { flagsOn, GULLS, PIER_ROLES, POLE_SPOTS, raisePoles } from './company.js';
import { createCrowd, type Role } from './crowd.js';
import { turnedBy } from './decking.js';
import { addPiles } from './lion-floats.js';
import { createLions, HAULOUT } from './lions.js';
import { createLively } from './lively.js';
import { buildMarina, dockAt, GANGWAYS } from './marina.js';
import { arcadeFoot, pier45Solids, raisePier45 } from './pier45.js';
import { inPieces } from './pieces.js';
import { isInWater, wayOut } from './shore.js';
import {
  ARCH_FLAG,
  createStalls,
  POTS,
  raiseStreet,
  STREET_ROLES,
  streetSolids,
} from './street.js';
import { playKey, tuneStairs } from './piano.js';
import { pierFloor, STAGE, STAIRS, STEPS } from './village-plan.js';
import { deckRails, pierSolids, raiseVillage } from './village.js';
import { ART, paintWharf } from './wharf-art.js';
import {
  CAROUSEL,
  DECK_Y,
  isWithin,
  PIER,
  PIER_41,
  PIER_43,
  PIER_45,
  SHORE_Y,
  STANDS,
  WATER_Y,
} from './wharf-plan.js';

/** Everything along the street is built round here. */
const STREET: Origin = Object.freeze({ x: 480, y: WATER_Y, z: -3400 });
const PLANKS: Origin = Object.freeze({ x: PIER.x, y: DECK_Y, z: PIER.z });
/** Feet this low are wet: the bed of the bay is 0.35 m down, and whoever wades stands on it. */
const WET_Y = WATER_Y - 0.15;
const HALL_Y = -400;
/** The pier is drawn in lengths of so many metres. */
const LENGTH_M = 75;
/** Whoever walks farther than this up and down is drawn with others who do. */
const FAR_WALK_M = 90;
/** Sound carries over water: a horn on the street along the piers wakes the floats. */
const HORN_WAKES_M = 120;
/** The white keys, for stairs that are a keyboard. */
const SCALE = Object.freeze([0, 2, 4, 5, 7, 9, 11]);

/** The room over the counter of a crab stand: the pots, the claws in them and the loaves. */
const GOODS = Object.freeze({ out: 0, deep: 0.85, up: 1.3, high: 0.42, seenM: 130 });

/** Which visitors are drawn together: those near the street, those near the end, those who walk. */
function companyOf({ path }: Role): number {
  const along = path.map(([, z]) => z);
  const [from, to] = [Math.min(...along), Math.max(...along)];
  if (to - from > FAR_WALK_M) return 2;
  return (from + to) / 2 < 2 * LENGTH_M ? 0 : 1;
}

function* yard(sight: SightHost, night: boolean): Building<Yard> {
  const { host } = sight;
  const lions = yield* createLions(sight);
  const pier = layOut(PLANKS, PIER.yawRad);
  const rails = deckRails(GANGWAYS.map(([x, z]) => pier.into(x, z)));

  const village = new PlaceBuilder();
  yield* turnedBy(village, [0, 0, 0], PIER.yawRad, raiseVillage(village, night, rails));
  village.at(0, 0, 0, PIER.yawRad, () => {
    raisePoles(village);
  });
  const villageBuilt = village.finish();
  yield;

  const marina = yield* buildMarina(host, 'wharf-boats', STREET);
  addPiles(marina.docks, STREET);
  const groundBuilt = marina.docks.finish();
  yield;

  const street = new PlaceBuilder();
  yield* raiseStreet(street, STREET, night);
  standWheel(street, STREET);
  const streetBuilt = street.finish();
  yield;
  const quay = new PlaceBuilder();
  yield* raisePier45(quay, STREET);
  const quayBuilt = quay.finish();
  yield;

  const [hx, hz] = pier.out(CAROUSEL.x, CAROUSEL.z);
  const carousel = yield* createCarousel(host, 'wharf-carousel', { x: hx, y: DECK_Y, z: hz });
  const bigWheel = yield* createBigWheel(host, 'wharf-wheel');
  yield;
  const onPier = yield* createCrowd(host, 'wharf-visitors', PLANKS, pier, PIER_ROLES, companyOf);
  const here: Origin = { x: STREET.x, y: SHORE_Y, z: STREET.z };
  const inStreet = yield* createCrowd(
    host,
    'wharf-street-people',
    here,
    layOut({ x: 0, y: SHORE_Y, z: 0 }, 0),
    STREET_ROLES,
  );
  yield;
  // His hands are before him, on the side of his public.
  const [jx, jz] = pier.out(STAGE.x, STAGE.z - 0.36);
  tuneStairs();
  const lively = createLively(host, 'wharf-lively', STREET, {
    flags: [
      ...flagsOn(pier.out, DECK_Y),
      { ...ARCH_FLAG, wide: 2.8, high: 1.7, hexes: [0x23457a, 0xf6f1e4, 0x23457a] },
    ],
    pots: POTS,
    juggler: { x: jx, y: DECK_Y + 1.12, z: jz },
    hung: CARS_HUNG,
  });
  yield;
  const gulls = createGulls(host, 'wharf-gulls', HAULOUT, GULLS);
  yield;

  const lit = [villageBuilt, streetBuilt, quayBuilt];
  /** East of the pier is one marina, west of it the other. */
  const sideOf = (x: number, _y: number, z: number): number =>
    pier.into(x + STREET.x, z + STREET.z)[0] < 0 ? 0 : 1;
  const alongPier = (x: number, _y: number, z: number): number =>
    Math.min(3, Math.max(0, Math.floor(pier.into(x + PLANKS.x, z + PLANKS.z)[1] / LENGTH_M)));
  /** What lies on the counters of the crab stands is a mesh by itself, for it is small. */
  const isGoods = (x: number, y: number, z: number): boolean =>
    Math.abs(x + STREET.x - STANDS.x - GOODS.out) < GOODS.deep &&
    Math.abs(y + STREET.y - SHORE_Y - GOODS.up) < GOODS.high &&
    STANDS.at.some((at) => Math.abs(z + STREET.z - at) < STANDS.wide / 2);
  const [streetBody, ...streetArt] = meshesOf(host, 'wharf-street', streetBuilt, STREET);
  const streetPieces =
    streetBody === undefined ? [] : inPieces(streetBody, (x, y, z) => (isGoods(x, y, z) ? 1 : 0));
  const goods = streetPieces[1];
  const streetMeshes = [...streetPieces, ...streetArt];
  const buildings = [
    ...meshesOf(host, 'wharf-village', villageBuilt, PLANKS).flatMap((one) =>
      inPieces(one, alongPier),
    ),
    ...streetMeshes,
    ...meshesOf(host, 'wharf-quay', quayBuilt, STREET),
  ];
  yield;
  const ground = meshesOf(host, 'wharf-ground', groundBuilt, STREET).flatMap((one) =>
    inPieces(one, sideOf),
  );
  const boats = inPieces(marina.boats, sideOf);
  yield;
  for (const mesh of [...buildings, ...ground]) mesh.receiveShadow = true;
  const meshes: Mesh[] = [
    ...lions.meshes,
    ...buildings,
    ...ground,
    ...boats,
    ...carousel.meshes,
    ...bigWheel.meshes,
    ...onPier.meshes,
    ...inStreet.meshes,
    ...lively.meshes,
    gulls.mesh,
  ];

  const solids = pierSolids(pier, rails);
  const street45: readonly Blocker[] = [...streetSolids(), ...pier45Solids()];
  const poles = POLE_SPOTS.map(([x, z]) => {
    const [wx, wz] = pier.out(x, z);
    return solid(PLANKS, wx - PLANKS.x, wz - PLANKS.z, 0.2, 0.2, 6);
  });
  const stalls = createStalls(host);
  let feetY = DECK_Y;
  let boosted = 1;
  let water: ReturnType<typeof host.mixer.cueLoop> | null = null;
  const hush = (): void => {
    water?.stop(0.8);
    water = null;
  };
  let key = -1;
  let heard = 0;
  let climb: {
    readonly to: { x: number; z: number; headingRad: number };
    readonly y: number;
  } | null = null;
  let climbS = 0;
  const out: Spot = {
    prompt: 'to climb out',
    run: () => {
      if (climb === null) return;
      host.movePlayer(climb.to, climb.y);
      host.mixer.cue('splash', { strength: 0.6, rate: 1.3 });
      climb = null;
    },
  };

  const landAt = (x: number, z: number): number | null => {
    const [px, pz] = pier.into(x, z);
    const up = pierFloor(px, pz, feetY - DECK_Y);
    if (up !== null) return DECK_Y + up;
    const low = lions.landAt(x, z) ?? dockAt(x, z);
    if (low !== null) return low;
    if (isWithin(PIER_41, x, z) || isWithin(PIER_43, x, z) || isWithin(PIER_45, x, z))
      return SHORE_Y;
    return null;
  };

  /** The same, and the shore round it, which is the city's: walls to climb and streets to stand on. */
  const dryAt = (x: number, z: number): number | null =>
    landAt(x, z) ?? host.pavementAt?.(x, z, SHORE_Y) ?? null;

  /** The first stairs are the keys of a piano, and every one of them is in tune. */
  function playStairs(now: Readonly<Step>): void {
    const [stairs] = STAIRS;
    const [px, pz] = pier.into(now.x, now.z);
    const isOn =
      stairs !== undefined &&
      px > stairs.x0 &&
      px < stairs.x1 &&
      pz > stairs.z0 &&
      pz < stairs.z1 &&
      now.y > DECK_Y + 0.05;
    const next = isOn ? Math.floor(((pz - stairs.z0) / (stairs.z1 - stairs.z0)) * STEPS) : -1;
    if (next >= 0 && next !== key) {
      playKey(host.mixer, 48 + (SCALE[next % 7] ?? 0) + Math.floor(next / 7) * 12);
    }
    key = next;
  }

  return {
    meshes,
    landAt,
    surfaceAt: (x, z) => (landAt(x, z) === null ? null : 'pavement'),
    collectBlockers(x, z, radiusM, into): void {
      const add = (list: readonly Blocker[]): void => {
        for (const one of list) if (isNear(one, x, z, radiusM)) into.push(one);
      };
      add(solids.always);
      // Lower than the top of what stands under the stairs, or it would stop whoever climbs them.
      add(feetY > DECK_Y + 1.8 ? solids.above : solids.below);
      add(street45);
      add(poles);
      add([carousel.solid]);
      onPier.collectBlockers(x, z, radiusM, into);
      inStreet.collectBlockers(x, z, radiusM, into);
    },
    get inSeat(): boolean {
      return carousel.isRidden || bigWheel.isRidden;
    },
    offer: (now) =>
      climb !== null ? out : (carousel.offer(now) ?? bigWheel.offer(now) ?? stalls(now)),
    hear: (x, z) => lions.herd.startle(x, z, HORN_WAKES_M),
    step(now): void {
      feetY = now.y;
      climbS -= now.deltaS;
      if (climbS <= 0) {
        climbS = 0.2;
        climb = isInWater(now.y, WET_Y) ? wayOut(dryAt, now.x, now.z) : null;
        if (landAt(now.x, now.z) !== null) water ??= host.mixer.cueLoop('ambWater', { fadeInS: 1 });
        else hush();
      }
      if (goods !== undefined) {
        const { x, z } = now.camera.position;
        goods.visible = Math.hypot(x - STANDS.x, z - (STANDS.at[0] ?? 0)) < GOODS.seenM;
      }
      lions.step(now);
      // Somebody always finds it funny when one goes in.
      if (lions.funny > heard) {
        heard = lions.funny;
        onPier.laugh(lions.funnyAt.x, lions.funnyAt.z);
      }
      marina.step(now);
      carousel.step(now);
      bigWheel.step(now);
      onPier.step(now);
      inStreet.step(now);
      lively.step(now);
      gulls.step(now);
      playStairs(now);
      if (Math.abs(now.boost - boosted) > 0.04) {
        boosted = now.boost;
        for (const one of lit) one.light(boosted);
      }
    },
    leave(): void {
      carousel.stop();
      bigWheel.stop();
      hush();
    },
  };
}

export function wharf(sight: SightHost): Sight {
  const foot = arcadeFoot();
  const hall: Origin = { x: foot.x, y: HALL_Y, z: foot.z };
  const doors: readonly SightDoor[] = [
    {
      ...foot,
      name: 'the arcade',
      hex: 0x8c3a2e,
      sign: ART.arcade,
      mark: ART.mark,
      view: ART.view,
      groundY: SHORE_Y,
      way: {
        hall: 'arcade',
        to: { x: hall.x, z: hall.z + 1, headingRad: 0, lookRad: 0 },
        y: HALL_Y,
      },
    },
  ];
  return {
    doors,
    paint: () => paintWharf(sight.picture),
    yard: (night) => yard(sight, night),
    halls: { arcade: (night) => arcadeHall(sight, hall, night) },
  };
}
