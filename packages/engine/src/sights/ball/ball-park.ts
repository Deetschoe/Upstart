/**
 * The ballpark. It is all out of doors, in the city itself: the door in the street only takes
 * somebody through the building to the walk behind the seats, and from there it is steps down to
 * the rail, a gate, and the grass. Whoever flies in over the wall finds the same place.
 */

import type { Mesh } from 'three';

import { PlaceBuilder, type Point } from '../../places/place-builder.js';
import type { StagedPerson, WorldPose } from '../../runtime/world-layer.js';
import type { Blocker } from '../../world/blockers.js';
import { createTasting, type Morsel } from '../bite.js';
import type { Building, Hall, Sight, SightHost, Spot, Step, Yard } from '../scene.js';
import { armThrough, ball, facingOut, meshesOf, meshOf, outlined } from '../shapes.js';
import { createMurmur, playSound } from '../sounds.js';
import { isNear } from '../street-doors.js';
import { BALL_ART, paintBall } from './ball-art.js';
import { createCrowd } from './ball-crowd.js';
import {
  dugout,
  floatKayaks,
  leaveThings,
  lightBoards,
  mowField,
  pitchingMachine,
  putUpFence,
} from './ball-field.js';
import { createBatting, roar } from './ball-game.js';
import {
  BACK,
  DIRT_Y,
  DOOR,
  FIELD_Y,
  floorIn,
  FOOT,
  inStand,
  MOUND,
  onDiamond,
  OPEN,
  rowShare,
  ROWS,
  rowY,
  STAND_COUNT,
  standAt,
  WALK,
  WALK_Y,
  type Flat,
} from './ball-plan.js';
import {
  backWall,
  BLOCKS,
  COUNTER_M,
  railEnds,
  rails,
  rowEnds,
  rows,
  STALLS,
  towardsField,
} from './ball-stands.js';

const COVE: Flat = [2703, 133];
/** Lamps make day of it: nothing in the bowl is ever darker than this share of noon. */
const FLOODLIT = 5.2;
const EVER = 60;

const inCity = ([x, z]: Flat): Flat => [FOOT.x + x, FOOT.z + z];
const floorAt = (x: number, z: number): number | null => {
  const y = floorIn(x - FOOT.x, z - FOOT.z);
  return y === null ? null : FOOT.y + y;
};
const pose = (stand: number, t: number, share: number, turn = 0): WorldPose => {
  const [x, z] = inCity(inStand(stand, t, share));
  return { x, z, headingRad: towardsField(stand, t) + turn };
};
const wall = (points: readonly Flat[], maxY = EVER): Blocker =>
  outlined(facingOut(points.map(inCity)), FOOT.y + maxY);

/** The places of the two dugouts, on the field side of the rail. */
const DUGOUTS = [
  { stand: 9, t: 0.45, long: 11 },
  { stand: 14, t: 0.58, long: 11 },
].map(({ stand, t, long }) => {
  const [p, q] = [inStand(stand, 0, 1), inStand(stand, 1, 1)];
  const along = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const way: Flat = [(q[0] - p[0]) / along, (q[1] - p[1]) / along];
  const middle = inStand(stand, t, 1);
  // Into the field, square to the rail: the next post is on the left of whoever looks at it.
  const into: Flat = [-way[1], way[0]];
  const inside = inStand(stand, t, 1.01);
  const sign = (inside[0] - middle[0]) * into[0] + (inside[1] - middle[1]) * into[1] > 0 ? 1 : -1;
  return { middle, way, into: [into[0] * sign, into[1] * sign] as Flat, long };
});

function solids(isOpenAbove: boolean): Blocker[] {
  const all: Blocker[] = [];
  const closed = (stand: number, near: number, far: number, maxY = EVER): void => {
    all.push(
      wall(
        [
          inStand(stand, 0, near),
          inStand(stand, 1, near),
          inStand(stand, 1, far),
          inStand(stand, 0, far),
        ],
        maxY,
      ),
    );
  };
  for (let stand = 0; stand < STAND_COUNT; stand += 1) {
    if (stand < OPEN.from || stand >= OPEN.to) {
      // Somebody who comes down on the outfield seats from the sky is not to be inside a wall.
      closed(stand, 1.006, isOpenAbove ? 0.975 : 0, isOpenAbove ? 3.6 : EVER);
      continue;
    }
    closed(stand, BACK + 0.002, isOpenAbove ? BACK - 0.01 : 0, isOpenAbove ? 17 : EVER);
    const [t0, t1] = railEnds(stand);
    all.push(
      wall(
        [
          inStand(stand, t0, 1.002),
          inStand(stand, t1, 1.002),
          inStand(stand, t1, 0.994),
          inStand(stand, t0, 0.994),
        ],
        isOpenAbove ? 2.9 : EVER,
      ),
    );
  }
  for (const post of [OPEN.from, OPEN.to]) {
    const inner = post === OPEN.from ? 0 : 1;
    const stand = post === OPEN.from ? post : post - 1;
    const off = inner === 0 ? -0.02 : 1.02;
    all.push(
      wall([
        inStand(stand, inner, 1),
        inStand(stand, off, 1),
        inStand(stand, off, BACK - 0.01),
        inStand(stand, inner, BACK - 0.01),
      ]),
    );
  }
  // Rows of seats: one walks between them on the aisles.
  for (const block of BLOCKS) {
    const [low, high] = [rowShare(0.25), rowShare(ROWS - 0.12)];
    const [a, c] = rowEnds(block, low);
    const [d, e] = rowEnds(block, high);
    all.push(
      wall(
        [
          inStand(block.stand, a, low),
          inStand(block.stand, c, low),
          inStand(block.stand, e, high),
          inStand(block.stand, d, high),
        ],
        isOpenAbove ? 2 : EVER,
      ),
    );
  }
  for (const { middle, way, into, long } of DUGOUTS) {
    const corner = (s: number, out: number): Flat => [
      middle[0] + way[0] * s + into[0] * out,
      middle[1] + way[1] * s + into[1] * out,
    ];
    const w = long / 2 + 0.1;
    all.push(wall([corner(-w, 0), corner(w, 0), corner(w, 2.6), corner(-w, 2.6)], 3.4));
  }
  const square = ([x, z]: Flat, r: number, maxY: number): Blocker =>
    wall(
      [
        [x - r, z - r],
        [x + r, z - r],
        [x + r, z + r],
        [x - r, z + r],
      ],
      maxY,
    );
  all.push(square(MOUND, 0.45, 2.8));
  for (const { stand, t } of STALLS) {
    const yaw = towardsField(stand, t);
    const [x, z] = inStand(stand, t, BACK + 0.004);
    const [s, k] = [Math.sin(yaw), Math.cos(yaw)];
    const at = (side: number, out: number): Flat => [
      x + k * side + s * out,
      z - s * side + k * out,
    ];
    all.push(
      wall([at(-1.8, 0), at(1.8, 0), at(1.8, COUNTER_M + 0.36), at(-1.8, COUNTER_M + 0.36)]),
    );
  }
  return all;
}

const isOpen = (x: number, y: number, z: number): boolean => {
  const floor = floorAt(x, z);
  if (floor === null || y < floor + 0.22) return false;
  const seat = standAt(x - FOOT.x, z - FOOT.z);
  if (seat === null) return true;
  if (seat.share < BACK + 0.008) return y > floor;
  // Under the roof over the walk.
  return seat.share > WALK - 0.02 || y < FOOT.y + WALK_Y + 4.6;
};

const fries = (): Morsel => {
  const b = new PlaceBuilder();
  b.tin(0, -0.07, 0, 0.045, 0.07, 0.12, { hex: 0xd9502f }, { sides: 6, top: null });
  for (let i = 0; i < 9; i += 1) {
    const [x, z] = [((i % 3) - 1) * 0.032, (Math.floor(i / 3) - 1) * 0.032];
    b.box(x, 0, z, 0.016, 0.1 + ((i * 5) % 4) * 0.014, 0.016, {
      hex: i % 2 === 0 ? 0xf0c24c : 0xe0a83a,
    });
  }
  return { shape: b.build(), crumbs: 0xf0c24c, how: 'bite' };
};
const dog = (): Morsel => {
  const b = new PlaceBuilder();
  ball(b, 0, 0, 0, [0.045, 0.04, 0.12], { hex: 0xd9a05a }, 8, 5);
  ball(b, 0, 0.025, 0, [0.022, 0.024, 0.14], { hex: 0xa8432a }, 6, 5);
  return { shape: b.build(), crumbs: 0xd9a05a, how: 'bite' };
};
const cup = (): Morsel => {
  const b = new PlaceBuilder();
  b.tin(0, -0.06, 0, 0.035, 0.05, 0.13, { hex: 0xf4f1e8 }, { sides: 8, top: { hex: 0x4a2a1a } });
  return { shape: b.build(), crumbs: 0x4a2a1a, how: 'sip' };
};
const TASTES = [
  { prompt: 'to try the fries', make: fries },
  { prompt: 'to try a hill dog', make: dog },
  { prompt: 'to warm your hands', make: cup },
] as const;

const EXIT = ((): { x: number; z: number; headingRad: number } => {
  const [x, z] = inCity(inStand(DOOR.stand, DOOR.t, BACK + 0.002));
  return { x, z, headingRad: towardsField(DOOR.stand, DOOR.t) + Math.PI };
})();
const LANDING: WorldPose = ((): WorldPose => {
  const back = EXIT.headingRad + Math.PI;
  return {
    x: EXIT.x + Math.sin(back) * 2.1,
    z: EXIT.z + Math.cos(back) * 2.1,
    headingRad: back,
    lookRad: back,
  };
})();
/** On the street side of the wall, under the first arches. */
const GATE = Object.freeze({
  x: FOOT.x - 97.03,
  z: FOOT.z - 40.03,
  headingRad: Math.atan2(-Math.SQRT1_2, -Math.SQRT1_2),
});

export function ballPark(sight: SightHost): Sight {
  const { host } = sight;
  let yard: (Yard & { readonly offerIn: (now: Readonly<Step>) => Spot | null }) | null = null;

  function* outside(night: boolean): Building<Yard> {
    const lit: { light(boost: number, warmth: number): void }[] = [];
    const meshes: Mesh[] = [];
    const keep = (name: string, b: PlaceBuilder): void => {
      const built = b.finish();
      lit.push(built);
      meshes.push(...meshesOf(host, `sight-ball-${name}`, built, FOOT));
    };
    /** Everything there stands in the light of the lamps. */
    function* floodlit(
      b: PlaceBuilder,
      parts: readonly Generator<void, void, void>[],
    ): Building<void> {
      for (const part of parts) {
        for (let isDone = false; !isDone;) {
          b.shining(() => {
            isDone = part.next().done === true;
          });
          yield;
        }
      }
    }
    const seats = new PlaceBuilder();
    yield* floodlit(seats, [rows(seats), backWall(seats, night)]);
    seats.shining(() => {
      rails(seats);
    });
    yield;
    keep('seats', seats);
    yield;
    const field = new PlaceBuilder();
    yield* floodlit(field, [mowField(field), leaveThings(field)]);
    field.shining(() => {
      putUpFence(field);
      for (const { middle, into, long } of DUGOUTS) {
        field.at(middle[0], FIELD_Y, middle[1], Math.atan2(into[0], into[1]), () => {
          dugout(field, long);
        });
      }
      const home = onDiamond(0, 0);
      field.at(
        MOUND[0],
        DIRT_Y + 0.24,
        MOUND[1],
        Math.atan2(home[0] - MOUND[0], home[1] - MOUND[1]),
        () => {
          pitchingMachine(field);
        },
      );
    });
    lightBoards(field, night);
    yield;
    keep('field', field);
    yield;
    const crowd = yield* createCrowd(host);
    meshes.push(crowd.mesh);
    yield;
    const water = new PlaceBuilder();
    floatKayaks(water);
    const kayaks = meshOf(host, 'sight-ball-kayaks', water.build(), {
      x: COVE[0],
      y: 0,
      z: COVE[1],
    });
    meshes.push(kayaks);
    const batting = createBatting(sight, crowd);
    const tasting = createTasting(host, 'sight-ball');
    meshes.push(...batting.meshes, ...tasting.meshes);
    yield;
    const thin = solids(true);
    const hum = createMurmur(host.mixer, [
      ['ambTerminal', 0.5],
      ['ambPark', 0.25],
    ]);
    let boost = 0;
    let last: Step | null = null;
    const wave: Spot = {
      prompt: 'to start a wave',
      run(): void {
        if (last === null) return;
        crowd.wave(last.x - FOOT.x, last.z - FOOT.z);
        playSound(host.mixer, roar(), 0.34);
        host.mixer.cue('applause', { strength: 0.5, delayS: 3.2 });
      },
    };
    const tastes = STALLS.map(({ stand, t }, i) => {
      const yaw = towardsField(stand, t);
      const [x, z] = inCity(inStand(stand, t, BACK + 0.004));
      const at = (out: number): Flat => [x + Math.sin(yaw) * out, z + Math.cos(yaw) * out];
      const { prompt, make } = TASTES[i] ?? TASTES[0];
      const morsel = make();
      const [cx, cz] = at(COUNTER_M);
      const from: Point = [cx, FOOT.y + WALK_Y + 1.16, cz];
      const spot: Spot = {
        prompt,
        run(): void {
          tasting.start(morsel, from);
        },
      };
      return { stand: at(COUNTER_M + 1), spot };
    });
    const leaveIt: Spot = {
      prompt: 'to go outside',
      run(): void {
        sight.go({
          hall: null,
          to: {
            x: GATE.x + Math.sin(GATE.headingRad) * 1.6,
            z: GATE.z + Math.cos(GATE.headingRad) * 1.6,
            headingRad: GATE.headingRad,
            lookRad: GATE.headingRad,
          },
        });
      },
    };
    const offerIn = (now: Readonly<Step>): Spot | null => {
      const atBat = batting.offer(now);
      if (atBat !== null || batting.isUp || tasting.busy) return atBat;
      const near = tastes.find(({ stand: [x, z] }) => Math.hypot(x - now.x, z - now.z) < 1.5);
      if (near !== undefined) return near.spot;
      const seat = standAt(now.x - FOOT.x, now.z - FOOT.z);
      const isAmong =
        seat !== null && seat.stand >= OPEN.from && seat.stand < OPEN.to && seat.share > BACK;
      return isAmong && !crowd.isWaving ? wave : null;
    };
    yard = {
      meshes,
      get inSeat() {
        return batting.isWatching;
      },
      // Not while he waits for the pitch: a layer that is busy gets no button to swing with.
      get busy() {
        return batting.isWatching;
      },
      landAt: floorAt,
      surfaceAt(x, z) {
        const [px, pz] = [x - FOOT.x, z - FOOT.z];
        if (floorIn(px, pz) === null) return null;
        return standAt(px, pz) === null ? 'yard' : 'pavement';
      },
      collectBlockers(x, z, radiusM, out): void {
        if (Math.hypot(x - FOOT.x, z - FOOT.z) > 170) return;
        for (const one of thin) if (isNear(one, x, z, radiusM)) out.push(one);
      },
      offerIn,
      offer(now): Spot | null {
        if (Math.hypot(now.x - EXIT.x, now.z - EXIT.z) < 1.6) return leaveIt;
        return offerIn(now);
      },
      step(now): void {
        last = last === null ? { ...now } : Object.assign(last, now);
        const wanted = Math.min(FLOODLIT, now.boost);
        if (Math.abs(boost - wanted) > 0.04) {
          boost = wanted;
          // The night the lamps have to work against is blue.
          const warmth = 0.24 * Math.min(1, (boost - 1) / 2);
          for (const one of lit) one.light(boost, warmth);
          crowd.light(boost);
        }
        const isBy = Math.hypot(now.x - FOOT.x, now.z - FOOT.z) < 120;
        if (isBy) hum.start();
        else hum.stop();
        kayaks.position.y = Math.sin(now.elapsedS * 1.1) * 0.07;
        kayaks.rotation.z = Math.sin(now.elapsedS * 0.8) * 0.012;
        crowd.step(now.deltaS);
        tasting.step(now);
        batting.step(now);
      },
      leave(): void {
        hum.stop();
        batting.stop();
        tasting.stop();
      },
    };
    return yard;
  }

  function* bowl(): Building<Hall> {
    const blockers = solids(false);
    yield;
    const people: StagedPerson[] = [
      ...STALLS.map(({ stand, t }, i): StagedPerson => {
        const yaw = towardsField(stand, t);
        const [x, z] = inCity(inStand(stand, t, BACK + 0.004));
        return {
          id: (['vinylSeller', 'plantDealer', 'newcomer'] as const)[i] ?? 'newcomer',
          at: { x: x + Math.sin(yaw) * 0.95, z: z + Math.cos(yaw) * 0.95, headingRad: yaw },
          y: FOOT.y + WALK_Y,
          serves: true,
          says: [
            [
              'Garlic. You will smell of it on Monday.',
              'Hill dogs, uphill both ways.',
              'July. You will want the hot chocolate.',
            ][i] ?? '',
          ],
        };
      }),
      {
        id: 'tourist',
        at: pose(10, 0.93, WALK - 0.02),
        y: FOOT.y + WALK_Y,
        says: ['Why are there boats behind the wall?', 'Oh. Nice.'],
      },
      {
        id: 'nimby',
        at: pose(11, 0.12, rowShare(9.66)),
        y: FOOT.y + rowY(9),
        seated: true,
        says: ['I voted against this ballpark. I have a season ticket.'],
      },
      {
        id: 'optimist',
        at: { ...pose(10, 0.35, 1.05, Math.PI), headingRad: towardsField(10, 0.35) },
        y: FOOT.y + FIELD_Y,
        says: ['Swing when it is over the plate. Then watch the water.'],
      },
    ];
    return {
      meshes: [],
      people,
      light: null,
      farM: 0,
      room: {
        id: 'ball-park',
        floorAt,
        blockers,
        armClear: (from, to) => armThrough(from, to, isOpen),
      },
      exits: [{ ...EXIT, door: 0 }],
      get inSeat() {
        return yard?.inSeat === true;
      },
      get busy() {
        return yard?.busy === true;
      },
      offer: (now) => yard?.offerIn(now) ?? null,
      leave(): void {
        yard?.leave?.();
      },
    };
  }

  return {
    doors: [
      {
        ...GATE,
        name: 'the ballpark',
        hex: 0x1f5a63,
        sign: BALL_ART.name,
        mark: BALL_ART.mark,
        view: BALL_ART.view,
        way: { hall: 'bowl', to: LANDING, y: FOOT.y + WALK_Y },
      },
    ],
    paint: () => paintBall(sight.picture),
    yard: outside,
    halls: { bowl },
  };
}
