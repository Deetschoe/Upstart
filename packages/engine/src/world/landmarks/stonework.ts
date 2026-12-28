/** What the classical buildings round the Civic Center have in common: granite, columns, gables. */
import { SF_LANDMARK_SURFACE, SF_SURFACE } from '../../render/sf-shader.js';
import { SF_DRESS } from '../../render/sf-stone-shader.js';
import {
  circle,
  paint,
  rectangle,
  type Corner,
  type Model,
  type Ring,
  type Skin,
} from '../landmark-model.js';

/** Granite from the same quarry in the Sierra, for all of them. */
export const GRANITE = paint(0xe6e1d4);
export const LEAD = paint(0x66737f);
export const GILT = paint(0xd9a63a);
export const DECK: Skin = { kind: SF_SURFACE.roof, paint: paint(0xa7a59c) };

/** Stone in one of the ways it is dressed. `topM` is the cornice its windows are measured from. */
export function stone(dress: number, topM: number, pitchM?: number): Skin {
  return {
    kind: SF_LANDMARK_SURFACE.plain,
    paint: GRANITE,
    topM,
    dress,
    ...(pitchM === undefined ? {} : { pitchM }),
  };
}

export function shifted(ring: Ring, along: number, across: number): Ring {
  return ring.map(([a, c, up]): Corner => [a + along, c + across, up]);
}

/** A column with its foot and its capital, both square blocks. */
export function column(
  model: Model,
  [along, across]: readonly [number, number],
  radius: number,
  from: number,
  to: number,
  sides = 8,
): void {
  const skin = stone(SF_DRESS.ashlar, to);
  const cap = radius * 1.35;
  model.walls(
    [
      shifted(circle(radius, sides, from), along, across),
      shifted(circle(radius * 0.86, sides, to - cap), along, across),
    ],
    skin,
    true,
  );
  model.walls(
    [
      rectangle(radius * 0.86, radius * 0.86, to - cap, [along, across]),
      rectangle(radius * 1.3, radius * 1.3, to, [along, across]),
    ],
    skin,
  );
}

/** A block with a level top, from one height to another. */
export function block(
  model: Model,
  ring: (up: number) => Ring,
  from: number,
  to: number,
  skin: Skin,
  roof: Skin = skin,
): void {
  model.walls([ring(from), ring(to)], skin);
  model.lid(ring(to), roof);
}

/** Where a gable goes: which way it faces, its front and back, its middle, half its width. */
export interface Gable {
  readonly front: number;
  readonly back: number;
  readonly middle: number;
  readonly halfM: number;
  readonly eavesM: number;
  readonly riseM: number;
}

/** A gable facing along the first axis, its triangle set back from the cornice that frames it. */
export function gable(
  model: Model,
  { front, back, middle, halfM, eavesM, riseM }: Gable,
  far: boolean,
): void {
  const out = Math.sign(front - back);
  const top = eavesM + riseM;
  const skin = stone(SF_DRESS.ashlar, top);
  const [face, frame] = [front - out * 0.9, front + out * 0.9];
  model.walls(
    [
      [
        [face, middle - halfM * out, eavesM],
        [face, middle + halfM * out, eavesM],
      ],
      [
        [face, middle, top],
        [face, middle, top],
      ],
    ],
    skin,
  );
  const roof: Skin = { ...skin, paint: LEAD, dress: SF_DRESS.slate };
  for (const side of [1, -1]) {
    const across = middle + side * halfM;
    const eave: Corner = [frame, across, eavesM];
    const ridge: Corner = [frame, middle, top];
    const spine: Corner = [back, middle, top];
    const behind: Corner = [back, across, eavesM];
    model.plate(side * out > 0 ? [eave, behind, spine, ridge] : [eave, ridge, spine, behind], roof);
    if (!far) {
      const lift = (corner: Corner): Corner => [front + out * 0.35, corner[1], corner[2] - 0.3];
      model.bar(lift(eave), lift(ridge), 0.15 * riseM + 0.1, skin);
    }
  }
}
