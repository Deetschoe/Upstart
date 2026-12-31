/**
 * The shopfronts near the player, their doors, and the one texture page each café is drawn from.
 *
 * A front costs nothing until somebody is a couple of streets away: then its plan is fetched and
 * it is built, one at a time and nearest first. Four cafés have a page of art at once, so four
 * can stand; the city keeps them farther apart than that.
 */

import { Mesh, type BufferGeometry, type Material, type Texture } from 'three';

import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import { ART_PAGES, createCafeSheet, type CafeSheet } from './cafe-art.js';
import { minutesOfDay } from '../career/day-dial.js';
import type { CafePlan } from './cafe-plan.js';
import { buildLeaf, swing } from './door-leaf.js';
import { beside, DOORS, DOORSTEP_M, fromDoor, type Door, type PlaceId } from './doors.js';
import { PlaceBuilder, type Built } from './place-builder.js';
import { isTradingAt } from './hours.js';
import type { RoomPlan } from './room-kit.js';
import { loadPlan } from './rooms.js';
import { createShopSheet } from './sheet.js';
import { buildFront, frontBlockers, HINGE, wallBlocker } from './shopfronts.js';
import { findFonts, placeStandIns } from './stand-ins.js';

/** Past this the fronts are a few pixels each and are not drawn. */
const SEEN_M = 230;
/** Farther than that, so that walking up and down does not build the same front twice. */
const FORGOTTEN_M = 290;
/** What is left of the light in the windows after hours. */
const SHUT_LIGHT = 0.22;
const CHECK_S = 0.25;
/** The leaf is a mesh of its own only because it moves. From here nobody can tell. */
const LEAF_SEEN_M = 60;
/** Where the city's own ground begins again, and where the Mission's is measured. */
const PAST_STEP_M = DOORSTEP_M + 0.02;
const STREET_M = 1.35;
/** Somebody on foot this near a door has it opened for them. */
const OPENS_M = 3.4;

interface Front {
  readonly door: Door;
  readonly plan: RoomPlan;
  readonly page: number;
  readonly built: Built;
  readonly meshes: readonly Mesh[];
  readonly leaf: Mesh;
  /** What moves about in front of a shop that draws its own front. */
  readonly mover: Mesh | null;
  /** The same door with the sign in its glass, and without it for the hours it is shut. */
  readonly leaves: { readonly open: BufferGeometry; readonly shut: BufferGeometry };
  readonly blockers: readonly Blocker[];
  swungRad: number;
  boost: number;
  isSeen: boolean;
}

export interface StreetFronts {
  /** @param level How bright the street is, 1 being daylight. */
  update(frame: WorldFrame, now: { indoors: boolean; level: number }): void;
  /** The plan of a place, once it has been fetched. Asking for it is what fetches it. */
  planOf(id: PlaceId): RoomPlan | null;
  /** The page of art a place is drawn from. */
  pageOf(id: PlaceId): number;
  /** Repaints a page, for the street outside a window. */
  paint(id: PlaceId, night: boolean): void;
  /** See `WorldLayer.standIns`. */
  standIns(): readonly Mesh[];
  /** Whether a place lets anybody in at this time of day. */
  isTrading(id: PlaceId): boolean;
  /** Whether a door is far enough open to walk through. */
  isOpen(id: PlaceId): boolean;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  /** The ground in front of a door in the city, or `null` anywhere else. */
  landAt(x: number, z: number): number | null;
  dispose(): void;
}

type Slot = Material & { map: Texture | null };

const isCafe = (plan: RoomPlan): plan is CafePlan => 'sign' in plan.front;

export function createStreetFronts(host: WorldHost): StreetFronts {
  const { budget, materials } = host;
  const plans = new Map<PlaceId, RoomPlan | 'coming' | 'none'>();
  const fronts = new Map<PlaceId, Front>();
  let shopSheet: Texture | null = null;
  let cafeSheet: CafeSheet | null = null;
  let checkS = 0;

  /** Hangs the two pictures on their materials, which nothing else in the game uses. */
  function claimMaterials(): void {
    if (shopSheet !== null) return;
    const shop = materials.get('interiors');
    const cafe = materials.get('cafe-signs');
    if (!('map' in shop && 'map' in cafe)) return;
    shopSheet = createShopSheet();
    cafeSheet = createCafeSheet();
    (shop as Slot).map = shopSheet;
    (cafe as Slot).map = cafeSheet.texture;
    // Going between no map and a map is a different shader.
    shop.needsUpdate = true;
    cafe.needsUpdate = true;
  }

  function planOf(id: PlaceId): RoomPlan | null {
    const plan = plans.get(id);
    if (plan === undefined) {
      plans.set(id, 'coming');
      loadPlan(id).then(
        (found) => plans.set(id, found ?? 'none'),
        // Offline for a moment: the next check asks again.
        () => plans.delete(id),
      );
    }
    return typeof plan === 'object' ? plan : null;
  }

  function freePage(): number | null {
    for (let page = 0; page < ART_PAGES; page += 1) {
      if ([...fronts.values()].every((front) => front.page !== page)) return page;
    }
    return null;
  }

  function add(name: string, geometry: BufferGeometry, art: boolean): Mesh {
    const mesh = new Mesh(geometry, materials.get(art ? 'cafe-signs' : 'interiors'));
    mesh.name = name;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    budget.addMergedStatic(name, mesh, 'a shopfront, or the door in it');
    return mesh;
  }

  function isTrading(plan: RoomPlan): boolean {
    return host.skyMs === undefined || isTradingAt(plan, minutesOfDay(host.skyMs()));
  }

  /** False while the street under it is still on its way. */
  function build(door: Door, plan: RoomPlan, page: number, night: boolean): boolean {
    const before = beside(door, 0, door.world === 'city' ? PAST_STEP_M : STREET_M);
    const y = host.streetAt(before.x, before.z);
    if (y === 0) return false;
    claimMaterials();
    if (isCafe(plan)) cafeSheet?.paint(page, plan, night, !isTrading(plan));
    const built = buildFront(door.id, plan.front, page);
    // A bare front is a picture in a doorway and nothing else.
    const hasBody = (built.body.getAttribute('position') as { count: number } | undefined)?.count;
    const meshes = (hasBody ?? 0) > 0 ? [add(`front-${door.id}`, built.body, false)] : [];
    if (built.art !== null) meshes.push(add(`front-art-${door.id}`, built.art, true));
    for (const mesh of meshes) {
      mesh.position.set(door.x, y, door.z);
      mesh.rotation.y = door.headingRad;
    }
    const leaves = {
      open: buildLeaf(plan.front.door, { region: 'open' }),
      shut: buildLeaf(plan.front.door, null),
    };
    const leaf = add(`door-${door.id}`, leaves.open, false);
    const hinge = beside(door, HINGE.x, HINGE.z);
    leaf.position.set(hinge.x, y + 0.02, hinge.z);
    leaf.rotation.y = door.headingRad;
    const moving = plan.front.own?.moving;
    let mover: Mesh | null = null;
    if (moving !== undefined) {
      const b = new PlaceBuilder(null, page);
      moving.build(b);
      mover = add(`front-moving-${door.id}`, b.finish().body, false);
      const at = beside(door, moving.at[0], moving.at[2]);
      mover.position.set(at.x, y + moving.at[1], at.z);
      // Turned first, and nodded and tilted about where that has it looking.
      mover.rotation.order = 'YXZ';
    }
    const blockers = frontBlockers(plan.front, door, y);
    if (door.world === 'city') blockers.push(wallBlocker(plan.front, door, y));
    fronts.set(door.id, {
      door,
      plan,
      page,
      built,
      meshes,
      leaf,
      mover,
      leaves,
      blockers,
      swungRad: 0,
      boost: 1,
      isSeen: true,
    });
    return true;
  }

  function takeDown(front: Front): void {
    fronts.delete(front.door.id);
    const { mover } = front;
    for (const mesh of [...front.meshes, front.leaf, ...(mover === null ? [] : [mover])]) {
      budget.remove(mesh.name);
      mesh.geometry.dispose();
    }
    front.leaves.open.dispose();
    front.leaves.shut.dispose();
  }

  /** Decides which fronts should stand, and builds at most one of them. */
  function check(frame: WorldFrame, night: boolean): void {
    const { x, z } = frame.player;
    const near = DOORS.filter((door) => door.world === frame.world)
      .map((door) => ({ door, away: Math.hypot(door.x - x, door.z - z) }))
      .filter(({ away }) => away < FORGOTTEN_M)
      .sort((a, b) => a.away - b.away);
    // Shops have no page of their own, but Cold Start does, and is counted with the cafés.
    const paged = near.filter(({ door }) => !isShop(door.id)).slice(0, ART_PAGES);
    const wanted = new Set(
      [...near.filter(({ door }) => isShop(door.id)), ...paged].map(({ door }) => door.id),
    );
    for (const front of [...fronts.values()]) {
      if (!wanted.has(front.door.id)) takeDown(front);
    }
    for (const { door, away } of near) {
      if (away > SEEN_M || !wanted.has(door.id) || fronts.has(door.id)) continue;
      const plan = planOf(door.id);
      if (plan === null) continue;
      const page = isShop(door.id) ? NO_PAGE : freePage();
      if (page !== null && build(door, plan, page, night)) return;
    }
  }

  return {
    update(frame, { indoors, level }): void {
      const night = level < 0.45;
      checkS -= frame.deltaS;
      if (checkS <= 0 && !indoors) {
        checkS = CHECK_S;
        check(frame, night);
      }
      const { player } = frame;
      const wanted = Math.min(6, Math.max(1, 0.95 / Math.max(0.05, level)));
      for (const front of fronts.values()) {
        const { door, plan } = front;
        const away = Math.hypot(door.x - player.x, door.z - player.z);
        const seen = !indoors && door.world === frame.world && away < SEEN_M;
        const trades = isTrading(plan);
        // Nobody left the light on. What is only a doorway in somebody else's front goes dark with
        // it; a restaurant that is a front of its own is still there in the morning, unlit.
        const stays = trades || (plan.servesAtTable === true && plan.front.bare !== true);
        for (const mesh of front.meshes) mesh.visible = seen && stays;
        front.isSeen = seen;
        front.leaf.visible = seen && away < LEAF_SEEN_M;
        if (front.mover !== null) front.mover.visible = front.leaf.visible;
        front.leaf.geometry = trades ? front.leaves.open : front.leaves.shut;
        if (!seen) continue;
        const { along, out } = fromDoor(door, player.x, player.z);
        if (front.mover?.visible === true) {
          const [x, y, z] = plan.front.own?.moving?.turn(frame.elapsedS, { along, out }) ?? [
            0, 0, 0,
          ];
          front.mover.rotation.set(x, door.headingRad + y, z);
        }
        const comes =
          trades &&
          (plan.front.propped === true ||
            (player.alive &&
              player.mode === 'onFoot' &&
              !player.flying &&
              out > -0.6 &&
              Math.hypot(along, out) < OPENS_M));
        front.swungRad = swing(front.swungRad, comes, frame.held ? 0 : frame.deltaS);
        front.leaf.rotation.y = door.headingRad - front.swungRad;
        const lit = trades ? wanted : wanted * SHUT_LIGHT;
        if (Math.abs(lit - front.boost) > Math.max(0.1, front.boost * 0.1)) {
          front.boost = lit;
          front.built.light(lit);
          if (isCafe(plan)) cafeSheet?.paint(front.page, plan, night, !trades);
        }
      }
    },
    planOf,
    pageOf: (id) => fronts.get(id)?.page ?? 0,
    paint(id, night): void {
      claimMaterials();
      const plan = planOf(id);
      if (plan !== null && isCafe(plan))
        cafeSheet?.paint(fronts.get(id)?.page ?? 0, plan, night, !isTrading(plan));
    },
    standIns(): readonly Mesh[] {
      claimMaterials();
      findFonts();
      return placeStandIns([materials.get('interiors'), materials.get('cafe-signs')]);
    },
    isTrading(id): boolean {
      const plan = planOf(id);
      return plan !== null && isTrading(plan);
    },
    isOpen: (id) => (fronts.get(id)?.swungRad ?? 0) > 0.9,
    collectBlockers(x, z, radiusM, out): void {
      for (const front of fronts.values()) {
        if (!front.isSeen) continue;
        for (const box of front.blockers) {
          if (
            box.minX < x + radiusM &&
            box.maxX > x - radiusM &&
            box.minZ < z + radiusM &&
            box.maxZ > z - radiusM
          ) {
            out.push(box);
          }
        }
      }
    },
    landAt(x, z): number | null {
      for (const { door, plan } of fronts.values()) {
        if (door.world !== 'city') continue;
        if (Math.abs(door.x - x) > 9 || Math.abs(door.z - z) > 9) continue;
        const { along, out } = fromDoor(door, x, z);
        if (out >= DOORSTEP_M || out < -1.2 || Math.abs(along) > plan.front.width / 2) continue;
        // As high as the pavement is straight out from here, so it slopes the way the street does.
        const street = beside(door, along, PAST_STEP_M);
        return host.streetAt(street.x, street.z);
      }
      return null;
    },
    dispose(): void {
      for (const front of [...fronts.values()]) takeDown(front);
      if (shopSheet === null) return;
      for (const key of ['interiors', 'cafe-signs'] as const) {
        const material = materials.get(key) as Slot;
        material.map = null;
        material.needsUpdate = true;
      }
      shopSheet.dispose();
      cafeSheet?.dispose();
    },
  };
}

/** For a front that has no art of its own. Not a page, so it never takes one. */
const NO_PAGE = -1;
const isShop = (id: PlaceId): boolean => id === 'corner-store' || id === 'clothes-shop';
