/**
 * What a café is made of: everything `places/cafes/<id>.ts` has to say about one. The sushi shop
 * has a page of art too and is made of the same.
 */

import type { ArtName, ArtPainter } from './cafe-art.js';
import type { PlaceId } from './doors.js';
import type { RoomPlan } from './room-kit.js';
import type { FrontLook } from './shopfronts.js';

/** The street side. The same door, trim and windows are used on the inside of the front wall. */
export interface CafeFront extends FrontLook {
  /** The colour the name is written in, and the colour behind it. */
  readonly sign: { readonly ink: string; readonly ground: string };
  readonly lettering: 'hand' | 'sans' | 'serif' | 'mono';
}

export interface CafePlan extends RoomPlan {
  readonly id: PlaceId;
  readonly front: CafeFront;
  /** Pictures of its own, in place of the ones drawn from what is above. */
  readonly art?: Partial<Readonly<Record<ArtName, ArtPainter>>>;
}
