/**
 * The street furniture whose packed models came out crushed, generated.
 *
 * The packed GLBs hold positions as 16-bit fractions of one metre with no scale in the node, so
 * whatever stood higher was flattened to a metre or wrapped round to a metre below the pavement.
 * Each of these takes the id, the footprint and the height its manifest gives, stands on the same
 * origin and faces the same way (`+z`), so nothing that places them has to know.
 *
 * They draw with the props' one textured material. Its atlas has an unused bottom row, and the
 * colours here are painted into that ({@link paintPalette}): no second texture and no download.
 */

import {
  BufferGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Matrix4,
  Vector3,
} from 'three';

import { markBikeParts } from '../vehicle/bike-parts.js';
import { drawBikeRack, drawHydrant, type PropPen } from './kerb-props.js';

/** What the atlas's spare row is painted with, left to right. */
const SWATCHES = Object.freeze({
  wood: '#b57f4a',
  darkWood: '#7a5133',
  leaf: '#6b9440',
  paleLeaf: '#93b152',
  darkLeaf: '#4a6f38',
  bark: '#6b5644',
  steel: '#8b9297',
  charcoal: '#32373b',
  binGreen: '#2f6a4b',
  cream: '#efe6cf',
  red: '#c5432f',
  yellow: '#e2ae35',
  blue: '#2d6da3',
  glass: '#a9ccd0',
  cabinet: '#73907a',
  rubber: '#1f2224',
  poleGreen: '#2f4f43',
});

type Swatch = keyof typeof SWATCHES;
const SWATCH_NAMES = Object.keys(SWATCHES) as readonly Swatch[];

/** The spare row starts here, as a fraction of the atlas from its top. */
const PALETTE_TOP = 0.75;

/** Where on the atlas a swatch is: its middle, clear of the mip levels that mix in neighbours. */
export function swatchPoint(name: Swatch): readonly [u: number, v: number] {
  return [(SWATCH_NAMES.indexOf(name) + 0.5) / SWATCH_NAMES.length, (PALETTE_TOP + 1) / 2];
}

/**
 * Marks a model as a thin upright thing, which `withStreetLight` takes out of the picture when it
 * stands between the camera and the player.
 */
export function markSlim(geometry: BufferGeometry): BufferGeometry {
  const { count } = geometry.getAttribute('position');
  geometry.setAttribute('slim', new Float32BufferAttribute(new Float32Array(count).fill(1), 1));
  return geometry;
}

/** Paints the swatches over the atlas's empty bottom row. */
export function paintPalette(
  context: Pick<CanvasRenderingContext2D, 'fillStyle' | 'fillRect'>,
  sizePx: number,
): void {
  const width = sizePx / SWATCH_NAMES.length;
  SWATCH_NAMES.forEach((name, index) => {
    context.fillStyle = SWATCHES[name];
    context.fillRect(index * width, sizePx * PALETTE_TOP, width, sizePx * (1 - PALETTE_TOP));
  });
}

type Point = readonly [x: number, y: number, z: number];
type Range = readonly [low: number, high: number];

/** Accumulates flat-shaded triangles, each one swatch. */
class PropBuilder {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly uv: number[] = [];
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly c = new Vector3();
  private readonly face = new Vector3();
  private readonly edge = new Vector3();

  /** `scale` undoes the stretch a placement applies, so round things stay round. */
  constructor(private readonly scale: Point = [1, 1, 1]) {}

  /** Corners so far. */
  get vertices(): number {
    return this.position.length / 3;
  }

  triangle(p: Point, q: Point, r: Point, swatch: Swatch): void {
    const { a, b, c, face, edge, scale } = this;
    [a, b, c].forEach((corner, index) => {
      const from = [p, q, r][index] ?? p;
      corner.set(from[0] * scale[0], from[1] * scale[1], from[2] * scale[2]);
    });
    face.subVectors(b, a).cross(edge.subVectors(c, a)).normalize();
    const [u, v] = swatchPoint(swatch);
    for (const corner of [a, b, c]) {
      this.position.push(corner.x, corner.y, corner.z);
      this.normal.push(face.x, face.y, face.z);
      this.uv.push(u, v);
    }
  }

  quad(p: Point, q: Point, r: Point, s: Point, swatch: Swatch): void {
    this.triangle(p, q, r, swatch);
    this.triangle(p, r, s, swatch);
  }

  /** A box without its underside, which on street furniture nobody sees. */
  box([l, r]: Range, [low, high]: Range, [near, far]: Range, side: Swatch, top = side): void {
    this.quad([l, low, far], [r, low, far], [r, high, far], [l, high, far], side);
    this.quad([r, low, near], [l, low, near], [l, high, near], [r, high, near], side);
    this.quad([r, low, far], [r, low, near], [r, high, near], [r, high, far], side);
    this.quad([l, low, near], [l, low, far], [l, high, far], [l, high, near], side);
    this.quad([l, high, far], [r, high, far], [r, high, near], [l, high, near], top);
  }

  /** A panel standing proud of a front: one face towards `+z`. */
  panel([l, r]: Range, [low, high]: Range, z: number, swatch: Swatch): void {
    this.quad([l, low, z], [r, low, z], [r, high, z], [l, high, z], swatch);
  }

  /** A straight tube between two points, tapering, with its far end closed if asked. */
  tube(
    from: Point,
    to: Point,
    radii: readonly [from: number, to: number],
    sides: number,
    swatch: Swatch,
    cap: Swatch | null = null,
  ): void {
    const start = new Vector3(...from);
    const end = new Vector3(...to);
    const along = new Vector3().subVectors(end, start).normalize();
    const across = Math.abs(along.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    const right = new Vector3().crossVectors(across, along).normalize();
    const up = new Vector3().crossVectors(along, right);
    const ring = (centre: Vector3, radius: number, side: number): Point => {
      const angle = (side / sides) * Math.PI * 2;
      const at = centre
        .clone()
        .addScaledVector(right, Math.cos(angle) * radius)
        .addScaledVector(up, Math.sin(angle) * radius);
      return [at.x, at.y, at.z];
    };
    for (let side = 0; side < sides; side += 1) {
      const p = ring(start, radii[0], side);
      const q = ring(start, radii[0], side + 1);
      const r = ring(end, radii[1], side + 1);
      const s = ring(end, radii[1], side);
      this.quad(p, q, r, s, swatch);
      if (cap !== null) {
        this.triangle(s, r, to, cap);
      }
    }
  }

  /** A bicycle wheel in the plane of `x`: a tyre and a few spokes. */
  wheel(y: number, z: number, radius: number): void {
    const sides = 14;
    const at = (index: number): Point => {
      const angle = (index / sides) * Math.PI * 2;
      return [0, y + Math.sin(angle) * radius, z + Math.cos(angle) * radius];
    };
    for (let index = 0; index < sides; index += 1) {
      this.tube(at(index), at(index + 1), [0.022, 0.022], 4, 'rubber');
      if (index % 2 === 0) {
        this.tube([0, y, z], at(index), [0.005, 0.005], 3, 'steel');
      }
    }
    this.tube([-0.05, y, z], [0.05, y, z], [0.03, 0.03], 5, 'steel');
  }

  /** A faceted ball of leaves, lighter on top. */
  leaves([x, y, z]: Point, radius: number, squash: number, turn: number): void {
    const ball = new IcosahedronGeometry(radius);
    ball.applyMatrix4(new Matrix4().makeRotationY(turn));
    const at = ball.getAttribute('position');
    const corner = (index: number): Point => [
      x + at.getX(index),
      y + at.getY(index) * squash,
      z + at.getZ(index),
    ];
    for (let index = 0; index + 2 < at.count; index += 3) {
      const height = (at.getY(index) + at.getY(index + 1) + at.getY(index + 2)) / 3 / radius;
      const swatch = height > 0.4 ? 'paleLeaf' : height > -0.4 ? 'leaf' : 'darkLeaf';
      this.triangle(corner(index), corner(index + 1), corner(index + 2), swatch);
    }
    ball.dispose();
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.position, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normal, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

/** The bake stretches every parklet by this, from a unit model to a kerb-side deck. */
const PARKLET_STRETCH: Point = [1.2, 1, 2.5];

/** A deck in the parking lane: planters along the traffic side, a bench, and two café tables. */
function parklet(): BufferGeometry {
  const [sx, sy, sz] = PARKLET_STRETCH;
  const prop = new PropBuilder([1 / sx, 1 / sy, 1 / sz]);
  const long = 1.76;
  const wide = 0.67;
  const plank = (wide * 2) / 6;
  for (let index = 0; index < 6; index += 1) {
    const from = -wide + index * plank;
    prop.box(
      [from, from + plank],
      [0, 0.14],
      [-long, long],
      'darkWood',
      index % 2 === 0 ? 'wood' : 'darkWood',
    );
  }
  // One planter a side of the middle, and one across each end, so traffic is kept out all round.
  const planter = (x: Range, z: Range): void => {
    prop.box(x, [0.14, 0.56], z, 'darkWood', 'bark');
    prop.box([x[0] - 0.005, x[1] + 0.015], [0.5, 0.56], [z[0] - 0.01, z[1] + 0.01], 'wood', 'bark');
  };
  planter([-0.655, -0.4], [-1.7, -0.03]);
  planter([-0.655, -0.4], [0.03, 1.7]);
  planter([-0.36, 0.3], [-1.72, -1.46]);
  planter([-0.36, 0.3], [1.46, 1.72]);
  for (let index = 0; index < 8; index += 1) {
    const z = -1.52 + index * 0.434;
    prop.leaves([-0.49, 0.7 + 0.05 * (index % 3), z], 0.18, 0.95, index);
  }
  for (const end of [-1.59, 1.59]) {
    prop.leaves([-0.18, 0.68, end], 0.17, 0.95, end);
    prop.leaves([0.12, 0.72, end], 0.18, 0.95, end * 2);
  }
  prop.box([-0.38, -0.02], [0.14, 0.46], [-1.3, 1.3], 'darkWood', 'wood');
  prop.box([-0.39, -0.33], [0.46, 0.86], [-1.3, 1.3], 'wood');
  for (const [z, cloth] of [
    [-0.7, 'red'],
    [0.7, 'yellow'],
  ] as const) {
    prop.tube([0.3, 0.14, z], [0.3, 0.7, z], [0.03, 0.03], 5, 'charcoal');
    prop.tube([0.3, 0.7, z], [0.3, 0.74, z], [0.25, 0.25], 10, cloth, cloth);
  }
  return prop.build();
}

/** A street tree as tall as the manifest's, in the same facets as the baked ones. */
function streetTree(): BufferGeometry {
  const prop = new PropBuilder();
  prop.tube([0, 0, 0], [0, 4.2, 0], [0.2, 0.12], 6, 'bark');
  prop.tube([0, 3.2, 0], [-1.1, 4.7, 0.6], [0.09, 0.05], 4, 'bark');
  prop.tube([0, 3, 0], [1.1, 4.3, -0.7], [0.09, 0.05], 4, 'bark');
  prop.leaves([0.1, 6.3, 0], 2.17, 0.92, 0.3);
  prop.leaves([-1.2, 5.1, 0.8], 1.5, 0.85, 1.1);
  prop.leaves([1.1, 4.7, -0.9], 1.4, 0.8, 0.5);
  return markSlim(prop.build());
}

function parkingMeter(): BufferGeometry {
  const prop = new PropBuilder();
  prop.tube([0, 0, 0], [0, 0.05, 0], [0.13, 0.11], 8, 'charcoal', 'charcoal');
  prop.tube([0, 0.05, 0], [0, 1.08, 0], [0.04, 0.04], 6, 'steel');
  prop.box([-0.1, 0.1], [1.06, 1.36], [-0.075, 0.075], 'charcoal');
  prop.tube([0, 1.36, -0.075], [0, 1.36, 0.075], [0.1, 0.1], 12, 'charcoal', 'charcoal');
  // `tube` closes only its far end, and the back of a meter is what a driver sees.
  prop.tube([0, 1.36, 0.075], [0, 1.36, -0.075], [0.099, 0.099], 12, 'charcoal', 'charcoal');
  prop.panel([-0.07, 0.07], [1.31, 1.42], 0.08, 'glass');
  prop.panel([-0.07, 0.07], [1.23, 1.28], 0.08, 'yellow');
  prop.panel([-0.012, 0.012], [1.12, 1.19], 0.08, 'steel');
  return markSlim(prop.build());
}

function newspaperBox(): BufferGeometry {
  const prop = new PropBuilder();
  prop.box([-0.26, 0.26], [0, 0.06], [-0.24, 0.24], 'charcoal');
  prop.box([-0.06, 0.06], [0.06, 0.3], [-0.06, 0.06], 'charcoal');
  prop.box([-0.33, 0.33], [0.28, 1.06], [-0.3, 0.3], 'blue');
  prop.quad([-0.33, 0.28, -0.3], [0.33, 0.28, -0.3], [0.33, 0.28, 0.3], [-0.33, 0.28, 0.3], 'blue');
  prop.box([-0.35, 0.35], [1.06, 1.15], [-0.33, 0.34], 'charcoal');
  // The window, the paper folded in it, and the bar that pulls the door down.
  prop.panel([-0.27, 0.27], [0.58, 1], 0.305, 'charcoal');
  prop.panel([-0.23, 0.23], [0.62, 0.96], 0.31, 'cream');
  prop.panel([-0.2, 0.2], [0.87, 0.93], 0.315, 'charcoal');
  prop.panel([-0.2, 0], [0.66, 0.83], 0.315, 'steel');
  prop.box([-0.2, 0.2], [0.49, 0.53], [0.3, 0.35], 'steel');
  prop.panel([-0.33, 0.33], [0.34, 0.42], 0.305, 'yellow');
  return prop.build();
}

/** The city's ribbed green can, open under a domed lid. */
function trashCan(): BufferGeometry {
  const prop = new PropBuilder();
  prop.tube([0, 0, 0], [0, 0.07, 0], [0.31, 0.31], 12, 'charcoal');
  prop.tube([0, 0.05, 0], [0, 0.82, 0], [0.29, 0.31], 12, 'darkLeaf');
  for (let rib = 0; rib < 12; rib += 1) {
    const angle = ((rib + 0.5) / 12) * Math.PI * 2;
    const x = Math.sin(angle);
    const z = Math.cos(angle);
    prop.tube(
      [x * 0.295, 0.06, z * 0.295],
      [x * 0.315, 0.82, z * 0.315],
      [0.032, 0.032],
      4,
      'binGreen',
    );
  }
  prop.tube([0, 0.8, 0], [0, 0.88, 0], [0.355, 0.355], 12, 'binGreen', 'rubber');
  for (const [x, z] of [
    [-0.25, -0.2],
    [0.25, -0.2],
    [-0.25, 0.2],
    [0.25, 0.2],
  ] as const) {
    prop.tube([x, 0.86, z], [x, 1, z], [0.025, 0.025], 4, 'charcoal');
  }
  prop.tube([0, 0.99, 0], [0, 1.03, 0], [0.355, 0.355], 12, 'binGreen');
  prop.tube([0, 1.03, 0], [0, 1.1, 0], [0.355, 0.12], 12, 'binGreen', 'binGreen');
  return prop.build();
}

/** A signal cabinet on its concrete pad: two doors, vents and the city's sticker. */
function utilityBox(): BufferGeometry {
  const prop = new PropBuilder();
  prop.box([-0.78, 0.78], [0, 0.12], [-0.34, 0.34], 'steel');
  prop.box([-0.72, 0.72], [0.12, 1.34], [-0.29, 0.29], 'cabinet');
  prop.box([-0.76, 0.76], [1.34, 1.4], [-0.33, 0.33], 'binGreen');
  prop.panel([-0.012, 0.012], [0.18, 1.3], 0.295, 'charcoal');
  for (const door of [-1, 1]) {
    for (let slat = 0; slat < 4; slat += 1) {
      const low = 1.02 + slat * 0.06;
      const middle = door * 0.36;
      prop.panel([middle - 0.2, middle + 0.2], [low, low + 0.03], 0.295, 'charcoal');
    }
  }
  prop.box([0.05, 0.09], [0.62, 0.8], [0.29, 0.325], 'steel');
  prop.panel([-0.5, -0.24], [0.62, 0.84], 0.295, 'yellow');
  prop.panel([-0.4, -0.34], [0.66, 0.8], 0.3, 'charcoal');
  return prop.build();
}

/** The locked bike, which is also the one ridden away. It points along `+z`. */
function cityBike(): BufferGeometry {
  const prop = new PropBuilder();
  const wheelY = 0.35;
  const back: Point = [0, wheelY, -0.42];
  const front: Point = [0, wheelY, 0.43];
  const pedals: Point = [0, 0.32, -0.02];
  const seat: Point = [0, 0.78, -0.2];
  prop.wheel(wheelY, back[2], 0.328);
  prop.wheel(wheelY, front[2], 0.328);
  const frame = (from: Point, to: Point, radius: number): void => {
    prop.tube(from, to, [radius, radius], 6, 'red');
  };
  frame(pedals, seat, 0.022);
  frame(pedals, [0, 0.7, 0.3], 0.026);
  frame([0, 0.72, -0.18], [0, 0.78, 0.28], 0.022);
  for (const side of [-0.05, 0.05]) {
    prop.tube([side, back[1], back[2]], [side * 0.4, 0.72, -0.18], [0.011, 0.011], 4, 'red');
    prop.tube([side, back[1], back[2]], [side * 0.6, 0.32, -0.02], [0.011, 0.011], 4, 'red');
    prop.tube([side, front[1], front[2]], [side * 0.8, 0.7, 0.31], [0.013, 0.013], 4, 'steel');
  }
  prop.tube([0, 0.66, 0.31], [0, 0.98, 0.23], [0.022, 0.018], 6, 'steel');
  prop.tube([-0.05, 0.7, 0.31], [0.05, 0.7, 0.31], [0.02, 0.02], 5, 'steel');
  prop.tube(seat, [0, 0.89, -0.23], [0.015, 0.015], 5, 'steel');
  prop.box([-0.075, 0.075], [0.89, 0.94], [-0.36, -0.2], 'rubber');
  prop.box([-0.03, 0.03], [0.89, 0.935], [-0.2, -0.08], 'rubber');
  prop.tube([-0.27, 1.02, 0.19], [0.27, 1.02, 0.19], [0.013, 0.013], 5, 'steel');
  prop.tube([0, 0.97, 0.23], [0, 1.02, 0.19], [0.016, 0.016], 5, 'steel');
  for (const side of [-1, 1]) {
    prop.tube([side * 0.17, 1.02, 0.19], [side * 0.285, 1.025, 0.15], [0.022, 0.022], 6, 'rubber');
  }
  // Last, and in this order, because on the one being ridden they turn: see `vehicle/bike-parts.ts`.
  const cranks = prop.vertices;
  prop.tube([0.03, 0.32, -0.02], [0.045, 0.32, -0.02], [0.085, 0.085], 10, 'steel', 'charcoal');
  for (const side of [-1, 1]) {
    // Cranks a half turn apart, and a pedal on the end of each.
    prop.tube(
      [side * 0.05, 0.32, -0.02],
      [side * 0.07, 0.32, -0.02 + side * 0.15],
      [0.011, 0.011],
      4,
      'steel',
    );
  }
  const pedalsAt = prop.vertices;
  for (const side of [-1, 1]) {
    prop.box(
      [side * 0.12 - 0.05, side * 0.12 + 0.05],
      [0.3075, 0.3325],
      [side * 0.15 - 0.05, side * 0.15 + 0.01],
      'rubber',
    );
  }
  return markBikeParts(prop.build(), { cranks, pedals: pedalsAt });
}

function drawn(draw: (pen: PropPen) => void): BufferGeometry {
  const prop = new PropBuilder();
  draw(prop);
  return prop.build();
}

/** Builders for the models that replace a crushed one, by model id. */
export const BLOCK_PROPS: ReadonlyMap<string, () => BufferGeometry> = new Map([
  ['mdl_blockparklet', parklet],
  ['mdl_blockstreettree', streetTree],
  ['mdl_blockparkingmeter', parkingMeter],
  ['mdl_blocknewspaperbox', newspaperBox],
  ['mdl_blocksftrashcan', trashCan],
  ['mdl_blockutilitybox', utilityBox],
  ['mdl_blockcitybike', cityBike],
  ['mdl_blockbikerack', () => drawn(drawBikeRack)],
  ['mdl_blockfirehydrant', () => drawn(drawHydrant)],
]);
