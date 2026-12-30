/**
 * The cars on the freeways: hundreds, on all of the decks at once, from where a road comes
 * up to where it goes down again. Whoever reaches an end is away until another end has room for
 * another car.
 *
 * They keep to a lane, take a ramp now and then, let each other in where two roads become one, and
 * stop for whatever is in their way. Only numbers here, `./cars.ts` draws them.
 */

import { VEHICLES, type VehicleKind } from '../traffic/vehicles.js';
import { OVER_BAY } from './over-bay.js';
import { EDGE, ROADS, askSpot, decksAt, placeOn, placeOnto, type Road } from './plan.js';
import { laneAt } from './lanes.js';
import { BEYOND_M, HALF_AT_M, theCutting, type Beyond, type Side } from './us-101.js';

/** The ones on columns, and on over the water as far as anybody sees a car. */
const WAYS: readonly Road[] = [...ROADS, OVER_BAY.out, OVER_BAY.back];

/** Where the skyway comes from the south and goes there (`./us-101.ts`). */
const NORTH = OVER_BAY.leaves;
const SOUTH = OVER_BAY.arrives;
/** Of a lane, metres of road for each car. Ramps are emptier. */
const SPACING_M = 72;
const RAMP_SPACING_M = 95;
const MAIN_MPS = 25;
const SLOWER_MPS = 1.6;
const RAMP_MPS = 14.5;
/** Round a bend no faster than feels right, metres per second squared. */
const SIDEWAYS = 4.4;
const GAP_M = 3.4;
const HEADWAY_S = 1.15;
const SPEED_UP = 2.2;
const BRAKE = 8;
const EASY_BRAKE = 4.5;
/** So near sideways somebody is in the same lane. */
const SAME_LANE_M = 1.75;
const LOOK_M = 95;
/** Another road is judged by where its cars are and not by how far along it, so not far ahead. */
const LOOK_OVER_M = 26;
const DRIFT_MPS = 1.5;
/** Of those who could leave by a ramp. */
const LEAVES = 0.38;
/** And where the freeway forks. */
const FORKS = 0.62;
/** Nobody comes or goes in front of somebody, nor right behind them. */
const WATCHED_M = 170;
const BEHIND_M = 28;
/** Farther than this only every few frames. */
const NEAR_M = 480;
const TURNS = 8;
/** A ramp that is this full lets nobody on. */
const FULL = 16;
/** They come in at the ends so many a second, for each lane. More, and it jams where lanes end. */
const COMING = 0.27;
const COMING_RAMP = 0.09;
/** So far ahead they look which lanes there are, and for the ramp they want. */
const FORESEEN_M = 60;
const FORESEEN_MORE_M = 110;
const EXIT_SEEN_M = 170;
const CELL_M = 40;

export interface FlowCar {
  readonly id: number;
  kind: VehicleKind;
  look: number;
  road: Road;
  /** Where it wants to be across the road, metres to the right of the middle. */
  goalU: number;
  s: number;
  /** Metres to the right of the middle of the road. */
  u: number;
  mps: number;
  accelMps2: number;
  spinRad: number;
  x: number;
  y: number;
  z: number;
  headingRad: number;
  pitchRad: number;
  /** Steers towards its lane, for the way it points. */
  drift: number;
  /** Not on any road, and not drawn: waits for its turn to come in somewhere. */
  isAway: boolean;
  /** Out of a hundred, whether it takes the next ramp. */
  mood: number;
  /** Time not driven yet, for the ones far off. */
  owedS: number;
  cell: number;
  next: FlowCar | null;
}

/** Something else on the decks: the player, their car, a parked one. */
export interface InWay {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly halfLongM: number;
  readonly halfWideM: number;
  /** Along the way it is looked at from, metres per second. */
  readonly mps: number;
}

export interface Viewer {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Where the camera looks, on the ground. */
  readonly forwardX: number;
  readonly forwardZ: number;
}

interface Branch {
  readonly road: Road;
  /** Along the road it leaves, and how far to the side of its middle. */
  readonly s: number;
  readonly u: number;
  /** Along the ramp itself. */
  readonly at: number;
  readonly lanes: number;
  /** Of the cars, how many take it. */
  readonly share: number;
}

/** A place on a ramp and the same one on the freeway it leaves or joins. */
interface Link {
  /** Along the ramp. */
  readonly at: number;
  readonly road: Road;
  readonly s: number;
  readonly u: number;
}

interface Links {
  readonly from: Link | null;
  readonly into: Link | null;
  readonly exits: Branch[];
  /** Where others come in. */
  readonly joins: Branch[];
}

function linkAt(road: Road, s: number): { road: Road; s: number; u: number } | null {
  const at = placeOn(road, s);
  let best: { road: Road; s: number; u: number } | null = null;
  decksAt(at.x, at.z, (other) => {
    if (other.road === road || Math.abs(other.y - at.y) > 0.8) return;
    const along = placeOn(other.road, other.s);
    if (along.hx * at.hx + along.hz * at.hz < 0.7) return;
    if (best === null || Math.abs(other.u) < Math.abs(best.u)) best = { road: other.road, s: other.s, u: other.u }; // prettier-ignore
  });
  return best;
}

const LINK_STEP_M = 3;
const LINK_MOST_M = 240;
/**
 * The lines of a ramp and of its freeway begin as one, in the middle of the road. Cars change over
 * where the ramp lies along the edge of it, as the lane it is by then.
 */
function linkFrom(road: Road, end: 0 | 1): Link | null {
  let best: Link | null = null;
  for (let far = 1.5; far < Math.min(LINK_MOST_M, road.longM / 2); far += LINK_STEP_M) {
    const at = end === 0 ? far : road.longM - far;
    const link = linkAt(road, at);
    if (link === null || (best !== null && link.road !== best.road)) break;
    best = { ...link, at };
    if (Math.abs(link.u) > placeOn(link.road, link.s).half - placeOn(road, at).half - 0.4) break;
  }
  return best;
}

export const LINKS: ReadonlyMap<Road, Links> = (() => {
  const links = new Map<Road, Links>(
    WAYS.map((road) => [
      road,
      { from: linkFrom(road, 0), into: linkFrom(road, 1), exits: [], joins: [] },
    ]),
  );
  for (const [road, { from, into }] of links) {
    const branch = ({ s, u, at }: Link): Branch => ({ road, s, u, at, lanes: placeOn(road, at).lanes, share: into === null ? LEAVES : FORKS }); // prettier-ignore
    if (into !== null) links.get(into.road)?.joins.push(branch(into));
    if (from !== null) links.get(from.road)?.exits.push(branch(from));
  }
  // The bridge is the same road by another name: nobody chooses, and no lane ends.
  const goOn = (road: Road, next: Road): void => {
    const own = links.get(road);
    if (own !== undefined) links.set(road, { ...own, into: { at: road.longM - 0.5, road: next, s: 0, u: 0 } }); // prettier-ignore
  };
  goOn(OVER_BAY.leaves, OVER_BAY.out);
  goOn(OVER_BAY.back, OVER_BAY.arrives);
  return links;
})();

const KINDS: readonly (readonly [VehicleKind, number])[] = Object.freeze([
  ['sedan', 38], ['hatch', 22], ['pickup', 12], ['van', 12], ['waymore', 8], ['truck', 8],
] as const); // prettier-ignore

function kindOf(roll: number): VehicleKind {
  let left = roll * KINDS.reduce((sum, [, share]) => sum + share, 0);
  for (const [kind, share] of KINDS) {
    left -= share;
    if (left < 0) return kind;
  }
  return 'sedan';
}

/** How sharply a road bends, for the speed on it: one over the radius, every ten metres. */
const BEND_EVERY_M = 10;
const bends = new Map(
  WAYS.map((road) => [
    road,
    Float32Array.from({ length: Math.ceil(road.longM / BEND_EVERY_M) + 1 }, (_, n) => {
      const [a, b] = [placeOn(road, n * BEND_EVERY_M - 9), placeOn(road, n * BEND_EVERY_M + 9)];
      return Math.abs(Math.asin(Math.max(-1, Math.min(1, a.hx * b.hz - a.hz * b.hx)))) / 18;
    }),
  ]),
);

/** Takes a car that has come down a ramp into the traffic of the town, if there is room for it. */
export type LetOut = (car: Readonly<FlowCar>) => boolean;

export interface Flow {
  readonly cars: readonly FlowCar[];
  step(deltaS: number, viewer: Viewer, inWay: readonly InWay[]): void;
  /** For the cars on US-101. */
  readonly side: Side;
}

export function createFlow(
  letOut: LetOut = () => false,
  random: () => number = Math.random,
  us101: () => Side | null = theCutting,
): Flow {
  const cars: FlowCar[] = [];
  /** Written over by every question. */
  const at = askSpot();
  const sources = WAYS.filter((road) => LINKS.get(road)?.from === null && road !== OVER_BAY.out && road !== OVER_BAY.arrives); // prettier-ignore
  const rates = sources.map(({ isMain, stations }) => (stations[0]?.lanes ?? 1) * (isMain ? COMING : COMING_RAMP)); // prettier-ignore
  const due = rates.map(() => random());
  const grid = new Map<number, FlowCar | null>();
  let past: readonly Beyond[] = [];
  const load = new Map<Road, number>(WAYS.map((road) => [road, 0]));

  for (const road of WAYS) {
    const every = road.isMain ? SPACING_M : RAMP_SPACING_M;
    for (let lane = 0; lane < 6; lane += 1) {
      for (let s = every * random(); s < road.longM - 8; s += every * (0.55 + random() * 0.9)) {
        const { lanes, left, right } = placeOnto(road, s, at);
        const u = laneAt(lane, lanes);
        if (lane >= lanes || u + 1 > right || u - 1 < -left) continue;
        cars.push({
          id: cars.length, kind: kindOf(random()), look: Math.floor(random() * 1000), road, goalU: u, s, u,
          mps: 20, isAway: false, mood: random(), accelMps2: 0, spinRad: 0, x: 0, y: 0, z: 0, headingRad: 0,
          pitchRad: 0, drift: 0, owedS: 0, cell: 0, next: null,
        }); // prettier-ignore
      }
    }
  }

  const cellOf = (x: number, z: number): number =>
    (Math.floor(x / CELL_M) + 512) * 2048 + Math.floor(z / CELL_M) + 512;

  function place(car: FlowCar, easeS: number): void {
    placeOnto(car.road, car.s, at);
    car.x = at.x - at.hz * car.u;
    car.z = at.z + at.hx * car.u;
    car.y = at.y + at.bank * car.u;
    // The deck has corners from station to station, and a car has springs.
    car.pitchRad += (-Math.atan(at.climb) - car.pitchRad) * Math.min(1, easeS * 7);
    car.headingRad = Math.atan2(at.hx, at.hz) - Math.atan2(car.drift, Math.max(6, car.mps));
  }

  const isWatched = (
    x: number,
    z: number,
    { x: vx, z: vz, forwardX, forwardZ }: Viewer,
  ): boolean => {
    const [dx, dz] = [x - vx, z - vz];
    const away = Math.hypot(dx, dz);
    if (away > WATCHED_M) return false;
    return away < BEHIND_M || dx * forwardX + dz * forwardZ > -0.1 * away;
  };

  function comeIn(road: Road, viewer: Viewer): boolean {
    placeOnto(road, 1, at);
    if (isWatched(at.x, at.z, viewer)) return false;
    const u = laneAt(Math.floor(random() * at.lanes), at.lanes);
    let car: FlowCar | null = null;
    for (const other of cars) {
      if (other.isAway) car = other;
      else if (other.road === road && other.s < 26 && Math.abs(other.u - u) < 2.4) return false;
    }
    if (car === null) return false;
    load.set(road, (load.get(road) ?? 0) + 1);
    car.look = Math.floor(random() * 1000);
    Object.assign(car, { road, goalU: u, u, s: 1, mps: road.isMain ? 23 : 9, drift: 0, isAway: false, mood: random(), owedS: 0 }); // prettier-ignore
    place(car, 1);
    return true;
  }

  function goAway(car: FlowCar): void {
    load.set(car.road, (load.get(car.road) ?? 1) - 1);
    car.isAway = true;
  }

  function moveTo(car: FlowCar, road: Road, s: number, u: number): void {
    load.set(car.road, (load.get(car.road) ?? 1) - 1);
    load.set(road, (load.get(road) ?? 0) + 1);
    car.road = road;
    car.s = s;
    car.u = u;
    car.goalU = u;
    car.mood = random();
  }

  /** How fast whoever is in front lets it go, metres per second. */
  function paceBehind(car: FlowCar, hx: number, hz: number, inWay: readonly InWay[]): number {
    const half = VEHICLES[car.kind].lengthM / 2;
    let pace = Infinity;
    const [cx, cz] = [Math.floor(car.x / CELL_M), Math.floor(car.z / CELL_M)];
    const follow = (gap: number, mps: number): void => {
      const free = gap - GAP_M;
      // Closer than it should be to somebody who drives, it drops back. It does not stop dead.
      const eased = free < 0 ? mps * 0.8 + Math.max(-2, free) : mps + free / HEADWAY_S - mps * 0.75;
      const safe = Math.sqrt(2 * EASY_BRAKE * Math.max(0, free) + mps * mps);
      pace = Math.min(pace, Math.max(0, eased), safe);
    };
    for (let i = -2; i <= 2; i += 1) {
      for (let k = -2; k <= 2; k += 1) {
        // Nothing behind it.
        if (i * hx + k * hz < -1.1) continue;
        let other = grid.get((cx + i + 512) * 2048 + cz + k + 512) ?? null;
        for (; other !== null; other = other.next) {
          if (other === car || Math.abs(other.y - car.y) > 3) continue;
          let ahead = other.s - car.s;
          let beside = other.u - car.u;
          let isMine: boolean;
          if (other.road === car.road) {
            if (ahead > LOOK_M || ahead < 0) continue;
            if (ahead === 0 && other.id < car.id) continue;
            // Also who is about to come over, and who is where it wants to go.
            isMine =
              Math.abs(beside) < SAME_LANE_M ||
              Math.abs(other.goalU - car.u) < SAME_LANE_M ||
              Math.abs(other.u - car.goalU) < SAME_LANE_M;
          } else {
            const [dx, dz] = [other.x - car.x, other.z - car.z];
            ahead = dx * hx + dz * hz;
            beside = dz * hx - dx * hz;
            // Side by side where two roads become one: whoever is on the freeway goes first.
            const isFirst = car.road.isMain === other.road.isMain ? car.id < other.id : car.road.isMain; // prettier-ignore
            if (ahead > LOOK_OVER_M || ahead < (isFirst ? 3 : -3)) continue;
            isMine = Math.abs(beside) < SAME_LANE_M + 0.3;
          }
          if (isMine) follow(Math.max(0, ahead) - half - VEHICLES[other.kind].lengthM / 2, other.mps); // prettier-ignore
        }
      }
    }
    for (const one of inWay) {
      const [dx, dz] = [one.x - car.x, one.z - car.z];
      if (Math.abs(dx) > 90 || Math.abs(dz) > 90 || Math.abs(one.y - car.y) > 3) continue;
      const ahead = dx * hx + dz * hz;
      if (ahead <= 0 || Math.abs(dz * hx - dx * hz) > 0.9 + one.halfWideM) continue;
      follow(ahead - half - one.halfLongM, Math.max(0, one.mps));
    }
    const left = car.road === SOUTH ? SOUTH.longM - car.s : Infinity;
    if (left > BEYOND_M) return pace;
    for (const one of past) {
      if (Math.abs(one.out - HALF_AT_M - car.u) > 0.9 + one.halfWideM) continue;
      follow(left + one.far - half - one.halfLongM, one.mps);
    }
    return pace;
  }

  /** Whether there is room for it one lane over. */
  function isFreeAt(car: FlowCar, u: number): boolean {
    const [cx, cz] = [Math.floor(car.x / CELL_M), Math.floor(car.z / CELL_M)];
    for (let i = -1; i <= 1; i += 1) {
      for (let k = -1; k <= 1; k += 1) {
        let other = grid.get((cx + i + 512) * 2048 + cz + k + 512) ?? null;
        for (; other !== null; other = other.next) {
          if (other === car || other.road !== car.road) continue;
          const far = other.s - car.s;
          if (far < -9 - other.mps * 0.5 || far > 11 + car.mps * 0.4) continue;
          if (Math.abs(other.u - u) < 2.2 || Math.abs(other.goalU - u) < 2.2) return false;
        }
      }
    }
    return true;
  }

  /** That far across the road `at` is on, or as far as its walls let a car. */
  function besideWalls(u: number): number {
    const least = at.leftEdge === EDGE.open ? -Infinity : 1.4 - at.left;
    const most = at.rightEdge === EDGE.open ? Infinity : at.right - 1.4;
    return least > most ? (least + most) / 2 : Math.min(most, Math.max(least, u));
  }

  const ahead = askSpot();
  /** The lane for the road in front of it, or for the ramp it wants. */
  function choose(car: FlowCar, { exits, joins }: Links, isHeldUp: boolean): void {
    for (const exit of exits) {
      const far = exit.s - car.s;
      if (far < 0 || far > EXIT_SEEN_M || car.mood > exit.share) continue;
      // From the other side of the road it is too late.
      if (Math.abs(exit.u - car.u) > far * 0.07 + 2) continue;
      if ((load.get(exit.road) ?? 0) > FULL * exit.lanes) continue;
      const middle = (at.lanes - 1) / 2;
      let to = Math.min(at.lanes - 1, Math.max(0, Math.round(car.u / 3.5 + middle)));
      const over = exit.u > 0 ? 1 : -1;
      while (to + over >= 0 && to + over < at.lanes && Math.abs(laneAt(to, at.lanes) - exit.u) > exit.lanes * 1.75) to += over; // prettier-ignore
      car.goalU = laneAt(to, at.lanes);
      return;
    }
    placeOnto(car.road, car.s + FORESEEN_M + FORESEEN_MORE_M * car.mood, ahead);
    const laneOf = (u: number): number =>
      Math.min(ahead.lanes - 1, Math.max(0, Math.round(u / 3.5 + (ahead.lanes - 1) / 2)));
    // Once it has settled on a lane it stays with it.
    let lane = laneOf(car.goalU);
    for (const join of joins) {
      const far = join.s - car.s;
      if (far < 0 || far > EXIT_SEEN_M) continue;
      // Whoever comes in there finds the lane empty.
      if (join.u > 0 && lane === ahead.lanes - 1) lane -= 1;
      else if (join.u < 0 && lane === 0) lane += 1;
    }
    if (isHeldUp && Math.abs(car.u - car.goalU) < 0.3) {
      const other = lane + (car.mood > 0.7 ? 1 : -1) * (Math.floor(car.s / 40) % 2 === 0 ? 1 : -1);
      if (other >= 0 && other < ahead.lanes && isFreeAt(car, laneAt(other, ahead.lanes))) lane = other; // prettier-ignore
    }
    const u = laneAt(lane, ahead.lanes);
    // A lane that is still to come cannot be driven in yet, nor where a ramp has been cut off.
    car.goalU = !car.road.isMain
      ? besideWalls(
          laneAt(
            Math.min(at.lanes - 1, Math.max(0, Math.round(car.u / 3.5 + (at.lanes - 1) / 2))),
            at.lanes,
          ),
        )
      : Math.min(at.right - 1.4, Math.max(1.4 - at.left, u));
  }

  function drive(car: FlowCar, deltaS: number, viewer: Viewer, inWay: readonly InWay[]): void {
    const { road } = car;
    placeOnto(road, car.s, at);
    const links = LINKS.get(road);
    const bend = bends.get(road)?.[Math.min((bends.get(road)?.length ?? 1) - 1, Math.round((car.s + car.mps) / BEND_EVERY_M))] ?? 0; // prettier-ignore
    let pace = road.isMain ? MAIN_MPS - (SLOWER_MPS * (car.u + at.left)) / 3.5 : RAMP_MPS;
    pace = Math.min(pace * (0.93 + (car.look % 17) / 120), Math.sqrt(SIDEWAYS / Math.max(1e-4, bend))); // prettier-ignore
    const toEnd = road.longM - car.s;
    // It comes to a street there, and has to be let in.
    if (links?.into === null && !road.isMain) pace = Math.min(pace, 6 + toEnd * 0.16);
    const want = Math.min(pace, paceBehind(car, at.hx, at.hz, inWay));
    const change = Math.min(SPEED_UP, Math.max(-BRAKE, (want - car.mps) / Math.max(0.35, deltaS)));
    car.accelMps2 = change;
    car.mps = Math.max(0, car.mps + change * deltaS);
    const was = car.s;
    car.s += car.mps * deltaS;
    car.spinRad = (car.spinRad + (car.mps / VEHICLES[car.kind].wheelRadiusM) * deltaS) % (Math.PI * 2); // prettier-ignore

    if (links !== undefined) choose(car, links, want < pace * 0.75);
    const most = Math.min(DRIFT_MPS, car.mps * 0.12) * deltaS;
    const side = Math.min(most, Math.max(-most, car.goalU - car.u));
    car.u += side;
    car.drift += (side / Math.max(deltaS, 1e-3) - car.drift) * Math.min(1, deltaS * 4);

    for (const exit of links?.exits ?? []) {
      if (was >= exit.s || car.s < exit.s) continue;
      const off = car.u - exit.u;
      const isOver = Math.abs(off) < exit.lanes * 1.75 + 0.4;
      const stays = car.u < at.right - 1.4 && car.u > 1.4 - at.left;
      if (!isOver || (stays && car.mood > exit.share)) continue;
      if (stays && (load.get(exit.road) ?? 0) > FULL * exit.lanes) continue;
      moveTo(car, exit.road, exit.at + car.s - exit.s, off);
      return;
    }
    // A lane that has gone over to a ramp takes whoever is still in it along.
    if (road.isMain && (car.u > at.right + 0.6 || car.u < -at.left - 0.6)) {
      let better: { road: Road; s: number; u: number } | null = null;
      decksAt(car.x, car.z, (other) => {
        if (other.road === car.road || Math.abs(other.y - car.y) > 1) return;
        const along = placeOn(other.road, other.s);
        if (along.hx * at.hx + along.hz * at.hz > 0.7) better = { road: other.road, s: other.s, u: other.u }; // prettier-ignore
      });
      if (better !== null) {
        const { road: to, s, u } = better as { road: Road; s: number; u: number };
        moveTo(car, to, s, u);
        return;
      }
    }
    if (car.s < (links?.into?.at ?? road.longM - 0.5)) return;
    if (links?.into != null) {
      const on = placeOn(links.into.road, links.into.s);
      const u = (car.x - on.x) * -on.hz + (car.z - on.z) * on.hx;
      moveTo(car, links.into.road, links.into.s, u);
      return;
    }
    if (road === SOUTH && us101()?.take({ ...car, out: car.u + HALF_AT_M }) === true) {
      goAway(car);
      return;
    }
    const isSeen = isWatched(car.x, car.z, viewer);
    if (!isSeen || letOut(car)) {
      goAway(car);
      return;
    }
    car.s = road.longM - 0.5;
    car.mps = 0;
  }

  for (const car of cars) {
    place(car, 1);
    load.set(car.road, (load.get(car.road) ?? 0) + 1);
  }
  let turn = 0;
  const mine: Beyond[] = [];
  let others: readonly InWay[] = [];
  const side: Side = {
    take({ kind, look, mps, spinRad, out }): boolean {
      const car = cars.find(({ isAway }) => isAway);
      if (car === undefined) return false;
      const u = out - HALF_AT_M;
      const goalU = laneAt(Math.min(3, Math.max(0, Math.round(u / 3.5 + 1.5))), 4);
      load.set(NORTH, (load.get(NORTH) ?? 0) + 1);
      Object.assign(car, { road: NORTH, kind, look, mps, spinRad, u, goalU, s: 0.5, drift: 0, isAway: false, mood: random(), owedS: 0 }); // prettier-ignore
      place(car, 1);
      return true;
    },
    beyond(): readonly Beyond[] {
      mine.length = 0;
      for (const car of cars) {
        if (car.isAway || car.road !== NORTH || car.s > BEYOND_M) continue;
        const { lengthM, widthM } = VEHICLES[car.kind];
        mine.push({ far: car.s, out: car.u + HALF_AT_M, halfLongM: lengthM / 2, halfWideM: widthM / 2, mps: car.mps }); // prettier-ignore
      }
      const start = placeOn(NORTH, 0);
      for (const { x, y, z, mps, halfLongM, halfWideM } of others) {
        const [dx, dz] = [x - start.x, z - start.z];
        const far = dx * start.hx + dz * start.hz;
        const u = dz * start.hx - dx * start.hz;
        if (far < 0 || far > BEYOND_M || Math.abs(u) > start.half || Math.abs(y - start.y) > 5) continue; // prettier-ignore
        mine.push({ far, out: u + HALF_AT_M, halfLongM, halfWideM, mps });
      }
      return mine;
    },
  };
  return {
    cars,
    side,
    step(deltaS, viewer, inWay): void {
      if (deltaS <= 0) return;
      others = inWay;
      const cutting = us101();
      past = cutting?.beyond() ?? [];
      grid.clear();
      sources.forEach((road, n) => {
        // They come up from the cutting, one by one, and need not be thought up.
        if (road === NORTH && cutting !== null) return;
        due[n] = Math.min(2, (due[n] ?? 0) + (rates[n] ?? 0) * deltaS);
        if ((due[n] ?? 0) >= 1 && comeIn(road, viewer))
          due[n] = (due[n] ?? 0) - 0.6 - random() * 0.8;
      });
      for (const car of cars) {
        if (car.isAway) continue;
        car.cell = cellOf(car.x, car.z);
        car.next = grid.get(car.cell) ?? null;
        grid.set(car.cell, car);
      }
      turn = (turn + 1) % TURNS;
      cars.forEach((car, n) => {
        if (car.isAway) return;
        car.owedS += deltaS;
        const isNear = Math.abs(car.x - viewer.x) < NEAR_M && Math.abs(car.z - viewer.z) < NEAR_M;
        if (!isNear && n % TURNS !== turn) return;
        drive(car, Math.min(0.25, car.owedS), viewer, inWay);
        if (!car.isAway) place(car, car.owedS);
        car.owedS = 0;
      });
    },
  };
}
