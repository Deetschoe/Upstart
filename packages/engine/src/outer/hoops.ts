/**
 * The baskets on the basketball courts. The bake only paints the courts, but every corner of one
 * says where on it it lies and how big the whole is, so where its ends are can be read back.
 */
import { BufferAttribute, BufferGeometry, Mesh, type Material } from 'three';
import { FRAME_SPARE_M } from '../render/sf-ground-shader.js';
import { SF_LANDMARK_SURFACE, SF_SURFACE } from '../render/sf-shader.js';
import { sortByPart } from '../world/sf-parts.js';

/** What a pitch for basketball is, among the pitches: see `sfGround`. */
const BASKETBALL = 2;
/** Shorter than this there is one basket, and nothing to run to. */
const WHOLE_M = 16;
/** Too narrow to be one: a strip between two others. */
const NARROW_M = 6;

/** Where a post stands, and which way is the court: a direction of length one. */
export interface Hoop {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly toX: number;
  readonly toZ: number;
}

interface Corners {
  readonly indices: ArrayLike<number>;
  /** Four numbers to a corner each. */
  readonly surface: ArrayLike<number>;
  readonly facade: ArrayLike<number>;
  placeOf(corner: number): readonly [x: number, y: number, z: number];
}

export function hoopsOf({ indices, surface, facade, placeOf }: Corners): Hoop[] {
  const found: Hoop[] = [];
  const nearest: number[] = [];
  const on = (corner: number, axis: number): number =>
    (facade[corner * 4 + axis] ?? 0) / 100 - FRAME_SPARE_M;
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const a = indices[i]!;
    if (surface[a * 4] !== SF_SURFACE.pitch || surface[a * 4 + 1] !== BASKETBALL) continue;
    const size = facade[a * 4 + 2] ?? 0;
    const longM = Math.floor(size / 256) / 2;
    const wideM = (size % 256) / 2;
    if (wideM < NARROW_M) continue;
    for (const b of [indices[i + 1]!, indices[i + 2]!]) {
      // The way from one corner to another, on the court and in the world: between them, the turn.
      const [u, v] = [on(b, 0) - on(a, 0), on(b, 1) - on(a, 1)];
      const sq = u * u + v * v;
      if (sq < 9) continue;
      const [ax, ay, az] = placeOf(a);
      const [bx, , bz] = placeOf(b);
      const alongX = ((bx - ax) * u - (bz - az) * v) / sq;
      const alongZ = ((bz - az) * u + (bx - ax) * v) / sq;
      for (const end of longM < WHOLE_M ? [1] : [-1, 1]) {
        // As far out as the paint goes, which has a margin round it and a longest length.
        const out = longM / 2 + end * (Math.min(14, longM / 2 - 0.6) + 0.25) - on(a, 0);
        const aside = wideM / 2 - on(a, 1);
        const x = ax + alongX * out + alongZ * aside;
        const z = az + alongZ * out - alongX * aside;
        const awayM = Math.hypot(x - ax, z - az);
        const known = found.findIndex((hoop) => Math.hypot(hoop.x - x, hoop.z - z) < 2);
        if (known >= 0 && awayM >= (nearest[known] ?? 0)) continue;
        const at = known < 0 ? found.length : known;
        nearest[at] = awayM;
        found[at] = { x, y: ay, z, toX: -end * alongX, toZ: -end * alongZ };
      }
    }
  }
  return found;
}

const STEEL = [0.3, 0.32, 0.33] as const;
const BOARD = [0.74, 0.74, 0.71] as const;
const ORANGE = [0.62, 0.17, 0.04] as const;

type Colour = readonly [number, number, number];
/** From and to: out over the court, up, and across. */
type Block = readonly [Colour, number, number, number, number, number, number];

/** The rim is four bars: a round one would be a dozen for something half a metre wide. */
const BLOCKS: readonly Block[] = [
  [STEEL, -0.09, 0.09, -0.4, 3.45, -0.09, 0.09],
  [STEEL, 0.09, 1.4, 3.3, 3.42, -0.05, 0.05],
  [BOARD, 1.4, 1.45, 2.95, 4.02, -0.91, 0.91],
  [ORANGE, 1.45, 1.47, 3.1, 3.55, -0.3, 0.3],
  [BOARD, 1.47, 1.48, 3.16, 3.49, -0.24, 0.24],
  [ORANGE, 1.48, 2.06, 3.03, 3.07, -0.25, -0.21],
  [ORANGE, 1.48, 2.06, 3.03, 3.07, 0.21, 0.25],
  [ORANGE, 2.02, 2.06, 3.03, 3.07, -0.21, 0.21],
  [ORANGE, 1.48, 1.6, 3.03, 3.07, -0.21, 0.21],
];

/** Every side of a block: the axis it looks along, and which way. */
const SIDES = [0, 1, 2].flatMap((axis) => [0, 1].map((way) => [axis, way] as const));

function raise(hoops: readonly Hoop[]): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  for (const { x, y, z, toX, toZ } of hoops) {
    for (const [paint, ...edges] of BLOCKS) {
      for (const [axis, way] of SIDES) {
        const first = position.length / 3;
        const turned = (out: number, up: number, across: number): number[] => [
          toX * out - toZ * across,
          up,
          toZ * out + toX * across,
        ];
        for (const [p, q] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ] as const) {
          // prettier-ignore
          const pick = [0, 0, 0];
          pick[axis] = way;
          pick[(axis + 1) % 3] = p;
          pick[(axis + 2) % 3] = q;
          const [dx = 0, dy = 0, dz = 0] = turned(
            edges[pick[0]!]!,
            edges[2 + pick[1]!]!,
            edges[4 + pick[2]!]!,
          );
          position.push(x + dx, y + dy, z + dz);
          const look = [0, 0, 0];
          look[axis] = way === 1 ? 1 : -1;
          normal.push(...turned(look[0]!, look[1]!, look[2]!));
          colour.push(...paint);
        }
        const [one, other] = way === 1 ? [1, 2] : [2, 1];
        index.push(first, first + one, first + other, first, first + one + 1, first + other + 1);
      }
    }
  }
  const corners = position.length / 3;
  const surface = new Uint8Array(corners * 4);
  for (let at = 0; at < surface.length; at += 4) surface[at] = SF_LANDMARK_SURFACE.plain;
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
    .setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
    .setAttribute('color', new BufferAttribute(new Float32Array(colour), 3))
    .setAttribute('surface', new BufferAttribute(surface, 4))
    .setAttribute('facade', new BufferAttribute(new Uint16Array(corners * 4), 4))
    .setIndex(index);
}

export interface Hoops {
  readonly mesh: Mesh;
  /** Says which stand on a square that has come, or none of one that has gone. */
  put(square: string, hoops: readonly Hoop[]): void;
}

/** All there are close by, in one draw call and in the paint of the houses. */
export function createHoops(materials: Material[]): Hoops {
  const standing = new Map<string, readonly Hoop[]>();
  const mesh = new Mesh(new BufferGeometry(), materials);
  mesh.name = 'hoops';
  mesh.visible = false;
  return {
    mesh,
    put(square, hoops) {
      if (hoops.length === 0 && !standing.delete(square)) return;
      if (hoops.length > 0) standing.set(square, hoops);
      const all: Hoop[] = [];
      // A court on the line between two squares is in both.
      for (const hoop of [...standing.values()].flat())
        if (!all.some(({ x, z }) => Math.hypot(x - hoop.x, z - hoop.z) < 2)) all.push(hoop);
      mesh.geometry.dispose();
      mesh.visible = all.length > 0;
      mesh.geometry = raise(all);
      sortByPart(mesh.geometry);
    },
  };
}
