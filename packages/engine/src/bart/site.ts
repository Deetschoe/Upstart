/**
 * One station as it hangs in the scene: the steps in the pavement, what is seen down them, and the
 * rest of it for whoever has gone down. Built on the way there, a little every frame.
 */

import { Group, Mesh, type BufferGeometry, type Texture } from 'three';

import type { SteelWork } from '../bridge/steel.js';
import type { Built } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { createPicture } from '../sights/picture.js';
import { createSquares, type Squares } from '../crossing/squares.js';
import { putBack, streetFurniture, takeAway } from '../world/street-standing.js';
import { paintStation } from './look.js';
import { acrossShaft, alongShaft, HOLE_M, planOf, shaftX, shaftZ, type Plan } from './plan.js';
import { solidOf, type Solid } from './solid.js';
import { raiseInside } from './station-mesh.js';
import { frameOf, localX, localZ, worldX, worldZ, type Station, type Turned } from './stations.js';
import { raiseSigns, raiseStreet } from './street.js';
import { COURT_U, houseAt, streetWalls } from './street-plan.js';
import { abs, hypot } from './numbers.js'; // prettier-ignore

const OPEN_MS = 1.6;
const LOOK_S = 0.25;
/** A little wider than the steps, and under the parapet. */
const HOLE_HALF_M = 3;
/** Trees and lamps as near as this to the steps are in the way. */
const CLEAR_M = 1.5;

/** `deep` is what a rider sees out of the window, and `none` what they see between two stations. */
export type Seen = 'none' | 'street' | 'shafts' | 'deep' | 'all';

export interface Site {
  readonly station: Station;
  readonly plan: Plan;
  readonly f: Turned;
  readonly group: Group;
  readonly picture: Texture;
  readonly walls: readonly Solid[];
  readonly street: readonly Solid[];
  /** The way down is there: the pavement over it is open, or it has a door. */
  readonly isOpen: boolean;
  /** Works on the ground, every frame while somebody is about. */
  open(deltaS: number): void;
  close(): void;
  see(what: Seen): void;
  light(boost: number): void;
  lamps(glow: number): void;
  dispose(): void;
}

/** Hangs a mesh whose picture is this station's, over a material that others put theirs on. */
export function withPicture(mesh: Mesh, picture: () => Texture): Mesh {
  const material = mesh.material as { map?: Texture | null };
  let theirs: Texture | null | undefined;
  // After everything of the room, so that the plain mesh before it has the material read again.
  mesh.renderOrder = 2;
  mesh.onBeforeRender = () => {
    theirs = material.map;
    material.map = picture();
  };
  mesh.onAfterRender = () => {
    if (theirs !== undefined) material.map = theirs;
  };
  return mesh;
}

export function* raiseSite(host: WorldHost, station: Station): Generator<undefined, Site> {
  const { materials, budget } = host;
  const plan = planOf(station);
  const f = frameOf(station);
  const group = new Group();
  group.name = `bart-${String(station.index)}`;
  group.position.set(f.x, plan.y, f.z);
  group.rotation.y = station.yaw;
  yield;
  const picture = createPicture();
  yield* paintStation(picture, station);
  picture.finish();
  const inside = yield* raiseInside(plan);
  const isDrawn = plan.shafts.length > 0 || houseAt(plan) !== null;
  const steel: SteelWork | null = isDrawn ? raiseStreet(plan) : null;
  const signs: Built | null = isDrawn ? raiseSigns(plan) : null;
  yield;

  const hang = (name: string, geometry: BufferGeometry, material: Mesh['material']): Mesh => {
    const mesh = new Mesh(geometry, material);
    mesh.name = `${group.name}-${name}`;
    mesh.visible = false;
    budget.addMergedStatic(mesh.name, mesh, `BART: ${name}, ${station.name}`);
    group.add(mesh);
    return mesh;
  };
  const plain = materials.get('interiors');
  const sights = materials.get('sights');
  const both = (name: string, built: Built): Mesh[] => {
    const body = hang(name, built.body, plain);
    body.renderOrder = 1;
    if (built.art === null) return [body];
    return [body, withPicture(hang(`${name}-art`, built.art, sights), () => picture.texture)];
  };
  const street = steel === null ? null : hang('street', steel.geometry, materials.get('landmarks'));
  if (street !== null) street.castShadow = street.receiveShadow = true;
  const shafts = plan.shafts.length > 0 ? both('steps', inside.shafts) : [];
  const names = signs === null ? [] : both('signs', signs);
  const deep = both('station', inside.deep);
  // Never culled: the pictures after it count on something plain having been drawn.
  for (const [body] of [shafts, names, deep]) if (body !== undefined) body.frustumCulled = false;
  host.scene.add(group);
  yield;
  const walls = plan.walls.map((at) => solidOf(f, at, plan.y));
  const onStreet = streetWalls(plan).map((at) => solidOf(f, at, plan.y));
  yield;

  const holes = plan.shafts.map((at) =>
    ([[-0.02, -HOLE_HALF_M], [-0.02, HOLE_HALF_M], [HOLE_M + 0.1, HOLE_HALF_M], [HOLE_M + 0.1, -HOLE_HALF_M]] as const)
      .flatMap(([s, u]) => {
        const [x, z] = [shaftX(at, s, u), shaftZ(at, s, u)];
        return [worldX(f, x, z), worldZ(f, x, z)];
      }),
  ); // prettier-ignore
  const house = houseAt(plan);
  const ahead = station.house?.ahead ?? 0;
  if (house !== null) {
    holes.push([[0, -COURT_U], [0, COURT_U], [-ahead, COURT_U], [-ahead, -COURT_U]].flatMap(([s = 0, u = 0]) => {
      const [x, z] = [shaftX(house, s, u), shaftZ(house, s, u)];
      return [worldX(f, x, z), worldZ(f, x, z)];
    })); // prettier-ignore
  }
  let squares: Squares | null = null;
  /** Behind a door there is always a way down, whatever has become of the garden before it. */
  const isHouse = plan.shafts.length === 0;
  let isOpen = isHouse;
  let lookS = 0;
  const gone: number[] = [];
  let clearedOf: ReturnType<typeof streetFurniture> = null;
  let seen: Seen = 'street';
  let litBy = Number.NaN;
  let glowing = Number.NaN;

  function clear(): void {
    const furniture = streetFurniture();
    if (furniture === null || (gone.length > 0 && furniture === clearedOf)) return;
    // More of the city's furniture has come, and a place in the old list says nothing in it.
    gone.length = 0;
    clearedOf = furniture;
    const { x, z } = furniture;
    for (let i = 0; i < x.length; i += 1) {
      const [px = 0, pz = 0] = [x[i], z[i]];
      if (hypot(px - f.x, pz - f.z) > 90) continue;
      const [lx, lz] = [localX(f, px, pz), localZ(f, px, pz)];
      const isInWay = plan.shafts.some((at) => {
        const [s, u] = [alongShaft(at, lx, lz), acrossShaft(at, lx, lz)];
        return s > -3 && s < HOLE_M + CLEAR_M && abs(u) < HOLE_HALF_M + CLEAR_M;
      });
      if (!isInWay) continue;
      takeAway(i);
      gone.push(i);
    }
  }
  function show(): void {
    const isUp = isOpen && seen !== 'none' && seen !== 'deep';
    if (street !== null) street.visible = isUp;
    for (const mesh of [...shafts, ...names]) mesh.visible = isUp && seen !== 'street';
    for (const mesh of deep) mesh.visible = seen === 'all' || seen === 'deep';
  }

  return {
    station,
    plan,
    f,
    group,
    picture: picture.texture,
    walls,
    street: onStreet,
    get isOpen() {
      return isOpen;
    },
    open(deltaS): void {
      if (holes.length === 0) return;
      squares ??= createSquares(host.scene, holes);
      lookS -= deltaS;
      if (lookS <= 0) {
        lookS = LOOK_S;
        squares.look();
        if (isOpen) clear();
      }
      squares.work(performance.now() + OPEN_MS);
      if (isHouse) return;
      const isNow = isOpen ? squares.isThere : squares.isOpen;
      if (isNow === isOpen) return;
      isOpen = isNow;
      if (isOpen) clear();
      show();
    },
    close(): void {
      squares?.close();
      for (const index of gone.splice(0)) putBack(index);
      isOpen = isHouse;
      show();
    },
    see(what): void {
      if (what === seen) return;
      seen = what;
      show();
    },
    light(boost): void {
      if (abs(boost - litBy) <= 0.03 * boost) return;
      litBy = boost;
      inside.shafts.light(boost);
      signs?.light(boost);
      inside.deep.light(boost);
    },
    lamps(glow): void {
      if (abs(glow - glowing) <= 0.04) return;
      glowing = glow;
      steel?.light(glow);
    },
    dispose(): void {
      this.close();
      for (const mesh of [...(street === null ? [] : [street]), ...shafts, ...names, ...deep]) {
        budget.remove(mesh.name);
        group.remove(mesh);
        mesh.geometry.dispose();
      }
      host.scene.remove(group);
      picture.dispose();
    },
  };
}
