/**
 * Everybody of ours on Valencia Street in one draw. Each stands in the same mesh with a place of
 * their own in it, and is written there again piece by piece as they move: the ones close by in
 * every picture, the ones far off in every third.
 */

import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Frustum, Matrix4, Mesh, Sphere, Vector3, type Camera, type Material } from 'three'; // prettier-ignore

import { BONES, type Figure } from './folk-shapes.js';
import { DOG_BONES } from './beasts.js';

/** How somebody holds themselves, in radians and metres. Nought all over is standing straight. */
export interface Pose {
  /** The hips lower than when standing, and further forward. */
  drop: number;
  shift: number;
  lean: number;
  twist: number;
  tilt: number;
  /** The head: to the left, and up. */
  look: number;
  up: number;
  /** Arms: forward, away from the body, turned in, and bent. */
  readonly left: Limb;
  readonly right: Limb;
  /** Legs: forward, apart, and bent. */
  readonly legLeft: Limb;
  readonly legRight: Limb;
}
export interface Limb {
  fore: number;
  out: number;
  turn: number;
  bend: number;
}

const limb = (): Limb => ({ fore: 0, out: 0, turn: 0, bend: 0 });
export const straight = (): Pose => ({
  drop: 0, shift: 0, lean: 0, twist: 0, tilt: 0, look: 0, up: 0,
  left: limb(), right: limb(), legLeft: limb(), legRight: limb(),
}); // prettier-ignore

export interface Actor {
  x: number;
  y: number;
  z: number;
  /** 0 faces +z. */
  yawRad: number;
  readonly size: number;
  readonly pose: Pose;
  /** Out of the picture while it is false, and costs nothing. */
  isShown: boolean;
}

export interface Folk {
  readonly mesh: Mesh;
  /** `null` when there is no more room. */
  add(figure: Figure, size?: number): Actor | null;
  /** The light somebody stands in: lamplight in the evening, a red lantern. */
  tint(actor: Actor, red: number, green: number, blue: number): void;
  remove(actor: Actor): void;
  /** Writes whoever has to be. `x` and `z` are where they are looked at from. */
  write(x: number, z: number): void;
  /** Leaves out whoever `camera` cannot see, but for their shadow. Until then all are drawn. */
  look(camera: Camera): void;
  readonly count: number;
  dispose(): void;
}

/** Corners there is room for on the street: some two dozen people. */
const MOST_CORNERS = 80_000;
const NEAR_M = 14;
const FAR_M = 34;
/** The mesh is moved along with whoever looks at it, so that metres keep their millimetres. */
const REBASE_M = 80;
/** Further off nobody's shadow is made out, and leaving it out saves drawing them twice. */
const SHADE_M = 18;
/** Round the middle of somebody, with their arms out and a bicycle under them. */
const REACH_M = 2.4;

interface Slot {
  readonly actor: Actor;
  readonly figure: Figure;
  readonly from: number;
  wasShown: boolean;
  hasShade: boolean;
  isSeen: boolean;
}

/** Three rows of four: a turn and a move. */
type Turn = Float64Array;
const turn = (): Turn => new Float64Array(12);

function setTurnY(m: Turn, yaw: number, size: number, x: number, y: number, z: number): void {
  const [s, c] = [Math.sin(yaw) * size, Math.cos(yaw) * size];
  m[0] = c; m[1] = 0; m[2] = s; m[3] = x;
  m[4] = 0; m[5] = size; m[6] = 0; m[7] = y;
  m[8] = -s; m[9] = 0; m[10] = c; m[11] = z;
} // prettier-ignore

/** `to = m · move(x, y, z)` */
function move(to: Turn, m: Turn, x: number, y: number, z: number): void {
  if (to !== m) to.set(m);
  for (let r = 0; r < 12; r += 4) {
    to[r + 3] = (m[r + 3] ?? 0) + (m[r] ?? 0) * x + (m[r + 1] ?? 0) * y + (m[r + 2] ?? 0) * z;
  }
}
/** Turns two of the three axes into each other: about x, y or z. */
function spin(m: Turn, p: number, q: number, by: number): void {
  if (by === 0) return;
  const [s, c] = [Math.sin(by), Math.cos(by)];
  for (let r = 0; r < 12; r += 4) {
    const [a, b] = [m[r + p] ?? 0, m[r + q] ?? 0];
    m[r + p] = a * c + b * s;
    m[r + q] = b * c - a * s;
  }
}
const aboutX = (m: Turn, by: number): void => { spin(m, 1, 2, by); }; // prettier-ignore
const aboutY = (m: Turn, by: number): void => { spin(m, 2, 0, by); }; // prettier-ignore
const aboutZ = (m: Turn, by: number): void => { spin(m, 0, 1, by); }; // prettier-ignore

const lens = new Matrix4();
const view = new Frustum();
const round = new Sphere(new Vector3(), REACH_M);

const root = turn();
const chest = turn();
const joint = turn();

/**
 * @param shift Where the city's metres are drawn, beside the baked blocks.
 * @param mostCorners Room for so many: about three thousand for each of them.
 */
export function createFolk(
  material: Material,
  shift: { readonly x: number; readonly z: number },
  mostCorners = MOST_CORNERS,
): Folk {
  const geometry = new BufferGeometry();
  const attribute = (size: number): BufferAttribute =>
    new BufferAttribute(new Float32Array(mostCorners * size), size);
  const position = attribute(3).setUsage(DynamicDrawUsage);
  const colour = attribute(3);
  const uv = attribute(2);
  // The faces are shaded flat, out of the picture itself, so nobody reads these.
  const normal = attribute(3);
  normal.array.fill(0.577);
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', colour);
  geometry.setAttribute('uv', uv);
  geometry.setAttribute('normal', normal);
  // First whoever is out of the picture with a shadow that may be in it, then who has both, then
  // who is only seen. So either is one piece of this.
  const order = new BufferAttribute(new Uint32Array(mostCorners), 1).setUsage(DynamicDrawUsage);
  geometry.setIndex(order);
  geometry.setDrawRange(0, 0);
  geometry.boundingSphere = new Sphere(new Vector3(), 1);
  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  const slots: Slot[] = [];
  let [first, drawn, shaded] = [0, 0, 0];
  let isSorted = true;
  mesh.onBeforeShadow = () => { geometry.setDrawRange(0, shaded); }; // prettier-ignore
  mesh.onAfterShadow = () => { geometry.setDrawRange(first, drawn - first); }; // prettier-ignore
  let tick = 0;
  let lowest = mostCorners;
  let highest = 0;
  /** Where the mesh stands, in the city's metres. */
  let [ox, oy, oz] = [0, 0, 0];

  function touch(from: number, to: number): void {
    lowest = Math.min(lowest, from);
    highest = Math.max(highest, to);
  }

  function piece({ figure, from }: Slot, n: number, m: Turn): void {
    const start = figure.starts[n] ?? 0;
    const end = figure.starts[n + 1] ?? start;
    const [a, b, c, d, e, f, g, h, i, j, k, l] = m as unknown as readonly number[] & { length: 12 };
    if (a === undefined || b === undefined || c === undefined || d === undefined) return;
    if (e === undefined || f === undefined || g === undefined || h === undefined) return;
    if (i === undefined || j === undefined || k === undefined || l === undefined) return;
    const own = figure.position;
    const all = position.array;
    let to = (from + start) * 3;
    for (let at = start * 3; at < end * 3; at += 3) {
      const x = own[at] ?? 0;
      const y = own[at + 1] ?? 0;
      const z = own[at + 2] ?? 0;
      all[to] = a * x + b * y + c * z + d;
      all[to + 1] = e * x + f * y + g * z + h;
      all[to + 2] = i * x + j * y + k * z + l;
      to += 3;
    }
  }

  function put(slot: Slot): void {
    const { actor } = slot;
    const { pose: p, size } = actor;
    setTurnY(root, actor.yawRad, size, actor.x - ox, actor.y - oy, actor.z - oz);
    touch(slot.from, slot.from + slot.figure.position.length / 3);
    if (slot.figure.rig === 'thing') {
      aboutX(root, p.lean);
      piece(slot, 0, root);
      return;
    }
    if (slot.figure.rig === 'dog') {
      putDog(slot, p);
      return;
    }
    move(root, root, 0, BONES.hip - p.drop, p.shift);
    move(chest, root, 0, 0, 0);
    aboutZ(chest, p.tilt);
    aboutY(chest, p.twist);
    aboutX(chest, p.lean);
    piece(slot, 0, chest);
    move(joint, chest, 0, BONES.neck, 0);
    aboutY(joint, p.look);
    aboutX(joint, -p.up);
    piece(slot, 1, joint);
    for (const [side, l, n] of [[1, p.left, 2], [-1, p.right, 4]] as const) {
      move(joint, chest, side * BONES.shoulderOut, BONES.shoulder - 0.03, 0);
      aboutZ(joint, side * (l.out + 0.08));
      aboutX(joint, -l.fore);
      piece(slot, n, joint);
      move(joint, joint, 0, -BONES.upperArm, 0);
      aboutY(joint, -side * l.turn);
      aboutX(joint, -l.bend - 0.12);
      piece(slot, n + 1, joint);
    } // prettier-ignore
    for (const [side, l, n] of [[1, p.legLeft, 6], [-1, p.legRight, 8]] as const) {
      move(joint, root, side * BONES.hipOut, 0, 0);
      aboutZ(joint, side * l.out);
      aboutX(joint, -l.fore);
      piece(slot, n, joint);
      move(joint, joint, 0, -BONES.thigh, 0);
      aboutX(joint, l.bend);
      piece(slot, n + 1, joint);
    } // prettier-ignore
  }

  function putDog(slot: Slot, p: Pose): void {
    const d = DOG_BONES;
    move(root, root, 0, d.high - p.drop, 0);
    // Sitting, it tips back over its hind legs.
    move(chest, root, 0, 0, -d.half);
    aboutX(chest, p.lean);
    piece(slot, 0, chest);
    move(joint, chest, 0, d.neckUp, d.half * 2);
    aboutY(joint, p.look);
    aboutX(joint, -p.lean - p.up);
    piece(slot, 1, joint);
    move(joint, chest, 0, 0.05, -0.04);
    aboutY(joint, p.twist);
    aboutX(joint, p.tilt);
    piece(slot, 2, joint);
    for (const [side, l, n] of [[1, p.left, 3], [-1, p.right, 4]] as const) {
      move(joint, chest, side * d.apart, -0.02, d.half * 2 - 0.05);
      aboutX(joint, -l.fore - p.lean);
      piece(slot, n, joint);
    } // prettier-ignore
    for (const [side, l, n] of [[1, p.legLeft, 5], [-1, p.legRight, 6]] as const) {
      move(joint, root, side * d.apart, -0.02, -d.half + 0.03);
      aboutX(joint, -l.fore);
      piece(slot, n, joint);
    } // prettier-ignore
  }

  function hide({ from, figure }: Slot): void {
    position.array.fill(0, from * 3, from * 3 + figure.position.length);
    touch(from, from + figure.position.length / 3);
  }

  function fit(): void {
    const sphere = geometry.boundingSphere;
    if (sphere === null) return;
    let far = 1;
    for (const { actor } of slots) {
      if (actor.isShown) far = Math.max(far, Math.hypot(actor.x - ox, actor.z - oz));
    }
    sphere.radius = far + 12;
  }

  function sort(): void {
    isSorted = true;
    drawn = 0;
    const lay = (isNear: boolean, isIn: boolean): void => {
      for (const { actor, from, figure, hasShade, isSeen } of slots) {
        if (!actor.isShown || hasShade !== isNear || isSeen !== isIn) continue;
        const end = from + figure.position.length / 3;
        for (let corner = from; corner < end; corner += 1) order.array[drawn++] = corner;
      }
    };
    lay(true, false);
    first = drawn;
    lay(true, true);
    shaded = drawn;
    lay(false, true);
    order.clearUpdateRanges();
    order.addUpdateRange(0, drawn);
    order.needsUpdate = true;
    geometry.setDrawRange(first, drawn - first);
    mesh.visible = drawn > 0;
  }

  return {
    mesh,
    get count() {
      return slots.length;
    },
    add(figure, size = 1): Actor | null {
      const need = figure.position.length / 3;
      // The first gap that is wide enough. The slots are kept in the order they lie in.
      let from = 0;
      let at = 0;
      for (; at < slots.length; at += 1) {
        const next = slots[at];
        if (next === undefined || next.from - from >= need) break;
        from = next.from + next.figure.position.length / 3;
      }
      if (from + need > mostCorners) return null;
      const actor: Actor = { x: 0, y: 0, z: 0, yawRad: 0, size, pose: straight(), isShown: false };
      const slot: Slot = { actor, figure, from, wasShown: false, hasShade: false, isSeen: true };
      slots.splice(at, 0, slot);
      colour.array.set(figure.colour, from * 3);
      uv.array.set(figure.uv, from * 2);
      colour.addUpdateRange(from * 3, need * 3);
      uv.addUpdateRange(from * 2, need * 2);
      colour.needsUpdate = uv.needsUpdate = true;
      hide(slot);
      return actor;
    },
    tint(actor, red, green, blue): void {
      const slot = slots.find((each) => each.actor === actor);
      if (slot === undefined) return;
      const own = slot.figure.colour;
      const start = slot.from * 3;
      for (let i = 0; i < own.length; i += 3) {
        colour.array[start + i] = (own[i] ?? 0) * red;
        colour.array[start + i + 1] = (own[i + 1] ?? 0) * green;
        colour.array[start + i + 2] = (own[i + 2] ?? 0) * blue;
      }
      colour.addUpdateRange(start, own.length);
      colour.needsUpdate = true;
    },
    remove(actor): void {
      const at = slots.findIndex((slot) => slot.actor === actor);
      const slot = slots[at];
      if (slot === undefined) return;
      hide(slot);
      slots.splice(at, 1);
      isSorted = false;
    },
    write(x, z): void {
      tick += 1;
      const some = slots.find(({ actor }) => actor.isShown)?.actor;
      let isMoved = false;
      if (some !== undefined && Math.hypot(ox - x, oz - z) > REBASE_M) {
        [ox, oy, oz] = [Math.round(x), Math.round(some.y), Math.round(z)];
        mesh.position.set(ox + shift.x, oy, oz + shift.z);
        mesh.updateMatrix();
        mesh.updateMatrixWorld(true);
        isMoved = true;
      }
      slots.forEach((slot, n) => {
        const { actor } = slot;
        if (!actor.isShown) {
          if (slot.wasShown) {
            hide(slot);
            isSorted = false;
          }
          slot.wasShown = false;
          return;
        }
        const away = Math.hypot(actor.x - x, actor.z - z);
        const every = away < NEAR_M ? 1 : away < FAR_M ? 2 : 4;
        if (isMoved || !slot.wasShown || (tick + n) % every === 0) put(slot);
        // A step more to lose it than to get it, or somebody on the line would flicker.
        const hasShade = away < SHADE_M + (slot.hasShade ? 1.5 : 0);
        if (!slot.wasShown || hasShade !== slot.hasShade) isSorted = false;
        slot.hasShade = hasShade;
        slot.wasShown = true;
      });
      if (!isSorted) sort();
      if (highest <= lowest) return;
      position.clearUpdateRanges();
      position.addUpdateRange(lowest * 3, (highest - lowest) * 3);
      position.needsUpdate = true;
      lowest = mostCorners;
      highest = 0;
      fit();
    },
    look(camera): void {
      view.setFromProjectionMatrix(
        lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
      for (const slot of slots) {
        const { x, y, z, isShown } = slot.actor;
        if (!isShown) continue;
        round.center.set(x + shift.x, y + 0.9, z + shift.z);
        const isSeen = view.intersectsSphere(round);
        if (isSeen !== slot.isSeen) isSorted = false;
        slot.isSeen = isSeen;
      }
      if (!isSorted) sort();
    },
    dispose(): void {
      slots.length = 0;
      geometry.dispose();
    },
  };
}
