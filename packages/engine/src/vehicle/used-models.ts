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

const ENTRIES: readonly Entry[] = [
  {
    id: 'beige',
    kind: 'sedan',
    name: 'Beige saloon',
    says: 'Runs. Mostly. Fourth door is from a cousin.',
    dollars: 160,
    paint: 0xc9b592,
    wear: 0.78,
    manner: { engine: 0.78, top: 0.8, lean: 1.25, pitch: 0.92 },
  },
  {
    id: 'leaner',
    kind: 'hatch',
    name: 'Red hatchback',
    says: 'Has opinions about left.',
    dollars: 210,
    paint: 0xb5352c,
    wear: 0.7,
    manner: { engine: 0.95, grip: 0.95 },
    fault: 'pulls',
  },
  {
    id: 'lessons',
    kind: 'hatch',
    name: 'Ex driving school',
    says: 'Never been fast. Never been asked.',
    dollars: 290,
    paint: 0xf1efe6,
    wear: 0.35,
    manner: { engine: 0.62, top: 0.62, brakes: 1.5, pitch: 1.08 },
  },
  {
    id: 'lashes',
    kind: 'hatch',
    name: 'Pink hatchback',
    says: 'Lashes are load-bearing.',
    dollars: 340,
    paint: 0xe48aa8,
    wear: 0.3,
    manner: { mass: 0.9, engine: 1.05, pitch: 1.16 },
  },
  {
    id: 'woody',
    kind: 'sedan',
    name: 'Woody',
    says: 'The wood is a sticker. The rot is real.',
    dollars: 420,
    paint: 0x51684e,
    wear: 0.55,
    manner: { mass: 1.25, engine: 1, lean: 1.5, grip: 0.86, pitch: 0.9 },
  },
  {
    id: 'cab',
    kind: 'sedan',
    name: 'Retired cab',
    says: 'Horn works. Sometimes when asked.',
    dollars: 480,
    paint: 0xe9b32a,
    wear: 0.62,
    manner: { engine: 1.1, top: 1.04, grip: 1.04 },
    fault: 'honks',
  },
  {
    id: 'farm',
    kind: 'pickup',
    name: 'Farm truck',
    says: 'Hay included. Goat not included.',
    dollars: 560,
    paint: 0x5d8296,
    wear: 0.9,
    manner: { engine: 1.1, top: 0.86, grip: 0.95, pitch: 0.92 },
    fault: 'coughs',
  },
  {
    id: 'bakery',
    kind: 'van',
    name: 'Bread van',
    says: 'Smells great. Always will.',
    dollars: 640,
    paint: 0xe8d9b4,
    wear: 0.5,
    manner: { engine: 1.05 },
  },
  {
    id: 'camper',
    kind: 'van',
    name: 'Camper',
    says: 'Two bedrooms if you are flexible.',
    dollars: 1450,
    paint: 0xd9743a,
    wear: 0.4,
    manner: { mass: 1.2, engine: 0.95, top: 0.9, lean: 1.3 },
  },
  {
    id: 'fins',
    kind: 'sedan',
    name: 'Fifties cruiser',
    says: 'Turns like a pier.',
    dollars: 1900,
    paint: 0x57b6ae,
    wear: 0.12,
    manner: { mass: 1.4, engine: 1.45, top: 1.08, grip: 0.8, lean: 1.8, pitch: 0.78 },
  },
  {
    id: 'lowrider',
    kind: 'sedan',
    name: 'Lowrider',
    says: 'Hops at lights. Neighbours know.',
    dollars: 2600,
    paint: 0x6b2f8f,
    wear: 0.04,
    manner: { mass: 1.1, engine: 1.25, grip: 1.1, lean: 0.8, pitch: 0.84 },
    fault: 'hops',
  },
  {
    id: 'comma',
    kind: 'hatch',
    name: 'The Comma',
    says: 'My son built it. My son is grounded.',
    dollars: 4400,
    paint: 0x2ad14f,
    wear: 0.06,
    manner: { mass: 0.86, engine: 2.5, top: 1.7, grip: 1.35, lean: 0.5, brakes: 1.5, pitch: 1.3 },
  },

  {
    id: 'granny',
    kind: 'cyclist',
    name: 'Shopper, one basket',
    says: 'Has carried a turkey.',
    dollars: 45,
    paint: 0x7fb59a,
    wear: 0.6,
    manner: { engine: 0.85, top: 0.86 },
  },
  {
    id: 'streamers',
    kind: 'cyclist',
    name: 'My daughter’s old bike',
    says: 'She is thirty now. She approves.',
    dollars: 30,
    paint: 0xe05fa8,
    wear: 0.3,
    manner: { engine: 0.75, top: 0.72 },
  },
  {
    id: 'fixie',
    kind: 'cyclist',
    name: 'Fixed gear',
    says: 'Brakes: no.',
    dollars: 120,
    paint: 0xf0efe9,
    wear: 0.15,
    manner: { mass: 0.94, engine: 1.15, top: 1.14, brakes: 0.22 },
  },
  {
    id: 'cargo',
    kind: 'cyclist',
    name: 'Cargo bike',
    says: 'Fits two kids or one amplifier.',
    dollars: 260,
    paint: 0x2f68b0,
    wear: 0.25,
    manner: { mass: 1.35, engine: 1.15, top: 0.92, grip: 0.9 },
  },
  {
    id: 'racer',
    kind: 'cyclist',
    name: 'Road racer',
    says: 'Too fast for me. Also my knee.',
    dollars: 480,
    paint: 0xd9372f,
    wear: 0.05,
    manner: { mass: 0.88, engine: 1.5, top: 1.45, grip: 1.12, brakes: 1.15 },
  },
  {
    id: 'electric',
    kind: 'cyclist',
    name: 'Home-made e-bike',
    says: 'Do not touch the lunch box.',
    dollars: 650,
    paint: 0x31353c,
    wear: 0.45,
    manner: { mass: 1.2, engine: 2.4, top: 1.6, brakes: 0.8 },
  },

  {
    id: 'rust-one',
    kind: 'cyclist',
    name: 'Kitchen bike',
    says: 'Free.',
    dollars: 0,
    paint: 0x9a5a34,
    wear: 1,
    manner: { engine: 0.72, top: 0.78, brakes: 0.6 },
    isFree: true,
  },
  {
    id: 'rust-two',
    kind: 'cyclist',
    name: 'Kitchen bike',
    says: 'Free.',
    dollars: 0,
    paint: 0x6d7a4c,
    wear: 1,
    manner: { engine: 0.78, top: 0.74, brakes: 0.7 },
    isFree: true,
  },
  {
    id: 'rust-three',
    kind: 'cyclist',
    name: 'Kitchen bike',
    says: 'Free.',
    dollars: 0,
    paint: 0x54718c,
    wear: 1,
    manner: { engine: 0.68, top: 0.82, brakes: 0.5 },
    isFree: true,
  },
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
