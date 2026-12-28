/**
 * How a police car drives: along the streets like everybody else, and a good deal faster.
 *
 * Traffic hangs its cars on their lanes, which is what makes a hundred of them cheap and is no way
 * to chase anybody. This is one car with a front axle that steers. It is given a line to follow,
 * looks a little way along it, and turns towards what it sees there. Somebody in the way is passed
 * on whichever side is open, a wall is backed away from, and once the player is in reach with
 * nothing in between it leaves the line and drives at them.
 *
 * No drawing and no world: whoever calls it says where the walls are.
 */

import { clamp, wrapAngle } from '../core/math.js';
import type { Car } from '../traffic/driving.js';
import type { LaneGraph } from '../traffic/lanes.js';
import { findWay } from './way.js';

/** Something to drive round. */
export interface Hazard {
  readonly x: number;
  readonly z: number;
  readonly radiusM: number;
  readonly vx: number;
  readonly vz: number;
  /** Somebody on foot. They get more room, and nobody is ever run over for the sake of a chase. */
  readonly isPerson: boolean;
}

export interface Terrain {
  readonly graph: LaneGraph;
  /** Whether a car could roll from one point to another a step away: no wall, no ledge. */
  isOpen(fromX: number, fromZ: number, toX: number, toZ: number): boolean;
}

/** Whom it is after, or where they were last seen. */
export interface Quarry {
  readonly x: number;
  readonly z: number;
  readonly vx: number;
  readonly vz: number;
  /** How near to come before stopping. */
  readonly stopM: number;
}

export interface Pursuer {
  readonly car: Car;
  /** Backed off three times and got nowhere. Somebody should get out, or start elsewhere. */
  readonly isStranded: boolean;
  /** Drives straight at them, off the line. */
  readonly isDirect: boolean;
  /** Stands it somewhere, as if it had been driving along there. */
  place(x: number, z: number, headingRad: number, speedMps: number): void;
  /** Worth a new line: some time has passed, or they have moved. The caller spreads these out. */
  readonly wantsPlan: boolean;
  plan(quarry: Quarry, terrain: Terrain): void;
  step(
    deltaS: number,
    quarry: Quarry,
    topMps: number,
    terrain: Terrain,
    hazards: readonly Hazard[],
  ): void;
  /** Hit by the player's car. It slides, and then pulls itself together. */
  knock(vx: number, vz: number, spinRad: number): void;
  /** Stands where it is, doors open. */
  hold(deltaS: number): void;
}

const WHEEL_BASE_M = 2.72;
/** From the rear axle to the middle of the car. */
const REAR_M = 1.3;
const HALF_WIDTH_M = 0.91;
const NOSE_M = 2.3;
/** Points of the line are about this far apart. */
const POINT_M = 3;
const PLAN_EVERY_S = 2.4;
/** They have gone this far from where the line was going. */
const MOVED_M = 22;
/** Sideways, before it has to slow for a bend. Traffic takes a third of that. */
const GRIP_MPS2 = 7;
const BRAKE_MPS2 = 8;
const PUSH_MPS2 = 6.2;
const SLOWEST_BEND_MPS = 4.5;
const LOCK_RAD = 0.62;
const LOCK_RATE = 2.6;
/** Near enough to forget about the road, when nothing stands in between. */
const DIRECT_M = 30;
/** Air each side of it, and more round somebody on foot. */
const AIR_M = 0.6;
const AIR_PERSON_M = 0.9;
/** Ways past something, in the order they are liked: metres to the left of the line. */
const SIDES = Object.freeze([0, 2.7, -1.6, 4.6, -3]);
const STUCK_S = 1.5;
const BACK_S = 1.3;
const BACK_MPS = -4.2;
const MOST_FAILS = 3;
const SLIDE_S = 0.9;

const angleDelta = (from: number, to: number): number => wrapAngle(to - from);

export function createPursuer(car: Car): Pursuer {
  let xs: readonly number[] = [];
  let zs: readonly number[] = [];
  /** The fastest each point can be taken. */
  let caps: number[] = [];
  /** Which point of the line it is level with. */
  let along = 0;
  /** Whether the line goes all the way there, rather than as far as anybody plans. */
  let isWhole = false;
  let sinceS = Infinity;
  let plannedX = Infinity;
  let plannedZ = Infinity;
  let side = 0;
  let stuckS = 0;
  let backS = 0;
  let backSteer = 0;
  let fails = 0;
  let clearS = 0;
  let slide: { vx: number; vz: number; spinRad: number; leftS: number } | null = null;
  let isDirect = false;
  /** Signed, unlike the one the drawing reads. */
  let speed = 0;

  function plan(quarry: Quarry, { graph }: Terrain): void {
    sinceS = 0;
    plannedX = quarry.x;
    plannedZ = quarry.z;
    const way = findWay(graph, car, quarry.x, quarry.z);
    if (way === null) return;
    ({ xs, zs, isWhole } = way);
    along = 0;
    caps = xs.map((x, i) => {
      const [ax, az] = [xs[i - 1], zs[i - 1]];
      const [bx, bz] = [xs[i + 1], zs[i + 1]];
      const z = zs[i];
      if (
        ax === undefined ||
        az === undefined ||
        bx === undefined ||
        bz === undefined ||
        z === undefined
      ) {
        return Infinity;
      }
      const bend = Math.abs(angleDelta(Math.atan2(x - ax, z - az), Math.atan2(bx - x, bz - z)));
      const over = (Math.hypot(x - ax, z - az) + Math.hypot(bx - x, bz - z)) / 2;
      return bend < 0.02
        ? Infinity
        : Math.max(SLOWEST_BEND_MPS, Math.sqrt((GRIP_MPS2 * over) / bend));
    });
  }

  /** Moves on along the line to whichever point is nearest now. Never back. */
  function keepUp(): void {
    let best = Infinity;
    let at = along;
    const until = Math.min(xs.length, along + 14);
    for (let i = along; i < until; i += 1) {
      const awayM = Math.hypot((xs[i] ?? 0) - car.x, (zs[i] ?? 0) - car.z);
      if (awayM >= best) continue;
      best = awayM;
      at = i;
    }
    along = at;
  }

  /** The way the line goes at a point. */
  const headingAt = (i: number): number => {
    const a = clamp(i, 0, Math.max(0, xs.length - 2));
    return Math.atan2((xs[a + 1] ?? 0) - (xs[a] ?? 0), (zs[a + 1] ?? 0) - (zs[a] ?? 0));
  };

  /** Whether the way straight to a point is open. Looked at in steps of a car's width. */
  function isClearTo(x: number, z: number, terrain: Terrain): boolean {
    const long = Math.hypot(x - car.x, z - car.z);
    const steps = Math.ceil(long / 1.5);
    let [px, pz] = [car.x, car.z];
    for (let i = 1; i <= steps; i += 1) {
      const nx = car.x + ((x - car.x) * i) / steps;
      const nz = car.z + ((z - car.z) * i) / steps;
      if (!terrain.isOpen(px, pz, nx, nz)) return false;
      px = nx;
      pz = nz;
    }
    return true;
  }

  /** What is in the way ahead: how far along, how far to the left, how wide and how fast. */
  const ahead: { m: number; leftM: number; radiusM: number; mps: number }[] = [];
  let aheadCount = 0;

  function look(hazards: readonly Hazard[], reachM: number, headingRad: number | null): void {
    aheadCount = 0;
    const fx = Math.sin(car.headingRad);
    const fz = Math.cos(car.headingRad);
    for (const { x, z, radiusM, vx, vz, isPerson } of hazards) {
      const dx = x - car.x;
      const dz = z - car.z;
      const awayM = Math.hypot(dx, dz);
      if (awayM > reachM + 6 || dx * fx + dz * fz < -1) continue;
      let m: number;
      let leftM: number;
      let way = headingRad ?? 0;
      if (headingRad !== null) {
        m = dx * Math.sin(headingRad) + dz * Math.cos(headingRad);
        leftM = dx * Math.cos(headingRad) - dz * Math.sin(headingRad);
      } else {
        let best = Infinity;
        let at = along;
        const until = Math.min(xs.length, along + Math.ceil(reachM / 2) + 2);
        for (let i = along; i < until; i += 1) {
          const off = Math.hypot((xs[i] ?? 0) - x, (zs[i] ?? 0) - z);
          if (off < best) {
            best = off;
            at = i;
          }
        }
        if (best > 9) continue;
        way = headingAt(at);
        const ox = x - (xs[at] ?? 0);
        const oz = z - (zs[at] ?? 0);
        m = 0;
        for (let i = along; i < at; i += 1) {
          m += Math.hypot((xs[i + 1] ?? 0) - (xs[i] ?? 0), (zs[i + 1] ?? 0) - (zs[i] ?? 0));
        }
        m += ox * Math.sin(way) + oz * Math.cos(way);
        leftM = ox * Math.cos(way) - oz * Math.sin(way);
      }
      if (m < -1) continue;
      const one = (ahead[aheadCount] ??= { m: 0, leftM: 0, radiusM: 0, mps: 0 });
      one.m = m;
      one.leftM = leftM;
      one.radiusM = radiusM + (isPerson ? AIR_PERSON_M : AIR_M);
      one.mps = vx * Math.sin(way) + vz * Math.cos(way);
      aheadCount += 1;
    }
  }

  /** How fast it may go this far to the left of the line, for what stands there. */
  function speedPast(leftM: number): number {
    let most = Infinity;
    for (let i = 0; i < aheadCount; i += 1) {
      const one = ahead[i];
      if (one === undefined) continue;
      if (Math.abs(one.leftM - leftM) > one.radiusM + HALF_WIDTH_M) continue;
      const gapM = one.m - NOSE_M - one.radiusM - 0.4;
      const theirs = Math.max(0, one.mps);
      most = Math.min(most, gapM <= 0 ? 0 : Math.sqrt(theirs * theirs + 2 * 6 * gapM));
    }
    return most;
  }

  function isSideOpen(leftM: number, reachM: number, terrain: Terrain): boolean {
    let [px, pz] = [car.x, car.z];
    const until = Math.min(xs.length, along + Math.ceil(reachM / POINT_M) + 1);
    for (let i = along + 1; i < until; i += 1) {
      const way = headingAt(i);
      const x = (xs[i] ?? 0) + Math.cos(way) * leftM;
      const z = (zs[i] ?? 0) - Math.sin(way) * leftM;
      const hop = Math.ceil(Math.hypot(x - px, z - pz) / 1.6);
      for (let step = 1; step <= hop; step += 1) {
        const a = (step - 1) / hop;
        const b = step / hop;
        if (
          !terrain.isOpen(
            px + (x - px) * a,
            pz + (z - pz) * a,
            px + (x - px) * b,
            pz + (z - pz) * b,
          )
        ) {
          return false;
        }
      }
      px = x;
      pz = z;
    }
    return true;
  }

  /** Rolls it on by a step, on the wheel it has. False when a wall says no. */
  function roll(deltaS: number, terrain: Terrain): boolean {
    const distance = speed * deltaS;
    const heading = car.headingRad + (Math.tan(car.steerRad) * distance) / WHEEL_BASE_M;
    const fx = Math.sin(car.headingRad);
    const fz = Math.cos(car.headingRad);
    const rearX = car.x - fx * REAR_M + fx * distance;
    const rearZ = car.z - fz * REAR_M + fz * distance;
    const nx = Math.sin(heading);
    const nz = Math.cos(heading);
    const x = rearX + nx * REAR_M;
    const z = rearZ + nz * REAR_M;
    const way = Math.sign(distance) || 1;
    // The two corners it goes there with.
    for (const leftM of [HALF_WIDTH_M, -HALF_WIDTH_M]) {
      const cornerX = x + nx * NOSE_M * way + nz * leftM;
      const cornerZ = z + nz * NOSE_M * way - nx * leftM;
      const innerX = x + nx * (NOSE_M - 1.4) * way + nz * leftM;
      const innerZ = z + nz * (NOSE_M - 1.4) * way - nx * leftM;
      if (!terrain.isOpen(innerX, innerZ, cornerX, cornerZ)) return false;
    }
    if (!terrain.isOpen(car.x, car.z, x, z)) return false;
    car.x = x;
    car.z = z;
    car.headingRad = heading;
    car.spinRad += distance / car.spec.wheelRadiusM;
    return true;
  }

  function steerTo(rad: number, deltaS: number): void {
    const most = LOCK_RATE * deltaS;
    car.steerRad += clamp(clamp(rad, -LOCK_RAD, LOCK_RAD) - car.steerRad, -most, most);
  }

  function drive(targetMps: number, deltaS: number): void {
    const wanted = clamp(
      targetMps - speed,
      -BRAKE_MPS2 * deltaS,
      PUSH_MPS2 * deltaS * (speed > 22 ? 0.6 : 1),
    );
    speed += wanted;
    car.accelMps2 = deltaS > 0 ? wanted / deltaS : 0;
    car.speedMps = Math.abs(speed);
  }

  /** Runs into something that does not move. */
  function crash(): void {
    speed = 0;
    car.speedMps = 0;
  }

  return {
    car,
    get isStranded() {
      return fails >= MOST_FAILS;
    },
    get isDirect() {
      return isDirect;
    },
    get wantsPlan() {
      return sinceS >= PLAN_EVERY_S || xs.length === 0;
    },
    plan,

    place(x, z, headingRad, speedMps): void {
      car.x = x;
      car.z = z;
      car.headingRad = headingRad;
      car.steerRad = 0;
      car.speedMps = speedMps;
      speed = speedMps;
      xs = [];
      zs = [];
      caps = [];
      along = 0;
      sinceS = Infinity;
      side = 0;
      stuckS = 0;
      backS = 0;
      fails = 0;
      clearS = 0;
      slide = null;
      isDirect = false;
    },

    knock(vx, vz, spinRad): void {
      slide = { vx, vz, spinRad, leftS: SLIDE_S };
      speed = 0;
    },

    hold(deltaS): void {
      drive(0, deltaS);
      isDirect = false;
      steerTo(0, deltaS);
    },

    step(deltaS, quarry, topMps, terrain, hazards): void {
      sinceS += deltaS;
      if (Math.hypot(quarry.x - plannedX, quarry.z - plannedZ) > MOVED_M) {
        sinceS = Math.max(sinceS, PLAN_EVERY_S);
      }
      if (slide !== null) {
        const ease = Math.exp(-3.2 * deltaS);
        const x = car.x + slide.vx * deltaS;
        const z = car.z + slide.vz * deltaS;
        if (terrain.isOpen(car.x, car.z, x, z)) {
          car.x = x;
          car.z = z;
        }
        car.headingRad += slide.spinRad * deltaS;
        slide.vx *= ease;
        slide.vz *= ease;
        slide.spinRad *= ease;
        slide.leftS -= deltaS;
        car.speedMps = 0;
        if (slide.leftS <= 0) {
          slide = null;
          sinceS = Infinity;
        }
        return;
      }
      const dx = quarry.x - car.x;
      const dz = quarry.z - car.z;
      const awayM = Math.hypot(dx, dz);
      if (backS > 0) {
        backS -= deltaS;
        steerTo(backSteer, deltaS);
        drive(BACK_MPS, deltaS);
        if (!roll(deltaS, terrain)) {
          crash();
          backS = 0;
        }
        if (backS <= 0) sinceS = Infinity;
        return;
      }

      keepUp();
      const isPlanless = xs.length < 2 || along >= xs.length - 2;
      isDirect = awayM < DIRECT_M && isClearTo(quarry.x, quarry.z, terrain);
      const isStraight = isDirect || isPlanless;
      const reachM = 9 + Math.max(0, speed) * 1.3;
      const directRad = Math.atan2(dx, dz);
      look(hazards, isStraight ? Math.min(reachM, awayM) : reachM, isStraight ? directRad : null);

      // Which side of the line, as long as it lasts.
      const enough = Math.min(topMps, Math.max(speed + 5, 14), Math.max(3, awayM / 2));
      let best = speedPast(side) + 1.5;
      if (best < enough || side !== 0) {
        for (const leftM of SIDES) {
          const mps = speedPast(leftM);
          const isBetter = leftM === 0 ? mps >= enough : mps > best + 1;
          if (!isBetter || (leftM !== 0 && !isStraight && !isSideOpen(leftM, reachM, terrain))) {
            continue;
          }
          best = mps;
          side = leftM;
          if (mps >= enough) break;
        }
      }

      // Where to look, and from there how far to turn the wheel.
      const lookM = 4.5 + Math.max(0, speed) * 0.42;
      let aimX = quarry.x;
      let aimZ = quarry.z;
      let capMps = Infinity;
      if (isStraight) {
        if (side !== 0) {
          // Round something: a point beside the way there, not beside whoever is at the end of it.
          const onM = Math.min(lookM, awayM);
          aimX = car.x + Math.sin(directRad) * onM + Math.cos(directRad) * side;
          aimZ = car.z + Math.cos(directRad) * onM - Math.sin(directRad) * side;
        }
      } else {
        let i = along;
        let m = 0;
        while (i < xs.length - 1 && m < lookM) {
          m += Math.hypot((xs[i + 1] ?? 0) - (xs[i] ?? 0), (zs[i + 1] ?? 0) - (zs[i] ?? 0));
          i += 1;
        }
        const way = headingAt(i);
        aimX = (xs[i] ?? 0) + Math.cos(way) * side;
        aimZ = (zs[i] ?? 0) - Math.sin(way) * side;
        m = 0;
        for (let j = along; j < xs.length - 1 && m < 70; j += 1) {
          const cap = caps[j] ?? Infinity;
          if (cap < Infinity) capMps = Math.min(capMps, Math.sqrt(cap * cap + 2 * 5.5 * m));
          m += Math.hypot((xs[j + 1] ?? 0) - (xs[j] ?? 0), (zs[j + 1] ?? 0) - (zs[j] ?? 0));
        }
      }
      const fx = Math.sin(car.headingRad);
      const fz = Math.cos(car.headingRad);
      const toX = aimX - (car.x - fx * REAR_M);
      const toZ = aimZ - (car.z - fz * REAR_M);
      const off = angleDelta(car.headingRad, Math.atan2(toX, toZ));
      const farM = Math.max(3, Math.hypot(toX, toZ));
      steerTo(
        Math.abs(off) > 1.6
          ? Math.sign(off) * LOCK_RAD
          : Math.atan2(2 * WHEEL_BASE_M * Math.sin(off), farM),
        deltaS,
      );
      // Pointing the wrong way it goes round at the pace of somebody going round.
      if (Math.abs(off) > 0.8) capMps = Math.min(capMps, 6);

      // Near them it is their speed that counts, and how far there is left to brake.
      const theirs = awayM < 1 ? 0 : (quarry.vx * dx + quarry.vz * dz) / awayM;
      const leftM = awayM - quarry.stopM;
      const paceFor = (m: number): number =>
        m <= 0 ? Math.max(0, theirs * 0.9) : Math.sqrt(Math.max(0, theirs) ** 2 + 2 * 5 * m);
      // On the road it is the road that counts, not how near they are through a house.
      let arriveMps = isStraight ? paceFor(leftM) : Infinity;
      if (!isStraight && isWhole) {
        let m = 0;
        for (let j = along; j < xs.length - 1 && m < 90; j += 1) {
          m += Math.hypot((xs[j + 1] ?? 0) - (xs[j] ?? 0), (zs[j + 1] ?? 0) - (zs[j] ?? 0));
        }
        arriveMps = Math.max(3, paceFor(m - quarry.stopM));
      }
      const targetMps = Math.min(topMps, capMps, arriveMps, speedPast(side));
      drive(Math.max(0, targetMps), deltaS);
      const isMoved = speed < 0.05 || roll(deltaS, terrain);
      if (!isMoved) crash();

      const wantsOn = Math.min(topMps, arriveMps) > 2;
      if (wantsOn && Math.abs(speed) < 0.7) {
        stuckS += deltaS;
        clearS = 0;
        if (stuckS > STUCK_S || (!isMoved && stuckS > 0.3)) {
          stuckS = 0;
          fails += 1;
          // The same three-point turn twice is a car that rocks to and fro: next time straight back.
          const isAgain = fails % 2 === 0;
          backS = isAgain ? BACK_S * 1.7 : BACK_S;
          backSteer = isAgain ? 0 : off > 0 ? -LOCK_RAD : LOCK_RAD;
          side = 0;
        }
      } else {
        stuckS = 0;
        if (speed > 4) clearS += deltaS;
        if (clearS > 3) fails = 0;
      }
    },
  };
}
