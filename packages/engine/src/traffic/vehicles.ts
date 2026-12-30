/** What drives about: sizes and manners, for the driving and for the drawing. */

export type VehicleKind =
  | 'waymore' | 'sedan' | 'hatch' | 'pickup' | 'van' | 'truck' | 'bus' | 'cyclist' | 'police'
  | 'tourbus' | 'motorbike'; // prettier-ignore

export interface VehicleSpec {
  readonly lengthM: number;
  readonly widthM: number;
  readonly heightM: number;
  readonly wheelBaseM: number;
  /** From the front axle to the front bumper. */
  readonly noseM: number;
  readonly wheelRadiusM: number;
  /** Half the distance between the middles of the tyres. */
  readonly trackM: number;
  readonly accelMps2: number;
  /** Of the speed the street allows. */
  readonly pace: number;
  /** How often one of these turns up. They need not add to anything. */
  readonly share: number;
}

export const VEHICLES: Readonly<Record<VehicleKind, VehicleSpec>> = Object.freeze({
  waymore: {
    lengthM: 4.68,
    widthM: 1.9,
    heightM: 1.62,
    wheelBaseM: 2.9,
    noseM: 0.86,
    wheelRadiusM: 0.37,
    trackM: 0.8,
    accelMps2: 1.7,
    pace: 0.92,
    share: 52,
  },
  sedan: {
    lengthM: 4.6,
    widthM: 1.82,
    heightM: 1.43,
    wheelBaseM: 2.72,
    noseM: 0.88,
    wheelRadiusM: 0.33,
    trackM: 0.77,
    accelMps2: 2.2,
    pace: 1.06,
    share: 13,
  },
  hatch: {
    lengthM: 3.9,
    widthM: 1.76,
    heightM: 1.5,
    wheelBaseM: 2.5,
    noseM: 0.74,
    wheelRadiusM: 0.32,
    trackM: 0.75,
    accelMps2: 2.1,
    pace: 1,
    share: 11,
  },
  pickup: {
    lengthM: 5.3,
    widthM: 1.94,
    heightM: 1.8,
    wheelBaseM: 3.3,
    noseM: 0.92,
    wheelRadiusM: 0.4,
    trackM: 0.82,
    accelMps2: 2.2,
    pace: 1.08,
    share: 6,
  },
  van: {
    lengthM: 5.3,
    widthM: 1.96,
    heightM: 2.25,
    wheelBaseM: 3.25,
    noseM: 0.9,
    wheelRadiusM: 0.35,
    trackM: 0.82,
    accelMps2: 1.6,
    pace: 0.98,
    share: 7,
  },
  truck: {
    lengthM: 7.2,
    widthM: 2.2,
    heightM: 3.1,
    wheelBaseM: 4.2,
    noseM: 1.1,
    wheelRadiusM: 0.43,
    trackM: 0.9,
    accelMps2: 1.1,
    pace: 0.88,
    share: 4,
  },
  bus: {
    lengthM: 10.4,
    widthM: 2.46,
    heightM: 3.05,
    wheelBaseM: 5.6,
    noseM: 2.3,
    wheelRadiusM: 0.48,
    trackM: 1.02,
    accelMps2: 1,
    pace: 0.82,
    share: 3,
  },
  cyclist: {
    lengthM: 1.75,
    widthM: 0.6,
    heightM: 1.75,
    wheelBaseM: 1.05,
    noseM: 0.35,
    wheelRadiusM: 0.34,
    trackM: 0,
    accelMps2: 1.2,
    pace: 0.5,
    share: 6,
  },
  /** Never one of the crowd: `wanted/` sends for it, and drives it. */
  police: {
    lengthM: 4.6,
    widthM: 1.82,
    heightM: 1.56,
    wheelBaseM: 2.72,
    noseM: 0.88,
    wheelRadiusM: 0.33,
    trackM: 0.77,
    accelMps2: 5,
    pace: 2,
    share: 0,
  },
  /** Two decks and no roof. This and the next are only out on the highway, see `highway.ts`. */
  tourbus: {
    lengthM: 9.8,
    widthM: 2.46,
    heightM: 3.9,
    wheelBaseM: 5.2,
    noseM: 2.2,
    wheelRadiusM: 0.48,
    trackM: 1.02,
    accelMps2: 1,
    pace: 0.86,
    share: 0,
  },
  motorbike: {
    lengthM: 2.15,
    widthM: 0.8,
    heightM: 1.6,
    wheelBaseM: 1.45,
    noseM: 0.35,
    wheelRadiusM: 0.33,
    trackM: 0,
    accelMps2: 3.4,
    pace: 1.12,
    share: 0,
  },
});

export const VEHICLE_KINDS = Object.freeze(Object.keys(VEHICLES)) as readonly VehicleKind[];

/** Kinds that need a full-width street. */
export function isLarge(kind: VehicleKind): boolean {
  return kind === 'truck' || kind === 'bus' || kind === 'tourbus';
}

export function pickKind(random: number, allowLarge: boolean): VehicleKind {
  const kinds = VEHICLE_KINDS.filter((kind) => allowLarge || !isLarge(kind));
  let left = random * kinds.reduce((sum, kind) => sum + VEHICLES[kind].share, 0);
  for (const kind of kinds) {
    left -= VEHICLES[kind].share;
    if (left < 0) return kind;
  }
  return 'waymore';
}
