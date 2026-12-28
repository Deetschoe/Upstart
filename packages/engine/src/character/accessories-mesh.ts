/** Hats, glasses and what is carried: everything a character can take off. */

import { Color, Vector3 } from 'three';

import type { BodyRig } from './body-rig.js';
import type { Trunk } from './clothes-mesh.js';
import { HEAD_HEIGHT_M, measureFace, WHITE_UV } from './face-layout.js';
import { buildBlob, HAT_CLEARANCE_M, hatEdge, type HairShape } from './hair-mesh.js';
import type { HeadShape } from './head-mesh.js';
import type { CharacterLook } from './look.js';
import { clamp01, curve, mix, smooth, type MeshBuilder, type SkinAt } from './mesh-builder.js';

const INK = Object.freeze(new Color(0x23242a));
const CREAM = Object.freeze(new Color(0xf3ede0));

export function buildHat(
  builder: MeshBuilder,
  look: CharacterLook,
  head: HeadShape,
  hair: HairShape,
  crowd: boolean,
): void {
  if (look.hat === 'none') return;
  const colour = new Color(look.hatColour);
  if (look.hat === 'headphones') {
    buildHeadphones(builder, look, head, hair, colour, crowd);
    return;
  }
  const dark = colour.clone().multiplyScalar(0.78);
  const columns = crowd ? 14 : 22;
  const { hat } = look;

  // Crown: how far up from the edge to the top of the head, and how far off it.
  const rows: readonly (readonly [number, number])[] =
    hat === 'beanie'
      ? [
          [0, 0.004],
          [0, 0.03],
          [0.16, 0.034],
          [0.34, 0.032],
          [0.345, 0.022],
          [0.55, 0.027],
          [0.78, 0.036],
          [0.93, 0.043],
          [1, 0.046],
        ]
      : hat === 'bucket'
        ? [
            [0, 0.004],
            [0, HAT_CLEARANCE_M],
            [0.3, 0.023],
            [0.58, 0.028],
            [0.78, 0.031],
            [0.86, 0.028],
            [1, 0.02],
          ]
        : hat === 'helmet'
          ? // Foam with a shell on it: a hand's breadth off the head all the way round.
            [
              [0, 0.004],
              [0, 0.031],
              [0.12, 0.037],
              [0.4, 0.041],
              [0.7, 0.042],
              [0.9, 0.041],
              [1, 0.039],
            ]
          : [
              [0, 0.004],
              [0, HAT_CLEARANCE_M],
              [0.2, 0.0215],
              [0.42, 0.025],
              [0.64, 0.027],
              [0.84, 0.025],
              [1, 0.023],
            ];
  const heightAt = (row: number, angle: number): number =>
    mix(hatEdge(look, angle) ?? 0.2, HEAD_HEIGHT_M, rows[row]?.[0] ?? 0);
  builder.grid({
    rows: rows.length - 1,
    columns,
    closed: true,
    at: (row, column, out) => {
      const angle = (column / columns - 0.5) * Math.PI * 2;
      const [t, offset] = rows[row] ?? [0, 0];
      const ribbed = hat === 'beanie' && row > 0 && row < 4 && column % 2 === 0 ? 0.0035 : 0;
      head.point(heightAt(row, angle), angle, offset - ribbed, out);
      // Knitwear slumps backwards. A cap is stiffened at the front instead.
      if (hat === 'beanie') out.z -= 0.02 * t * t * head.scale;
      if (hat === 'cap')
        out.y += 0.01 * smooth(0.3, 1, Math.cos(angle)) * smooth(0, 0.5, t) * (1 - t);
    },
    skin: head.skin,
    colour: (row, column, out) => {
      out.copy(row === 0 ? dark : colour);
      if (hat === 'beanie' && column % 2 === 0) out.lerp(dark, row < 4 ? 0.8 : 0.35);
      if (hat === 'bucket' && (row === 2 || row === 1)) out.copy(dark);
    },
    uv: WHITE_UV,
  });

  if (hat === 'cap') {
    const reach = 64 * (Math.PI / 180);
    const across = crowd ? 8 : 14;
    // Out along the top, round the edge, and back underneath.
    const lip: readonly (readonly [number, number])[] = [
      [-0.05, 0.003],
      [0.5, 0.004],
      [1, 0],
      [1, -0.005],
      [-0.05, -0.004],
    ];
    const point = new Vector3();
    builder.grid({
      rows: lip.length - 1,
      columns: across,
      flip: true,
      at: (row, column, out) => {
        const [t, up] = lip[row] ?? [0, 0];
        const side = (column / across) * 2 - 1;
        const angle = side * reach;
        const y = hatEdge(look, angle) ?? 0.2;
        head.point(y, angle, HAT_CLEARANCE_M, point);
        const length = 0.088 * Math.sqrt(Math.max(0, 1 - Math.abs(side) ** 2.8));
        out.copy(point);
        out.z += length * t * head.scale;
        // Curved down at the sides like one that has lived in a back pocket.
        out.y += (up - 0.012 * t - 0.018 * side * side * (0.3 + 0.7 * t)) * head.scale;
      },
      skin: head.skin,
      colour: (row, _column, out) => {
        out.copy(row >= 3 ? dark : colour);
      },
      uv: WHITE_UV,
    });
    buildBlob(builder, head, {
      at: [0, HEAD_HEIGHT_M + 0.024, -0.008],
      size: [0.009, 0.006, 0.009],
      rows: 3,
      columns: 6,
      colour: dark,
    });
  }

  if (hat === 'helmet') {
    // Two vents along the crown, which is what says bicycle from across the street.
    for (const side of [-1, 1]) {
      buildBlob(builder, head, {
        at: [0.034 * side, HEAD_HEIGHT_M + 0.03, -0.004],
        size: [0.0085, 0.011, 0.062],
        rows: 3,
        columns: 6,
        colour: INK,
      });
    }
  }

  if (hat === 'bucket') {
    const lip: readonly (readonly [number, number])[] = [
      [0, 0.006],
      [0.5, -0.008],
      [1, -0.026],
      [0.97, -0.031],
      [0, -0.004],
    ];
    builder.grid({
      rows: lip.length - 1,
      columns,
      closed: true,
      flip: true,
      at: (row, column, out) => {
        const [t, up] = lip[row] ?? [0, 0];
        const angle = (column / columns - 0.5) * Math.PI * 2;
        head.point(hatEdge(look, angle) ?? 0.2, angle, HAT_CLEARANCE_M - 0.001, out);
        const wide = 0.05 * t * head.scale;
        out.x += Math.sin(angle) * wide;
        out.z += Math.cos(angle) * wide;
        out.y += up * head.scale;
      },
      skin: head.skin,
      colour: (row, _column, out) => {
        out.copy(row >= 3 ? dark : colour);
      },
      uv: WHITE_UV,
    });
  }
}

function buildHeadphones(
  builder: MeshBuilder,
  look: CharacterLook,
  head: HeadShape,
  hair: HairShape,
  colour: Color,
  crowd: boolean,
): void {
  const half = Math.PI / 2;
  const columns = crowd ? 10 : 12;
  const curtain = look.hair === 'bob' || look.hair === 'long' ? 0.016 : 0;
  const cupY = 0.139;
  const point = new Vector3();
  const section: readonly (readonly [number, number])[] = [
    [-0.012, 0],
    [-0.012, 0.011],
    [0.012, 0.011],
    [0.012, 0],
  ];
  builder.grid({
    rows: section.length - 1,
    columns,
    at: (row, column, out) => {
      const [z, up] = section[row] ?? [0, 0];
      const t = (column / columns) * 2 - 1;
      const y = mix(HEAD_HEIGHT_M, cupY + 0.02, 1 - Math.cos((t * Math.PI) / 2));
      const angle = t < 0 ? -half : half;
      const stand = Math.max(hair.thickness(y, angle), 0.004) + 0.003 + curtain * Math.abs(t);
      const splay = 0.014 * Math.abs(t) ** 4;
      head.point(y, angle, stand + up + splay, point);
      out.copy(point);
      out.z += z * head.scale;
    },
    skin: head.skin,
    colour: (row, _column, out) => {
      out.copy(row === 1 || row === 2 ? colour : INK);
    },
    uv: WHITE_UV,
  });

  const rings: readonly (readonly [number, number, number])[] = [
    // Radius, distance out from the head, and whether it is the padded side.
    [0.6, 0, 1],
    [1, 0.004, 1],
    [1.04, 0.014, 1],
    [0.9, 0.0165, 0],
    [0.95, 0.028, 0],
    [0, 0.034, 0],
  ];
  const cupColumns = crowd ? 8 : 10;
  for (const side of [1, -1]) {
    const stand = head.halfWidth(cupY) + 0.007 + curtain;
    builder.grid({
      rows: rings.length - 1,
      columns: cupColumns,
      closed: true,
      flip: side > 0,
      at: (row, column, out) => {
        const [radius, away] = rings[row] ?? [0, 0];
        const around = (column / cupColumns) * Math.PI * 2;
        head.place(
          side * (stand + away),
          cupY + Math.cos(around) * 0.041 * radius,
          -0.013 + Math.sin(around) * 0.034 * radius,
          out,
        );
      },
      skin: head.skin,
      colour: (row, _column, out) => {
        out.copy(rings[row]?.[2] === 1 ? INK : colour);
        if (row >= 5) out.lerp(CREAM, 0.35);
      },
      uv: WHITE_UV,
    });
  }
}

export function buildEyewear(
  builder: MeshBuilder,
  look: CharacterLook,
  head: HeadShape,
  crowd: boolean,
): void {
  const { eyewear } = look;
  if (eyewear === 'none') return;
  const face = measureFace(look);

  if (eyewear === 'visor') {
    // One wrapped lens, notched for the nose, with a coloured flash across it.
    const reach = 84 * (Math.PI / 180);
    const columns = crowd ? 10 : 20;
    const flash = new Color(0xf08a4b);
    const deep = new Color(0x35205c);
    const lens: readonly (readonly [number, number])[] = [
      [0, 0.006],
      [0, 0.017],
      [0.35, 0.021],
      [0.7, 0.021],
      [1, 0.017],
      [1, 0.006],
    ];
    builder.grid({
      rows: lens.length - 1,
      columns,
      at: (row, column, out) => {
        const [t, offset] = lens[row] ?? [0, 0];
        const side = (column / columns) * 2 - 1;
        const taper = smooth(0.55, 1, Math.abs(side));
        const notch = 0.017 * Math.exp(-((side / 0.13) ** 2));
        const low = mix(face.eyeY - 0.03, face.eyeY - 0.002, taper) + notch;
        const high = mix(face.eyeY + 0.03, face.eyeY + 0.014, taper);
        head.point(mix(low, high, t), side * reach, offset + 0.004, out);
      },
      skin: head.skin,
      colour: (row, column, out) => {
        if (row === 0 || row >= 4) {
          out.copy(INK);
          return;
        }
        out.copy(deep).lerp(flash, clamp01(row * 0.28 + 0.25 * Math.sin((column / columns) * 9)));
      },
      uv: WHITE_UV,
    });
    return;
  }

  const shades = eyewear === 'shades';
  const square = eyewear !== 'round';
  const frame = shades ? INK : square ? new Color(0x2b2320) : new Color(0xa8793a);
  const wire = square ? 0.0032 : 0.0022;
  const halfWidth = Math.max(square ? 0.032 : 0.0315, face.eyeHalfWidth + 0.0055);
  const halfHeight = square
    ? Math.max(shades ? 0.027 : 0.0245, face.eyeHalfHeight + 0.003)
    : Math.max(0.0315, face.eyeHalfHeight + 0.0055);
  const centreX = Math.max(face.eyeX, halfWidth + 0.0055);
  const centreY = face.eyeY - 0.001;
  const power = square ? 4.2 : 2;
  const depth = (x: number): number =>
    head.frontZ(centreX * 0.8, centreY) + 0.0145 - 5.7 * Math.max(0, x - 0.03) ** 2;
  const outline = (around: number, grow: number): readonly [number, number] => {
    const sin = Math.sin(around);
    const cos = Math.cos(around);
    return [
      Math.sign(sin) * Math.abs(sin) ** (2 / power) * (halfWidth + grow),
      Math.sign(cos) * Math.abs(cos) ** (2 / power) * (halfHeight + grow),
    ];
  };
  const columns = crowd ? 10 : 12;
  const sides = 3;
  for (const side of [1, -1]) {
    builder.grid({
      rows: sides,
      columns,
      closed: true,
      flip: side < 0,
      at: (row, column, out) => {
        const around = (column / columns) * Math.PI * 2;
        const turn = (row / sides) * Math.PI * 2 + Math.PI / 4;
        const [x, y] = outline(around, Math.cos(turn) * wire * 1.25);
        head.place(
          side * (centreX + x),
          centreY + y,
          depth(centreX + x) + Math.sin(turn) * wire,
          out,
        );
      },
      skin: head.skin,
      colour: frame,
      uv: WHITE_UV,
    });
    if (shades) {
      const glint = new Color(0x5b6472);
      builder.grid({
        rows: 1,
        columns,
        closed: true,
        flip: side > 0,
        at: (row, column, out) => {
          const [x, y] = outline((column / columns) * Math.PI * 2, 0);
          const t = 1 - row;
          head.place(
            side * (centreX + x * t),
            centreY + y * t,
            depth(centreX + x * t) + 0.002 * (1 - t),
            out,
          );
        },
        skin: head.skin,
        colour: (row, column, out) => {
          const [x, y] = outline((column / columns) * Math.PI * 2, 0);
          out.copy(INK).lerp(glint, row === 0 ? clamp01((x + y) * 14) : 0.3);
        },
        uv: WHITE_UV,
      });
    }
    // The arm, from the outer corner back over the ear.
    const hinge = centreX + halfWidth;
    const armRows: readonly (readonly [number, number, number])[] = [
      [hinge, centreY + halfHeight * 0.35, depth(hinge)],
      [Math.max(hinge, head.halfWidth(0.15)) + 0.004, 0.152, 0.045],
      [head.halfWidth(0.15) + 0.005, 0.156, -0.005],
      [head.halfWidth(0.15) + 0.004, 0.146, -0.03],
    ];
    bar(
      builder,
      head,
      armRows.map(([x, y, z]) => [side * x, y, z] as const),
      wire * 0.9,
      wire * 1.3,
      frame,
    );
  }
  const inner = centreX - halfWidth;
  bar(
    builder,
    head,
    [
      [-inner - 0.001, centreY + 0.007, depth(inner)],
      [0, centreY + 0.0105, depth(0) + 0.002],
      [inner + 0.001, centreY + 0.007, depth(inner)],
    ],
    wire,
    wire * 1.1,
    frame,
  );
}

/** A square-section bar through head-space points. */
function bar(
  builder: MeshBuilder,
  head: HeadShape,
  path: readonly (readonly [number, number, number])[],
  thin: number,
  tall: number,
  colour: Color,
): void {
  const first = path[0] ?? [0, 0, 0];
  const last = path[path.length - 1] ?? first;
  // Runs either across the face or back along the head; its section is square to that.
  const across = Math.abs(last[0] - first[0]) > Math.abs(last[2] - first[2]);
  builder.grid({
    rows: 4,
    columns: path.length - 1,
    at: (row, column, out) => {
      const [x, y, z] = path[column] ?? first;
      const turn = (row / 4) * Math.PI * 2 + Math.PI / 4;
      const side = Math.cos(turn) * thin * 1.4;
      head.place(
        across ? x : x + side,
        y + Math.sin(turn) * tall * 1.4,
        across ? z + side : z,
        out,
      );
    },
    skin: head.skin,
    colour,
    uv: WHITE_UV,
  });
}

/** A strap lying on the trunk: a list of heights and angles, smoothed. */
function strap(
  builder: MeshBuilder,
  trunk: Trunk,
  skin: SkinAt,
  spec: {
    /** Height above the ground, angle in degrees, and extra distance off the cloth. */
    readonly path: readonly (readonly [number, number, number])[];
    readonly columns: number;
    readonly halfWidth: number;
    readonly colour: Color;
  },
): void {
  const last = spec.path.length - 1;
  const at = (axis: 0 | 1 | 2): ((t: number) => number) =>
    curve(spec.path.map((knot, index) => [index / last, knot[axis]] as const));
  const height = at(0);
  const angle = at(1);
  const lift = at(2);
  const centre = (t: number, out: Vector3): Vector3 =>
    trunk.point(height(t), (angle(t) * Math.PI) / 180, 0.007 + lift(t), out);
  const here = new Vector3();
  const ahead = new Vector3();
  const out3 = new Vector3();
  const middle = new Vector3();
  builder.grid({
    rows: 2,
    columns: spec.columns,
    at: (row, column, out) => {
      const t = column / spec.columns;
      centre(Math.max(0, t - 0.02), here);
      centre(Math.min(1, t + 0.02), ahead)
        .sub(here)
        .normalize();
      centre(t, here);
      // Sideways across the strap: square to where it is going and to the body under it.
      trunk.point(here.y, 0, -1, middle);
      out3.set(here.x - middle.x, 3.5 * Math.max(0, here.y - 1.36), here.z).normalize();
      out3.cross(ahead).normalize();
      out.copy(here).addScaledVector(out3, (row - 1) * spec.halfWidth);
    },
    skin,
    colour: spec.colour,
    uv: WHITE_UV,
  });
}

export function buildExtra(
  builder: MeshBuilder,
  rig: BodyRig,
  look: CharacterLook,
  trunk: Trunk,
  crowd: boolean,
): void {
  if (look.extra === 'none') return;
  const skin: SkinAt = (point, _row, _column, out) => {
    rig.trunk(point.y, out);
  };
  const point = new Vector3();
  const colour = new Color(look.hatColour);

  if (look.extra === 'lanyard') {
    const ribbon = new Color(0x2f6fd6);
    for (const side of [1, -1]) {
      strap(builder, trunk, skin, {
        path: [
          [1.428, side * 120, 0.002],
          [1.42, side * 85, 0.008],
          [1.4, side * 50, 0.01],
          [1.3, side * 21, 0.007],
          [1.175, side * 1, 0.006],
        ],
        columns: crowd ? 4 : 9,
        halfWidth: 0.0075,
        colour: ribbon,
      });
    }
    // A badge nobody has flipped the right way round since the first day.
    trunk.point(1.13, 0, 0.016, point);
    const badge = point.clone();
    slab(builder, skin, badge, 0.031, 0.044, 0.0035, CREAM, (row, column, out) => {
      if (row === 3 && column < 3) out.copy(ribbon);
    });
    return;
  }

  if (look.extra === 'backpack') {
    buildBackpack(builder, rig, trunk, skin, colour, crowd);
    return;
  }

  if (look.extra === 'apron') {
    buildApron(builder, trunk, skin, colour, crowd);
    return;
  }

  // Cotton webbing, except on a pale shirt, where cream on cream looks like a crease.
  const { r, g, b } = new Color(look.topColour);
  const webbing =
    0.21 * r + 0.72 * g + 0.07 * b > 0.35
      ? new Color(0x8a5f3c)
      : CREAM.clone().multiplyScalar(0.86);
  // Tote: over one shoulder, across the front, resting behind the opposite hip.
  strap(builder, trunk, skin, {
    path: [
      [0.92, 128, 0.006],
      [1.05, 158, 0.005],
      [1.25, 196, 0.005],
      [1.385, 232, 0.01],
      [1.405, 272, 0.014],
      [1.36, 312, 0.008],
      [1.22, 346, 0.005],
      [1.05, 390, 0.005],
      [0.92, 450, 0.008],
    ],
    columns: crowd ? 10 : 20,
    halfWidth: 0.013,
    colour: webbing,
  });
  trunk.point(0.83, (128 * Math.PI) / 180, 0.036, point);
  const bag = point.clone();
  const hang: SkinAt = (_point, _row, _column, out) => {
    out.add(rig.bone('Hips'), 1);
  };
  slab(
    builder,
    hang,
    bag,
    0.115,
    0.13,
    0.024,
    CREAM,
    (row, column, out) => {
      if (row === 2 && column < 4) out.copy(colour);
    },
    128 - 180,
  );
}

/** Rows of a lofted shell, from the bottom up: height, half width, half depth. */
type Sections = readonly (readonly [number, number, number])[];

const PACK_BODY: Sections = Object.freeze([
  [0.935, 0, 0],
  [0.935, 0.112, 0.055],
  [0.962, 0.142, 0.078],
  [1.1, 0.147, 0.086],
  [1.27, 0.138, 0.077],
] as const);
/** Folds down over the body, so its own lower edge is the line that says "rucksack". */
const PACK_LID: Sections = Object.freeze([
  [1.24, 0.128, 0.068],
  [1.236, 0.15, 0.092],
  [1.3, 0.147, 0.088],
  [1.358, 0.112, 0.06],
  [1.378, 0, 0],
] as const);
const PACK_POCKET: Sections = Object.freeze([
  [0.968, 0, 0],
  [0.968, 0.096, 0.03],
  [0.99, 0.11, 0.042],
  [1.1, 0.107, 0.038],
  [1.138, 0.092, 0.024],
  [1.142, 0, 0],
] as const);
/** Up the back of the pack: height, and how far behind its middle. */
const PACK_TAB: readonly (readonly [number, number])[] = Object.freeze([
  [1.09, 0.112],
  [1.145, 0.1],
  [1.23, 0.1],
  [1.28, 0.095],
] as const);
const BOTTLE: Sections = Object.freeze([
  [0.965, 0, 0],
  [0.965, 0.027, 0.027],
  [1.14, 0.027, 0.027],
  [1.178, 0.013, 0.013],
  [1.178, 0, 0],
] as const);

/** A rucksack: body, lid, pocket, two leather tabs, a handle, and somebody's water bottle. */
function buildBackpack(
  builder: MeshBuilder,
  rig: BodyRig,
  trunk: Trunk,
  strapSkin: SkinAt,
  colour: Color,
  crowd: boolean,
): void {
  const dark = colour.clone().multiplyScalar(0.62);
  const shade = colour.clone().multiplyScalar(0.84);
  const leather = new Color(0xc08a52);
  const back = trunk.point(1.17, Math.PI, 0.002, new Vector3()).z;
  // It hangs from the shoulders and does not bend with the spine.
  const rigid: SkinAt = (_point, _row, _column, out) => {
    rig.trunk(1.19, out);
  };
  const shell = (
    sections: Sections,
    x: number,
    z: number,
    columns: number,
    tint: Color | ((row: number, column: number, out: Color) => void),
  ): void => {
    builder.grid({
      rows: sections.length - 1,
      columns,
      closed: true,
      at: (row, column, out) => {
        const [y, w, d] = sections[row] ?? [0, 0, 0];
        const around = (column / columns) * Math.PI * 2;
        const sin = Math.sin(around);
        const cos = Math.cos(around);
        out.set(
          rig.centreX + x + Math.sign(sin) * Math.abs(sin) ** 0.55 * w,
          y,
          z + Math.sign(cos) * Math.abs(cos) ** 0.55 * d,
        );
      },
      skin: rigid,
      colour: tint,
      uv: WHITE_UV,
    });
  };

  const columns = crowd ? 8 : 10;
  const middle = back - 0.07;
  shell(PACK_BODY, 0, middle, columns, (row, _column, out) => {
    out.copy(row <= 1 ? dark : shade);
  });
  shell(PACK_LID, 0, middle, columns, (row, _column, out) => {
    out.copy(row === 0 ? dark : colour);
  });
  shell(PACK_POCKET, 0, middle - 0.068, crowd ? 6 : 8, (row, _column, out) => {
    out.copy(row >= 4 ? dark : shade);
  });
  for (const side of [1, -1]) {
    // From the lid down to the pocket, bright enough to read across a street.
    builder.grid({
      rows: PACK_TAB.length - 1,
      columns: 1,
      at: (row, column, out) => {
        const [y, behind] = PACK_TAB[row] ?? [0, 0];
        out.set(rig.centreX + side * 0.062 + (0.5 - column) * 0.026, y, middle - behind);
      },
      skin: rigid,
      colour: leather,
      uv: WHITE_UV,
    });
    strap(builder, trunk, strapSkin, {
      path: [
        [1.345, side * 152, 0.004],
        [1.392, side * 118, 0.01],
        [1.402, side * 80, 0.013],
        [1.36, side * 50, 0.007],
        [1.25, side * 43, 0.003],
        [1.12, side * 52, 0.003],
        [1.03, side * 92, 0.004],
        [1.0, side * 138, 0.004],
      ],
      columns: crowd ? 7 : 8,
      halfWidth: 0.02,
      colour: dark,
    });
  }
  if (crowd) return;
  // The loop it is picked up by.
  builder.grid({
    rows: 1,
    columns: 6,
    at: (row, column, out) => {
      const turn = (column / 6) * Math.PI;
      out.set(
        rig.centreX - Math.cos(turn) * 0.034,
        1.37 + Math.sin(turn) * 0.036,
        middle + 0.02 + (row - 0.5) * 0.018,
      );
    },
    skin: rigid,
    colour: dark,
    uv: WHITE_UV,
  });
  shell(BOTTLE, 0.163, middle + 0.012, 6, (row, _column, out) => {
    out.copy(row >= 3 ? INK : CREAM);
  });
}

/** Height, how far round the front it reaches in degrees, and how far off the cloth it stands. */
const APRON: readonly (readonly [number, number, number])[] = Object.freeze([
  [0.6, 74, 0.036],
  [0.72, 78, 0.03],
  [0.86, 82, 0.02],
  [0.985, 84, 0.012],
  [1.0, 80, 0.011],
  [1.03, 52, 0.011],
  [1.18, 42, 0.011],
  [1.31, 33, 0.011],
] as const);

/** A bib and a skirt cut in one piece, tied behind. What says "ask me, I work here". */
function buildApron(
  builder: MeshBuilder,
  trunk: Trunk,
  skin: SkinAt,
  colour: Color,
  crowd: boolean,
): void {
  const dark = colour.clone().multiplyScalar(0.72);
  const columns = crowd ? 6 : 10;
  builder.grid({
    rows: APRON.length - 1,
    columns,
    at: (row, column, out) => {
      const [y, reach, offset] = APRON[row] ?? [1, 0, 0];
      const across = (column / columns) * 2 - 1;
      trunk.point(y, (across * reach * Math.PI) / 180, offset, out);
    },
    skin,
    colour: (row, _column, out) => {
      out.copy(row === 3 || row === 4 || row === 0 ? dark : colour);
    },
    uv: WHITE_UV,
  });
  for (const side of [1, -1]) {
    strap(builder, trunk, skin, {
      path: [
        [1.3, side * 31, 0.006],
        [1.38, side * 46, 0.006],
        [1.42, side * 85, 0.008],
        [1.428, side * 122, 0.002],
      ],
      columns: crowd ? 3 : 7,
      halfWidth: 0.012,
      colour: dark,
    });
    strap(builder, trunk, skin, {
      path: [
        [0.99, side * 80, 0.005],
        [0.995, side * 130, 0.005],
        [1.0, side * 180, 0.006],
      ],
      columns: crowd ? 3 : 7,
      halfWidth: 0.012,
      colour: dark,
    });
  }
  // The pocket every apron has, with the pen every pocket has.
  const pocket = trunk.point(0.9, 0, 0.03, new Vector3());
  slab(builder, skin, pocket, 0.075, 0.05, 0.006, dark, (row, _column, out) => {
    if (row >= 4) out.copy(CREAM);
  });
}

/** A flat rounded box facing forwards, turned about the vertical by `degrees`. */
function slab(
  builder: MeshBuilder,
  skin: SkinAt,
  centre: Vector3,
  halfWidth: number,
  halfHeight: number,
  halfDepth: number,
  colour: Color,
  mark: (row: number, column: number, out: Color) => void,
  degrees = 0,
): void {
  const heights: readonly (readonly [number, number])[] = [
    [-1, 0],
    [-1, 0.94],
    [-0.35, 1],
    [0.35, 1],
    [1, 0.94],
    [1, 0],
  ];
  // Corners twice, or smooth normals turn a card into a cushion.
  const corners: readonly (readonly [number, number])[] = [
    [-1, 1],
    [-0.4, 1],
    [0.4, 1],
    [1, 1],
    [1, 0.9],
    [1, -1],
    [-1, -1],
    [-1, 0.9],
  ];
  const turn = (degrees * Math.PI) / 180;
  const sin = Math.sin(turn);
  const cos = Math.cos(turn);
  builder.grid({
    rows: heights.length - 1,
    columns: corners.length,
    closed: true,
    at: (row, column, out) => {
      const [y, grow] = heights[row] ?? [0, 0];
      const [cx, cz] = corners[column] ?? [0, 0];
      const x = cx * halfWidth * grow;
      const z = cz * halfDepth * grow;
      out.set(
        centre.x + x * cos + z * sin,
        centre.y + y * halfHeight,
        centre.z - x * sin + z * cos,
      );
    },
    skin,
    colour: (row, column, out) => {
      out.copy(colour);
      mark(row, column, out);
    },
    uv: WHITE_UV,
  });
}
