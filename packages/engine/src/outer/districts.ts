/**
 * What the houses of each part of town are painted like, and which of them are shops or sheds.
 *
 * `world/sf-surface.ts` takes a house's colour from the height of its roof, to two centimetres, so
 * that it comes out the same in every copy of it. Here that is used backwards: a roof is moved by
 * a hand or two until the colour is one this part of town has. The bake decides, and the game,
 * which draws the walls from the same numbers, needs to be told nothing.
 */
import { paintOf } from '../world/sf-surface.js';

/** Into `FACADES` in `world/sf-surface.ts`. */
const P = Object.freeze({
  cream: 0,
  tan: 1,
  terracotta: 2,
  mist: 3,
  sage: 4,
  butter: 5,
  lilac: 6,
  white: 7,
  taupe: 8,
  pink: 9,
  blue: 10,
  pale: 11,
});

export type HouseUse = 'home' | 'shop' | 'shed';

interface District {
  readonly name: string;
  isHere(x: number, z: number): boolean;
  /** Colours, as often as they are to be met. */
  readonly homes: readonly number[];
}

const SHEDS: readonly number[] = [P.taupe, P.pale, P.terracotta, P.taupe, P.mist, P.tan];

/** First match wins. Metres of the game. */
export const DISTRICTS: readonly District[] = Object.freeze([
  {
    // White plaster and red roofs, and the brick of the old fort.
    name: 'presidio',
    isHere: (x, z) => x < -2300 && z < -1300 && !(x > -3300 && z > -1500),
    homes: [P.white, P.cream, P.white, P.terracotta],
  },
  {
    name: 'waterfront',
    isHere: (_, z) => z < -2900,
    homes: [P.cream, P.white, P.tan, P.pale, P.terracotta, P.butter],
  },
  {
    // One builder's plaster boxes, each a pastel of its own.
    name: 'sunset',
    isHere: (x, z) => x < -3031 && z > 1500,
    homes: [P.cream, P.butter, P.pink, P.white, P.sage, P.pale, P.mist, P.white, P.blue],
  },
  {
    name: 'richmond',
    isHere: (x) => x < -3031,
    homes: [P.cream, P.white, P.tan, P.pale, P.mist, P.white, P.butter],
  },
  {
    // Brick and corrugated iron, down by the docks.
    name: 'dogpatch',
    isHere: (x) => x > 2250,
    homes: [P.terracotta, P.taupe, P.mist, P.pale, P.tan],
  },
  {
    name: 'potrero',
    isHere: (x) => x > 1330,
    homes: [P.mist, P.white, P.sage, P.blue, P.cream, P.butter, P.pale],
  },
  {
    name: 'mission',
    isHere: (x) => x > -960,
    homes: [P.blue, P.terracotta, P.butter, P.sage, P.lilac, P.pink, P.cream, P.butter, P.pink],
  },
  {
    // Castro and Noe Valley: painted timber.
    name: 'castro',
    isHere: () => true,
    homes: [P.lilac, P.cream, P.sage, P.blue, P.white, P.butter, P.mist, P.pink],
  },
]);

export function districtAt(x: number, z: number): string {
  return DISTRICTS.find((district) => district.isHere(x, z))!.name;
}

/** How far a roof may be moved, in the steps `paintOf` counts in. */
const REACH = 60;

/**
 * The height a roof has to have for its house to look the way it should.
 *
 * @param step The true height in {@link paintOf}'s steps.
 * @param pick Anything that stays the same for this house.
 */
export function roofStepFor(
  step: number,
  heightM: number,
  use: HouseUse,
  x: number,
  z: number,
  pick: number,
): number {
  const { homes } = DISTRICTS.find((district) => district.isHere(x, z))!;
  const colours = use === 'shed' ? SHEDS : homes;
  const colour = colours[pick % colours.length]!;
  let best = step;
  let bestScore = -Infinity;
  for (let n = 0; n <= REACH * 2; n += 1) {
    const by = n % 2 === 0 ? n / 2 : -(n + 1) / 2;
    const found = paintOf(step + by, heightM);
    const isRight = use === 'shed' ? found.isShed : use === (found.isShop ? 'shop' : 'home');
    const score =
      (isRight && (use === 'shed' || !found.isShed) ? 200 : 0) +
      (found.colour === colour ? 60 : colours.includes(found.colour) ? 30 : 0) -
      // Shopfronts come out grey more often than not, and a street of those looks shut.
      (found.colour === P.mist && colour !== P.mist ? 25 : 0) -
      Math.abs(by);
    if (score > bestScore) {
      best = step + by;
      bestScore = score;
    }
  }
  return best;
}
