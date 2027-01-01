/**
 * The street signs that stand on the corners near the player.
 *
 * All of them are one mesh and one draw call: posts and plates in one buffer, on one picture that
 * the names are painted into. The buffer is written again when the player has walked on, when a
 * post gets into the camera's way and when a car takes one down.
 */

import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Mesh,
  MeshLambertMaterial,
} from 'three';

import { BAKE_SHIFT } from '../district/plan.js';
import { isOnTramway } from '../missionbay/tramway.js';
import { isByFreeway } from '../outer/freeways.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import { collectSolid } from '../world/sf-furniture-layer.js';
import { streetFurniture } from '../world/street-standing.js';

import { isRunInto, spotsFor, type SignGround, type SignSpot } from './corner-spots.js';
import { createSignSheet, type SignCell } from './sign-sheet.js';
import type { Corner, StreetBook } from './street-book.js';

/** Further off than this a plate is four pixels high. */
const REACH_M = 95;
const MOVED_M = 10;
/** As many as fit into the buffer. */
const MOST_POSTS = 44;
const POST_HIGH_M = 3.42;
const POST_HALF_M = 0.045;
const POST_SIDES = 6;
/** Taller than the real ones, which nobody could read across the street on a screen. */
const PLATE_HIGH_M = 0.34;
const PLATE_GAP_M = 0.05;
const PLATE_HALF_THICK_M = 0.012;
const NIGHT_GLOW = 0.3;
/** Before a corner is asked again whose ground had not come yet. */
const AGAIN_S = 0.6;
/** Trees and lamps come in a file of their own, and a post must not stand in one. */
const WAIT_FOR_TREES_S = 6;
/** From further off it is not the player's own camera, and nothing is in its way. */
const OWN_CAMERA_M = 20;
const IN_WAY_M = 0.3;
/** A car faster than this takes the post with it. */
const GIVES_WAY_MPS = 6;
/** Signals and lamps are posts as well, and one right behind another hides what is on it. */
const FROM_POSTS_M = 2.1;
const SLIM_M = 0.5;

const QUADS_A_PLATE = 6;
const VERTS_A_POST = POST_SIDES * 4 + 4 + 3 * QUADS_A_PLATE * 4;
const TRIS_A_POST = POST_SIDES * 2 + 2 + 3 * QUADS_A_PLATE * 2;

interface Post extends SignSpot {
  /** Which way a car went that took it down. */
  fellRad: number | null;
}

interface Writer {
  vertex(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    u: number,
    v: number,
  ): void;
  /** Of the last four. */
  quad(): void;
}

export interface CornerSigns {
  update(frame: WorldFrame): void;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  standIn(): Mesh;
  dispose(): void;
}

export function createCornerSigns(host: WorldHost, book: () => StreetBook | null): CornerSigns {
  const sheet = createSignSheet();
  const material = new MeshLambertMaterial({
    map: sheet.texture,
    // They throw the headlights back. A little by themselves, so they can be read under no lamp.
    emissive: 0xffffff,
    emissiveMap: sheet.texture,
    emissiveIntensity: 0,
  });
  material.name = 'street-signs';

  const position = new BufferAttribute(new Float32Array(MOST_POSTS * VERTS_A_POST * 3), 3);
  const normal = new BufferAttribute(new Float32Array(MOST_POSTS * VERTS_A_POST * 3), 3);
  const uv = new BufferAttribute(new Float32Array(MOST_POSTS * VERTS_A_POST * 2), 2);
  const index = new BufferAttribute(new Uint16Array(MOST_POSTS * TRIS_A_POST * 3), 1);
  for (const part of [position, normal, uv, index]) part.setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('uv', uv);
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, material);
  // All round the player, so some of it is always in the picture.
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.visible = false;
  host.budget.addMergedStatic('street-signs', mesh, 'The street signs on the corners near by');

  let known = new Map<Corner, readonly Post[]>();
  let waiting: Corner[] = [];
  let world: WorldFrame['world'] | null = null;
  let lastX = Infinity;
  let lastZ = Infinity;
  let againS = 0;
  let sinceS = 0;
  let shown: Post[] = [];
  let hidden = new Set<Post>();
  let isStale = false;
  const solids: Blocker[] = [];

  const ground: SignGround = {
    isRoad: (x, z) => host.isRoad(x, z),
    heightAt: (x, z) => {
      const near = host.streetAt(x, z);
      if (world === 'mission' || host.pavementAt === undefined) return near;
      return host.pavementAt(x, z, near);
    },
    isTaken: (x, z) => {
      if (world === 'city' && (isOnTramway(x, z) || isByFreeway(x, z))) return true;
      const away = (box: Blocker): number =>
        Math.hypot(
          Math.max(box.minX - x, 0, x - box.maxX),
          Math.max(box.minZ - z, 0, z - box.maxZ),
        );
      for (const box of host.footprintsNear(x, z, FROM_POSTS_M)) {
        const isPost = Math.max(box.maxX - box.minX, box.maxZ - box.minZ) < SLIM_M;
        if (away(box) < (isPost ? FROM_POSTS_M : 0.55)) return true;
      }
      const furniture = world === 'city' ? streetFurniture() : null;
      if (furniture === null) return false;
      solids.length = 0;
      collectSolid(furniture, x, z, 0.9, solids);
      return solids.some((box) => away(box) < 0.55);
    },
  };

  /** The buffer, a corner of a quad at a time. A fallen post is written lying down. */
  function writeAll(): void {
    const names = new Set<string>();
    for (const post of shown) for (const plate of post.plates) names.add(plate.name);
    const cells = sheet.cells(names);
    let vertexCount = 0;
    let indexCount = 0;
    const writer: Writer = {
      vertex(x, y, z, nx, ny, nz, u, v): void {
        position.setXYZ(vertexCount, x, y, z);
        normal.setXYZ(vertexCount, nx, ny, nz);
        uv.setXY(vertexCount, u, v);
        vertexCount += 1;
      },
      quad(): void {
        const at = vertexCount - 4;
        for (const corner of [at, at + 1, at + 2, at, at + 2, at + 3]) {
          index.setX(indexCount, corner);
          indexCount += 1;
        }
      },
    };
    for (const post of shown) if (!hidden.has(post)) writePost(writer, post, cells, sheet.metal);
    geometry.setDrawRange(0, indexCount);
    for (const [part, count] of [
      [position, vertexCount],
      [normal, vertexCount],
      [uv, vertexCount],
      [index, indexCount],
    ] as const) {
      part.clearUpdateRanges();
      part.addUpdateRange(0, count * part.itemSize);
      part.needsUpdate = true;
    }
    mesh.visible = indexCount > 0;
  }

  /** Looks for the corners round here. The ones that were known keep their posts. */
  function look(names: StreetBook, x: number, z: number): void {
    const shift = world === 'mission' ? BAKE_SHIFT : { x: 0, z: 0 };
    const near = names
      .cornersNear(x - shift.x, z - shift.z, REACH_M)
      .slice()
      .sort(
        (a, b) =>
          Math.hypot(a.x + shift.x - x, a.z + shift.z - z) -
          Math.hypot(b.x + shift.x - x, b.z + shift.z - z),
      );
    const next = new Map<Corner, readonly Post[]>();
    waiting = [];
    for (const corner of near) {
      const posts = known.get(corner);
      if (posts === undefined) waiting.push(corner);
      else next.set(corner, posts);
    }
    known = next;
    isStale = true;
  }

  /** One corner a frame: it asks the ground a few dozen times. */
  function survey(): void {
    const corner = waiting.shift();
    if (corner === undefined) return;
    const shift = world === 'mission' ? BAKE_SHIFT : { x: 0, z: 0 };
    const spots = spotsFor({ ...corner, x: corner.x + shift.x, z: corner.z + shift.z }, ground);
    if (spots === null) {
      waiting.push(corner);
      againS = AGAIN_S;
      return;
    }
    known.set(
      corner,
      spots.map((spot) => ({ ...spot, fellRad: null })),
    );
    if (spots.length > 0) isStale = true;
  }

  function clearView({ camera, player }: WorldFrame): void {
    const [cx, cz] = [camera.position.x, camera.position.z];
    const dx = player.x - cx;
    const dz = player.z - cz;
    const long = dx * dx + dz * dz;
    for (const post of shown) {
      const px = post.x - cx;
      const pz = post.z - cz;
      const t = Math.min(0.95, Math.max(0, (px * dx + pz * dz) / Math.max(long, 0.01)));
      const inWay = long < OWN_CAMERA_M ** 2 && Math.hypot(px - dx * t, pz - dz * t) < IN_WAY_M;
      if (inWay === hidden.has(post)) continue;
      if (inWay) hidden.add(post);
      else hidden.delete(post);
      isStale = true;
    }
  }

  function knock({ ride }: WorldFrame): void {
    if (ride === null || Math.abs(ride.speedMps) < GIVES_WAY_MPS) return;
    for (const post of shown) {
      if (post.fellRad !== null || !isRunInto(ride, post)) continue;
      post.fellRad = ride.headingRad + (ride.speedMps < 0 ? Math.PI : 0);
      host.mixer.cue('crashSoft', { at: { x: post.x, z: post.z } });
      isStale = true;
    }
  }

  let isFast = false;
  return {
    update(frame): void {
      const names = book();
      if (names === null) return;
      if (frame.world !== world) {
        ({ world } = frame);
        known = new Map();
        waiting = [];
        shown = [];
        hidden = new Set();
        lastX = Infinity;
        sinceS = 0;
      }
      sinceS += frame.deltaS;
      const { player } = frame;
      const isHigh = player.flying && player.y - host.streetAt(player.x, player.z) > REACH_M;
      if (host.room?.() != null || isHigh) {
        mesh.visible = false;
        lastX = Infinity;
        return;
      }
      if (world === 'city' && streetFurniture() === null && sinceS < WAIT_FOR_TREES_S) return;
      const { x, z } = frame.ride ?? frame.player;
      if (Math.hypot(x - lastX, z - lastZ) > MOVED_M) {
        lastX = x;
        lastZ = z;
        look(names, x, z);
      }
      againS -= frame.deltaS;
      if (againS <= 0) survey();
      isFast = frame.ride !== null && Math.abs(frame.ride.speedMps) >= GIVES_WAY_MPS;
      if (isStale) shown = [...known.values()].flat().slice(0, MOST_POSTS);
      clearView(frame);
      knock(frame);
      material.emissiveIntensity = CITY_UNIFORMS.night.value * NIGHT_GLOW;
      if (!isStale) return;
      isStale = false;
      writeAll();
    },
    collectBlockers(x, z, radiusM, out): void {
      if (isFast) return;
      for (const post of shown) {
        if (post.fellRad !== null) continue;
        if (Math.abs(post.x - x) > radiusM || Math.abs(post.z - z) > radiusM) continue;
        out.push({
          minX: post.x - POST_HALF_M * 1.6,
          maxX: post.x + POST_HALF_M * 1.6,
          minZ: post.z - POST_HALF_M * 1.6,
          maxZ: post.z + POST_HALF_M * 1.6,
          maxY: post.y + POST_HIGH_M,
        });
      }
    },
    standIn(): Mesh {
      const shape = new BufferGeometry();
      shape.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 0.1, 0, 0, 0, 0.1, 0]), 3)); // prettier-ignore
      shape.setAttribute('normal', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3)); // prettier-ignore
      shape.setAttribute('uv', new BufferAttribute(new Float32Array(6), 2));
      const stand = new Mesh(shape, material);
      stand.receiveShadow = true;
      return stand;
    },
    dispose(): void {
      host.budget.remove('street-signs');
      geometry.dispose();
      material.dispose();
      sheet.dispose();
    },
  };
}

/** Lies it down about its foot, away from what hit it. */
function lay(post: Post): (x: number, y: number, z: number) => readonly [number, number, number] {
  if (post.fellRad === null) return (x, y, z) => [x, y, z];
  const [sin, cos] = [Math.sin(post.fellRad), Math.cos(post.fellRad)];
  const [up, over] = [0.09, 0.996];
  return (x, y, z) => {
    const along = x * sin + z * cos;
    const side = x * cos - z * sin;
    const flat = along * up + y * over;
    return [flat * sin + side * cos, y * up - along * over, flat * cos - side * sin];
  };
}

function writePost(
  writer: Writer,
  post: Post,
  cells: ReadonlyMap<string, SignCell>,
  [mu, mv]: readonly [number, number],
): void {
  const laid = lay(post);
  const put = (
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    u: number,
    v: number,
  ): void => {
    const [px, py, pz] = laid(x, y, z);
    const [qx, qy, qz] = laid(nx, ny, nz);
    writer.vertex(post.x + px, post.y + py, post.z + pz, qx, qy, qz, u, v);
  };
  for (let i = 0; i < POST_SIDES; i += 1) {
    const a = (i / POST_SIDES) * Math.PI * 2;
    const b = ((i + 1) / POST_SIDES) * Math.PI * 2;
    const [ax, az] = [Math.sin(a), Math.cos(a)];
    const [bx, bz] = [Math.sin(b), Math.cos(b)];
    const r = POST_HALF_M;
    // A hand into the ground, for a street on a hill.
    put(ax * r, -0.15, az * r, ax, 0, az, mu, mv);
    put(bx * r, -0.15, bz * r, bx, 0, bz, mu, mv);
    put(bx * r, POST_HIGH_M, bz * r, bx, 0, bz, mu, mv);
    put(ax * r, POST_HIGH_M, az * r, ax, 0, az, mu, mv);
    writer.quad();
  }
  const cap = POST_HALF_M * 0.8;
  for (const [x, z] of [
    [-cap, cap],
    [cap, cap],
    [cap, -cap],
    [-cap, -cap],
  ] as const)
    // prettier-ignore
    put(x, POST_HIGH_M, z, 0, 1, 0, mu, mv);
  writer.quad();

  post.plates.forEach(({ name, dirX, dirZ }, i) => {
    const cell = cells.get(name);
    if (cell === undefined) return;
    const [u0, v0, u1, v1] = cell.uv;
    const top = POST_HIGH_M - 0.06 - i * (PLATE_HIGH_M + PLATE_GAP_M);
    const bottom = top - PLATE_HIGH_M;
    const from = POST_HALF_M * 0.4;
    const to = from + PLATE_HIGH_M * cell.long;
    // To the right of somebody who looks along the plate's normal.
    const [nx, nz] = [-dirZ, dirX];
    const t = PLATE_HALF_THICK_M;
    const spot = (s: number, y: number, side: number) =>
      [dirX * s + nx * t * side, y, dirZ * s + nz * t * side] as const;
    const face = (
      four: readonly (readonly [number, number, number])[],
      n: readonly [number, number, number],
      uvs: readonly (readonly [number, number])[],
    ): void => {
      four.forEach(([x, y, z], k) => {
        const [u, v] = uvs[k] ?? [mu, mv];
        put(x, y, z, n[0], n[1], n[2], u, v);
      });
      writer.quad();
    };
    // The reading runs from the viewer's left, which is the post on one face and the end on the other.
    face(
      [spot(from, bottom, 1), spot(to, bottom, 1), spot(to, top, 1), spot(from, top, 1)],
      [nx, 0, nz],
      [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], // prettier-ignore
    );
    face(
      [spot(to, bottom, -1), spot(from, bottom, -1), spot(from, top, -1), spot(to, top, -1)],
      [-nx, 0, -nz],
      [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], // prettier-ignore
    );
    face(
      [spot(from, top, 1), spot(to, top, 1), spot(to, top, -1), spot(from, top, -1)],
      [0, 1, 0],
      [],
    );
    face([spot(from, bottom, -1), spot(to, bottom, -1), spot(to, bottom, 1), spot(from, bottom, 1)], [0, -1, 0], []); // prettier-ignore
    face([spot(to, bottom, 1), spot(to, bottom, -1), spot(to, top, -1), spot(to, top, 1)], [dirX, 0, dirZ], []); // prettier-ignore
  });
}
