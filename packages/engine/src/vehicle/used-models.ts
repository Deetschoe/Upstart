/**
 * The second-hand vehicles of the city, one entry a vehicle: how it looks, how it goes, what is
 * wrong with it and what its owner has to say about that.
 *
 * Each has a number of its own in place of the paint number of ordinary traffic. A friend's game
 * is told a vehicle's kind and that number and nothing else, so everything about how one looks
 * and drives follows from it here.
 */

/** Ordinary traffic keeps far below this, and a paint number is sixteen bits on the wire. */
export const USED_LOOK_FROM = 0xe000;

export type UsedKind = 'sedan' | 'hatch' | 'pickup' | 'van' | 'cyclist';

/** What it does by itself now and then while somebody drives it. */
export type UsedFault = 'pulls' | 'honks' | 'hops' | 'coughs';

/** Next to an ordinary one of its kind: `1` is no difference. */
export interface UsedManner {
  readonly mass?: number;
  readonly engine?: number;
  readonly top?: number;
  readonly grip?: number;
  readonly lean?: number;
  readonly brakes?: number;
  readonly pitch?: number;
}

export interface UsedModel {
  readonly id: string;
  readonly look: number;
  readonly kind: UsedKind;
  /** What it is called in the app and on the map. */
  readonly name: string;
  /** Dry, short, and true. */
  readonly says: string;
  readonly dollars: number;
  /** Of a car the bodywork, of a bicycle the frame. */
  readonly paint: number;
  /** `0` is new and `1` is a barn. */
  readonly wear: number;
  readonly manner: UsedManner;
  readonly fault?: UsedFault;
  /** A wreck from the Bike Kitchen, which is not for sale. */
  readonly isFree?: true;
}

type Entry = Omit<UsedModel, 'look'>;

const sells = (
  id: string,
  kind: UsedKind,
  name: string,
  says: string,
  dollars: number,
  paint: number,
  wear: number,
  manner: UsedManner,
  fault?: UsedFault,
): Entry => ({ id, kind, name, says, dollars, paint, wear, manner, ...(fault && { fault }) });

const wreck = (id: string, paint: number, engine: number, top: number, brakes: number): Entry => ({
  ...sells(id, 'cyclist', 'Kitchen bike', 'Free.', 0, paint, 1, { engine, top, brakes }),
  isFree: true,
});

const ENTRIES: readonly Entry[] = [
  sells(
    'beige',
    'sedan',
    'Beige saloon',
    'Runs. Mostly. Fourth door is from a cousin.',
    160,
    0xc9b592,
    0.78,
    { engine: 0.78, top: 0.8, lean: 1.25, pitch: 0.92 },
  ),
  sells(
    'leaner',
    'hatch',
    'Red hatchback',
    'Has opinions about left.',
    210,
    0xb5352c,
    0.7,
    { engine: 0.95, grip: 0.95 },
    'pulls',
  ),
  sells(
    'lessons',
    'hatch',
    'Ex driving school',
    'Never been fast. Never been asked.',
    290,
    0xf1efe6,
    0.35,
    { engine: 0.62, top: 0.62, brakes: 1.5, pitch: 1.08 },
  ),
  sells('lashes', 'hatch', 'Pink hatchback', 'Lashes are load-bearing.', 340, 0xe48aa8, 0.3, {
    mass: 0.9,
    engine: 1.05,
    pitch: 1.16,
  }),
  sells('woody', 'sedan', 'Woody', 'The wood is a sticker. The rot is real.', 420, 0x51684e, 0.55, {
    mass: 1.25,
    engine: 1,
    lean: 1.5,
    grip: 0.86,
    pitch: 0.9,
  }),
  sells(
    'cab',
    'sedan',
    'Retired cab',
    'Horn works. Sometimes when asked.',
    480,
    0xe9b32a,
    0.62,
    { engine: 1.1, top: 1.04, grip: 1.04 },
    'honks',
  ),
  sells(
    'farm',
    'pickup',
    'Farm truck',
    'Hay included. Goat not included.',
    560,
    0x5d8296,
    0.9,
    { engine: 1.1, top: 0.86, grip: 0.95, pitch: 0.92 },
    'coughs',
  ),
  sells('bakery', 'van', 'Bread van', 'Smells great. Always will.', 640, 0xe8d9b4, 0.5, {
    engine: 1.05,
  }),
  sells('camper', 'van', 'Camper', 'Two bedrooms if you are flexible.', 1450, 0xd9743a, 0.4, {
    mass: 1.2,
    engine: 0.95,
    top: 0.9,
    lean: 1.3,
  }),
  sells('fins', 'sedan', 'Fifties cruiser', 'Turns like a pier.', 1900, 0x57b6ae, 0.12, {
    mass: 1.4,
    engine: 1.45,
    top: 1.08,
    grip: 0.8,
    lean: 1.8,
    pitch: 0.78,
  }),
  sells(
    'lowrider',
    'sedan',
    'Lowrider',
    'Hops at lights. Neighbours know.',
    2600,
    0x6b2f8f,
    0.04,
    { mass: 1.1, engine: 1.25, grip: 1.1, lean: 0.8, pitch: 0.84 },
    'hops',
  ),
  sells(
    'comma',
    'hatch',
    'The Comma',
    'My son built it. My son is grounded.',
    4400,
    0x2ad14f,
    0.06,
    { mass: 0.86, engine: 2.5, top: 1.7, grip: 1.35, lean: 0.5, brakes: 1.5, pitch: 1.3 },
  ),
  sells('granny', 'cyclist', 'Shopper, one basket', 'Has carried a turkey.', 45, 0x7fb59a, 0.6, {
    engine: 0.85,
    top: 0.86,
  }),
  sells(
    'streamers',
    'cyclist',
    'My daughter’s old bike',
    'She is thirty now. She approves.',
    30,
    0xe05fa8,
    0.3,
    { engine: 0.75, top: 0.72 },
  ),
  sells('fixie', 'cyclist', 'Fixed gear', 'Brakes: no.', 120, 0xf0efe9, 0.15, {
    mass: 0.94,
    engine: 1.15,
    top: 1.14,
    brakes: 0.22,
  }),
  sells('cargo', 'cyclist', 'Cargo bike', 'Fits two kids or one amplifier.', 260, 0x2f68b0, 0.25, {
    mass: 1.35,
    engine: 1.15,
    top: 0.92,
    grip: 0.9,
  }),
  sells('racer', 'cyclist', 'Road racer', 'Too fast for me. Also my knee.', 480, 0xd9372f, 0.05, {
    mass: 0.88,
    engine: 1.5,
    top: 1.45,
    grip: 1.12,
    brakes: 1.15,
  }),
  sells(
    'electric',
    'cyclist',
    'Home-made e-bike',
    'Do not touch the lunch box.',
    650,
    0x31353c,
    0.45,
    { mass: 1.2, engine: 2.4, top: 1.6, brakes: 0.8 },
  ),
  wreck('rust-one', 0x9a5a34, 0.72, 0.78, 0.6),
  wreck('rust-two', 0x6d7a4c, 0.78, 0.74, 0.7),
  wreck('rust-three', 0x54718c, 0.68, 0.82, 0.5),
];

export const USED_MODELS: readonly UsedModel[] = Object.freeze(
  ENTRIES.map((entry, i) => Object.freeze({ ...entry, look: USED_LOOK_FROM + i })),
);

export const FOR_SALE: readonly UsedModel[] = Object.freeze(
  USED_MODELS.filter(({ isFree }) => isFree !== true),
);
export const FREE_BICYCLES: readonly UsedModel[] = Object.freeze(
  USED_MODELS.filter(({ isFree }) => isFree === true),
);

const byId = new Map(USED_MODELS.map((model) => [model.id, model]));

/** The one a paint number stands for, or `null` for ordinary traffic. */
export const usedModelOf = (look: number): UsedModel | null =>
  USED_MODELS[look - USED_LOOK_FROM] ?? null;

export const usedModel = (id: string): UsedModel | null => byId.get(id) ?? null;
