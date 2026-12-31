/**
 * The people who only decorate a place, on offer to be made somebody of.
 *
 * Parks, piers and beaches are full of simple figures: one mesh for all of them, no face, no voice.
 * From across a meadow nobody can tell. Up close anybody can, so whoever owns such figures says
 * here where each of them is and what it is up to, and the street (`people/step-in.ts`) puts a real
 * body with a face in place of the nearest few. Layers never import one another, and both sides
 * of this do no more than import this file.
 */

/** Which lines somebody has: a place, or a kind of one. */
export type ExtraPlace =
  | 'park'
  | 'lake'
  | 'bison'
  | 'rink'
  | 'hill'
  | 'garden'
  | 'museum'
  | 'dolores'
  | 'alamo'
  | 'beach'
  | 'baths'
  | 'pier'
  | 'fort'
  | 'shore'
  | 'lab'
  | 'arena'
  | 'creek'
  | 'airport'
  | 'ramp'
  | 'excelsior'
  | 'mclaren'
  | 'balboa'
  | 'valley'
  | 'candlestick'
  | 'rodeo'
  | 'merced'
  | 'angler'
  | 'funston'
  | 'campus'
  | 'mall'
  | 'ocean'
  | 'sundial'
  | 'zoo';

export type ExtraDoing =
  | 'walk'
  | 'jog'
  | 'skate'
  | 'ride'
  | 'stand'
  | 'look'
  | 'sit'
  | 'lounge'
  | 'lie'
  | 'drum'
  | 'dance'
  | 'play'
  | 'juggle'
  | 'throw'
  | 'tai-chi'
  | 'row'
  | 'serve'
  | 'kite'
  | 'fire'
  | 'swim';

/** What one of them has on, in the few colours that there are. */
export interface ExtraClothes {
  readonly skin: number;
  readonly top: number;
  readonly legs: number;
  readonly hair: number;
  readonly shoe: number;
  /** Bare from the elbow down. */
  readonly isBare: boolean;
  readonly isLongHaired: boolean;
  readonly hat: 'none' | 'cap' | 'sun' | 'helmet';
  readonly hasPack: boolean;
  /** Of the hat and of the pack: a full body has one colour for the two. */
  readonly accent: number;
}

/** Limbs in the order that every figure is built in. */
export const EXTRA_PARTS = 6;

export interface Extra {
  readonly clothes: ExtraClothes;
  place: ExtraPlace;
  readonly isChild: boolean;
  /** Built with bent legs: `swing` then starts from a chair and not from standing. */
  readonly isSeated: boolean;
  doing: ExtraDoing;
  /** Nothing in the wardrobe is like it, so nobody stands in for it and the figure itself talks. */
  readonly keepsFigure?: boolean;
  /** In the picture now. Everything below is only true while it is. */
  isShown: boolean;
  /** Between the feet as the figure is built, which for somebody on a blanket is under the grass. */
  x: number;
  y: number;
  z: number;
  /** What it stands on, whatever its feet are up to. */
  floor: number;
  yaw: number;
  size: number;
  mps: number;
  /** Of the whole figure: forward, and to its left. */
  lean: number;
  tilt: number;
  /** Per limb, forward and outward, in radians: body, head, left arm, right arm, left leg, right. */
  readonly swing: Float32Array;
  readonly out: Float32Array;
  /** Set by the street: a full body stands in for the figure, so its owner does not draw it. */
  isPlayed: boolean;
  /** Set by the street: talking, or knocked over, or gone. Its owner stops the figure's clock. */
  isHeld: boolean;
}

export type ExtraIs = Pick<
  Extra,
  'clothes' | 'place' | 'isChild' | 'isSeated' | 'doing' | 'size' | 'keepsFigure'
>;

/** Those that are worked out as puppets already lend their limbs, and there is nothing to copy. */
type Limbs = Pick<Extra, 'swing' | 'out'>;

export function createExtra(is: ExtraIs, limbs?: Limbs): Extra {
  return {
    ...is,
    isShown: false,
    x: 0,
    y: 0,
    z: 0,
    floor: 0,
    yaw: 0,
    mps: 0,
    lean: 0,
    tilt: 0,
    swing: limbs?.swing ?? new Float32Array(EXTRA_PARTS),
    out: limbs?.out ?? new Float32Array(EXTRA_PARTS),
    isPlayed: false,
    isHeld: false,
  };
}

const companies = new Set<readonly Extra[]>();

/** Puts a company up. What comes back takes it away again. */
export function offerExtras(company: readonly Extra[]): () => void {
  companies.add(company);
  return () => {
    companies.delete(company);
    // Whoever stands in for one of these looks here to learn that there is nobody left to be.
    for (const one of company) {
      one.isShown = false;
      one.isPlayed = false;
      one.isHeld = false;
    }
  };
}

export function extrasNow(): ReadonlySet<readonly Extra[]> {
  return companies;
}
