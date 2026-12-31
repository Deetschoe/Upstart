/** What a place that is built by hand can ask of the open data round it. See `index.ts`. */

import type { LandKind } from '../../world/sf-land-use.js';
import type { SightSign } from '../../ui/map-pins.js';

/** Corners in the game's metres, `[x, z]`, in either direction. The last joins the first. */
export type Corners = readonly (readonly [x: number, z: number])[];

export interface LevelGround {
  readonly within: Corners;
  readonly y: number;
  /** How far outside the outline the ground takes to get back to what it was. */
  readonly fadeM: number;
}

export interface CoveredGround {
  readonly within: Corners;
  readonly kind: LandKind;
  /** Which lines a pitch has: see `SF_SPORT`. */
  readonly detail?: number;
  /**
   * Over what the map says of a place, and not only where it says nothing. `growth`: over its lawns, woods and
   * sand, but its car parks and its water still go on top. `all`: over everything.
   */
  readonly over?: 'growth' | 'all';
}

export interface OuterPlace {
  /** As the map lists it. */
  readonly name: string;
  /** Of the sight that stands there, if one does. See `sights/sites.ts`. */
  readonly id?: string;
  /** Its own drawing on the map. Without one it is a landmark like any other. */
  readonly sign?: SightSign;
  readonly x: number;
  readonly z: number;
  /** Where somebody who comes to see it is put down, and which way they look. Without it, near by. */
  readonly stand?: { readonly x: number; readonly z: number; readonly headingRad: number };
}

export interface OuterArea {
  /** No house whose middle is inside is put up. */
  readonly houses: readonly Corners[];
  /** No street or path is laid inside. One that comes from outside ends at the line. */
  readonly streets: readonly Corners[];
  /** No tree, lamp, bench or parked car is put here. */
  readonly furniture: readonly Corners[];
  /** Open land: no tree is planted here, but benches and lamps may stand. */
  readonly treeless: readonly Corners[];
  /** No pier or dock of the map whose middle is inside is built. */
  readonly piers: readonly Corners[];
  /** Ground that is made flat. Points of it are 26 m by 19 m apart, so not for steps or kerbs. */
  readonly level: readonly LevelGround[];
  /** Where whatever is not a shop is a shed: tar round it, and no garden behind it. */
  readonly sheds: readonly Corners[];
  /** What the ground is where the map has no word for it. Its own words, and water, go over this. */
  readonly ground: readonly CoveredGround[];
  /** For the map's list and its search. */
  readonly places: readonly OuterPlace[];
}

export const NOTHING: OuterArea = Object.freeze({
  houses: [],
  streets: [],
  furniture: [],
  treeless: [],
  piers: [],
  level: [],
  sheds: [],
  ground: [],
  places: [],
});
