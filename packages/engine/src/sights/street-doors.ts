/**
 * The doors of a famous place in the street: the same round roof, light, mat and sign across the
 * pavement as every other way in, hung on the wall of a building that is part of the city.
 */

import type { Mesh } from 'three';

import {
  addEntrance,
  ENTRANCE,
  entranceBlockers,
  PAST_STEP_M,
  pavementOf,
  type Pavement,
} from '../career/entrance.js';
import { buildLeaf, swing } from '../places/door-leaf.js';
import { beside, DOORSTEP_M, fromDoor } from '../places/doors.js';
import { PlaceBuilder } from '../places/place-builder.js';
import { HINGE, wallBlocker, type FrontLook } from '../places/shopfronts.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import type { SightDoor, Step } from './scene.js';
import { meshesOf, meshOf } from './shapes.js';

const OPENS_M = 3.4;
const DOOR_HEX = 0x3b4149;
const WALL: FrontLook = Object.freeze({
  width: ENTRANCE.width,
  body: 0,
  trim: 0,
  door: 0,
  awning: null,
  posts: 0,
  planters: false,
});
const NAME = Object.freeze({ w: 2.9, h: 0.34 });

interface Hung {
  readonly door: SightDoor;
  readonly y: number;
  readonly pavement: Pavement;
  readonly blockers: readonly Blocker[];
  readonly leaf: Mesh;
  swungRad: number;
}

/** From farther off than this a door is a few pixels. */
const LEAF_M = 70;

export interface StreetDoors {
  step(now: Readonly<Step>): void;
  isOpen(door: number): boolean;
  landAt(x: number, z: number): number | null;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  /** Which way they were built, by day or by night. */
  readonly night: boolean;
  dispose(): void;
}

/** `null` until the ground in front of every one of them has loaded. */
export function hangDoors(
  host: WorldHost,
  id: string,
  doors: readonly SightDoor[],
  night: boolean,
): StreetDoors | null {
  const [first] = doors;
  if (first === undefined) return null;
  for (const door of doors) {
    if (door.groundY !== undefined) continue;
    const before = beside(door, 0, PAST_STEP_M);
    if (host.streetAt(before.x, before.z) === 0) return null;
  }
  const b = new PlaceBuilder();
  const lit = night ? 1.6 : 1;
  const base = { x: first.x, y: 0, z: first.z };
  const hung = doors.map((door, index): Hung => {
    const { groundY } = door;
    // On a deck of the place's own, the street underneath is not what the mat lies on.
    const pavement = pavementOf(groundY === undefined ? host : { streetAt: () => groundY }, door);
    const y = pavement.doorY;
    b.at(door.x - base.x, y, door.z - base.z, door.headingRad, () => {
      addEntrance(b, { hex: door.hex, light: night ? 'night' : 'day', ground: pavement });
      const { headroom, roofOut, edge, sign, width } = ENTRANCE;
      b.panel(0, 0.02, 0.1, width - 0.2, 2.5, { uv: door.view, glow: night ? 1.9 : 1 });
      b.panel(0, headroom + (edge - NAME.h) / 2, roofOut + 0.012, NAME.w, NAME.h, {
        uv: door.sign,
        glow: lit,
      });
      for (const side of [1, -1]) {
        b.at(
          (side * sign.thick) / 2,
          sign.low,
          sign.from + sign.w / 2,
          (side * Math.PI) / 2,
          () => {
            b.panel(0, 0, 0.012, sign.w, sign.w, { uv: door.mark, glow: lit });
          },
        );
      }
    });
    const leaf = meshOf(host, `sight-${id}-leaf${String(index)}`, buildLeaf(DOOR_HEX, null), {
      ...beside(door, HINGE.x, HINGE.z),
      y: y + 0.02,
    });
    leaf.rotation.y = door.headingRad;
    return {
      door,
      y,
      pavement,
      leaf,
      swungRad: 0,
      blockers: [wallBlocker(WALL, door, y), ...entranceBlockers(door, y)],
    };
  });
  const bodies = meshesOf(host, `sight-${id}-doors`, b.finish(), base);
  const meshes = [...bodies, ...hung.map(({ leaf }) => leaf)];
  for (const mesh of meshes) {
    mesh.receiveShadow = true;
    host.budget.addMergedStatic(mesh.name, mesh, 'the street doors of a famous place');
  }

  return {
    night,
    step(now): void {
      for (const one of hung) {
        const { along, out } = fromDoor(one.door, now.x, now.z);
        const comes =
          now.onFoot &&
          Math.abs(now.y - one.y) < 3 &&
          out > -0.6 &&
          Math.hypot(along, out) < OPENS_M;
        one.swungRad = swing(one.swungRad, comes, now.held ? 0 : now.deltaS);
        // Shut and small in the distance: the picture of the room behind it covers for it.
        one.leaf.visible = Math.hypot(one.door.x - now.x, one.door.z - now.z) < LEAF_M;
        one.leaf.rotation.y = one.door.headingRad - one.swungRad;
      }
    },
    isOpen: (door) => (hung[door]?.swungRad ?? 0) > 0.9,
    landAt(x, z): number | null {
      for (const { door, pavement } of hung) {
        const { along, out } = fromDoor(door, x, z);
        if (out >= DOORSTEP_M || out < -1.2 || Math.abs(along) > ENTRANCE.width / 2) continue;
        return pavement.landAt(along, out);
      }
      return null;
    },
    collectBlockers(x, z, radiusM, out): void {
      for (const { blockers } of hung) {
        for (const blocker of blockers) if (isNear(blocker, x, z, radiusM)) out.push(blocker);
      }
    },
    dispose(): void {
      for (const mesh of meshes) {
        host.budget.remove(mesh.name);
        mesh.geometry.dispose();
      }
    },
  };
}

export const isNear = (box: Blocker, x: number, z: number, radiusM: number): boolean =>
  box.minX < x + radiusM &&
  box.maxX > x - radiusM &&
  box.minZ < z + radiusM &&
  box.maxZ > z - radiusM;
