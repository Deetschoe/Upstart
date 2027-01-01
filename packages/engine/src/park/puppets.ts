/**
 * Bodies of a few parts that turn: people, dogs, bison. All of one lot are a single draw. Their
 * corners are shared, for the material shades flat anyway, so a person is under two hundred of
 * them, and only those that are to be seen are worked out.
 */

import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh } from 'three';

import { PlaceBuilder } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';

export interface Body {
  /** Where each part turns, on the axes of the body. */
  readonly joints: readonly (readonly [x: number, y: number, z: number])[];
  /** Facing +z with its feet at nought. `mark` is called at the end of each part, in order. */
  build(b: PlaceBuilder, mark: () => void): void;
}

export interface Puppet {
  x: number;
  y: number;
  z: number;
  yaw: number;
  size: number;
  /** The whole of it, forward and to its left, about the feet. */
  lean: number;
  tilt: number;
  /** For each part: how far it is swung forward, and out to its side. */
  readonly swing: Float32Array;
  readonly out: Float32Array;
}

export interface Puppets {
  readonly mesh: Mesh;
  readonly all: readonly Puppet[];
  readonly triangles: number;
  /** Works one out as it now stands, or takes it out of sight. */
  pose(index: number): void;
  hide(index: number): void;
  /** Leaves some of its parts undrawn: whoever sat there is somebody else for now. */
  without(index: number, first: number, count: number, isOut: boolean): void;
  /** After the last of a frame. */
  send(): void;
  dispose(): void;
}

interface Stretch {
  readonly from: number;
  readonly to: number;
  /** Its triangles, by the corners in the index. */
  readonly indexFrom: number;
  readonly indexTo: number;
  isOut: boolean;
  readonly joint: readonly [number, number, number];
}

export function createPuppets(host: WorldHost, name: string, bodies: readonly Body[]): Puppets {
  const work = raisePuppets(host, name, bodies);
  for (;;) {
    const piece = work.next();
    if (piece.done === true) return piece.value;
  }
}

/** One body at a time: the fifty of a whole neighborhood at once were a frame of 60 to 90 ms. */
export function* raisePuppets(
  host: WorldHost,
  name: string,
  bodies: readonly Body[],
): Building<Puppets> {
  const flat: number[] = [];
  const colours: number[] = [];
  const index: number[] = [];
  const stretches: Stretch[][] = [];
  const all: Puppet[] = [];
  for (const body of bodies) {
    const mine: Stretch[] = [];
    const b = new PlaceBuilder();
    const ends: number[] = [];
    body.build(b, () => ends.push(b.triangles * 3));
    const made = b.build();
    const position = made.getAttribute('position');
    const colour = made.getAttribute('color');
    let corner = 0;
    ends.forEach((end, part) => {
      const from = flat.length / 3;
      const indexFrom = index.length;
      const seen = new Map<string, number>();
      for (; corner < end; corner += 1) {
        const at = [position.getX(corner), position.getY(corner), position.getZ(corner)];
        const ink = [colour.getX(corner), colour.getY(corner), colour.getZ(corner)];
        const key = [...at, ...ink].map((n) => Math.round(n * 1000)).join();
        let slot = seen.get(key);
        if (slot === undefined) {
          slot = flat.length / 3;
          seen.set(key, slot);
          flat.push(...at);
          colours.push(...ink);
        }
        index.push(slot);
      }
      mine.push({
        from,
        to: flat.length / 3,
        indexFrom,
        indexTo: index.length,
        isOut: false,
        joint: body.joints[part] ?? [0, 0, 0],
      });
    });
    made.dispose();
    stretches.push(mine);
    all.push({
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      size: 1,
      lean: 0,
      tilt: 0,
      swing: new Float32Array(ends.length),
      out: new Float32Array(ends.length),
    });
    yield;
  }
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(new Float32Array(flat.length), 3);
  position.setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', position);
  // Never read, for the shading is flat, but every mesh of this material has them.
  geometry.setAttribute(
    'normal',
    new BufferAttribute(new Int8Array(flat.length).fill(73), 3, true),
  );
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colours), 3));
  // Only those in the picture are drawn: the rest would cost as much as if they were.
  const every = flat.length / 3 > 65535 ? new Uint32Array(index) : new Uint16Array(index);
  const drawn = new BufferAttribute(every.slice(), 1);
  drawn.setUsage(DynamicDrawUsage);
  geometry.setIndex(drawn);
  geometry.setDrawRange(0, 0);
  const mesh = new Mesh(geometry, host.materials.get('interiors'));
  mesh.name = `park-${name}`;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const shown = new Uint8Array(all.length);
  let isStale = true;
  let isRecast = true;
  // Near its middle, so that no number in it is a large one.
  let [baseX, baseZ] = [0, 0];

  function recast(): void {
    let to = 0;
    stretches.forEach((parts, i) => {
      if (shown[i] !== 1) return;
      for (const { indexFrom, indexTo, isOut } of parts) {
        if (isOut) continue;
        drawn.array.set(every.subarray(indexFrom, indexTo), to);
        to += indexTo - indexFrom;
      }
    });
    geometry.setDrawRange(0, to);
    drawn.needsUpdate = true;
  }

  return {
    mesh,
    all,
    triangles: index.length / 3,
    pose(i): void {
      const one = all[i];
      const parts = stretches[i];
      if (one === undefined || parts === undefined) return;
      if (baseX === 0) {
        [baseX, baseZ] = [Math.round(one.x), Math.round(one.z)];
        mesh.position.set(baseX, 0, baseZ);
      }
      const to = position.array;
      const [sy, cy] = [Math.sin(one.yaw), Math.cos(one.yaw)];
      const [sl, cl] = [Math.sin(one.lean), Math.cos(one.lean)];
      const [st, ct] = [Math.sin(one.tilt), Math.cos(one.tilt)];
      const [ox, oy, oz] = [one.x - baseX, one.y, one.z - baseZ];
      for (let p = 0; p < parts.length; p += 1) {
        const { from, to: end, joint } = parts[p]!;
        const [jx, jy, jz] = joint;
        const swing = one.swing[p]!;
        const aside = one.out[p]!;
        const [ss, cs] = [Math.sin(swing), Math.cos(swing)];
        const [sa, ca] = [Math.sin(aside), Math.cos(aside)];
        for (let k = from * 3; k < end * 3; k += 3) {
          const px = flat[k]! - jx;
          const py = flat[k + 1]! - jy;
          const pz = flat[k + 2]! - jz;
          // Forward is +z, and a limb hangs down: swung forward its end goes to +z.
          const y1 = py * cs + pz * ss;
          const z1 = pz * cs - py * ss;
          const x2 = px * ca - y1 * sa + jx;
          const y2 = px * sa + y1 * ca + jy;
          const z2 = z1 + jz;
          const y3 = y2 * cl - z2 * sl;
          const z3 = (y2 * sl + z2 * cl) * one.size;
          const x4 = (x2 * ct - y3 * st) * one.size;
          const y4 = (x2 * st + y3 * ct) * one.size;
          to[k] = ox + x4 * cy + z3 * sy;
          to[k + 1] = oy + y4;
          to[k + 2] = oz - x4 * sy + z3 * cy;
        }
      }
      if (shown[i] !== 1) isRecast = true;
      shown[i] = 1;
      isStale = true;
    },
    hide(i): void {
      if (shown[i] !== 1) return;
      shown[i] = 0;
      isRecast = true;
    },
    without(i, first, count, isOut): void {
      for (const part of stretches[i]?.slice(first, first + count) ?? []) {
        if (part.isOut === isOut) continue;
        part.isOut = isOut;
        isRecast = true;
      }
    },
    send(): void {
      if (isRecast) recast();
      isRecast = false;
      if (!isStale) return;
      isStale = false;
      position.needsUpdate = true;
    },
    dispose(): void {
      geometry.dispose();
    },
  };
}
