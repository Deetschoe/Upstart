/** Fetching a room's plan, and turning it into meshes, a floor and somewhere to sit. */

import type { BufferGeometry } from 'three';

import type { Blocker } from '../world/blockers.js';
import { loadCafePlan } from './cafe-registry.js';
import { buildLeaf, buildPavement } from './door-leaf.js';
import type { PlaceId } from './doors.js';
import { isRestaurant, loadRestaurant } from './eateries/restaurants.js';
import { PlaceBuilder, type Built } from './place-builder.js';
import {
  bakeFor,
  FLOOR_MARGIN_M,
  RoomKit,
  type Hung,
  type MovingPart,
  type RoomPlan,
  type Seat,
} from './room-kit.js';

/** `null` for a place nobody has built. Nothing about a room is downloaded before this. */
export async function loadPlan(id: PlaceId): Promise<RoomPlan | null> {
  if (id === 'corner-store') return (await import('./corner-store.js')).CORNER_STORE;
  if (id === 'clothes-shop') return (await import('./clothes-shop.js')).CLOTHES_SHOP;
  if (id === 'raw-data') return (await import('./sushi/raw-data.js')).RAW_DATA;
  if (id === 'gus-market') return (await import('../gus/market.js')).GUS_MARKET;
  if (id === 'bike-kitchen') return (await import('../bikekitchen/plan.js')).BIKE_KITCHEN;
  if (id === 'arizmendi') return (await import('./eateries/arizmendi.js')).ARIZMENDI;
  if (id === 'dumpling-story') {
    return (await import('./eateries/dumpling-story.js')).DUMPLING_STORY;
  }
  if (id === 'garden-creamery') {
    return (await import('./eateries/garden-creamery.js')).GARDEN_CREAMERY;
  }
  return isRestaurant(id) ? loadRestaurant(id) : loadCafePlan(id);
}

export interface BuiltRoom {
  /** In room coordinates. Put the meshes at the origin it was built for. */
  readonly built: Built;
  /** The front door from inside, hinged at its own origin. */
  readonly leaf: BufferGeometry;
  /** What is outside it, in room coordinates. */
  readonly pavement: BufferGeometry;
  readonly blockers: readonly Blocker[];
  readonly hung: readonly Hung[];
  readonly seats: readonly Seat[];
  readonly moving: readonly { readonly part: MovingPart; readonly geometry: BufferGeometry }[];
}

/** Outside every room, so a gap between two walls is dusk and not the underside of the city. */
export const SHELL_M = 24;

export interface Origin {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** The whole room at once. */
export function buildRoom(plan: RoomPlan, origin: Origin, night: boolean, page = 0): BuiltRoom {
  const work = roomWork(plan, origin, night, page);
  for (;;) {
    const step = work.next();
    if (step.done === true) return step.value;
  }
}

/** The same in pieces, so that somebody driving past a door does not feel the room go up. */
export function* roomWork(
  plan: RoomPlan,
  origin: Origin,
  night: boolean,
  page = 0,
): Generator<undefined, BuiltRoom> {
  const kit = new RoomKit(plan, origin, night, page);
  plan.furnish(kit);
  yield;
  for (const more of plan.furnishMore ?? []) {
    more(kit);
    yield;
  }
  const { b } = kit;
  addShell(b, plan.size.depth / 2);
  const built = b.finish();
  yield;
  return {
    built,
    leaf: buildLeaf(plan.front.door, { region: 'open' }),
    pavement: buildPavement(night),
    blockers: kit.blockers,
    hung: kit.hung,
    seats: kit.freeSeats(),
    moving: (plan.moving ?? []).map((part) => ({ part, geometry: buildMoving(plan, part) })),
  };
}

/** Round its own origin, in the light of the place where it hangs. */
function buildMoving(plan: RoomPlan, part: MovingPart): BufferGeometry {
  const bake = bakeFor(plan, []);
  const [x, y, z] = part.at;
  const b = new PlaceBuilder((at, normal, out) => {
    bake([at[0] + x, at[1] + y, at[2] + z], normal, out);
  });
  part.build(b);
  return b.build();
}

/** @param middle How far into the room its middle is. */
export function addShell(b: PlaceBuilder, middle: number): void {
  const far = SHELL_M;
  const dusk = { hex: 0x15161d, glow: 1 };
  b.at(0, -far / 2, middle, 0, () => {
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      b.at(0, 0, 0, yaw, () => {
        b.panel(0, 0, -far, far * 2, far * 2, dusk);
      });
    }
    b.quad([-far, 0, far], [far, 0, far], [far, 0, -far], [-far, 0, -far], dusk);
    b.quad(
      [-far, far * 2, -far],
      [far, far * 2, -far],
      [far, far * 2, far],
      [-far, far * 2, far],
      dusk,
    );
  });
}

/** Whether a point, in room coordinates, is on the floor. */
export function onFloor(plan: Pick<RoomPlan, 'size'>, x: number, z: number): boolean {
  const { width, depth } = plan.size;
  return (
    Math.abs(x) <= width / 2 + FLOOR_MARGIN_M && z >= -FLOOR_MARGIN_M && z <= depth + FLOOR_MARGIN_M
  );
}
