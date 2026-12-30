/**
 * The road over the Golden Gate Bridge as one highway: the bridge itself and Doyle Drive, the
 * climb to it from the Marina, with the way off to the south through the Presidio.
 *
 * The map of the city has all of it, but as streets like any others, with a stop sign wherever
 * two pieces meet. Here the pieces are named, by where they are, and get lanes, a speed and the
 * right of way. The lanes that go on from one piece to the next are the {@link STREAMS}: no two of
 * them ever share a lane, so nobody has to merge and nobody has to give way.
 */

import type { Street, StreetMap, StreetPoint } from './streets.js';

type Spot = readonly [x: number, z: number];

/** Metres to the right of the middle, lane by lane from the kerb. */
interface Taper {
  readonly at: 'start' | 'end';
  readonly offsets: readonly number[];
}

interface Piece {
  /** The junctions at its ends and a point on it, for telling it from one that runs beside it. */
  readonly from: Spot;
  readonly mid: Spot;
  readonly to: Spot;
  readonly lanes: number;
  readonly speedMps: number;
  readonly taper?: Taper;
}

/** Forty-five miles an hour on the bridge, and a little less on the way to it. */
const BRIDGE_MPS = 20;
const DRIVE_MPS = 17;
/** So near a junction or a point of the map is that one. */
const SAME_M = 25;
/** Over how much road lanes come together where the highway divides. */
const TAPER_M = 45;
/** Side by side there, which is as near as two buses can be. */
const ABREAST_M = 2.95;
/** A point this often, or the taper would have no corners to bend at. */
const STEP_M = 8;

// prettier-ignore
const PIECES = Object.freeze({
  bridgeNorth: { from: [-4879, -3078], mid: [-5202, -4351], to: [-5331, -5699], lanes: 3, speedMps: BRIDGE_MPS },
  bridgeSouth: { from: [-5331, -5699], mid: [-5210, -4343], to: [-4892, -3059], lanes: 3, speedMps: BRIDGE_MPS },
  plazaSouth: { from: [-4892, -3059], mid: [-4885, -3051], to: [-4868, -3047], lanes: 3, speedMps: DRIVE_MPS },
  hillSouth: { from: [-4868, -3047], mid: [-4781, -2930], to: [-4679, -2831], lanes: 3, speedMps: DRIVE_MPS },
  doyleEast1: { from: [-4679, -2831], mid: [-4615, -2783], to: [-4544, -2730], lanes: 2, speedMps: DRIVE_MPS, taper: { at: 'start', offsets: [0, -ABREAST_M] } },
  doyleEast2: { from: [-4544, -2730], mid: [-4483, -2706], to: [-4418, -2678], lanes: 2, speedMps: DRIVE_MPS },
  doyleEast3: { from: [-4418, -2678], mid: [-4399, -2671], to: [-4380, -2664], lanes: 2, speedMps: DRIVE_MPS },
  doyleEast4: { from: [-4380, -2664], mid: [-4292, -2639], to: [-4208, -2626], lanes: 2, speedMps: DRIVE_MPS },
  parkSouth1: { from: [-4679, -2831], mid: [-4615, -2772], to: [-4544, -2730], lanes: 2, speedMps: DRIVE_MPS, taper: { at: 'start', offsets: [ABREAST_M, 0] } },
  parkSouth2: { from: [-4544, -2730], mid: [-4440, -2628], to: [-4428, -2490], lanes: 2, speedMps: DRIVE_MPS },
  parkSouth3: { from: [-4428, -2490], mid: [-4428, -2475], to: [-4415, -2458], lanes: 2, speedMps: DRIVE_MPS },
  parkSouth4: { from: [-4415, -2458], mid: [-4430, -2285], to: [-4418, -2114], lanes: 2, speedMps: DRIVE_MPS },
  doyleWest1: { from: [-4208, -2626], mid: [-4300, -2663], to: [-4382, -2697], lanes: 2, speedMps: DRIVE_MPS },
  doyleWest2: { from: [-4382, -2697], mid: [-4401, -2697], to: [-4424, -2716], lanes: 2, speedMps: DRIVE_MPS },
  doyleWest3: { from: [-4424, -2716], mid: [-4481, -2732], to: [-4538, -2762], lanes: 2, speedMps: DRIVE_MPS },
  doyleWest4: { from: [-4538, -2762], mid: [-4678, -2858], to: [-4795, -2978], lanes: 2, speedMps: DRIVE_MPS, taper: { at: 'end', offsets: [0, -ABREAST_M] } },
  parkNorth: { from: [-4424, -2716], mid: [-4615, -2840], to: [-4795, -2978], lanes: 2, speedMps: DRIVE_MPS, taper: { at: 'end', offsets: [ABREAST_M, 0] } },
  hillNorth: { from: [-4795, -2978], mid: [-4827, -3015], to: [-4868, -3047], lanes: 3, speedMps: DRIVE_MPS },
  plazaNorth: { from: [-4868, -3047], mid: [-4870, -3066], to: [-4879, -3078], lanes: 3, speedMps: DRIVE_MPS },
} as const satisfies Readonly<Record<string, Piece>>);

export type PieceName = keyof typeof PIECES;

/** One lane of the highway from end to end, by the pieces it runs along and which lane of each. */
export type Course = readonly (readonly [piece: PieceName, lane: number])[];

// prettier-ignore
export const STREAMS: readonly Course[] = Object.freeze([
  [['bridgeSouth', 0], ['plazaSouth', 0], ['hillSouth', 0], ['parkSouth1', 0], ['parkSouth2', 0], ['parkSouth3', 0], ['parkSouth4', 0]],
  [['bridgeSouth', 1], ['plazaSouth', 1], ['hillSouth', 1], ['doyleEast1', 0], ['doyleEast2', 0], ['doyleEast3', 0], ['doyleEast4', 0]],
  [['bridgeSouth', 2], ['plazaSouth', 2], ['hillSouth', 2], ['doyleEast1', 1], ['doyleEast2', 1], ['doyleEast3', 1], ['doyleEast4', 1]],
  [['parkNorth', 0], ['hillNorth', 0], ['plazaNorth', 0], ['bridgeNorth', 0]],
  [['doyleWest1', 0], ['doyleWest2', 0], ['doyleWest3', 0], ['doyleWest4', 0], ['hillNorth', 1], ['plazaNorth', 1], ['bridgeNorth', 1]],
  [['doyleWest1', 1], ['doyleWest2', 1], ['doyleWest3', 1], ['doyleWest4', 1], ['hillNorth', 2], ['plazaNorth', 2], ['bridgeNorth', 2]],
] satisfies readonly Course[]);

export interface HighwayMap {
  readonly map: StreetMap;
  /** Which street of the map each piece is. Empty where the highway is not on the map. */
  readonly pieces: ReadonlyMap<PieceName, number>;
}

/** Finds the highway on a map and gives it its lanes. The map as it was, if it is not all there. */
export function withHighway(map: StreetMap): HighwayMap {
  const pieces = new Map<PieceName, number>();
  const names = Object.keys(PIECES) as PieceName[];
  for (const name of names) {
    const street = findStreet(map, PIECES[name]);
    if (street === null) return { map, pieces: new Map() };
    pieces.set(name, street);
  }
  const streets = [...map.streets];
  for (const [name, index] of pieces) {
    const street = streets[index];
    if (street === undefined) continue;
    const piece: Piece = PIECES[name];
    streets[index] = {
      ...street,
      points: sampled(street.points),
      lanes: {
        each: piece.lanes,
        widthM: street.lanes?.widthM ?? street.widthM / piece.lanes,
        speedMps: piece.speedMps,
        isHighway: true,
        ...(piece.taper === undefined ? {} : { taper: { ...piece.taper, overM: TAPER_M } }),
      },
    };
  }
  return { map: { junctions: map.junctions, streets }, pieces };
}

function findStreet(map: StreetMap, piece: Piece): number | null {
  const isAt = (junction: number, [x, z]: Spot): boolean => {
    const at = map.junctions[junction];
    return at !== undefined && Math.hypot(at.x - x, at.z - z) < SAME_M;
  };
  let best: number | null = null;
  let bestM = SAME_M;
  map.streets.forEach((street, index) => {
    if (!street.oneWay || !isAt(street.from, piece.from) || !isAt(street.to, piece.to)) return;
    const awayM = awayFrom(street, piece.mid);
    if (awayM >= bestM) return;
    best = index;
    bestM = awayM;
  });
  return best;
}

function awayFrom(street: Street, [x, z]: Spot): number {
  let bestM = Infinity;
  street.points.forEach((point, i) => {
    const before = street.points[i - 1] ?? point;
    const dx = point.x - before.x;
    const dz = point.z - before.z;
    const size = dx * dx + dz * dz;
    const t = size === 0 ? 0 : ((x - before.x) * dx + (z - before.z) * dz) / size;
    const on = Math.min(1, Math.max(0, t));
    bestM = Math.min(bestM, Math.hypot(before.x + dx * on - x, before.z + dz * on - z));
  });
  return bestM;
}

function sampled(points: readonly StreetPoint[]): readonly StreetPoint[] {
  return points.flatMap((point, i) => {
    const before = points[i - 1];
    if (before === undefined) return [point];
    const steps = Math.ceil(Math.hypot(point.x - before.x, point.z - before.z) / STEP_M);
    return Array.from({ length: Math.max(1, steps) }, (_, n) => {
      const t = (n + 1) / Math.max(1, steps);
      return {
        x: before.x + (point.x - before.x) * t,
        y: before.y + (point.y - before.y) * t,
        z: before.z + (point.z - before.z) * t,
      };
    });
  });
}
