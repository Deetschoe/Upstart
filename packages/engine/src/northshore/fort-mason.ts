/** Fort Mason Center and the meadow above it, as one of the famous places. */

import type { Mesh } from 'three';

import { PlaceBuilder } from '../places/place-builder.js';
import { createGulls } from '../sights/gulls.js';
import type { Building, Sight, SightDoor, SightHost, Spot, Yard } from '../sights/scene.js';
import { layOut, meshesOf, type Origin } from '../sights/shapes.js';
import { isNear } from '../sights/street-doors.js';
import { createCrowd } from '../wharf/crowd.js';
import { turnedBy } from '../wharf/decking.js';
import { createLively } from '../wharf/lively.js';
import { inPieces } from '../wharf/pieces.js';
import { isInWater, wayOut } from '../wharf/shore.js';
import type { Blocker } from '../world/blockers.js';
import { flagsOverPort, PORT_GULLS, PORT_ROLES } from './company.js';
import { foundersHall } from './founders-hall.js';
import { MEADOW_POLE, meadowSolids, raiseMeadow, stairFloor } from './meadow.js';
import { ART, paintNorth } from './north-art.js';
import { dockTop, portSolids, raisePort, TRUCK_SPOTS } from './port.js';
import { FOUNDERS_DOOR, PORT, PORT_YARD, QUAY_Y, WATER_Y } from './shore-plan.js';

const HERE: Origin = Object.freeze({ x: PORT.x, y: QUAY_Y, z: PORT.z });
const HALL_Y = -400;
const WET_Y = WATER_Y - 0.15;
/** What the survey says of the lawn, for as long as the ground itself is still on its way. */
const LAWN_Y = 20;
const AT_WINDOW_M = 2.1;
const DISHES = Object.freeze([
  ['a taco', 5],
  ['noodles', 9],
  ['a burger', 11],
  ['an ice cream', 6],
] as const);

/** Whether a point is inside the outline of the yard, piers and all. */
function isOnQuay(x: number, z: number): boolean {
  let isIn = false;
  PORT_YARD.forEach(([ax, az], i) => {
    const [bx, bz] = PORT_YARD[(i + 1) % PORT_YARD.length] ?? [ax, az];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) isIn = !isIn;
  });
  return isIn;
}

function* yard({ host }: SightHost, night: boolean): Building<Yard> {
  const laid = layOut(HERE, PORT.yawRad);
  const ground = (x: number, z: number): number => {
    const y = host.groundAt(x, z);
    return y > 5 && y < 40 ? y : LAWN_Y;
  };
  /** How far the ground is above the quay, on the axes of the port. */
  const rise = (x: number, z: number): number => {
    const y = host.groundAt(...laid.out(x, z));
    return y > QUAY_Y && y < 40 ? y - QUAY_Y : 0;
  };
  const b = new PlaceBuilder();
  yield* turnedBy(b, [0, 0, 0], PORT.yawRad, raisePort(b, night, rise));
  b.at(-HERE.x, -HERE.y, -HERE.z, 0, () => {
    raiseMeadow(b, ground);
  });
  const built = b.finish();
  yield;
  /** Those who stand on a pier do not see the lot, nor the other way round. */
  const partOf = (x: number, _y: number, z: number): number => {
    const [px, pz] = laid.into(x + HERE.x, z + HERE.z);
    if (z > 28 && x > 40) return 4;
    if (pz > 85) return px > 40 ? 3 : px > -40 ? 2 : 1;
    return px > 34 ? 5 : 0;
  };
  const meshes: Mesh[] = [];
  for (const one of meshesOf(host, 'fort-mason', built, HERE)) {
    one.receiveShadow = true;
    const pieces = inPieces(one, partOf);
    for (const piece of pieces) piece.receiveShadow = true;
    meshes.push(...pieces);
    yield;
  }
  const crowd = yield* createCrowd(
    host,
    'fort-mason-people',
    HERE,
    laid,
    PORT_ROLES,
    undefined,
    undefined,
    'fort',
  );
  yield;
  const flagY = ground(MEADOW_POLE.x, MEADOW_POLE.z) + 12.9;
  const lively = createLively(host, 'fort-mason-lively', HERE, {
    flags: [
      ...flagsOverPort(laid, rise),
      { x: MEADOW_POLE.x, y: flagY, z: MEADOW_POLE.z, wide: 3, high: 1.7, hexes: [0xe0a52c, 0xf6f1e4, 0x2f7f86] }, // prettier-ignore
    ],
    pots: TRUCK_SPOTS.slice(0, 2).map(({ x, z }) => {
      const [wx, wz] = laid.out(x, z);
      return { x: wx, y: QUAY_Y + 3.5, z: wz };
    }),
    juggler: null,
    hung: [],
  });
  const gulls = createGulls(host, 'fort-mason-gulls', HERE, PORT_GULLS);
  yield;
  const solids: readonly Blocker[] = [...portSolids(laid, rise), ...meadowSolids(ground)];

  let feetY = QUAY_Y;
  let boosted = 1;
  let water: ReturnType<typeof host.mixer.cueLoop> | null = null;
  let climbS = 0;
  let climb: ReturnType<typeof wayOut> = null;
  const hush = (): void => {
    water?.stop(0.8);
    water = null;
  };
  const out: Spot = {
    prompt: 'to climb out',
    run: () => {
      if (climb === null) return;
      host.movePlayer(climb.to, climb.y);
      host.mixer.cue('splash', { strength: 0.6, rate: 1.3 });
      climb = null;
    },
  };
  const meals = TRUCK_SPOTS.map(({ x, z, yaw }, i) => {
    const [what, dollars] = DISHES[i % DISHES.length] ?? DISHES[0];
    const [wx, wz] = laid.out(x + Math.sin(yaw) * 2.4, z + Math.cos(yaw) * 2.4);
    const spot: Spot = {
      prompt: `to buy ${what}, $${String(dollars)}`,
      run: () => {
        if (host.inventory.full || !host.wallet.spend(dollars)) {
          host.mixer.cue('refused');
          return;
        }
        host.inventory.add('food');
        host.mixer.cue('till');
        host.mixer.cue('bagged', { delayS: 0.5 });
      },
    };
    return { x: wx, z: wz, spot };
  });

  const landAt = (x: number, z: number): number | null => {
    const up = stairFloor(x, z);
    if (up !== null) return up;
    const [px, pz] = laid.into(x, z);
    if (!isOnQuay(px, pz)) return null;
    const top = dockTop(px, pz, feetY - QUAY_Y);
    if (top !== null) return QUAY_Y + top;
    // The lot is the ground of the city. Only out on the piers is the deck ours.
    return pz > 86 ? QUAY_Y : null;
  };
  const dryAt = (x: number, z: number): number | null =>
    landAt(x, z) ?? host.pavementAt?.(x, z, QUAY_Y) ?? null;

  return {
    meshes: [...meshes, ...crowd.meshes, ...lively.meshes, gulls.mesh],
    landAt,
    surfaceAt: (x, z) => (landAt(x, z) === null ? null : 'pavement'),
    collectBlockers(x, z, radiusM, into): void {
      for (const one of solids) if (isNear(one, x, z, radiusM)) into.push(one);
      crowd.collectBlockers(x, z, radiusM, into);
    },
    offer(now): Spot | null {
      if (climb !== null) return out;
      for (const one of meals)
        if (Math.hypot(one.x - now.x, one.z - now.z) < AT_WINDOW_M) return one.spot;
      return null;
    },
    step(now): void {
      feetY = now.y;
      climbS -= now.deltaS;
      if (climbS <= 0) {
        climbS = 0.25;
        climb = isInWater(now.y, WET_Y) ? wayOut(dryAt, now.x, now.z) : null;
        const [px, pz] = laid.into(now.x, now.z);
        if (isOnQuay(px, pz) && pz > 40) water ??= host.mixer.cueLoop('ambWater', { fadeInS: 1 });
        else hush();
      }
      crowd.step(now);
      lively.step(now);
      gulls.step(now);
      if (Math.abs(now.boost - boosted) > 0.04) {
        boosted = now.boost;
        built.light(boosted);
      }
    },
    leave: hush,
  };
}

export function fortMason(sight: SightHost): Sight {
  const laid = layOut(HERE, PORT.yawRad);
  const [x, z] = laid.out(FOUNDERS_DOOR.x, FOUNDERS_DOOR.z);
  const hall: Origin = { x, y: HALL_Y, z };
  const doors: readonly SightDoor[] = [
    {
      x,
      z,
      headingRad: PORT.yawRad - Math.PI / 2,
      name: 'Founders, Inc.',
      hex: 0xffb84d,
      sign: ART.founders,
      mark: ART.mark,
      view: ART.view,
      groundY: QUAY_Y,
      way: {
        hall: 'founders',
        to: { x: hall.x, z: hall.z + 1, headingRad: 0, lookRad: 0 },
        y: HALL_Y,
      },
    },
  ];
  return {
    doors,
    paint: () => paintNorth(sight.picture),
    yard: (night) => yard(sight, night),
    isLitByNight: true,
    halls: { founders: (night) => foundersHall(sight, hall, night) },
  };
}
