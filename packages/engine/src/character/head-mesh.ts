/**
 * The head: skull, nose, ears and neck.
 *
 * Shapes only. Eyes, brows and mouth are drawn on (`face-texture.ts`), because at the size the
 * follow camera shows a face, a crisp drawn eyelid reads and forty triangles of one do not.
 */

import { Color, Vector3 } from 'three';

import type { BodyRig } from './body-rig.js';
import { faceUv, HEAD_HEIGHT_M, measureFace, SKIN_UV } from './face-layout.js';
import type { CharacterLook } from './look.js';
import { curve, slide, smooth, type MeshBuilder, type SkinAt } from './mesh-builder.js';

export interface HeadShape {
  /**
   * A point on the skull at height `y` above the chin, `angle` round from the front towards
   * the character's left, pushed `offset` outwards. In the body's bind space.
   */
  point(y: number, angle: number, offset: number, out: Vector3): Vector3;
  /** From head metres (x, height above chin, z) to the body's bind space. */
  place(x: number, y: number, z: number, out: Vector3): Vector3;
  /** Depth of the front of the face at a sideways position, in head metres. */
  frontZ(x: number, y: number): number;
  /** Half the width of the skull at a height, in head metres. */
  halfWidth(y: number): number;
  readonly skin: SkinAt;
  readonly scale: number;
}

/** Shorter than it is drawn: a round head is a friendlier one. */
const SQUASH = 0.93;

/** Slightly squarer than an ellipse: a face is a front with sides, not a ball. */
const SQUARENESS = 2.3;

const HALF_WIDTH = curve([
  [0, 0.03],
  [0.012, 0.055],
  [0.035, 0.079],
  [0.07, 0.097],
  [0.115, 0.108],
  [0.16, 0.112],
  [0.205, 0.111],
  [0.245, 0.101],
  [0.275, 0.079],
  [0.292, 0.048],
  [0.3, 0],
]);
const FRONT = curve([
  [0, 0.062],
  [0.012, 0.09],
  [0.035, 0.104],
  [0.07, 0.106],
  [0.115, 0.106],
  [0.16, 0.104],
  [0.205, 0.105],
  [0.245, 0.092],
  [0.275, 0.066],
  [0.292, 0.036],
  [0.3, 0],
]);
const BACK = curve([
  [0, 0.01],
  [0.012, -0.025],
  [0.035, -0.06],
  [0.07, -0.09],
  [0.115, -0.112],
  [0.16, -0.123],
  [0.205, -0.123],
  [0.245, -0.108],
  [0.275, -0.08],
  [0.292, -0.046],
  [0.3, -0.008],
]);

/** What hair, hats and beards are pushed away from. */
const CENTRE_Y = 0.16;
const CENTRE_Z = -0.008;

export function createHeadShape(rig: BodyRig, look: CharacterLook): HeadShape {
  const scale = slide(look.headSize, 1.07, 1.24, 1.42);
  const base = rig.joint('Head');
  const originY = base.y - 0.046;
  const originZ = base.z + 0.008;
  const jawWidth = slide(look.jaw, 0.76, 1, 1.24);
  const jawDepth = slide(look.jaw, 0.95, 1, 1.05);
  const headBone = rig.bone('Head');
  const jawAt = (y: number): number => 1 - smooth(0.05, 0.155, y);

  const halfWidth = (y: number): number => HALF_WIDTH(y) * (1 + (jawWidth - 1) * jawAt(y));
  const front = (y: number): number => FRONT(y) * (1 + (jawDepth - 1) * jawAt(y));

  const place = (x: number, y: number, z: number, out: Vector3): Vector3 =>
    out.set(rig.centreX + x * scale, originY + y * SQUASH * scale, originZ + z * scale);

  return {
    scale,
    halfWidth,
    place,
    skin: (_point, _row, _column, out) => {
      out.add(headBone, 1);
    },
    frontZ(x, y) {
      const across = Math.min(1, Math.abs(x) / Math.max(0.001, halfWidth(y)));
      return front(y) * (1 - across ** SQUARENESS) ** (1 / SQUARENESS);
    },
    point(y, angle, offset, out) {
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);
      const clamped = Math.min(HEAD_HEIGHT_M, Math.max(0, y));
      const reach = cos >= 0 ? front(clamped) : -BACK(clamped);
      const x = halfWidth(clamped) * Math.sign(sin) * Math.abs(sin) ** (2 / SQUARENESS);
      const z = reach * Math.sign(cos) * Math.abs(cos) ** (2 / SQUARENESS);
      if (offset === 0) return place(x, y, z, out);
      const dy = clamped - CENTRE_Y;
      const dz = z - CENTRE_Z;
      const length = Math.hypot(x, dy, dz) || 1;
      return place(
        x + (x / length) * offset,
        y + (dy / length) * offset,
        z + (dz / length) * offset,
        out,
      );
    },
  };
}

/** Rows close where the skull turns quickly: under the chin and over the crown. */
const HEAD_ROWS = Object.freeze([
  0, 0.008, 0.024, 0.045, 0.07, 0.1, 0.13, 0.16, 0.19, 0.22, 0.245, 0.266, 0.283, 0.294, 0.3,
]);
const CROWD_HEAD_ROWS = Object.freeze([
  0, 0.012, 0.045, 0.09, 0.135, 0.18, 0.225, 0.262, 0.288, 0.3,
]);

const WHITE = new Color(1, 1, 1);
/** Blood is nearer the surface at a nose and an ear, on every skin. */
const WARM = new Color(1, 0.93, 0.91);
const EAR_HOLLOW = new Color(0.8, 0.68, 0.66);

export function buildHead(
  builder: MeshBuilder,
  rig: BodyRig,
  look: CharacterLook,
  head: HeadShape,
  crowd: boolean,
): void {
  const all = crowd ? CROWD_HEAD_ROWS : HEAD_ROWS;
  // Any hair at all is an opaque cap over the crown, and so is any hat with a crown of its own.
  // The skull inside is not worth drawing.
  const capped = look.hair !== 'none' || (look.hat !== 'none' && look.hat !== 'headphones');
  const rows = capped ? all.filter((y) => y < 0.28) : all;
  const columns = crowd ? 16 : 22;
  const point = new Vector3();
  const previous = new Vector3();
  const across: number[] = [];
  let measured = -1;
  /** Distance round the face from its middle, so features are not stretched at the temples. */
  const sideways = (row: number, column: number): number => {
    if (measured !== row) {
      measured = row;
      const y = rows[row] ?? 0;
      across.length = 0;
      across.push(0);
      head.point(y, 0, 0, previous);
      for (let step = 1; step <= columns / 2; step += 1) {
        head.point(y, (step / columns) * Math.PI * 2, 0, point);
        across.push((across[step - 1] ?? 0) + point.distanceTo(previous) / head.scale);
        previous.copy(point);
      }
    }
    // The seam is at the back, so columns run −half … +half.
    const signed = column - columns / 2;
    return Math.sign(signed) * (across[Math.abs(signed)] ?? 0);
  };

  builder.grid({
    rows: rows.length - 1,
    columns,
    closed: true,
    at: (row, column, out) => {
      head.point(rows[row] ?? 0, (column / columns - 0.5) * Math.PI * 2, 0, out);
    },
    skin: head.skin,
    colour: WHITE,
    uv: (row, column) => {
      const [u, v] = faceUv(sideways(row, column), rows[row] ?? 0);
      return [Math.min(0.99, Math.max(0.01, u)), v];
    },
  });

  buildNose(builder, look, head);
  // Hair that hangs covers the ears, and an ear that shows through it is a hole in the hair.
  const covered = look.hair === 'bob' || look.hair === 'long';
  for (const side of covered ? [] : [1, -1]) buildEar(builder, head, side, crowd);
  buildNeck(builder, rig, look, head, crowd);
}

/** Height above the nose's own base, half width, and how far it stands off the face. */
const NOSE_ROWS: readonly (readonly [number, number, number])[] = Object.freeze([
  [-0.0165, 0.006, -0.002],
  [-0.0135, 0.0138, 0.0115],
  [-0.0055, 0.0178, 0.0205],
  [0.0035, 0.0162, 0.0205],
  [0.0125, 0.0118, 0.0135],
  [0.022, 0.0088, 0.006],
  [0.033, 0.006, -0.002],
]);

function buildNose(builder: MeshBuilder, look: CharacterLook, head: HeadShape): void {
  const width = slide(look.nose, 0.76, 1.02, 1.42);
  const reach = slide(look.nose, 0.6, 1, 1.55);
  const length = slide(look.nose, 0.82, 1, 1.18);
  const { noseY } = measureFace(look);
  const columns = 8;
  builder.grid({
    rows: NOSE_ROWS.length - 1,
    columns,
    at: (row, column, out) => {
      const [dy, halfWidth, stand] = NOSE_ROWS[row] ?? [0, 0, 0];
      const angle = (column / columns - 0.5) * Math.PI;
      const x = halfWidth * width * Math.sin(angle);
      const y = noseY + (dy > 0 ? dy * length : dy);
      const z = head.frontZ(x, y) - 0.002 + (stand * reach + 0.002) * Math.cos(angle);
      head.place(x, y, z, out);
    },
    skin: head.skin,
    colour: (row, _column, out) => {
      out.copy(WHITE).lerp(WARM, row < 4 ? 1 : 0.3);
    },
    uv: SKIN_UV,
  });
}

/** Radius, how far it stands off the head, and how deep into the hollow (0..1). */
const EAR_RINGS: readonly (readonly [number, number, number])[] = Object.freeze([
  [0, 0.007, 1],
  [0.55, 0.008, 1],
  [0.82, 0.0185, 0],
  [1, 0.013, 0],
  [0.86, -0.008, 0],
]);

function buildEar(builder: MeshBuilder, head: HeadShape, side: number, crowd: boolean): void {
  const columns = crowd ? 6 : 9;
  const rings = EAR_RINGS;
  builder.grid({
    rows: rings.length - 1,
    columns,
    closed: true,
    // Rings run from the middle outwards, which on the character's left is inside out.
    flip: side > 0,
    at: (row, column, out) => {
      const [radius, stand] = rings[row] ?? [0, 0];
      const angle = (column / columns) * Math.PI * 2;
      // Wider at the top than at the lobe, and leaning back the way ears do.
      const up = Math.cos(angle) * 0.031 * radius;
      const forward = Math.sin(angle) * (0.0175 + 0.004 * Math.cos(angle)) * radius;
      const y = 0.137 + up;
      const z = -0.012 + forward - up * 0.25;
      const x = head.halfWidth(y) + stand - 0.004 - forward * 0.35;
      head.place(side * x, y, z, out);
    },
    skin: head.skin,
    colour: (row, _column, out) => {
      out.copy(WARM).lerp(EAR_HOLLOW, rings[row]?.[2] ?? 0);
    },
    uv: SKIN_UV,
  });
}

function buildNeck(
  builder: MeshBuilder,
  rig: BodyRig,
  look: CharacterLook,
  head: HeadShape,
  crowd: boolean,
): void {
  const thickness = slide(look.build, 0.88, 1, 1.18) * Math.min(1.08, head.scale);
  const neck = rig.joint('Neck');
  const heights = [neck.y - 0.03, neck.y + 0.025, neck.y + 0.075, neck.y + 0.14];
  const radii = [0.066, 0.055, 0.052, 0.05];
  const columns = crowd ? 8 : 10;
  const shade = new Color(0.9, 0.84, 0.82);
  builder.grid({
    rows: heights.length - 1,
    columns,
    closed: true,
    at: (row, column, out) => {
      const angle = (column / columns) * Math.PI * 2;
      const wide = (radii[row] ?? 0.05) * thickness;
      // A thick neck is thick above the collar. Inside it, it is whatever the collar leaves.
      const radius = row < 2 ? Math.min(wide, 0.059) : wide;
      out.set(
        rig.centreX + Math.sin(angle) * radius,
        heights[row] ?? 0,
        neck.z + 0.006 * row + Math.cos(angle) * radius,
      );
    },
    skin: (point, _row, _column, out) => {
      rig.trunk(point.y, out);
    },
    // The head shades its own neck. The one shadow map in the game is far too coarse to.
    colour: (row, _column, out) => {
      out.copy(WHITE).lerp(shade, row / 3);
    },
    uv: SKIN_UV,
  });
}
