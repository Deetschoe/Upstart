/** The trucks, carts and suitcases round the planes. One drawing of each, set down where it is. */

import { Color, InstancedMesh, Object3D } from 'three';

import type { MaterialRegistry } from '../render/materials.js';
import type { SceneBudget } from '../render/scene-budget.js';
import { AIRPORT_Y } from './land.js';
import { Shape, SKIN } from './shape.js';
import { writeOn } from './signs.js';
import { APRON_LIFT } from './site.js';
import type { RigKind, Work } from './turnaround.js';

const WHITE = 0xf0efe9;
const YELLOW = 0xf0b429;
const DARK = 0x262b31;
const STEEL = 0x9aa3a8;
const GLASS = 0x2f4654;
const LAMP = 0xffa52e;
const REAR = 0xd8402e;

/** Two wheels and the axle between them. */
export function wheels(shape: Shape, half: number, z: number, r: number): void {
  const sides = 12;
  for (const side of [-1, 1]) {
    const [x0, x1] = [side * (half - 0.28), side * half];
    const at = (x: number, k: number, by: number): readonly [number, number, number] => {
      const angle = (side * k * Math.PI * 2) / sides;
      return [x, r + Math.cos(angle) * r * by, z + Math.sin(angle) * r * by];
    };
    shape.hoop(sides, (k, end) => at(end === 0 ? x0 : x1, k, 1), DARK);
    for (let k = 0; k < sides; k += 1) {
      shape.tri([x1, r, z], at(x1, k, 1), at(x1, k + 1, 1), 0x3a4046);
      const x = x1 + side * 0.01;
      shape.tri([x, r, z], at(x, k, 0.5), at(x, k + 1, 0.5), STEEL);
    }
  }
} // prettier-ignore

/** A cab with glass on four sides. `z` is its middle. */
function cab(shape: Shape, wide: number, z: number, long: number, y: number, hex: number): void {
  shape.box(0, y, z, wide, 0.75, long, hex);
  shape.box(0, y + 0.75, z, wide - 0.06, 0.72, long - 0.06, GLASS);
  shape.hung(0, y + 1.47, z, wide, 0.12, long, hex);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1])
      shape.box(sx * (wide / 2 - 0.06), y + 0.75, z + sz * (long / 2 - 0.06), 0.13, 0.72, 0.13, hex);
    shape.hung(sx * (wide / 2 - 0.3), y + 0.3, z + long / 2, 0.3, 0.18, 0.08, 0xfff3cf, SKIN.sign);
  }
  shape.hung(0, y + 1.59, z, 0.34, 0.16, 0.2, LAMP, SKIN.sign);
} // prettier-ignore

const DRAW: Readonly<Record<RigKind, (shape: Shape) => void>> = {
  // Lies low enough to go under a nose, and takes the wheel into its back.
  tug(s) {
    s.hung(0, 0.38, 0.4, 2.5, 0.72, 4, YELLOW);
    s.box(0, 0.42, 0.4, 2.56, 0.16, 4.06, DARK);
    for (const x of [-0.85, 0.85]) s.hung(x, 0.3, -2.3, 0.55, 0.5, 1.7, YELLOW);
    s.hung(0, 0.3, -3.6, 0.16, 0.14, 3.4, STEEL);
    s.box(0, 1.1, 1.5, 1.7, 0.62, 1.2, GLASS);
    s.hung(0, 1.72, 1.5, 1.8, 0.1, 1.3, WHITE);
    s.hung(0, 1.82, 1.5, 0.3, 0.16, 0.2, LAMP, SKIN.sign);
    for (const x of [-0.9, 0.9]) s.hung(x, 0.72, 2.4, 0.3, 0.2, 0.08, 0xfff3cf, SKIN.sign);
    wheels(s, 1.22, 1.5, 0.45);
    wheels(s, 1.22, -0.9, 0.45);
  },
  // Its nose is the high end of the belt.
  loader(s) {
    s.hung(0, 0.4, -0.3, 1.5, 0.5, 4.6, WHITE);
    s.box(0, 0.55, -0.3, 1.54, 0.12, 4.64, 0x2a8494);
    s.box(0.45, 0.9, -1.2, 0.5, 0.55, 0.6, DARK);
    const [low, high] = [-3.6, 3.1];
    const y = (z: number): number => 0.78 + ((z - low) / (high - low)) * 1.62;
    for (const [x0, x1, over, hex] of [
      [-0.5, 0.5, 0, 0x33383d],
      [-0.6, -0.5, 0.12, YELLOW],
      [0.5, 0.6, 0.12, YELLOW],
    ] as const) {
      const down = 0.24 + over;
      const at = (x: number, z: number, drop = 0) => [x, y(z) + over - drop, z] as const;
      const [p, q, r, t] = [at(x0, low), at(x1, low), at(x1, high), at(x0, high)] as const;
      const [pd, qd, rd, td] = [at(x0, low, down), at(x1, low, down), at(x1, high, down), at(x0, high, down)] as const;
      s.quad(p, t, r, q, hex);
      s.quad(pd, td, t, p, hex);
      s.quad(q, r, rd, qd, hex);
      s.quad(qd, rd, td, pd, hex);
      s.quad(t, td, rd, r, hex);
      s.quad(q, qd, pd, p, hex);
    }
    for (const x of [-0.35, 0.35]) s.box(x, 0.8, 1.4, 0.08, 1, 0.08, STEEL);
    wheels(s, 0.8, 1.2, 0.36);
    wheels(s, 0.8, -1.7, 0.36);
  },
  tractor(s) {
    s.hung(0, 0.35, 0, 1.35, 0.55, 2.5, 0x2a8494);
    s.hung(0, 0.9, 0.75, 1.2, 0.35, 0.85, 0x2a8494);
    s.box(0, 0.9, -0.55, 0.9, 0.18, 0.5, DARK);
    s.box(0, 1.05, -0.82, 0.9, 0.5, 0.12, DARK);
    s.box(0.1, 1, -0.5, 0.42, 0.62, 0.3, 0xe9c22c);
    s.box(0.1, 1.62, -0.5, 0.22, 0.28, 0.24, 0x8c5a3c);
    s.box(0.1, 1.84, -0.5, 0.26, 0.1, 0.28, DARK);
    for (const x of [-0.62, 0.62]) for (const z of [-0.95, 0.4]) s.box(x, 0.9, z, 0.06, 1.2, 0.06, WHITE);
    s.hung(0, 2.1, -0.28, 1.4, 0.08, 1.6, WHITE);
    s.hung(0, 2.18, -0.28, 0.24, 0.14, 0.2, LAMP, SKIN.sign);
    s.box(0, 0.4, -1.5, 0.1, 0.1, 0.8, DARK);
    wheels(s, 0.7, 0.8, 0.32);
    wheels(s, 0.7, -0.8, 0.32);
  },
  // Open at the sides, with a roof against the fog and somebody's holiday under it.
  cart(s) {
    s.hung(0, 0.42, 0, 1.45, 0.14, 2.3, STEEL);
    s.hung(0, 1.92, 0, 1.5, 0.08, 2.35, 0x35689a);
    for (const z of [-1.1, 1.1]) s.box(0, 0.56, z, 1.4, 1.36, 0.06, 0x35689a);
    const bags = [
      [-0.36, 0.56, -0.62, 0.62, 0.44, 0.72, 0xb8452f], [0.36, 0.56, -0.6, 0.6, 0.5, 0.78, 0x2b3a4a],
      [-0.34, 0.56, 0.22, 0.6, 0.52, 0.74, 0x2f7a78], [0.36, 0.56, 0.3, 0.58, 0.4, 0.8, 0x59606a],
      [-0.2, 1.0, -0.5, 0.7, 0.36, 0.5, 0xd9a13a], [0.3, 1.08, 0.2, 0.55, 0.4, 0.66, 0x6a4a7a],
    ] as const; // prettier-ignore
    for (const [x, y, z, w, h, d, hex] of bags) s.hung(x, y, z, w, h, d, hex);
    s.box(0, 0.44, 1.4, 0.08, 0.08, 0.8, DARK);
    wheels(s, 0.74, 0.75, 0.24);
    wheels(s, 0.74, -0.75, 0.24);
  },
  // The box is a mesh of its own, for it goes up.
  caterer(s) {
    s.hung(0, 0.6, -0.4, 2.3, 0.3, 7, DARK);
    cab(s, 2.3, 2.5, 1.5, 0.55, WHITE);
    for (const side of [-1, 1]) {
      s.box(side * 1.05, 0.35, -0.4, 0.12, 0.5, 2.4, STEEL);
      s.hung(side * 0.8, 0.4, -3.9, 0.3, 0.16, 0.06, REAR, SKIN.sign);
    }
    wheels(s, 1.15, 2.4, 0.46);
    wheels(s, 1.15, -2.3, 0.46);
  },
  box(s) {
    s.hung(0, 1, -1.35, 2.4, 2.2, 5, WHITE);
    s.box(0, 1.35, -1.35, 2.44, 0.34, 5.04, 0xd9702a);
    // A platform over the cab, to step across to the galley door.
    s.hung(0, 1.24, 2.3, 2.1, 0.1, 2.4, STEEL);
    for (const x of [-1, 1]) s.box(x, 1.34, 2.3, 0.05, 0.85, 2.3, YELLOW);
    s.box(0, 1.34, 1.18, 1.3, 1.7, 0.06, 0x7d858a);
    // Legs that are only seen when it is up.
    for (const x of [-0.95, 0.95]) for (const z of [-3, 0.2]) s.box(x, -0.5, z, 0.1, 1.5, 0.1, STEEL);
    for (const side of [-1, 1])
      writeOn(s, 'GATE GOURMAND', side * 1.23, 2.2, -1.35, 0.42, side * (Math.PI / 2), 0x24303a, SKIN.plain);
  },
  bowser(s) {
    s.hung(0, 0.55, -0.3, 2.3, 0.3, 7.6, DARK);
    cab(s, 2.3, 2.8, 1.5, 0.6, WHITE);
    const ring = (k: number, z: number): readonly [number, number, number] => {
      const angle = (k / 10) * Math.PI * 2;
      return [Math.sin(angle) * 1.14, 1.72 + Math.cos(angle) * 0.86, z];
    };
    s.hoop(10, (k, end) => ring(k, end === 0 ? 1.7 : -4), (k) => (k === 2 || k === 7 ? 0x3c9a5f : WHITE));
    for (let n = 0; n < 10; n += 1) {
      s.tri([0, 1.72, 1.7], ring(n + 1, 1.7), ring(n, 1.7), 0xd5d8d6);
      s.tri([0, 1.72, -4], ring(n, -4), ring(n + 1, -4), 0xd5d8d6);
    }
    // The hose, out to the left and up to the wing, which is only over it when it is in use.
    s.box(1.5, 0.12, -2.2, 0.9, 0.1, 0.1, DARK);
    s.box(1.9, 0.12, -2.2, 0.09, 2.9, 0.09, DARK);
    s.box(1.12, 0.7, -2.2, 0.3, 0.8, 1, STEEL);
    for (const side of [-1, 1]) {
      writeOn(s, 'JET A', side * 1.16, 1.62, -1.2, 0.5, side * (Math.PI / 2), 0x24303a, SKIN.plain);
      s.hung(side * 0.8, 0.62, -4.12, 0.3, 0.16, 0.06, REAR, SKIN.sign);
    }
    wheels(s, 1.15, 2.7, 0.46);
    wheels(s, 1.15, -2, 0.46);
    wheels(s, 1.15, -3.1, 0.46);
  },
  /** Round the plane, with the blocks at its wheels. */
  cones(s) {
    for (const [x, z] of [[0, 18.4], [-15.6, -8.6], [15.6, -8.6], [-2.6, -18.6], [2.6, -18.6], [-7.2, 5.2], [7.2, 5.2]] as const) {
      s.hung(x, 0, z, 0.42, 0.05, 0.42, DARK);
      for (const [r0, y0, r1, y1, hex, skin] of [
        [0.17, 0.05, 0.1, 0.38, 0xe8622a, SKIN.plain], [0.1, 0.38, 0.07, 0.52, WHITE, SKIN.sign], [0.07, 0.52, 0.03, 0.72, 0xe8622a, SKIN.plain],
      ] as const)
        s.hoop(6, (k, end) => {
          const [r, angle] = [end === 0 ? r0 : r1, (k / 6) * Math.PI * 2];
          return [x + Math.sin(angle) * r, end === 0 ? y0 : y1, z + Math.cos(angle) * r];
        }, hex, skin);
    }
    for (const [x, z] of [[0, 13.3], [0, 11.9], [-2.6, -0.6], [-2.6, -2.2], [2.6, -0.6], [2.6, -2.2]] as const)
      s.hung(x, 0, z, 0.7, 0.24, 0.24, YELLOW);
  },
}; // prettier-ignore

const MOST: Readonly<Record<RigKind, number>> = {
  tug: 12, loader: 12, tractor: 14, cart: 42, caterer: 8, box: 8, bowser: 8, cones: 12,
}; // prettier-ignore
const MOST_CASES = 48;
const CASES = [0xb8452f, 0x2b3a4a, 0xd9a13a, 0x2f7a78, 0x59606a, 0x6a4a7a, 0x24282c] as const;

/** A suitcase lying on its side, as wide as nought point five and as long as it gets. */
export function drawCase(shape: Shape): void {
  shape.hung(0, 0, 0, 0.46, 0.27, 0.7, 0xffffff);
  shape.box(0, 0.06, 0, 0.475, 0.03, 0.715, 0x9a9a9a);
  shape.hung(0, 0.1, 0.36, 0.22, 0.05, 0.05, 0x303030);
}

export interface Rigs {
  readonly meshes: readonly InstancedMesh[];
  update(work: readonly Work[]): void;
  dispose(): void;
}

export function createRigs(budget: SceneBudget, materials: MaterialRegistry): Rigs {
  const add = (id: string, draw: (shape: Shape) => void, count: number, note: string): InstancedMesh => {
    const shape = new Shape(0, 0, 0);
    draw(shape);
    const mesh = new InstancedMesh(shape.geometry(), materials.get('buildings'), count);
    mesh.name = id;
    mesh.count = 0;
    // They leave any fixed bounds.
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    return budget.addInstanced(id, mesh, note);
  };
  const kinds = Object.keys(DRAW) as RigKind[];
  const by = new Map(kinds.map((kind) => [kind, add(`airport-rig-${kind}`, DRAW[kind], MOST[kind], `on the apron: ${kind}`)]));
  const cases = add('airport-rig-cases', drawCase, MOST_CASES, 'suitcases on the belts');
  const hues = CASES.map((hex) => new Color(hex));
  // The colour buffer has to be there before it is first drawn, or the shader is made without it.
  for (let n = 0; n < MOST_CASES; n += 1) cases.setColorAt(n, hues[n % hues.length] ?? new Color());
  const meshes = Object.freeze([...by.values(), cases]);
  const pose = new Object3D();

  const put = (mesh: InstancedMesh, x: number, up: number, z: number, headingRad: number): boolean => {
    if (mesh.count >= mesh.instanceMatrix.count) return false;
    pose.position.set(x, AIRPORT_Y + APRON_LIFT + up, z);
    pose.rotation.set(0, headingRad, 0);
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count, pose.matrix);
    mesh.count += 1;
    return true;
  };

  return {
    meshes,
    update(work) {
      for (const mesh of meshes) mesh.count = 0;
      for (const stand of work) {
        for (const rig of stand.rigs) {
          const mesh = by.get(rig.kind);
          if (mesh !== undefined) put(mesh, rig.x, rig.up, rig.z, rig.headingRad);
        }
        for (const one of stand.cases) {
          const hue = hues[one.n % hues.length];
          if (put(cases, one.x, one.up, one.z, one.headingRad + Math.PI / 2) && hue !== undefined)
            cases.setColorAt(cases.count - 1, hue);
        }
      }
      for (const mesh of meshes) {
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (cases.instanceColor !== null) cases.instanceColor.needsUpdate = true;
    },
    dispose() {
      for (const mesh of meshes) {
        budget.remove(mesh.name);
        mesh.geometry.dispose();
        mesh.dispose();
      }
    },
  };
} // prettier-ignore
