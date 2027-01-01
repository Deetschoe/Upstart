/**
 * Lanes: the lines cars actually drive along, and the turns that join them.
 *
 * Every street becomes a lane or more each way, on the right, cut short of its junctions. What
 * is left open in the middle is crossed on a turn, a curve from the end of one lane to the start
 * of another. Turns are worked out the first time somebody reaches the junction, because the
 * city has two thousand of them and a visit sees thirty.
 */

import type { StreetLanes, StreetMap, StreetPoint } from './streets.js';

/** Who goes first where a lane meets a junction. */
export type Control = 'free' | 'yield' | 'stop' | 'signal';

export interface Path {
  readonly xs: Float32Array;
  readonly ys: Float32Array;
  readonly zs: Float32Array;
  /** Distance along to each point. */
  readonly at: Float32Array;
  readonly lengthM: number;
  /** The fastest anything takes each point, which is where the bends are. */
  readonly limits: Float32Array;
}

export interface Lane extends Path {
  readonly kind: 'lane';
  readonly id: number;
  readonly street: number;
  /** Junctions it comes from and goes to. */
  readonly from: number;
  readonly to: number;
  readonly speedMps: number;
  /** Room between the middle of the lane and the kerb on the right. */
  readonly kerbM: number;
  /** Room on the left to pull out round something. Zero where there is only the one lane. */
  readonly passM: number;
  /** 0 beside the kerb. */
  readonly index: number;
  readonly control: Control;
  /** Part of a highway, where nobody turns round or stops for a junction. */
  readonly isHighway: boolean;
  /** Which half of the signal's cycle is this lane's. */
  readonly phase: 0 | 1;
}

export interface Turn extends Path {
  readonly kind: 'turn';
  readonly id: number;
  readonly junction: number;
  readonly from: Lane;
  readonly to: Lane;
  /** Positive to the right, in radians. */
  readonly bendRad: number;
  /** Turns through the same junction that cross this one, or end in the same lane. */
  readonly crosses: readonly Turn[];
  /** No junction at all: the same road going on, perhaps with fewer lanes. */
  readonly keepsRoad: boolean;
  /** Where it leaves `from` and comes in on `to`. Only one made halfway down a street has them. */
  readonly leaveM?: number;
  readonly joinM?: number;
}

export type Segment = Lane | Turn;

export interface JunctionInfo {
  readonly x: number;
  readonly z: number;
  readonly signal: boolean;
  /** Where the world ends, or a road nobody has built the rest of. Cars leave here. */
  readonly open: boolean;
  readonly arriving: readonly Lane[];
  readonly leaving: readonly Lane[];
}

export interface LaneGraph {
  readonly lanes: readonly Lane[];
  readonly junctions: readonly JunctionInfo[];
  /** Every way on from a lane. Empty only where the lane runs out of the world. */
  turnsFrom(lane: Lane): readonly Turn[];
  /** How far before the end of a lane to wait, where others need the last of it to come past. */
  shortOf(lane: Lane): number;
  /** Whether the only way on is to turn round. */
  isDeadEnd(lane: Lane): boolean;
  /** Lanes with some part of them within `radiusM`, into `out`. */
  near(x: number, z: number, radiusM: number, out: Lane[]): void;
}

export interface LaneOptions {
  /** Whether a street that stops here goes on somewhere we cannot see. */
  readonly openAt?: (x: number, z: number) => boolean;
  /** Only some roads of a map, so one that leads nowhere here is still one way. */
  readonly isPart?: true;
}

/** Where a pose lands when a point on a path is asked for. */
export interface PathPoint {
  x: number;
  y: number;
  z: number;
}

const CELL_M = 64;
/** What a car will take sideways before it slows for the bend. */
const SIDEWAYS_MPS2 = 2.4;
/** The bends of a highway are laid for its speed. What is sharper than that is only the map. */
const HIGHWAY_SIDEWAYS_MPS2 = 5;

/** The point `s` metres along. Past either end it goes straight on. */
/** The piece of the path `s` metres along falls in, by its first point. */
export function pieceAt({ at }: Path, s: number): number {
  let low = 0;
  let high = at.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if ((at[middle] ?? 0) <= s) low = middle;
    else high = middle;
  }
  return low;
}

export function pointAlong(path: Path, s: number, out: PathPoint): void {
  const { at, xs, ys, zs } = path;
  const low = pieceAt(path, s);
  const high = Math.min(low + 1, at.length - 1);
  const from = at[low] ?? 0;
  const span = (at[high] ?? 0) - from;
  const t = span === 0 ? 0 : (s - from) / span;
  out.x = (xs[low] ?? 0) + ((xs[high] ?? 0) - (xs[low] ?? 0)) * t;
  out.y = (ys[low] ?? 0) + ((ys[high] ?? 0) - (ys[low] ?? 0)) * t;
  out.z = (zs[low] ?? 0) + ((zs[high] ?? 0) - (zs[low] ?? 0)) * t;
}

const BLOCK = 1 << 14;
let block = new Float32Array(0);
let used = 0;

/** Room in a block shared by many: the city has 140,000 of these lists, and each memory of its
 * own costs more than the few numbers in it. */
function room(count: number): Float32Array {
  if (used + count > block.length) {
    block = new Float32Array(Math.max(BLOCK, count));
    used = 0;
  }
  used += count;
  return block.subarray(used - count, used);
}

function toPath(
  points: readonly StreetPoint[],
  fastest: number,
  sidewaysMps2 = SIDEWAYS_MPS2,
): Path {
  const count = points.length;
  const xs = room(count);
  const ys = room(count);
  const zs = room(count);
  const at = room(count);
  const limits = room(count).fill(fastest);
  points.forEach((point, i) => {
    xs[i] = point.x;
    ys[i] = point.y;
    zs[i] = point.z;
    const before = points[i - 1];
    if (before !== undefined) {
      at[i] = (at[i - 1] ?? 0) + Math.hypot(point.x - before.x, point.z - before.z);
    }
  });
  for (let i = 1; i < count - 1; i += 1) {
    const inX = (xs[i] ?? 0) - (xs[i - 1] ?? 0);
    const inZ = (zs[i] ?? 0) - (zs[i - 1] ?? 0);
    const outX = (xs[i + 1] ?? 0) - (xs[i] ?? 0);
    const outZ = (zs[i + 1] ?? 0) - (zs[i] ?? 0);
    const bend = Math.abs(Math.atan2(inX * outZ - inZ * outX, inX * outX + inZ * outZ));
    if (bend < 0.02) continue;
    // A kink is rounded over the shorter side of it, never over less than a car's length.
    const over = Math.max(4, Math.min(Math.hypot(inX, inZ), Math.hypot(outX, outZ), 25));
    limits[i] = Math.min(fastest, Math.max(2.4, Math.sqrt((sidewaysMps2 * over) / bend)));
  }
  return { xs, ys, zs, at, limits, lengthM: at[count - 1] ?? 0 };
}

/** The line shifted to the driver's right, mitred at its corners. */
function shifted(
  points: readonly StreetPoint[],
  by: number | ((point: number) => number),
): StreetPoint[] {
  return points.map((point, i) => {
    const byM = typeof by === 'number' ? by : by(i);
    const before = points[i - 1] ?? point;
    const after = points[i + 1] ?? point;
    const inM = Math.hypot(point.x - before.x, point.z - before.z);
    const outM = Math.hypot(after.x - point.x, after.z - point.z);
    let fx =
      (inM > 0 ? (point.x - before.x) / inM : 0) + (outM > 0 ? (after.x - point.x) / outM : 0);
    let fz =
      (inM > 0 ? (point.z - before.z) / inM : 0) + (outM > 0 ? (after.z - point.z) / outM : 0);
    const size = Math.hypot(fx, fz);
    if (size < 1e-6) return point;
    fx /= size;
    fz /= size;
    // Both unit steps add to twice the cosine of half the corner.
    const wide = inM > 0 && outM > 0 ? Math.min(1.6, 2 / size) : 1;
    return { x: point.x - fz * byM * wide, z: point.z + fx * byM * wide, y: point.y };
  });
}

/** The line with its sharp corners swept, so that nothing driving along it snaps round. */
function rounded(points: readonly StreetPoint[]): StreetPoint[] {
  const out: StreetPoint[] = [];
  points.forEach((point, i) => {
    const before = points[i - 1];
    const after = points[i + 1];
    if (before === undefined || after === undefined) {
      out.push(point);
      return;
    }
    const inM = Math.hypot(point.x - before.x, point.z - before.z);
    const outM = Math.hypot(after.x - point.x, after.z - point.z);
    if (inM < 0.05) return;
    const [ix, iz] = unit(point.x - before.x, point.z - before.z);
    const [ox, oz] = unit(after.x - point.x, after.z - point.z);
    const bend = Math.abs(Math.atan2(ix * oz - iz * ox, ix * ox + iz * oz));
    if (bend < 0.3 || outM < 0.05) {
      out.push(point);
      return;
    }
    const headM = Math.min(9, inM * 0.48);
    const tailM = Math.min(9, outM * 0.48);
    const steps = Math.ceil(bend / 0.22);
    const slopeIn = (point.y - before.y) / inM;
    const slopeOut = (after.y - point.y) / outM;
    for (let step = 0; step <= steps; step += 1) {
      const t = step / steps;
      const back = (1 - t) * (1 - t) * headM;
      const on = t * t * tailM;
      out.push({
        x: point.x - ix * back + ox * on,
        z: point.z - iz * back + oz * on,
        y: point.y - slopeIn * back + slopeOut * on,
      });
    }
  });
  return out;
}

/** Leaves out the loops an inside lane ties where the corner is tighter than the lane is wide. */
function untied(line: readonly StreetPoint[], middle: readonly StreetPoint[]): StreetPoint[] {
  const out: StreetPoint[] = [];
  line.forEach((point, i) => {
    const last = out[out.length - 1];
    const here = middle[i];
    const before = middle[i - 1];
    if (last === undefined || here === undefined || before === undefined) {
      out.push(point);
      return;
    }
    const on = (point.x - last.x) * (here.x - before.x) + (point.z - last.z) * (here.z - before.z);
    if (on > 0 && Math.hypot(point.x - last.x, point.z - last.z) > 0.2) out.push(point);
    else if (i === line.length - 1 && out.length > 1) out[out.length - 1] = point;
    else if (i === line.length - 1) out.push(point);
  });
  return out;
}

const RELAX_STEP_M = 1.8;

/** Irons out what is still kinked: the map has hooks and spurs in it no car would follow. */
function relaxed(points: readonly StreetPoint[]): readonly StreetPoint[] {
  const isKinked = points.some((point, i) => {
    const before = points[i - 1];
    const after = points[i + 1];
    if (before === undefined || after === undefined) return false;
    const [ix, iz] = unit(point.x - before.x, point.z - before.z);
    const [ox, oz] = unit(after.x - point.x, after.z - point.z);
    return ix * ox + iz * oz < 0.9;
  });
  if (!isKinked) return points;
  const path = toPath(points, 1);
  const steps = Math.max(2, Math.round(path.lengthM / RELAX_STEP_M));
  let line = [...Array(steps + 1).keys()].map((step): StreetPoint => {
    const point = { x: 0, y: 0, z: 0 };
    pointAlong(path, (path.lengthM * step) / steps, point);
    return point;
  });
  for (let pass = 0; pass < 7; pass += 1) {
    const last = line;
    line = last.map((point, i) => {
      const before = last[i - 1];
      const after = last[i + 1];
      if (before === undefined || after === undefined) return point;
      return {
        x: (before.x + point.x * 2 + after.x) / 4,
        y: (before.y + point.y * 2 + after.y) / 4,
        z: (before.z + point.z * 2 + after.z) / 4,
      };
    });
  }
  return line;
}

/** What is left of a line with `headM` and `tailM` taken off its ends. */
function trimmed(points: readonly StreetPoint[], headM: number, tailM: number): StreetPoint[] {
  const path = toPath(points, 1);
  const start = Math.min(headM, path.lengthM * 0.42);
  const end = path.lengthM - Math.min(tailM, path.lengthM * 0.42);
  const cut = (s: number): StreetPoint => {
    const point = { x: 0, y: 0, z: 0 };
    pointAlong(path, s, point);
    return point;
  };
  return [
    cut(start),
    ...points.filter((_, i) => (path.at[i] ?? 0) > start + 0.5 && (path.at[i] ?? 0) < end - 0.5),
    cut(end),
  ];
}

interface Arm {
  readonly street: number;
  /** Away from the junction, a unit vector. */
  readonly x: number;
  readonly z: number;
  readonly widthM: number;
}

function armsOf(map: StreetMap): Arm[][] {
  const arms: Arm[][] = map.junctions.map(() => []);
  map.streets.forEach((street, index) => {
    const add = (junction: number, ends: readonly StreetPoint[]): void => {
      const near = ends[0];
      if (near === undefined) return;
      // Looked at a car's length out, past any wiggle in the middle of the junction.
      const far =
        ends.find((point) => Math.hypot(point.x - near.x, point.z - near.z) > 9) ??
        ends[ends.length - 1];
      if (far === undefined) return;
      const run = Math.hypot(far.x - near.x, far.z - near.z) || 1;
      arms[junction]?.push({
        street: index,
        x: (far.x - near.x) / run,
        z: (far.z - near.z) / run,
        widthM: street.widthM,
      });
    };
    add(street.from, street.points);
    add(street.to, [...street.points].reverse());
  });
  return arms;
}

interface Rule {
  readonly signal: boolean;
  readonly control: ReadonlyMap<number, Control>;
  readonly phase: ReadonlyMap<number, 0 | 1>;
}

/** Decides who waits for whom. A side street yields; two real streets get a light or a stop. */
function ruleFor(arms: readonly Arm[], index: number): Rule {
  const control = new Map<number, Control>();
  const phase = new Map<number, 0 | 1>();
  const set = (arm: Arm, to: Control, half: 0 | 1 = 0): void => {
    control.set(arm.street, to);
    phase.set(arm.street, half);
  };
  if (arms.length <= 2) {
    arms.forEach((arm) => {
      set(arm, 'free');
    });
    return { signal: false, control, phase };
  }
  // The street that carries straight on through, the widest one if there are two.
  let main: readonly [Arm, Arm] | null = null;
  let best = -Infinity;
  arms.forEach((a, i) => {
    for (const b of arms.slice(i + 1)) {
      const straight = -(a.x * b.x + a.z * b.z);
      const score = straight * 6 + Math.min(a.widthM, b.widthM);
      if (straight > 0.75 && score > best) {
        best = score;
        main = [a, b];
      }
    }
  });
  if (main === null) {
    arms.forEach((arm) => {
      set(arm, 'stop');
    });
    return { signal: false, control, phase };
  }
  const [one, other] = main as readonly [Arm, Arm];
  const rest = arms.filter((arm) => arm !== one && arm !== other);
  const across = rest.filter((arm) => arm.widthM >= 5.5);
  if (across.length === 0 || (arms.length === 3 && one.widthM < 9)) {
    set(one, 'free');
    set(other, 'free');
    rest.forEach((arm) => {
      set(arm, 'yield');
    });
    return { signal: false, control, phase };
  }
  // Two ordinary streets crossing: half of them, always the same half, have a light. Wide ones
  // always do.
  const signal = one.widthM >= 9 || (Math.imul(index + 1, 2654435761) >>> 28) % 16 < 7;
  arms.forEach((arm) => {
    const along = Math.abs(arm.x * one.x + arm.z * one.z) > 0.7;
    set(arm, arm.widthM < 5.5 ? 'yield' : signal ? 'signal' : 'stop', along ? 0 : 1);
  });
  return { signal, control, phase };
}

/** How far short of a junction each street stops, so that nobody waits in the middle. */
function setbackFor(arms: readonly Arm[], street: number): number {
  if (arms.length === 1) return 5;
  const own = arms.find((arm) => arm.street === street);
  if (own === undefined) return 5;
  let widest = 0;
  for (const arm of arms) {
    if (arm.street === street) continue;
    // Only what crosses it. The far side of its own street does not push the line back.
    const square = Math.abs(own.x * arm.z - own.z * arm.x);
    widest = Math.max(widest, square * arm.widthM);
  }
  return arms.length === 2 ? Math.max(1.5, widest * 0.6) : Math.max(4, widest / 2 + 3.2);
}

/** One-way streets nobody could leave, or get into, run both ways after all. */
function passable(map: StreetMap): StreetMap {
  const streets = [...map.streets];
  for (let pass = 0; pass < 4; pass += 1) {
    const goesOut = map.junctions.map((): number[] => []);
    const comesIn = map.junctions.map((): number[] => []);
    streets.forEach((street, index) => {
      goesOut[street.from]?.push(index);
      comesIn[street.to]?.push(index);
      if (street.oneWay) return;
      goesOut[street.to]?.push(index);
      comesIn[street.from]?.push(index);
    });
    let changed = false;
    streets.forEach((street, index) => {
      if (!street.oneWay) return;
      const isOther = (other: number): boolean => other !== index;
      if (goesOut[street.to]?.some(isOther) && comesIn[street.from]?.some(isOther)) return;
      streets[index] = { ...street, oneWay: false };
      changed = true;
    });
    if (!changed) break;
  }
  return { junctions: map.junctions, streets };
}

/** How far right of the middle each point of a lane is, where the lanes come together at one end. */
function tapered(
  points: readonly StreetPoint[],
  lane: number,
  ownM: number,
  { at, offsets, overM }: NonNullable<StreetLanes['taper']>,
): (point: number) => number {
  const { at: along, lengthM } = toPath(points, 1);
  const there = offsets[lane] ?? ownM;
  return (point) => {
    const s = along[point] ?? 0;
    const t = Math.min(1, Math.max(0, (at === 'start' ? s : lengthM - s) / overM));
    return there + (ownM - there) * t * t * (3 - 2 * t);
  };
}

/** Where a road with marked lanes comes apart into two, one each way. Nobody meets anybody there. */
function areHalvesOfOne(map: StreetMap, arms: readonly Arm[]): boolean {
  if (arms.length !== 3) return false;
  const roads = arms.map((arm) => map.streets[arm.street]);
  const whole = arms.find((_, i) => roads[i]?.lanes !== undefined && roads[i]?.oneWay === false);
  return (
    whole !== undefined &&
    roads.filter((road) => road?.oneWay === true).length === 2 &&
    arms.every((arm) => arm === whole || arm.x * whole.x + arm.z * whole.z < -0.9)
  );
}

/** Two roads this far from one line cross, and do not only come together. */
const CROSSING_COS = 0.6;

/**
 * A highway goes first. Nobody on it stops, and what meets it waits for a gap. Where one crosses
 * another that would leave nobody to wait, and they do as streets do.
 */
function giveWay(map: StreetMap, arms: readonly Arm[], rule: Rule): Rule {
  const isHighway = (arm: Arm): boolean => map.streets[arm.street]?.lanes?.isHighway === true;
  if (areHalvesOfOne(map, arms)) return { signal: false, control: new Map(), phase: new Map() };
  const highways = arms.filter(isHighway);
  if (highways.length === 0) return rule;
  const doCross = highways.some((a) =>
    highways.some((b) => Math.abs(a.x * b.x + a.z * b.z) < CROSSING_COS),
  );
  if (doCross) return rule;
  const control = new Map(
    arms.map((arm): [number, Control] => [arm.street, isHighway(arm) ? 'free' : 'yield']),
  );
  return { signal: false, control, phase: rule.phase };
}

export function createLaneGraph(source: StreetMap, options: LaneOptions = {}): LaneGraph {
  const map = options.isPart === true ? source : passable(source);
  const arms = armsOf(map);
  const rules = arms.map((there, index) => giveWay(map, there, ruleFor(there, index)));
  const lanes: Lane[] = [];
  const arriving: Lane[][] = map.junctions.map(() => []);
  const leaving: Lane[][] = map.junctions.map(() => []);

  map.streets.forEach((street, index) => {
    const each = street.lanes?.each ?? (street.oneWay && street.widthM >= 6 ? 2 : 1);
    const speedMps =
      street.lanes?.speedMps ?? (street.widthM < 5 ? 5 : street.widthM >= 9 ? 11.5 : 9.5);
    const isHighway = street.lanes?.isHighway === true;
    const forward = trimmed(
      rounded(street.points),
      setbackFor(arms[street.from] ?? [], index),
      setbackFor(arms[street.to] ?? [], index),
    );
    const lay = (
      points: readonly StreetPoint[],
      from: number,
      to: number,
      isBack = false,
    ): void => {
      for (let lane = 0; lane < each; lane += 1) {
        // Counted from the kerb inwards. One way or two, the kerb is on the right.
        let byM: number;
        if (street.lanes !== undefined) {
          byM = street.lanes.widthM * ((street.oneWay ? each / 2 : each) - lane - 0.5);
        } else if (street.oneWay)
          byM = each === 1 ? 0 : street.widthM * (lane === 0 ? 0.25 : -0.25);
        else byM = Math.min(2.6, Math.max(1.5, street.widthM / 4));
        const given = street.lanes?.taper;
        const taper =
          given !== undefined && isBack
            ? { ...given, at: given.at === 'start' ? ('end' as const) : ('start' as const) }
            : given;
        const by = taper === undefined ? byM : tapered(points, lane, byM, taper);
        const built: Lane = {
          kind: 'lane',
          id: lanes.length,
          street: index,
          from,
          to,
          speedMps,
          index: lane,
          kerbM: street.widthM / 2 - byM,
          passM: street.oneWay && each === 1 ? 0 : street.widthM / 2 + byM,
          control: rules[to]?.control.get(index) ?? 'free',
          phase: rules[to]?.phase.get(index) ?? 0,
          isHighway,
          ...toPath(
            relaxed(untied(shifted(points, by), points)),
            speedMps,
            isHighway ? HIGHWAY_SIDEWAYS_MPS2 : SIDEWAYS_MPS2,
          ),
        };
        lanes.push(built);
        leaving[from]?.push(built);
        arriving[to]?.push(built);
      }
    };
    lay(forward, street.from, street.to);
    if (!street.oneWay) lay([...forward].reverse(), street.to, street.from, true);
  });

  const cells = new Map<string, Lane[]>();
  for (const lane of lanes) {
    const seen = new Set<string>();
    const point = { x: 0, y: 0, z: 0 };
    for (let s = 0; s <= lane.lengthM + 20; s += 20) {
      pointAlong(lane, Math.min(s, lane.lengthM), point);
      const key = `${String(Math.floor(point.x / CELL_M))},${String(Math.floor(point.z / CELL_M))}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const cell = cells.get(key);
      if (cell === undefined) cells.set(key, [lane]);
      else cell.push(lane);
    }
  }

  const junctions = map.junctions.map((junction, index): JunctionInfo => ({
    x: junction.x,
    z: junction.z,
    signal: rules[index]?.signal ?? false,
    open:
      (arms[index]?.length ?? 0) <= 1 &&
      (junction.isOpen === true || (options.openAt?.(junction.x, junction.z) ?? false)),
    arriving: arriving[index] ?? [],
    leaving: leaving[index] ?? [],
  }));

  /** A road with marked lanes that is only drawn in two pieces, as where it gets narrower. */
  const isRoadGoingOn = (from: Lane, to: Lane): boolean =>
    areHalvesOfOne(map, arms[from.to] ?? []) ||
    (arms[from.to]?.length === 2 &&
      map.streets[from.street]?.lanes !== undefined &&
      map.streets[to.street]?.lanes !== undefined);

  const turns = new Map<number, ReadonlyMap<Lane, readonly Turn[]>>();
  let turnIds = 0;
  const turnsAt = (index: number): ReadonlyMap<Lane, readonly Turn[]> => {
    const known = turns.get(index);
    if (known !== undefined) return known;
    const junction = junctions[index];
    const made = new Map<Lane, readonly Turn[]>();
    const all: (Turn & { crosses: Turn[] })[] = [];
    if (junction !== undefined && !junction.open) {
      for (const from of junction.arriving) {
        const straightOn = junction.leaving.filter((to) => to.street !== from.street);
        // Round and back only when there is nothing else to do.
        const choices = straightOn.length > 0 ? straightOn : junction.leaving;
        const mine: Turn[] = [];
        for (const to of choices) {
          const keepsRoad = isRoadGoingOn(from, to);
          if (keepsRoad && !keepsLane(from, to, junction)) continue;
          const built = buildTurn(from, to, index, turnIds, false, keepsRoad);
          if (built === null) continue;
          turnIds += 1;
          mine.push(built);
          all.push(built);
        }
        if (mine.length === 0) {
          const back =
            choices.find((to) => to.street !== from.street) ??
            junction.leaving.find((to) => to.street === from.street);
          const built = back === undefined ? null : buildTurn(from, back, index, turnIds, true);
          if (built !== null) {
            turnIds += 1;
            mine.push(built);
            all.push(built);
          }
        }
        made.set(from, mine);
      }
    }
    for (const one of all) {
      for (const other of all) {
        if (one !== other && one.from !== other.from && doCross(one, other))
          one.crosses.push(other);
      }
    }
    turns.set(index, made);
    return made;
  };

  const turnsFrom = (lane: Lane): readonly Turn[] => turnsAt(lane.to).get(lane) ?? [];

  const shorts = new Map<Lane, number>();
  const shortOf = (lane: Lane): number => {
    let shortM = shorts.get(lane);
    if (shortM === undefined) {
      const others = [...turnsAt(lane.to)].filter(([from]) => from !== lane);
      shortM = shortFor(
        lane,
        others.flatMap(([, made]) => made),
      );
      shorts.set(lane, shortM);
    }
    return shortM;
  };

  return {
    lanes,
    junctions,
    turnsFrom,
    shortOf,
    isDeadEnd: (lane) =>
      junctions[lane.to]?.open !== true &&
      turnsFrom(lane).every((turn) => Math.abs(turn.bendRad) > 2.7),
    near(x, z, radiusM, out): void {
      for (let i = Math.floor((x - radiusM) / CELL_M); i <= (x + radiusM) / CELL_M; i += 1) {
        for (let j = Math.floor((z - radiusM) / CELL_M); j <= (z + radiusM) / CELL_M; j += 1) {
          for (const lane of cells.get(`${String(i)},${String(j)}`) ?? []) {
            if (!out.includes(lane)) out.push(lane);
          }
        }
      }
    },
  };
}

/**
 * Whether `to` is the lane in front of `from`, or `from` the one behind a lane that would get
 * nobody. If all changed lanes on the same few metres, each would wait for the others for ever.
 */
function keepsLane(from: Lane, to: Lane, junction: JunctionInfo): boolean {
  const ahead = nearestTo(
    junction.leaving.filter((lane) => lane.street === to.street),
    (lane) => apart(from, lane),
  );
  if (ahead === to) return true;
  const beside = junction.arriving.filter((lane) => lane.street === from.street);
  const isServed = beside.some(
    (lane) =>
      nearestTo(
        junction.leaving.filter((other) => other.street === to.street),
        (other) => apart(lane, other),
      ) === to,
  );
  return !isServed && nearestTo(beside, (lane) => apart(lane, to)) === from;
}

function apart(from: Lane, to: Lane): number {
  const n = from.xs.length - 1;
  return Math.hypot((to.xs[0] ?? 0) - (from.xs[n] ?? 0), (to.zs[0] ?? 0) - (from.zs[n] ?? 0));
}

function nearestTo(lanes: readonly Lane[], away: (lane: Lane) => number): Lane | undefined {
  let best: Lane | undefined;
  for (const lane of lanes) if (best === undefined || away(lane) < away(best)) best = lane;
  return best;
}

/** With its ends this near each other, a turn sharper than that would be a turn on the spot. */
const PIVOT_GAP_M = 3;
const PIVOT_RAD = 2.2;

function buildTurn(
  from: Lane,
  to: Lane,
  junction: number,
  id: number,
  isLastResort = false,
  keepsRoad = false,
): (Turn & { crosses: Turn[] }) | null {
  const n = from.xs.length - 1;
  const ax = from.xs[n] ?? 0;
  const az = from.zs[n] ?? 0;
  const bx = to.xs[0] ?? 0;
  const bz = to.zs[0] ?? 0;
  const [fx, fz] = unit(ax - (from.xs[n - 1] ?? 0), az - (from.zs[n - 1] ?? 0));
  const [tx, tz] = unit((to.xs[1] ?? 0) - bx, (to.zs[1] ?? 0) - bz);
  const bendRad = Math.atan2(fx * tz - fz * tx, fx * tx + fz * tz);
  const gap = Math.hypot(bx - ax, bz - az);
  // Two streets that meet at a sliver of an angle: no car gets round that on the spot.
  const back = Math.abs(bendRad) > (gap < PIVOT_GAP_M ? PIVOT_RAD : 2.7);
  if (back && !isLastResort && from.street !== to.street) return null;
  // From the wrong lane of two: right turns from the kerb, left ones from the middle.
  if (!isLastResort && from.index > 0 && bendRad > 0.6) return null;
  // A road nobody could steer: the start of it is behind.
  if (!back && !isLastResort && gap > 1 && (bx - ax) * fx + (bz - az) * fz < -1) return null;

  // Handles as long as a circle through both ends would need, and a wide swing to turn round.
  const reach = back ? Math.max(9, gap) : gap * (0.34 + 0.06 * Math.min(2, Math.abs(bendRad)) ** 2);
  const steps = Math.max(3, Math.min(16, Math.round((gap + (back ? 14 : 0)) / 1.6)));
  const points = curve(
    { x: ax, y: from.ys[n] ?? 0, z: az },
    { x: bx, y: to.ys[0] ?? 0, z: bz },
    [fx, fz],
    [tx, tz],
    reach,
    steps,
  );
  const top = Math.min(from.speedMps, to.speedMps);
  return {
    kind: 'turn',
    id,
    junction,
    from,
    to,
    bendRad,
    crosses: [],
    keepsRoad,
    ...toPath(
      points,
      back ? 2.6 : top,
      from.isHighway && to.isHighway ? HIGHWAY_SIDEWAYS_MPS2 : SIDEWAYS_MPS2,
    ),
  };
}

/** From one point to another, leaving along `out` and arriving along `into`. */
function curve(
  a: PathPoint,
  b: PathPoint,
  out: readonly [number, number],
  into: readonly [number, number],
  reach: number,
  steps: number,
): StreetPoint[] {
  const points: StreetPoint[] = [];
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps;
    const u = 1 - t;
    const c0 = u * u * u;
    const c1 = 3 * u * u * t;
    const c2 = 3 * u * t * t;
    const c3 = t * t * t;
    points.push({
      x: c0 * a.x + c1 * (a.x + out[0] * reach) + c2 * (b.x - into[0] * reach) + c3 * b.x,
      z: c0 * a.z + c1 * (a.z + out[1] * reach) + c2 * (b.z - into[1] * reach) + c3 * b.z,
      y: a.y + (b.y - a.y) * t,
    });
  }
  return points;
}

function unit(x: number, z: number): readonly [number, number] {
  const size = Math.hypot(x, z) || 1;
  return [x / size, z / size];
}

/** How far in front of where it starts a car turning round in the street swings out. */
const ROUND_REACH_M = 9;

/** Round and back in the middle of a street, from `s` along one lane into one the other way. */
export function turnRound(from: Lane, s: number, to: Lane, joinM: number): Turn {
  const a = { x: 0, y: 0, z: 0 };
  const b = { x: 0, y: 0, z: 0 };
  const next = { x: 0, y: 0, z: 0 };
  pointAlong(from, s, a);
  pointAlong(from, s + 0.5, next);
  const [fx, fz] = unit(next.x - a.x, next.z - a.z);
  pointAlong(to, joinM, b);
  pointAlong(to, joinM + 0.5, next);
  const [tx, tz] = unit(next.x - b.x, next.z - b.z);
  const line = curve(a, b, [fx, fz], [tx, tz], ROUND_REACH_M, 12);
  return {
    kind: 'turn',
    id: -1,
    junction: -1,
    from,
    to,
    leaveM: s,
    joinM,
    bendRad: -Math.PI,
    crosses: [],
    keepsRoad: false,
    ...toPath(line, 2.2),
  };
}

/** Two cars this near, middle to middle and side by side, would touch. */
const ABREAST_M = 2.2;
/** Between the axles of an ordinary car: its tail cuts the corner by as much as that makes it. */
const AXLES_M = 2.8;
const MOST_SHORT_M = 6;

/** Where the nose of a car waiting in `lane` is out of the way of every one of `turns`. */
function shortFor(lane: Lane, turns: readonly Turn[]): number {
  const nose = { x: 0, y: 0, z: 0 };
  const front = { x: 0, y: 0, z: 0 };
  const rear = { x: 0, y: 0, z: 0 };
  const swept: { readonly x: number; readonly z: number }[] = [];
  const end = lane.xs.length - 1;
  const endX = lane.xs[end] ?? 0;
  const endZ = lane.zs[end] ?? 0;
  const on = (turn: Turn, s: number, out: PathPoint): void => {
    if (s < 0) pointAlong(turn.from, turn.from.lengthM + s, out);
    else if (s > turn.lengthM) pointAlong(turn.to, s - turn.lengthM, out);
    else pointAlong(turn, s, out);
  };
  for (const turn of turns) {
    for (let s = 0; s < turn.lengthM + AXLES_M; s += 0.7) {
      on(turn, s, front);
      on(turn, s - AXLES_M, rear);
      for (const t of [0, 0.5]) {
        const x = front.x + (rear.x - front.x) * t;
        const z = front.z + (rear.z - front.z) * t;
        if (Math.hypot(x - endX, z - endZ) < MOST_SHORT_M + ABREAST_M) swept.push({ x, z });
      }
    }
  }
  const most = Math.min(MOST_SHORT_M, lane.lengthM * 0.3);
  for (let shortM = 0; shortM < most; shortM += 0.5) {
    pointAlong(lane, lane.lengthM - shortM, nose);
    if (!swept.some(({ x, z }) => Math.hypot(x - nose.x, z - nose.z) < ABREAST_M)) return shortM;
  }
  // No use waiting anywhere: these two streets are one another's.
  return 0;
}

/** Two cars this near on two turns would touch, squared. */
const TOUCH_M2 = 8.4;

/** Whether two cars on these at once could touch. */
function doCross(one: Turn, other: Turn): boolean {
  if (one.to === other.to) return true;
  // Read out once: a city square asks this for a few hundred thousand pairs of points in the
  // frame it arrives.
  const { xs, zs } = other;
  for (let i = 0; i < one.xs.length; i += 1) {
    const x = one.xs[i] ?? 0;
    const z = one.zs[i] ?? 0;
    for (let j = 0; j < xs.length; j += 1) {
      const dx = x - (xs[j] ?? 0);
      const dx2 = dx * dx;
      if (dx2 >= TOUCH_M2) continue;
      const dz = z - (zs[j] ?? 0);
      if (dx2 + dz * dz < TOUCH_M2) return true;
    }
  }
  return false;
}

// ---- signals -----------------------------------------------------------------

export const GREEN_S = 11;
export const AMBER_S = 2.5;
/** Both ways red, for whoever is still in the middle. */
export const CLEAR_S = 1.5;
const HALF_S = GREEN_S + AMBER_S + CLEAR_S;

export type Light = 'green' | 'amber' | 'red';

/** Neighbouring junctions are out of step, so that a street is not all one colour. */
export function lightAt(junction: number, phase: 0 | 1, elapsedS: number): Light {
  const cycle = HALF_S * 2;
  const offset = ((Math.imul(junction + 3, 40503) >>> 0) % 97) / 97;
  const now = (elapsedS + offset * cycle + (phase === 1 ? HALF_S : 0)) % cycle;
  if (now < GREEN_S) return 'green';
  return now < GREEN_S + AMBER_S ? 'amber' : 'red';
}
