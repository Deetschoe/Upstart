/**
 * Hair and beards.
 *
 * All of it is the skull again, pushed outwards by a thickness that depends on the style and on
 * where on the head it is. That is what makes every style fit every head, and what lets a hat
 * press any of them flat: it caps the thickness above its own edge.
 */

import { Color, Vector3 } from 'three';

import type { BodyRig } from './body-rig.js';
import { HEAD_HEIGHT_M, WHITE_UV } from './face-layout.js';
import type { HeadShape } from './head-mesh.js';
import type { CharacterLook, Hat } from './look.js';
import { clamp01, curve, mix, smooth, type MeshBuilder, type SkinAt } from './mesh-builder.js';

const DEGREE = Math.PI / 180;

/** Where the hair starts, as a height above the chin, by angle from the front in degrees. */
const HAIRLINE = curve([
  [0, 0.226],
  [30, 0.224],
  [45, 0.21],
  [60, 0.168],
  [75, 0.145],
  [90, 0.166],
  [105, 0.15],
  [120, 0.105],
  [140, 0.084],
  [180, 0.078],
]);

/** Where a hat's edge sits. Ears stay out of a cap and half inside a beanie. */
const HAT_EDGE: Readonly<Record<Exclude<Hat, 'none' | 'headphones'>, (degrees: number) => number>> =
  Object.freeze({
    cap: curve([
      [0, 0.203],
      [60, 0.198],
      [90, 0.186],
      [180, 0.16],
    ]),
    beanie: curve([
      [0, 0.2],
      [50, 0.19],
      [90, 0.158],
      [180, 0.118],
    ]),
    bucket: curve([
      [0, 0.202],
      [90, 0.188],
      [180, 0.172],
    ]),
    helmet: curve([
      [0, 0.206],
      [60, 0.204],
      [90, 0.194],
      [180, 0.168],
    ]),
  });

/** Room every hat leaves between itself and the skull, and all the hair that may fill it. */
export const HAT_CLEARANCE_M = 0.019;
const PRESSED_HAIR_M = 0.011;

export function hatEdge(look: CharacterLook, angle: number): number | null {
  if (look.hat === 'none' || look.hat === 'headphones') return null;
  return HAT_EDGE[look.hat](Math.abs(wrap(angle)) / DEGREE);
}

function wrap(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/** Evenly scattered directions, for curls. A regular grid of bumps reads as a golf ball. */
const CURLS: readonly Vector3[] = Object.freeze(
  Array.from({ length: 64 }, (_, index) => {
    const y = 1 - (2 * (index + 0.5)) / 64;
    const around = index * Math.PI * (3 - Math.sqrt(5));
    const radius = Math.sqrt(1 - y * y);
    return new Vector3(Math.cos(around) * radius, y, Math.sin(around) * radius);
  }),
);
function curl(direction: Vector3): number {
  let closest = -1;
  for (const point of CURLS) closest = Math.max(closest, point.dot(direction));
  return clamp01(1 - Math.acos(Math.min(1, closest)) / 0.34) ** 0.6;
}

export interface HairShape {
  /** How far the hair stands off the skull here, hats included. Zero where there is none. */
  thickness(y: number, angle: number): number;
}

export function createHairShape(look: CharacterLook): HairShape {
  const direction = new Vector3();
  const free = (y: number, angle: number): number => {
    const top = smooth(0.17, 0.27, y);
    const nx = Math.sin(angle) * Math.sqrt(Math.max(0, 1 - ((y - 0.15) / 0.15) ** 2));
    const nz = Math.cos(angle) * Math.sqrt(Math.max(0, 1 - ((y - 0.15) / 0.15) ** 2));
    direction.set(nx, (y - 0.15) / 0.15, nz).normalize();
    const edge = smooth(-0.004, 0.035, y - HAIRLINE(Math.abs(wrap(angle)) / DEGREE));
    switch (look.hair) {
      case 'none':
        return 0;
      case 'buzz':
      case 'mohawk':
        return 0.0055;
      case 'short': {
        // Cropped at the sides, brushed up and forward on top.
        const quiff = smooth(0.1, 0.75, nz) * smooth(0.222, 0.268, y);
        const tuft = 0.007 * Math.sin(angle * 11 + 0.9) * top * smooth(0.3, 0.285, y);
        return mix(0.007, 0.011, edge) + 0.02 * top + 0.02 * quiff + tuft;
      }
      case 'side-part': {
        const part = Math.exp(-(((nx - 0.42) / 0.09) ** 2)) * smooth(-0.35, 0.15, nz) * top;
        const swoop = smooth(0.42, -0.35, nx) * smooth(-0.25, 0.6, nz) * top;
        return mix(0.007, 0.014, edge) + 0.016 * top + 0.026 * swoop - 0.02 * part;
      }
      case 'curly':
        return mix(0.01, 0.024, edge) + 0.012 * top + 0.02 * curl(direction) * mix(0.5, 1, edge);
      case 'afro':
        return (
          mix(0.016, 0.07, smooth(0, 0.075, y - HAIRLINE(Math.abs(wrap(angle)) / DEGREE))) +
          0.007 * curl(direction)
        );
      case 'bun':
        return mix(0.006, 0.0105, edge) + 0.0015 * Math.sin(angle * 12);
      case 'bob':
      case 'long': {
        const part = Math.exp(-((nx / 0.07) ** 2)) * smooth(-0.5, 0, nz) * top;
        return 0.017 + 0.008 * top - 0.012 * part;
      }
    }
  };
  return {
    thickness(y, angle) {
      const natural = free(y, angle);
      if (look.hat === 'headphones') {
        // The band has to sit on something, and an afro gives way before a headband does.
        const side =
          Math.abs(Math.cos(angle)) * Math.sqrt(Math.max(0, 1 - ((y - 0.15) / 0.15) ** 2));
        const under = 1 - smooth(0.12, 0.34, side);
        return mix(natural, Math.min(natural, 0.02), under * smooth(0.12, 0.17, y));
      }
      const edge = hatEdge(look, angle);
      if (edge === null) return natural;
      const under = smooth(edge - 0.06, edge - 0.004, y);
      // Big hair is flattened well below the brim too, or it sticks out like a duck's tail.
      return mix(Math.min(natural, 0.03), Math.min(natural, PRESSED_HAIR_M), under);
    },
  };
}

const tinted = (colour: Color, shade: number): Color => colour.clone().multiplyScalar(shade);

export function buildHair(
  builder: MeshBuilder,
  rig: BodyRig,
  look: CharacterLook,
  head: HeadShape,
  hair: HairShape,
  crowd: boolean,
): void {
  if (look.hair === 'none') return;
  const colour = new Color(look.hairColour);
  const cropped = look.hair === 'buzz' || look.hair === 'mohawk';
  // Shaved to a few millimetres, half of what shows is scalp.
  if (cropped) colour.lerp(new Color(look.skin), 0.3);
  const dark = tinted(colour, 0.74);
  const light = tinted(colour, 1.3);

  const lumpy = look.hair === 'curly' || look.hair === 'afro';
  const columns = crowd ? 14 : 24;
  const hatted = hatEdge(look, 0) !== null;
  const rows = (crowd ? 5 : hatted ? 5 : cropped ? 6 : lumpy ? 11 : 9) + 1;
  // A fringe cut into tufts. A dead straight hairline is what makes hair look like a helmet.
  const fringe = look.hair === 'short' || look.hair === 'side-part' || look.hair === 'curly';
  const heightAt = (row: number, angle: number): number => {
    const degrees = Math.abs(wrap(angle)) / DEGREE;
    const tuft = fringe ? 0.5 + 0.5 * Math.sin((wrap(angle) / DEGREE) * 0.19 + 0.9) : 0;
    const line = HAIRLINE(degrees) - 0.02 * tuft * smooth(58, 40, degrees);
    // Rows 0 to 2 are all at the hairline: the tucked-in underside that gives the edge its
    // thickness, then the edge twice, so that the shading breaks there instead of blurring.
    const t = Math.max(0, row - 2) / (rows - 2);
    // Nobody sees the hair inside a hat, so it stops just past the edge.
    const under = hatEdge(look, angle);
    const top = under === null ? HEAD_HEIGHT_M : Math.max(line, under) + 0.02;
    // Bunched at the hairline and the crown, where the silhouette is.
    return mix(line, top, mix(t, Math.sin((t * Math.PI) / 2), 0.55));
  };
  builder.grid({
    rows,
    columns,
    closed: true,
    at: (row, column, out) => {
      const angle = (column / columns - 0.5) * Math.PI * 2;
      const y = heightAt(row, angle);
      head.point(y, angle, row === 0 ? -0.004 : hair.thickness(y, angle), out);
    },
    skin: head.skin,
    colour: (row, column, out) => {
      const angle = (column / columns - 0.5) * Math.PI * 2;
      const y = heightAt(row, angle);
      if (lumpy) {
        out.copy(dark).lerp(light, clamp01((hair.thickness(y, angle) - 0.02) / 0.035));
        if (look.hair === 'afro') out.copy(dark).lerp(light, smooth(0.06, 0.32, y));
        return;
      }
      const strand = 0.5 + 0.5 * Math.sin(column * 2.4 + 1.3);
      out
        .copy(dark)
        .lerp(light, 0.15 + 0.5 * strand + 0.4 * smooth(0.12, 0.29, y) - (row < 2 ? 0.25 : 0.05));
      if (look.hair === 'side-part' && hair.thickness(y, angle) < 0.016 && y > 0.22) out.copy(dark);
    },
    uv: WHITE_UV,
  });

  if (look.hair === 'bob' || look.hair === 'long') {
    buildCurtain(builder, rig, look, head, colour, crowd);
  } else if (look.hair === 'bun') {
    buildBun(builder, look, head, colour, crowd);
  } else if (look.hair === 'mohawk') {
    buildFin(builder, look, head, new Color(look.hairColour), crowd);
  }
}

/** Hair that hangs: from under the cap, round the back from one cheek to the other. */
function buildCurtain(
  builder: MeshBuilder,
  rig: BodyRig,
  look: CharacterLook,
  head: HeadShape,
  colour: Color,
  crowd: boolean,
): void {
  const long = look.hair === 'long';
  const from = 60 * DEGREE;
  const columns = crowd ? 12 : 18;
  const heights = long
    ? crowd
      ? [0.215, 0.14, 0.05, -0.04, -0.17]
      : [0.215, 0.17, 0.12, 0.05, -0.02, -0.1, -0.19]
    : crowd
      ? [0.215, 0.14, 0.06, 0.012]
      : [0.215, 0.18, 0.14, 0.1, 0.06, 0.03, 0.012];
  const rows = [...heights, (heights[heights.length - 1] ?? 0) + 0.004];
  const dark = tinted(colour, 0.7);
  const light = tinted(colour, 1.14);
  const spine = rig.bone('Spine2');
  const neck = rig.bone('Neck');
  // Whatever is worn at the neck, hair falls outside it.
  const bulk =
    look.top === 'hoodie' ? 0.055 : look.top === 'vest' || look.top === 'jacket' ? 0.03 : 0;
  const pack = look.extra === 'backpack' ? 0.2 : 0;

  const angleOf = (column: number): number => from + (column / columns) * (Math.PI * 2 - from * 2);
  builder.grid({
    rows: rows.length - 1,
    columns,
    flip: true,
    at: (row, column, out) => {
      const y = rows[row] ?? 0;
      const angle = angleOf(column);
      const end = Math.min(column, columns - column) / columns;
      const rounded = smooth(0, 0.12, end);
      const tuck = row === rows.length - 1 ? 0.016 : 0;
      const behind = smooth(0.2, -0.8, Math.cos(angle));
      // Falls straight from the widest part of the skull instead of following the jaw in.
      const held = Math.max(y, 0.12);
      const flare = long ? 0 : 0.012 * smooth(0.12, 0.03, y);
      const brim = hatEdge(look, angle);
      const pressed = brim === null ? 1 : mix(1, 0.4, smooth(brim - 0.04, brim, held));
      head.point(held, angle, mix(0.007, 0.019, rounded) * pressed + flare - tuck, out);
      const drop = (y - held) * head.scale;
      out.y += drop;
      const below = smooth(0.1, -0.06, y);
      // In at the nape and the cheeks: straight down from the skull is a lampshade.
      const middleZ = rig.joint('Head').z;
      out.x = mix(out.x, rig.centreX + (out.x - rig.centreX) * (long ? 0.93 : 0.95), below);
      if (long) {
        const back = middleZ - (0.112 + bulk);
        out.z = mix(out.z, Math.min(out.z, back), below * behind * (1 - pack));
        // Front locks lie on the collarbones, not inside them.
        out.z += below * (1 - behind) * 0.045;
      }
      if (!long && behind > 0) out.z += 0.012 * smooth(0.06, 0.0, y) * behind;
    },
    skin: ((point, _row, _column, out) => {
      const share = smooth(1.52, 1.3, point.y);
      out.add(rig.bone('Head'), 1 - share);
      out.add(neck, share * 0.45);
      out.add(spine, share * 0.55);
    }) satisfies SkinAt,
    colour: (row, column, out) => {
      const strand = 0.5 + 0.5 * Math.sin(column * 2.2);
      const y = rows[row] ?? 0;
      out.copy(dark).lerp(light, 0.2 + 0.45 * strand + 0.3 * smooth(-0.1, 0.2, y));
      if (row === rows.length - 1) out.copy(dark);
    },
    uv: WHITE_UV,
  });
}

/** An egg of any proportions, in head space. */
export function buildBlob(
  builder: MeshBuilder,
  head: HeadShape,
  spec: {
    readonly at: readonly [number, number, number];
    readonly size: readonly [number, number, number];
    readonly rows: number;
    readonly columns: number;
    readonly colour: Color | ((row: number, column: number, out: Color) => void);
    readonly lumps?: number;
  },
): void {
  const [x, y, z] = spec.at;
  const [sx, sy, sz] = spec.size;
  builder.grid({
    rows: spec.rows,
    columns: spec.columns,
    closed: true,
    at: (row, column, out) => {
      const up = (row / spec.rows - 0.5) * Math.PI;
      const around = (column / spec.columns) * Math.PI * 2;
      const swell = 1 + (spec.lumps ?? 0) * Math.sin(around * 3 + row * 1.7) * Math.cos(up);
      const across = Math.cos(up) * swell;
      head.place(
        x + Math.sin(around) * across * sx,
        y + Math.sin(up) * sy,
        z + Math.cos(around) * across * sz,
        out,
      );
    },
    skin: head.skin,
    colour: spec.colour,
    uv: WHITE_UV,
  });
}

function buildBun(
  builder: MeshBuilder,
  look: CharacterLook,
  head: HeadShape,
  colour: Color,
  crowd: boolean,
): void {
  const low = look.hat !== 'none';
  const dark = tinted(colour, 0.72);
  const light = tinted(colour, 1.16);
  const rows = crowd ? 4 : 6;
  const size = low ? 0.036 : 0.047;
  buildBlob(builder, head, {
    at: low ? [0, 0.085, -0.135] : [0, 0.322, -0.062],
    size: [size, size * 0.9, size],
    rows,
    columns: crowd ? 7 : 10,
    lumps: 0.05,
    colour: (row, column, out) => {
      out.copy(dark).lerp(light, 0.5 + 0.45 * Math.sin(row * 1.9 + column * 1.1));
    },
  });
}

/** The strip down the middle, from hairline over the crown to the nape. */
function buildFin(
  builder: MeshBuilder,
  look: CharacterLook,
  head: HeadShape,
  colour: Color,
  crowd: boolean,
): void {
  const columns = crowd ? 9 : 18;
  const section: readonly (readonly [number, number])[] = [
    [-0.019, 0],
    [-0.014, 0.6],
    [0, 1],
    [0.014, 0.6],
    [0.019, 0],
  ];
  const dark = tinted(colour, 0.72);
  const light = tinted(colour, 1.2);
  const point = new Vector3();
  const root = new Vector3();
  const height = (column: number): number => {
    const t = column / columns;
    const y =
      t < 0.42 ? mix(0.236, HEAD_HEIGHT_M, t / 0.42) : mix(HEAD_HEIGHT_M, 0.09, (t - 0.42) / 0.58);
    const spike = column % 2 === 1 ? 1 : 0.66;
    let tall = 0.088 * Math.sin(Math.PI * clamp01(0.1 + t * 0.88)) ** 0.7 * spike;
    const angle = t < 0.42 ? 0 : Math.PI;
    const edge = hatEdge(look, angle);
    if (edge !== null) tall *= 1 - smooth(edge - 0.06, edge - 0.02, y);
    if (look.hat === 'headphones') tall *= smooth(0.02, 0.12, Math.abs(t - 0.42));
    return Math.max(0.004, tall);
  };
  builder.grid({
    rows: section.length - 1,
    columns,
    at: (row, column, out) => {
      const [x, up] = section[row] ?? [0, 0];
      const t = column / columns;
      const front = t < 0.42;
      const s = front ? t / 0.42 : (t - 0.42) / 0.58;
      const y = front
        ? mix(0.236, HEAD_HEIGHT_M, Math.sin((s * Math.PI) / 2))
        : mix(HEAD_HEIGHT_M, 0.09, 1 - Math.cos((s * Math.PI) / 2));
      const angle = front ? 0 : Math.PI;
      head.point(y, angle, 0.003, root);
      head.point(y, angle, 0.003 + up * height(column), point);
      out.copy(point);
      out.x = root.x + x * head.scale;
    },
    skin: head.skin,
    colour: (row, _column, out) => {
      out.copy(dark).lerp(light, section[row]?.[1] ?? 0);
    },
    uv: WHITE_UV,
  });
}

/** Top edge of a full beard by angle from the front in degrees: under the lip, up to the ear. */
const BEARD_TOP = curve([
  [0, 0.035],
  [14, 0.036],
  [24, 0.062],
  [40, 0.075],
  [60, 0.092],
  [80, 0.135],
  [90, 0.165],
]);

export function buildFacialHair(
  builder: MeshBuilder,
  look: CharacterLook,
  head: HeadShape,
  crowd: boolean,
): void {
  const { facialHair } = look;
  // Stubble is a colour, not a shape: `face-texture.ts` draws it.
  if (facialHair === 'none' || facialHair === 'stubble') return;
  const colour = new Color(look.hairColour);
  const dark = tinted(colour, 0.72);
  const light = tinted(colour, 1.08);

  if (facialHair === 'beard' || facialHair === 'goatee') {
    const full = facialHair === 'beard';
    const reach = (full ? 88 : 30) * DEGREE;
    const columns = crowd ? 8 : full ? 12 : 8;
    const rows = crowd ? 3 : 4;
    const topAt = (angle: number): number => {
      const degrees = Math.abs(angle) / DEGREE;
      return full ? BEARD_TOP(degrees) : mix(0.036, 0.022, (degrees / 30) ** 2);
    };
    builder.grid({
      rows: rows + 1,
      columns,
      at: (row, column, out) => {
        const angle = mix(-reach, reach, column / columns);
        const top = topAt(angle);
        const t = Math.min(rows, row) / rows;
        const y = mix(0, top, t);
        const side = Math.min(1, Math.abs(angle) / reach);
        // Heaviest on the chin, gone by the sideburn, and rounded over at its top edge.
        const body = full ? mix(0.021, 0.008, side ** 1.6) : mix(0.02, 0.011, side ** 2);
        const offset = row > rows ? -0.004 : body * (0.55 + 0.45 * Math.cos(t * Math.PI * 0.5));
        const lump = crowd ? 0 : 0.0018 * Math.sin(column * 2.3 + row * 1.9);
        head.point(y, angle, offset + lump, out);
      },
      skin: head.skin,
      colour: (row, column, out) => {
        out.copy(dark).lerp(light, 0.35 + 0.35 * Math.sin(column * 2.6 + row) + 0.3 * (row / rows));
      },
      uv: WHITE_UV,
    });
  }

  if (facialHair === 'moustache' || facialHair === 'beard' || facialHair === 'goatee') {
    const only = facialHair === 'moustache';
    const half = only ? 0.037 : 0.032;
    const columns = crowd ? 6 : 8;
    const sides = 4;
    builder.grid({
      rows: sides,
      columns,
      at: (row, column, out) => {
        const across = (column / columns) * 2 - 1;
        const x = across * half;
        const bulk = Math.sqrt(Math.max(0, 1 - Math.abs(across) ** 2.6)) * (only ? 1.15 : 0.95);
        // Parted in the middle, and the ends turn up: drooping ones read as a sulk from any
        // distance, whatever the mouth underneath is doing.
        const droop = 0.009 * Math.sin(Math.abs(across) * Math.PI * 0.88);
        const y = 0.0735 - droop - 0.002 * Math.exp(-((across / 0.12) ** 2));
        const around = (row / sides) * Math.PI * 2;
        const z = head.frontZ(x, y) + 0.003;
        head.place(
          x,
          y + Math.sin(around) * 0.0088 * bulk,
          z + Math.cos(around) * 0.0095 * bulk,
          out,
        );
      },
      skin: head.skin,
      colour: (_row, column, out) => {
        out.copy(dark).lerp(light, 0.5 + 0.5 * Math.sin(column * 2.1));
      },
      uv: WHITE_UV,
    });
  }
}
