/**
 * Tops, bottoms, shoes, and the arms and legs that come out of them.
 *
 * Nothing is modelled underneath a garment. Skin starts just inside the hem it emerges from, so
 * there is no body to poke through a shirt in a clip nobody has looked at yet.
 */

import { Color, Vector3 } from 'three';

import { signOf, SIDES, type BodyRig, type Limb, type Side } from './body-rig.js';
import {
  BACK_PANEL,
  BODY_PX_PER_M,
  CLOTHES_TEXTURE_SIZE,
  FOREARM_PX_PER_M,
  FRONT_PANEL,
  LEFT_SLEEVE_PANEL,
  RIGHT_SLEEVE_PANEL,
  SLEEVE_PX_PER_M,
  SWATCH_PANEL,
  type PixelRect,
} from './clothes-layout.js';
import { SKIN_UV, WHITE_UV } from './face-layout.js';
import type { CharacterLook, Top } from './look.js';
import {
  clamp01,
  curve,
  mix,
  slide,
  smooth,
  type Knot,
  type MeshBuilder,
  type SkinAt,
  type Uv,
} from './mesh-builder.js';

export interface Trunk {
  /** A point on the outside of the top at height `y`, `angle` round from the front. */
  point(y: number, angle: number, offset: number, out: Vector3): Vector3;
  /** Metres outside the surface, negative within, and which way is out. */
  field(point: Vector3, outwards: Vector3): number;
  /** Limb thickness multiplier from the build slider. */
  readonly girth: number;
}

const WHITE = new Color(1, 1, 1);
const SQUARENESS = 2.35;

/** Shoulder line to hem, for a middling body in a T-shirt: half width, front, back. */
const TRUNK_WIDTH = curve([
  [0.79, 0.186],
  [0.88, 0.177],
  [1.0, 0.156],
  [1.12, 0.16],
  [1.22, 0.172],
  [1.3, 0.179],
  [1.345, 0.176],
  [1.38, 0.153],
  [1.41, 0.114],
  [1.43, 0.082],
  [1.445, 0.066],
]);
const TRUNK_FRONT = curve([
  [0.79, 0.14],
  [0.88, 0.127],
  [1.0, 0.106],
  [1.12, 0.114],
  [1.22, 0.121],
  [1.3, 0.11],
  [1.355, 0.093],
  [1.395, 0.077],
  [1.425, 0.066],
  [1.445, 0.061],
]);
const TRUNK_BACK = curve([
  [0.79, 0.138],
  [0.88, 0.128],
  [1.0, 0.1],
  [1.12, 0.106],
  [1.22, 0.119],
  [1.3, 0.12],
  [1.355, 0.108],
  [1.395, 0.09],
  [1.425, 0.074],
  [1.445, 0.066],
]);

/** How much each top stands off the body, and where it stops. */
export interface Cut {
  readonly loose: number;
  readonly hemY: number;
  /** How far down the arm the sleeve goes; `null` for the whole way. */
  readonly sleeveM: number | null;
  /** Gathered in at hem and cuff, rather than hanging open. */
  readonly ribbed: boolean;
}
export const CUTS: Readonly<Record<Top, Cut>> = Object.freeze({
  tee: { loose: 0, hemY: 0.8, sleeveM: 0.185, ribbed: false },
  'long-sleeve': { loose: -0.002, hemY: 0.805, sleeveM: null, ribbed: false },
  hoodie: { loose: 0.012, hemY: 0.8, sleeveM: null, ribbed: true },
  vest: { loose: 0.018, hemY: 0.815, sleeveM: null, ribbed: false },
  jacket: { loose: 0.014, hemY: 0.825, sleeveM: null, ribbed: true },
});

/** Where the padded rows of a vest are stitched down. */
export const QUILT_PITCH_M = 0.085;

export function createTrunk(rig: BodyRig, look: CharacterLook): Trunk {
  const cut = CUTS[look.top];
  const wide = slide(look.build, 0.88, 1, 1.2);
  const deep = slide(look.build, 0.9, 1, 1.2);
  // Weight goes on at the front and the middle before it goes on anywhere else.
  const belly = Math.max(0, look.build - 0.5) * 2 * 0.055;
  const middle = rig.joint('Spine2').z + 0.006;
  /** Half width, or half depth forwards or backwards, at a height. */
  const extent = (y: number, way: 'side' | 'front' | 'back', offset: number): number => {
    const collar = smooth(1.36, 1.43, y);
    let stand = offset + cut.loose * (1 - 0.6 * collar);
    if (look.top === 'vest') {
      const roll = Math.abs(Math.sin(((y - cut.hemY) / QUILT_PITCH_M) * Math.PI));
      stand += 0.009 * (roll ** 0.6 - 0.5) * (1 - collar);
    }
    if (cut.ribbed) {
      // The rib pulls in under the blouse of the cloth above it.
      stand += 0.012 * smooth(0.96, 0.89, y) - 0.02 * smooth(0.875, 0.85, y);
    }
    if (way === 'side') return TRUNK_WIDTH(y) * mix(wide, 1, collar) + stand;
    const deepen = mix(deep, 1, collar);
    if (way === 'back') return TRUNK_BACK(y) * deepen + stand;
    const paunch = belly * smooth(0.8, 0.98, y) * smooth(1.24, 1.04, y);
    return TRUNK_FRONT(y) * deepen + paunch + stand;
  };
  /** 0 on the surface, and roughly the fraction of the way out beyond it. */
  const level = (x: number, y: number, z: number): number => {
    const across = Math.abs(x - rig.centreX) / extent(y, 'side', 0);
    const along = Math.abs(z - middle) / extent(y, z >= middle ? 'front' : 'back', 0);
    return (across ** SQUARENESS + along ** SQUARENESS) ** (1 / SQUARENESS) - 1;
  };
  return {
    girth: slide(look.build, 0.88, 1, 1.2),
    field({ x, y, z }, outwards) {
      const step = 0.004;
      outwards
        .set(
          level(x + step, y, z) - level(x - step, y, z),
          level(x, y + step, z) - level(x, y - step, z),
          level(x, y, z + step) - level(x, y, z - step),
        )
        .divideScalar(step * 2);
      const slope = outwards.length() || 1;
      outwards.divideScalar(slope);
      return level(x, y, z) / slope;
    },
    point(y, angle, offset, out) {
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);
      const across = Math.sign(sin) * Math.abs(sin) ** (2 / SQUARENESS);
      const along = Math.sign(cos) * Math.abs(cos) ** (2 / SQUARENESS);
      return out.set(
        rig.centreX + across * extent(y, 'side', offset),
        y,
        middle + along * extent(y, cos >= 0 ? 'front' : 'back', offset),
      );
    },
  };
}

/** Weights for something hanging off the trunk below the hips, which has to give to the legs. */
export function trunkSkin(rig: BodyRig): SkinAt {
  const left = rig.bone('LeftUpLeg');
  const right = rig.bone('RightUpLeg');
  return (point, _row, _column, out) => {
    rig.trunk(point.y, out);
    const share = 0.7 * smooth(0.93, 0.81, point.y);
    if (share <= 0) return;
    for (let slot = 0; slot < out.weights.length; slot += 1) {
      out.weights[slot] = (out.weights[slot] ?? 0) * (1 - share);
    }
    const toLeft = smooth(-0.13, 0.13, point.x - rig.centreX);
    out.add(left, share * toLeft);
    out.add(right, share * (1 - toLeft));
  };
}

/** Texture coordinates of a canvas pixel. */
function pixelUv(x: number, y: number): Uv {
  return [x / CLOTHES_TEXTURE_SIZE, 1 - y / CLOTHES_TEXTURE_SIZE];
}
function inside(panel: PixelRect, x: number, y: number): Uv {
  return pixelUv(
    Math.min(panel.x + panel.width - 3, Math.max(panel.x + 3, x)),
    Math.min(panel.y + panel.height - 3, Math.max(panel.y + 3, y)),
  );
}

/** The top edge of the body panels, as a height on the body. */
const PANEL_TOP_Y = 1.45;
/** How far above the shoulder joint a sleeve begins. */
const SLEEVE_TOP_M = 0.07;
/** Every clip rolls the arms inwards from the bind pose, and a badge would roll with them. */
const SLEEVE_TWIST_RAD = 0.5;
/** Below this the sleeve's texture is squeezed. */
const UPPER_SLEEVE_M = 0.2;

export function bodyPanelY(y: number): number {
  return (PANEL_TOP_Y - y) * BODY_PX_PER_M;
}
export function sleevePanelY(t: number): number {
  const upper = Math.min(t, UPPER_SLEEVE_M) + SLEEVE_TOP_M;
  const lower = Math.max(0, t - UPPER_SLEEVE_M);
  return LEFT_SLEEVE_PANEL.y + upper * SLEEVE_PX_PER_M + lower * FOREARM_PX_PER_M;
}

/** The middle of the swatch panel: collars and hoods are one flat colour. */
const SWATCH_UV: Uv = Object.freeze(
  pixelUv(SWATCH_PANEL.x + SWATCH_PANEL.width / 2, SWATCH_PANEL.y + SWATCH_PANEL.height / 2),
);

export interface GarmentColours {
  /** What the top's own panels are multiplied by when there is no texture to carry it. */
  readonly top: Color;
  readonly sleeve: Color;
  readonly trim: Color;
  readonly bottom: Color;
  readonly shoe: Color;
  readonly sole: Color;
}

/**
 * The top, into whichever mesh wears the clothing texture. With `plain`, its colours go on the
 * vertices instead, which is how a crowd shares one draw call per person.
 */
export function buildTop(
  builder: MeshBuilder,
  rig: BodyRig,
  look: CharacterLook,
  trunk: Trunk,
  plain: GarmentColours | null,
): void {
  const crowd = plain !== null;
  const cut = CUTS[look.top];
  const collarY = look.top === 'tee' || look.top === 'long-sleeve' ? 1.43 : 1.436;
  const heights = crowd
    ? [cut.hemY, 0.9, 1.0, 1.12, 1.24, 1.31, 1.36, 1.4]
    : look.top === 'vest'
      ? Array.from(
          { length: 16 },
          (_, index) => cut.hemY + (index / 15) * (collarY - 0.014 - cut.hemY),
        )
      : [
          cut.hemY,
          0.845,
          0.87,
          0.9,
          0.96,
          1.03,
          1.11,
          1.18,
          1.24,
          1.29,
          1.33,
          1.365,
          1.395,
          collarY - 0.014,
        ];
  // One extra row at the bottom turns the cloth under, so the hem has an edge to it. One at the
  // top runs into the middle of the collar: a shoulder is an oval and a collar is a circle, and
  // without it there is daylight between the two at the sides of the neck.
  const rows = [cut.hemY, ...heights, collarY];
  const columns = crowd ? 14 : 20;
  const quarter = columns / 4;
  const skin = trunkSkin(rig);
  const sleeves = SIDES.map((side) => sleeveShape(look, trunk, rig.arms[side]));
  const other = new Vector3();

  const point = new Vector3();
  const previous = new Vector3();
  const arcs: number[] = [];
  let measured = -1;
  /** Arc length from the middle of the panel, which is what keeps a printed circle round. */
  const arc = (row: number, column: number): number => {
    if (measured !== row) {
      measured = row;
      arcs.length = 0;
      const y = rows[row] ?? 0;
      let total = 0;
      for (let step = 0; step <= columns; step += 1) {
        trunk.point(y, (step / columns) * Math.PI * 2, 0, point);
        if (step > 0) total += point.distanceTo(previous);
        arcs.push(total);
        previous.copy(point);
      }
    }
    return arcs[column] ?? 0;
  };

  // Two half shells rather than one tube: the side seam is where the front panel's edge and
  // the back panel's edge are the same thread, and one vertex cannot be in both places.
  for (const back of [false, true]) {
    const first = back ? quarter : -quarter;
    const panel = back ? BACK_PANEL : FRONT_PANEL;
    const half = columns / 2;
    builder.grid({
      rows: rows.length - 1,
      columns: half,
      at: (row, column, out) => {
        const angle = ((first + column) / columns) * Math.PI * 2;
        if (row === rows.length - 1) collarRing(rig, look.top, collarY, angle, out);
        else trunk.point(rows[row] ?? 0, angle, row === 0 ? -0.022 : 0, out);
      },
      soften: (at, normal) => {
        for (const sleeve of sleeves) blendNormal(sleeve.field(at, other), other, at.y, normal);
      },
      skin,
      colour: plain?.top ?? WHITE,
      uv: crowd
        ? WHITE_UV
        : (row, column) => {
            const at = first + column;
            const along = back
              ? arc(row, at) - arc(row, half)
              : Math.sign(at) * arc(row, Math.abs(at));
            return inside(
              panel,
              panel.x + panel.width / 2 + along * BODY_PX_PER_M,
              bodyPanelY(rows[row] ?? 0),
            );
          },
    });
  }

  for (const sleeve of sleeves) buildSleeve(builder, look, trunk, sleeve, plain);
  buildCollar(builder, rig, look, collarY, plain);
}

function sleeveRadius(look: CharacterLook, end: number): (t: number) => number {
  const cut = CUTS[look.top];
  if (look.top === 'tee') {
    return curve([
      [0, 0.062],
      [0.06, 0.064],
      [end, 0.0655],
    ]);
  }
  // The shirt under a vest is a shirt, and a hoodie's sleeve is a blanket.
  const extra = look.top === 'vest' || look.top === 'long-sleeve' ? 0 : 0.008;
  const cuff = cut.ribbed ? 0.0405 : 0.043;
  const knots: Knot[] = [
    [0, 0.062 + extra * 0.7],
    [0.08, 0.0615 + extra],
    [0.2, 0.054 + extra],
    [0.31, 0.049 + extra],
    [0.42, 0.0475 + extra * 1.2],
    [end - 0.045, 0.043 + extra * (cut.ribbed ? 1.5 : 0.2)],
    [end - 0.025, cuff],
    [end, cuff],
  ];
  return curve(knots);
}

interface SleeveShape {
  readonly arm: Limb;
  readonly end: number;
  /** Radius of the ball at the top. */
  readonly shoulder: number;
  radius(t: number): number;
  /** The middle of the sleeve `t` metres down the arm; negative is the cap. */
  axis(t: number, out: Vector3): Vector3;
  field(point: Vector3, outwards: Vector3): number;
}

function sleeveShape(look: CharacterLook, trunk: Trunk, arm: Limb): SleeveShape {
  const end = CUTS[look.top].sleeveM ?? (arm.distances[2] ?? 0.57) + 0.012;
  const base = sleeveRadius(look, end);
  const shoulder = base(0) * trunk.girth;
  const sign = signOf(arm.side);
  const lean = limbLean(look);
  const top = arm.joints[0] ?? new Vector3();
  const middle = new Vector3();
  const radius = (t: number): number => base(t) * mix(trunk.girth, 1, smooth(0.2, 0.55, t));
  const axis = (t: number, out: Vector3): Vector3 => {
    arm.at(t, out);
    // The cap leans in towards the neck, so that shoulder and shirt are one slope.
    out.x += sign * (lean - 0.046 * smooth(0.02, -shoulder, t));
    return out;
  };
  return {
    arm,
    end,
    shoulder,
    radius,
    axis,
    field(point, outwards) {
      // The arms are bound hanging, so depth below the joint is distance along the arm.
      const t = Math.max(-shoulder, top.y - point.y);
      outwards.copy(point).sub(axis(t, middle));
      outwards.y = Math.max(0, -t);
      const away = outwards.length();
      outwards.divideScalar(away || 1);
      return away - (t < 0 ? shoulder : radius(t));
    },
  };
}

/** How far from the line where a sleeve meets the shirt the two start to agree. */
const JOIN_M = 0.07;

/**
 * Turns a normal towards the other surface's, half way by the time they touch, so that both
 * sides of a join are lit the same. Only over the shoulder: below it an arm and a chest really
 * are two things, and the crease between them is what says so.
 */
function blendNormal(distance: number, other: Vector3, y: number, normal: Vector3): void {
  const share = 0.5 * smooth(JOIN_M, 0, distance) * smooth(1.22, 1.32, y);
  if (share > 0) normal.lerp(other, share);
}

function buildSleeve(
  builder: MeshBuilder,
  look: CharacterLook,
  trunk: Trunk,
  shape: SleeveShape,
  plain: GarmentColours | null,
): void {
  const crowd = plain !== null;
  const cut = CUTS[look.top];
  const { arm, end, shoulder, radius } = shape;
  const elbow = arm.distances[1] ?? 0.3;
  const below = cut.sleeveM !== null;
  const lengths = below
    ? [0.035, 0.08, 0.13, end]
    : crowd
      ? [0.08, 0.2, elbow - 0.03, elbow + 0.03, end - 0.03, end]
      : [
          0.05,
          0.13,
          elbow - 0.055,
          elbow - 0.018,
          elbow + 0.018,
          elbow + 0.055,
          end - 0.045,
          end - 0.022,
          end,
        ];
  // Domed rows over the shoulder joint, then down the arm, then one tucked up inside the cuff.
  const dome = crowd ? [0, 0.7, 1] : [0, 0.42, 0.75, 1];
  const rows: { readonly t: number; readonly r: number }[] = [
    ...dome.map((step) => ({
      t: -shoulder * Math.cos(step * Math.PI * 0.5),
      r: shoulder * Math.sin(step * Math.PI * 0.5),
    })),
    ...lengths.map((t) => ({ t, r: radius(t) })),
  ];
  const last = rows[rows.length - 1] ?? { t: end, r: 0.04 };
  rows.push({ t: last.t - 0.012, r: last.r - (below ? 0.012 : 0.009) });

  const columns = crowd ? 8 : 10;
  const sign = signOf(arm.side);
  const panel = arm.side === 'Left' ? LEFT_SLEEVE_PANEL : RIGHT_SLEEVE_PANEL;
  const other = new Vector3();
  builder.grid({
    rows: rows.length - 1,
    columns,
    flip: true,
    at: (row, column, out) => {
      const { t, r } = rows[row] ?? { t: 0, r: 0 };
      // The seam runs down the inside of the arm, where nobody will ever see it.
      const turn = (column / columns - 0.5) * Math.PI * 2;
      const angle = turn + sign * (Math.PI / 2 + SLEEVE_TWIST_RAD);
      shape.axis(t, out);
      out.x += Math.sin(angle) * r;
      out.z += Math.cos(angle) * r;
    },
    soften: (at, normal) => {
      blendNormal(trunk.field(at, other), other, at.y, normal);
    },
    skin: (_point, row, _column, out) => {
      arm.skin(rows[row]?.t ?? 0, out);
    },
    colour: plain === null ? WHITE : look.top === 'vest' ? plain.sleeve : plain.top,
    uv: crowd
      ? WHITE_UV
      : (row, column) => {
          const { t, r } = rows[row] ?? { t: 0, r: 0 };
          const along = (column / columns - 0.5) * Math.PI * 2 * r;
          return inside(
            panel,
            panel.x + panel.width / 2 + along * SLEEVE_PX_PER_M,
            sleevePanelY(t),
          );
        },
  });
}

/** Broad characters hold their arms further out, or their own sides swallow them. */
function limbLean(look: CharacterLook): number {
  const wide = slide(look.build, -0.012, 0.004, 0.036);
  const cut = CUTS[look.top];
  return wide + Math.max(0, cut.loose) * 0.6;
}

/** A tube bent round the neck: angle from the front, height, distance out, and thickness. */
function neckRing(
  builder: MeshBuilder,
  rig: BodyRig,
  spec: {
    readonly columns: number;
    readonly sides: number;
    /** Ring centre and tube radii for a step 0..1 around, starting and ending at the front. */
    at(step: number): {
      readonly angle: number;
      readonly out: number;
      readonly y: number;
      readonly rx: number;
      readonly ry: number;
    };
    readonly closed: boolean;
    readonly colour: Color;
    readonly uv: Uv;
  },
): void {
  const z = rig.joint('Neck').z + 0.004;
  builder.grid({
    rows: spec.sides,
    columns: spec.columns,
    closed: spec.closed,
    at: (row, column, out) => {
      const ring = spec.at(column / spec.columns);
      const around = (row / spec.sides) * Math.PI * 2;
      const reach = ring.out + Math.cos(around) * ring.rx;
      out.set(
        rig.centreX + Math.sin(ring.angle) * reach,
        ring.y + Math.sin(around) * ring.ry,
        z + Math.cos(ring.angle) * reach,
      );
    },
    skin: (point, _row, _column, out) => {
      rig.trunk(Math.min(point.y, 1.43), out);
    },
    colour: spec.colour,
    uv: spec.uv,
  });
}

/** The middle of the collar's own thickness, all the way round: where the shirt has to end. */
function collarRing(rig: BodyRig, top: Top, collarY: number, angle: number, out: Vector3): Vector3 {
  const front = (1 + Math.cos(angle)) / 2;
  const standing = top === 'vest' || top === 'jacket';
  const reach = standing ? 0.07 : top === 'hoodie' ? mix(0.074, 0.1, 1 - front) : 0.0665;
  // Dips at the throat: a neckline level all round is a polo neck that lost its nerve.
  const y = standing
    ? collarY - 0.004 - 0.013 * front * front
    : top === 'hoodie'
      ? mix(1.418, 1.405, 1 - front)
      : collarY + 0.006 - 0.014 * front * front;
  return out.set(
    rig.centreX + Math.sin(angle) * reach,
    y,
    rig.joint('Neck').z + 0.004 + Math.cos(angle) * reach,
  );
}

function buildCollar(
  builder: MeshBuilder,
  rig: BodyRig,
  look: CharacterLook,
  collarY: number,
  plain: GarmentColours | null,
): void {
  const crowd = plain !== null;
  const colour = plain?.trim ?? WHITE;
  const uv = plain === null ? SWATCH_UV : WHITE_UV;
  const columns = crowd ? 10 : 16;
  const full = Math.PI * 2;

  if (look.top === 'vest' || look.top === 'jacket') {
    // A stand-up collar with a gap at the zip, thick enough to have an edge.
    const rows: readonly (readonly [number, number])[] = [
      [0.074, collarY - 0.015],
      [0.079, collarY + 0.022],
      [0.074, collarY + 0.042],
      [0.066, collarY + 0.036],
      [0.062, collarY - 0.005],
    ];
    const gap = 0.24;
    builder.grid({
      rows: rows.length - 1,
      columns,
      at: (row, column, out) => {
        const [radius, y] = rows[row] ?? [0.07, collarY];
        const angle = gap + (column / columns) * (full - gap * 2);
        const front = (1 + Math.cos(angle)) / 2;
        out.set(
          rig.centreX + Math.sin(angle) * radius,
          y - 0.022 * front * front * (row > 0 && row < 4 ? 1 : 0.6),
          rig.joint('Neck').z + 0.004 + Math.cos(angle) * radius,
        );
      },
      skin: (point, _row, _column, out) => {
        rig.trunk(Math.min(point.y, 1.44), out);
      },
      colour,
      uv,
    });
    return;
  }

  if (look.top === 'hoodie') {
    // The hood, down: a roll that meets at the throat and piles up behind the neck.
    neckRing(builder, rig, {
      columns: crowd ? 10 : 16,
      sides: 6,
      closed: true,
      at: (step) => {
        const angle = step * full;
        const back = smooth(0.25, 1, (1 - Math.cos(angle)) / 2);
        return {
          angle,
          out: mix(0.074, 0.1, back),
          y: mix(1.418, 1.405, back) + 0.012 * Math.sin(back * Math.PI),
          rx: mix(0.017, 0.04, back),
          ry: mix(0.02, 0.052, back),
        };
      },
      colour,
      uv,
    });
    return;
  }

  const centre = new Vector3();
  neckRing(builder, rig, {
    columns,
    sides: crowd ? 4 : 6,
    closed: true,
    at: (step) => {
      const angle = step * full;
      return {
        angle,
        out: 0.0665,
        y: collarRing(rig, look.top, collarY, angle, centre).y,
        rx: 0.0075,
        ry: 0.01,
      };
    },
    colour,
    uv,
  });
}

/** Bare arms below a short sleeve, and the hands everybody has. */
export function buildArms(
  builder: MeshBuilder,
  rig: BodyRig,
  look: CharacterLook,
  trunk: Trunk,
  crowd: boolean,
): void {
  const sleeve = CUTS[look.top].sleeveM;
  const lean = limbLean(look);
  for (const side of SIDES) {
    const arm = rig.arms[side];
    const wrist = arm.distances[2] ?? 0.57;
    const elbow = arm.distances[1] ?? 0.31;
    const radius = curve([
      [0.1, 0.05],
      [0.2, 0.0475],
      [elbow, 0.0395],
      [elbow + 0.07, 0.041],
      [wrist, 0.028],
    ]);
    if (sleeve !== null) {
      const lengths = crowd
        ? [sleeve - 0.03, elbow - 0.03, elbow + 0.03, wrist]
        : [
            sleeve - 0.035,
            sleeve + 0.04,
            elbow - 0.05,
            elbow - 0.016,
            elbow + 0.016,
            elbow + 0.06,
            wrist,
          ];
      const columns = crowd ? 6 : 8;
      builder.grid({
        rows: lengths.length - 1,
        columns,
        closed: true,
        flip: true,
        at: (row, column, out) => {
          const t = lengths[row] ?? 0;
          const angle = (column / columns) * Math.PI * 2;
          const r = radius(t) * mix(trunk.girth, 1, smooth(0.25, 0.57, t));
          arm.at(t, out);
          out.x += signOf(side) * lean + Math.sin(angle) * r;
          out.z += Math.cos(angle) * r;
        },
        skin: (_point, row, _column, out) => {
          arm.skin(lengths[row] ?? 0, out);
        },
        colour: WHITE,
        uv: SKIN_UV,
      });
    }
    buildHand(builder, rig, side, lean, crowd);
  }
}

/**
 * A mitten with a thumb, following the finger joints the clips curl.
 *
 * Four separate fingers would be four times the triangles for something eight pixels wide, and
 * the rig only animates one finger anyway.
 */
function buildHand(
  builder: MeshBuilder,
  rig: BodyRig,
  side: Side,
  lean: number,
  crowd: boolean,
): void {
  const sign = signOf(side);
  const names = ['Hand', 'HandIndex1', 'HandIndex2', 'HandIndex3', 'HandIndex4'];
  const joints = names.map((name) => rig.joint(side + name));
  const bones = names.map((name) => rig.bone(side + name));
  // Position along the joints, half thickness, half breadth, breadth offset towards the thumb.
  const rows: readonly (readonly [number, number, number, number])[] = [
    [-0.2, 0.026, 0.029, 0],
    [0.55, 0.026, 0.044, 0.002],
    [1.6, 0.024, 0.047, 0],
    [2.4, 0.021, 0.044, -0.001],
    [3.2, 0.018, 0.038, -0.002],
    [3.85, 0.012, 0.026, -0.002],
    [4.05, 0, 0, -0.002],
  ];
  const used = crowd ? rows.filter((_, index) => index !== 1 && index !== 3) : rows;
  const columns = crowd ? 6 : 8;
  const along = (t: number, out: Vector3): void => {
    const index = Math.min(joints.length - 2, Math.max(0, Math.floor(t)));
    const from = joints[index];
    const to = joints[index + 1];
    if (from !== undefined && to !== undefined) out.lerpVectors(from, to, t - index);
  };
  builder.grid({
    rows: used.length - 1,
    columns,
    closed: true,
    flip: true,
    at: (row, column, out) => {
      const [t, thick, broad, shift] = used[row] ?? [0, 0, 0, 0];
      const angle = (column / columns) * Math.PI * 2;
      along(t, out);
      out.x += sign * lean + Math.sin(angle) * thick;
      out.z += shift + Math.cos(angle) * broad;
    },
    skin: (_point, row, _column, out) => {
      const t = Math.max(0, used[row]?.[0] ?? 0);
      const index = Math.min(bones.length - 2, Math.floor(t));
      const share = smooth(0.25, 0.75, t - index);
      // Half-way to a joint is still the bone before it: a bone turns what comes after.
      const near = bones[Math.max(0, index - (share < 0.5 ? 1 : 0))] ?? 0;
      out.add(near, 0.5 - Math.abs(share - 0.5));
      out.add(bones[index] ?? 0, 0.5 + Math.abs(share - 0.5));
    },
    colour: WHITE,
    uv: SKIN_UV,
  });

  const thumb = ['HandThumb1', 'HandThumb2', 'HandThumb3', 'HandThumb4'];
  const knuckles = thumb.map((name) => rig.joint(side + name).clone());
  const [first, , , tip] = knuckles;
  if (first === undefined || tip === undefined || tip.lengthSq() === 0) return;
  // Rooted inside the palm; the joint itself sits on its edge. Then a rounded end.
  first.z -= 0.012;
  knuckles.push(tip.clone().addScaledVector(tip.clone().sub(first).normalize(), 0.012));
  const radii = [0.014, 0.0165, 0.0155, 0.0115, 0];
  const thumbColumns = crowd ? 4 : 5;
  const direction = new Vector3();
  const over = new Vector3();
  builder.grid({
    rows: knuckles.length - 1,
    columns: thumbColumns,
    closed: true,
    flip: true,
    at: (row, column, out) => {
      const from = knuckles[Math.max(0, row - 1)] ?? first;
      const to = knuckles[Math.min(knuckles.length - 1, row + 1)] ?? tip;
      // Square to the thumb, which points forwards as much as it does down.
      direction.subVectors(to, from).normalize();
      over.set(0, -direction.z, direction.y).multiplyScalar(-1);
      const angle = (column / thumbColumns) * Math.PI * 2;
      const radius = radii[row] ?? 0;
      out.copy(knuckles[row] ?? tip).addScaledVector(over, Math.cos(angle) * radius);
      out.x += sign * lean + Math.sin(angle) * radius;
    },
    skin: (_point, row, _column, out) => {
      out.add(rig.bone(side + (thumb[Math.min(2, Math.max(0, row - 1))] ?? 'Hand')), 1);
    },
    colour: WHITE,
    uv: SKIN_UV,
  });
}

/** Trousers, joggers or shorts, with whatever leg shows below them. */
export function buildBottom(
  builder: MeshBuilder,
  rig: BodyRig,
  look: CharacterLook,
  trunk: Trunk,
  colours: GarmentColours,
  crowd: boolean,
): void {
  const { bottom } = look;
  const girth = trunk.girth;
  const dark = colours.bottom.clone().multiplyScalar(0.82);
  const hips = rig.joint('LeftUpLeg').y;
  const centreZ = rig.joint('Hips').z - 0.004;

  // The seat: from under the shirt down to the crotch, closed underneath.
  const seat: readonly (readonly [number, number, number])[] = [
    [hips + 0.095, 0.142, 0.092],
    [hips + 0.04, 0.156, 0.104],
    [hips - 0.015, 0.16, 0.104],
    [hips - 0.045, 0.13, 0.078],
    [hips - 0.075, 0.06, 0.04],
    [hips - 0.09, 0, 0],
  ];
  const seatColumns = crowd ? 10 : 12;
  builder.grid({
    rows: seat.length - 1,
    columns: seatColumns,
    closed: true,
    flip: true,
    at: (row, column, out) => {
      const [y, halfWidth, halfDepth] = seat[row] ?? [0, 0, 0];
      const angle = (column / seatColumns) * Math.PI * 2;
      // Flatter in front: sitting down folds the shirt here, and it must not fold through.
      const behind = Math.cos(angle) < 0 ? 1.1 : 0.88;
      out.set(
        rig.centreX + Math.sin(angle) * halfWidth * mix(1, girth, 0.8),
        y,
        centreZ + Math.cos(angle) * halfDepth * behind * mix(1, girth, 0.8),
      );
    },
    skin: (_point, _row, _column, out) => {
      out.add(rig.bone('Hips'), 1);
    },
    colour: colours.bottom,
    uv: WHITE_UV,
  });

  for (const side of SIDES) {
    const leg = rig.legs[side];
    const knee = leg.distances[1] ?? 0.4;
    const ankle = leg.distances[2] ?? 0.76;
    const short = bottom === 'shorts';
    const end = short ? knee - 0.045 : ankle - (bottom === 'joggers' ? 0.012 : -0.022);
    const radius = curve(
      short
        ? [
            [0, 0.078],
            [0.1, 0.085],
            [0.25, 0.087],
            [end, 0.086],
          ]
        : bottom === 'joggers'
          ? [
              [0, 0.078],
              [0.1, 0.085],
              [0.18, 0.088],
              [knee, 0.073],
              [knee + 0.14, 0.071],
              [end - 0.055, 0.06],
              [end - 0.032, 0.045],
              [end, 0.044],
            ]
          : [
              [0, 0.077],
              [0.1, 0.083],
              [0.18, 0.081],
              [knee, 0.066],
              [knee + 0.12, 0.064],
              [end - 0.05, 0.061],
              [end, 0.064],
            ],
    );
    const hip = radius(0) * girth;
    const lengths = short
      ? [0.06, 0.16, 0.27, end]
      : crowd
        ? [0.1, knee - 0.05, knee + 0.05, end - 0.04, end]
        : [
            0.07,
            0.19,
            knee - 0.07,
            knee - 0.022,
            knee + 0.022,
            knee + 0.07,
            end - 0.055,
            end - 0.03,
            end,
          ];
    const dome = crowd ? [0, 0.6, 1] : [0, 0.4, 0.72, 1];
    const slim = (t: number): number => mix(girth, mix(1, girth, 0.4), smooth(0.1, 0.6, t));
    const rows: { readonly t: number; readonly r: number }[] = [
      ...dome.map((step) => ({
        t: -hip * Math.cos(step * Math.PI * 0.5),
        r: hip * Math.sin(step * Math.PI * 0.5),
      })),
      ...lengths.map((t) => ({ t, r: radius(t) * slim(t) })),
    ];
    const last = rows[rows.length - 1] ?? { t: end, r: 0.05 };
    rows.push({ t: last.t - 0.014, r: last.r - 0.013 });
    const columns = crowd ? 8 : 10;
    const outwards = slide(look.build, -0.006, 0, 0.012) * signOf(side);
    builder.grid({
      rows: rows.length - 1,
      columns,
      closed: true,
      flip: true,
      at: (row, column, out) => {
        const { t, r } = rows[row] ?? { t: 0, r: 0 };
        const angle = (column / columns) * Math.PI * 2;
        leg.at(t, out);
        // A thigh is deeper than it is wide; two round ones would meet in the middle.
        const upper = 1 - smooth(0.1, knee, t);
        out.x += outwards + Math.sin(angle) * r * mix(1, 0.93, upper);
        out.z += Math.cos(angle) * r * mix(1, 1.08, upper);
      },
      skin: (_point, row, _column, out) => {
        leg.skin(rows[row]?.t ?? 0, out);
      },
      colour: (row, _column, out) => {
        const t = rows[row]?.t ?? 0;
        const cuffed = bottom === 'joggers' && t > end - 0.034;
        out.copy(cuffed || row === rows.length - 1 ? dark : colours.bottom);
      },
      uv: WHITE_UV,
    });

    if (short || bottom === 'joggers') {
      buildShin(builder, leg, short ? knee - 0.08 : ankle - 0.05, ankle, trunk, crowd, short);
    }
    buildShoe(builder, rig, side, colours, crowd);
  }
}

/** The leg between a short hem and a shoe: skin, then a sock. */
function buildShin(
  builder: MeshBuilder,
  leg: Limb,
  from: number,
  ankle: number,
  trunk: Trunk,
  crowd: boolean,
  bare: boolean,
): void {
  const knee = leg.distances[1] ?? 0.4;
  const radius = curve([
    [knee - 0.1, 0.066],
    [knee, 0.057],
    [knee + 0.1, 0.0575],
    [knee + 0.2, 0.047],
    [ankle - 0.03, 0.036],
    [ankle + 0.03, 0.037],
  ]);
  const columns = crowd ? 6 : 8;
  const sock = ankle - 0.085;
  const draw = (lengths: readonly number[], swell: number, uv: Uv, colour: Color): void => {
    builder.grid({
      rows: lengths.length - 1,
      columns,
      closed: true,
      flip: true,
      at: (row, column, out) => {
        const t = lengths[row] ?? 0;
        const angle = (column / columns) * Math.PI * 2;
        const r = radius(t) * mix(1, trunk.girth, 0.6) + swell;
        leg.at(Math.min(t, ankle), out);
        out.y -= Math.max(0, t - ankle);
        out.x += Math.sin(angle) * r;
        // The calf is behind the bone, not around it.
        out.z += Math.cos(angle) * r - 0.012 * smooth(knee, knee + 0.1, t);
      },
      skin: (_point, row, _column, out) => {
        leg.skin(lengths[row] ?? 0, out);
      },
      colour,
      uv,
    });
  };
  if (bare) {
    draw(
      crowd
        ? [from, knee, knee + 0.1, sock + 0.01]
        : [from, knee - 0.02, knee + 0.025, knee + 0.08, knee + 0.17, sock + 0.01],
      0,
      SKIN_UV,
      WHITE,
    );
  }
  draw([sock, sock + 0.012, ankle + 0.02], 0.004, WHITE_UV, SOCK);
}

const SOCK = new Color(0xf1ede4);
const LACE = new Color(0xfaf7f0);
const DARK_LACE = new Color(0x4b5566);

/** Heel to toe: position, half width, instep height. Heights are above the ground. */
const SHOE_ROWS: readonly (readonly [number, number, number])[] = Object.freeze([
  [0, 0, 0.05],
  [0.015, 0.03, 0.088],
  [0.06, 0.042, 0.1],
  [0.12, 0.043, 0.104],
  [0.175, 0.045, 0.081],
  [0.235, 0.051, 0.056],
  [0.28, 0.043, 0.044],
  [0.302, 0.024, 0.036],
  [0.31, 0, 0.026],
]);
const SOLE_M = 0.024;
/** Heel to toe is 31 cm: a size up from the old model, in keeping with the head. */
const HEEL_BACK_M = 0.09;

function buildShoe(
  builder: MeshBuilder,
  rig: BodyRig,
  side: Side,
  colours: GarmentColours,
  crowd: boolean,
): void {
  const foot = rig.joint(`${side}Foot`);
  const toe = rig.joint(`${side}ToeBase`);
  const ground = -0.019;
  const heelZ = foot.z - HEEL_BACK_M + 0.012;
  const footBone = rig.bone(`${side}Foot`);
  const toeBone = rig.bone(`${side}ToeBase`);
  const skin: SkinAt = (point, _row, _column, out) => {
    const bent = smooth(toe.z - 0.03, toe.z + 0.03, point.z);
    out.add(footBone, 1 - bent);
    out.add(toeBone, bent);
  };
  const rows = crowd ? SHOE_ROWS.filter((_, index) => index !== 3) : SHOE_ROWS;
  const columns = crowd ? 6 : 8;
  const sign = signOf(side);
  /** Feet are straighter inside than out; without it, left and right are interchangeable. */
  const centre = (z: number): number => foot.x - sign * 0.007 * smooth(0.15, 0.31, z);

  const { r, g, b } = colours.shoe;
  // Linear light, so a pale grey is already past a half.
  const lace = 0.21 * r + 0.72 * g + 0.07 * b > 0.5 ? DARK_LACE : LACE;

  // The upper, an arch from one side of the sole over the instep to the other.
  builder.grid({
    rows: rows.length - 1,
    columns,
    at: (row, column, out) => {
      const [z, halfWidth, height] = rows[row] ?? [0, 0, 0];
      const angle = (column / columns - 0.5) * Math.PI;
      const up = Math.max(0, Math.cos(angle)) ** 0.75;
      out.set(
        centre(z) + Math.sin(angle) * halfWidth,
        ground + SOLE_M * 0.6 + up * (height - SOLE_M * 0.6),
        heelZ + z,
      );
    },
    flip: true,
    skin,
    colour: (row, column, out) => {
      const [z] = rows[row] ?? [0];
      const middle = Math.abs(column - columns / 2) <= 1;
      out.copy(colours.shoe);
      // Laces, a heel tab, and a toe cap: the three things that say trainer and not slipper.
      if (middle && z > 0.1 && z < 0.22) out.copy(row % 2 === 0 ? lace : colours.shoe);
      if (z < 0.05 || z > 0.275) out.lerp(colours.sole, 0.55);
    },
    uv: WHITE_UV,
  });

  // The sole: a slab a little proud of the upper all round.
  const outline = crowd ? 10 : 12;
  const slab: readonly (readonly [number, number])[] = [
    [0, 0],
    [1, 0],
    [1.03, SOLE_M * 0.55],
    [0.96, SOLE_M],
    [0.8, SOLE_M],
  ];
  const widthAt = curve(SHOE_ROWS.map(([z, halfWidth]) => [z, halfWidth + 0.004] as const));
  builder.grid({
    rows: slab.length - 1,
    columns: outline,
    closed: true,
    at: (row, column, out) => {
      const [grow, y] = slab[row] ?? [0, 0];
      const angle = (column / outline) * Math.PI * 2;
      const z = 0.155 + Math.cos(angle) * 0.157;
      const across =
        Math.sign(Math.sin(angle)) * widthAt(z) * clamp01(Math.abs(Math.sin(angle)) * 4);
      // The toe turns up a touch, which is most of what makes a shoe look like it has walked.
      const spring = 0.008 * smooth(0.24, 0.31, z);
      out.set(centre(z) + across * grow, ground + y + spring, heelZ + 0.155 + (z - 0.155) * grow);
    },
    skin,
    colour: colours.sole,
    uv: WHITE_UV,
  });
}
