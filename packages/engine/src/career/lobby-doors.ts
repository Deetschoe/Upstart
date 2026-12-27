/**
 * The street doors of the buildings with companies in them, and the player's own. Only the few
 * nearest are drawn, all in one mesh, with one mesh for the names over them and one door that is
 * hung wherever the player is: three draw calls, however many buildings there are.
 */

import { Mesh, type BufferGeometry } from 'three';

import { DOOR_H, DOOR_W, buildLeaf, swing } from '../places/door-leaf.js';
import { beside, DOORSTEP_M, fromDoor, type WallFoot } from '../places/doors.js';
import { PlaceBuilder } from '../places/place-builder.js';
import { HINGE, wallBlocker, type FrontLook } from '../places/shopfronts.js';
import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import { buildSigns, shapeOf, STREET_SIGNS, type Signs, type SignSpot } from './office-signs.js';

/** Built inside this, and forgotten a little further out so that a door never flickers. */
const SEEN_M = 90;
const FORGOTTEN_M = 110;
const CHECK_S = 0.25;
const OPENS_M = 3.4;
/** Past the doorstep, where the city's own ground can be asked. */
const PAST_STEP_M = DOORSTEP_M + 0.02;
const WIDTH_M = 3.2;
const SIGN_M = 2.9;
const NAMES = ['street0', 'street1', 'street2', 'street3'] as const;
const DOOR_HEX = 0x3b4149;
/** `wallBlocker` only asks how wide the front is. */
const WALL: FrontLook = Object.freeze({
  width: WIDTH_M,
  body: 0,
  trim: 0,
  door: 0,
  awning: null,
  posts: 0,
  planters: false,
});

export interface Entrance {
  readonly id: string;
  /** Over the door. */
  readonly sign: string;
  readonly foot: WallFoot;
  readonly hex: number;
}

interface Standing {
  readonly entrance: Entrance;
  readonly y: number;
  readonly blocker: Blocker;
}

export interface StreetDoors {
  /** Every door there is. Only the near ones are ever drawn. */
  setEntrances(entrances: readonly Entrance[]): void;
  update(frame: WorldFrame, how: { readonly shown: boolean; readonly night: boolean }): void;
  /** Built and in front of the player, or `null` while the street under it is still coming. */
  nearest(x: number, z: number): Entrance | null;
  isOpen(id: string): boolean;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  landAt(x: number, z: number): number | null;
  dispose(): void;
}

function addEntrance(b: PlaceBuilder, hex: number, night: boolean): void {
  const half = WIDTH_M / 2;
  const jamb = DOOR_W / 2 + 0.07;
  const glass = night ? { hex: 0xf0cf8e, glow: 1 } : { hex: 0x54636c };
  b.panel(0, 0, 0.02, WIDTH_M, 2.55, { hex: night ? 0x8a7450 : 0x2f363c, glow: 1 });
  for (const side of [-1, 1]) {
    const middle = side * ((half + jamb) / 2);
    const wide = half - jamb - 0.12;
    b.panel(middle, 0.4, 0.1, wide, 2, glass);
    b.box(middle, 0, 0.09, wide, 0.4, 0.14, { hex });
    b.box(side * jamb, 0, 0.12, 0.12, DOOR_H + 0.1, 0.24, { hex: DOOR_HEX });
    b.box(side * (half - 0.06), 0, 0.12, 0.12, 2.5, 0.24, { hex: DOOR_HEX });
  }
  b.box(0, DOOR_H + 0.08, 0.12, WIDTH_M, 0.14, 0.24, { hex: DOOR_HEX });
  b.box(0, 2.5, 0.14, WIDTH_M, 0.46, 0.28, { hex });
  b.box(0, 2.96, 0.24, WIDTH_M + 0.16, 0.06, 0.52, { hex: DOOR_HEX });
  // Down into the pavement, which is not level.
  b.box(0, -0.6, 0.35, WIDTH_M, 0.615, 0.7, { hex: 0x9a978f });
}

export function createStreetDoors(host: WorldHost, signs: Signs): StreetDoors {
  const { budget, materials } = host;
  let entrances: readonly Entrance[] = [];
  let standing: readonly Standing[] = [];
  let built: { body: Mesh; names: Mesh; leaf: Mesh; key: string } | null = null;
  let hung: Standing | null = null;
  let swungRad = 0;
  let checkS = 0;

  function takeDown(): void {
    if (built !== null) {
      for (const mesh of [built.body, built.names, built.leaf]) {
        budget.remove(mesh.name);
        mesh.geometry.dispose();
      }
    }
    built = null;
    standing = [];
    hung = null;
    swungRad = 0;
  }

  function add(name: string, geometry: BufferGeometry, sign: boolean): Mesh {
    const mesh = new Mesh(geometry, sign ? signs.material : materials.get('interiors'));
    mesh.name = name;
    mesh.castShadow = false;
    mesh.receiveShadow = !sign;
    budget.addMergedStatic(name, mesh, 'the street doors of offices');
    return mesh;
  }

  function check(x: number, z: number, night: boolean): void {
    const near = entrances
      .map((entrance) => ({
        entrance,
        away: Math.hypot(entrance.foot.x - x, entrance.foot.z - z),
      }))
      .filter(({ entrance, away }) => {
        const stands = standing.some((one) => one.entrance.id === entrance.id);
        return away < (stands ? FORGOTTEN_M : SEEN_M);
      })
      .sort((a, b) => a.away - b.away)
      .slice(0, STREET_SIGNS);
    const next = near.flatMap(({ entrance }): Standing[] => {
      const before = beside(entrance.foot, 0, PAST_STEP_M);
      const y = host.streetAt(before.x, before.z);
      if (y === 0) return [];
      const blocker = wallBlocker(WALL, entrance.foot, y);
      return [{ entrance, y, blocker }];
    });
    // In the order of their names, so walking past two of them is not a reason to build again.
    next.sort((a, b) => a.entrance.id.localeCompare(b.entrance.id));
    const key = `${String(night)} ${next.map(({ entrance, y }) => `${entrance.id}@${y.toFixed(2)}`).join(' ')}`;
    if (key === (built?.key ?? null)) return;
    const before = hung?.entrance.id;
    const wasRad = swungRad;
    takeDown();
    const [first] = next;
    if (first === undefined) return;
    standing = next;

    const b = new PlaceBuilder(null);
    const spots: SignSpot[] = [];
    const base = { x: first.entrance.foot.x, y: first.y, z: first.entrance.foot.z };
    next.forEach(({ entrance, y }, index) => {
      const { foot, hex } = entrance;
      const [dx, dy, dz] = [foot.x - base.x, y - base.y, foot.z - base.z];
      b.at(dx, dy, dz, foot.headingRad, () => {
        addEntrance(b, hex, night);
      });
      const front = beside(foot, 0, 0.29);
      spots.push({
        name: NAMES[index] ?? 'street0',
        x: front.x - base.x,
        y: dy + 2.73 - SIGN_M / shapeOf('street0') / 2,
        z: front.z - base.z,
        yaw: foot.headingRad,
        w: SIGN_M,
      });
    });
    signs.street(next.map(({ entrance }) => entrance.sign));
    built = {
      body: add('company-doors', b.build(), false),
      names: add('company-door-names', buildSigns(spots), true),
      leaf: add('company-door-leaf', buildLeaf(DOOR_HEX, { hex: 0xf5f2ea }), false),
      key,
    };
    for (const mesh of [built.body, built.names]) mesh.position.set(base.x, base.y, base.z);
    hung = next.find(({ entrance }) => entrance.id === before) ?? null;
    if (hung !== null) swungRad = wasRad;
  }

  function closest(x: number, z: number): Standing | null {
    let best: Standing | null = null;
    let bestM = Number.POSITIVE_INFINITY;
    for (const one of standing) {
      const away = Math.hypot(one.entrance.foot.x - x, one.entrance.foot.z - z);
      if (away >= bestM) continue;
      bestM = away;
      best = one;
    }
    return best;
  }

  return {
    setEntrances(next): void {
      entrances = next;
      checkS = 0;
    },
    update(frame, { shown, night }): void {
      const { player } = frame;
      checkS -= frame.deltaS;
      if (checkS <= 0 && shown) {
        checkS = CHECK_S;
        check(player.x, player.z, night);
      }
      if (built === null) return;
      for (const mesh of [built.body, built.names, built.leaf]) mesh.visible = shown;
      const next = closest(player.x, player.z);
      if (!shown || next === null) return;
      if (next !== hung) swungRad = 0;
      hung = next;
      const { foot } = next.entrance;
      const { along, out } = fromDoor(foot, player.x, player.z);
      const comes =
        player.alive &&
        player.mode === 'onFoot' &&
        !player.flying &&
        out > -0.6 &&
        Math.hypot(along, out) < OPENS_M;
      swungRad = swing(swungRad, comes, frame.held ? 0 : frame.deltaS);
      const hinge = beside(foot, HINGE.x, HINGE.z);
      built.leaf.position.set(hinge.x, next.y + 0.02, hinge.z);
      built.leaf.rotation.y = foot.headingRad - swungRad;
    },
    nearest: (x, z) => closest(x, z)?.entrance ?? null,
    isOpen: (id) => hung?.entrance.id === id && swungRad > 0.9,
    collectBlockers(x, z, radiusM, out): void {
      if (!(built?.body.visible ?? false)) return;
      for (const { blocker } of standing) {
        if (
          blocker.minX < x + radiusM &&
          blocker.maxX > x - radiusM &&
          blocker.minZ < z + radiusM &&
          blocker.maxZ > z - radiusM
        ) {
          out.push(blocker);
        }
      }
    },
    landAt(x, z): number | null {
      for (const { entrance } of standing) {
        const { foot } = entrance;
        if (Math.abs(foot.x - x) > 9 || Math.abs(foot.z - z) > 9) continue;
        const { along, out } = fromDoor(foot, x, z);
        if (out >= DOORSTEP_M || out < -1.2 || Math.abs(along) > WIDTH_M / 2) continue;
        const street = beside(foot, along, PAST_STEP_M);
        return host.streetAt(street.x, street.z);
      }
      return null;
    },
    dispose: takeDown,
  };
}
