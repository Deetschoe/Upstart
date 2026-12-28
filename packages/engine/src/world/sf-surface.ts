/**
 * Colours the San Francisco model and says where on its wall every vertex is.
 *
 * The model arrives in a single grey, and a street, its pavement and the houses along it in the
 * same grey are not a place: from the ground there is nothing to steer by, and from the air
 * nothing to fly to. The meshes are named after the map layer they came from, which settles
 * everything but the buildings, and those are told apart by the height of their roof line: every
 * wall of one extruded building shares it to the millimetre, and its neighbour rarely does.
 */
import { BufferAttribute, Color, type BufferGeometry } from 'three';

import { SF_SHED, SF_SURFACE } from '../render/sf-shader.js';

/** Painted plaster and timber, the same family of colours the streamed Mission is drawn in. */
const FACADES: readonly Color[] = Object.freeze(
  [
    0xe6d9bf, 0xd9b99b, 0xc98f76, 0xb7c4c9, 0xa9bfae, 0xe3c98f, 0xcfc4d6, 0xf0ebe0, 0xb5a48f,
    0xd8a99a, 0x9fb2c4, 0xdedcd2,
  ].map((hex) => new Color(hex)),
);
/** Tar, gravel and the pale coatings people put over both. None is close to the ground's colour. */
const ROOFS: readonly Color[] = Object.freeze(
  [0x77736d, 0x86827a, 0x6b6c70, 0x8d8272, 0x9c9a94].map((hex) => new Color(hex)),
);
const ROAD = Object.freeze(new Color(0x55575d));
const PAVEMENT = Object.freeze(new Color(0xc9c5b8));
export const LAND = Object.freeze(new Color(0xb7b2a2));

/** Above this a face is a roof. The model has nothing between upright and level. */
const LEVEL = 0.7;
/** Taller than this is offices or a block of flats, which stand on shops and not garages. */
const TALL_M = 17;
/** Out of 256: how many of the rest have a shop front all the same. */
const SHOP_SEEDS = 56;
/** What the attributes are stored in, and the most of it 16 bits hold. */
const CM = 100;
const MAX_CM = 65_535;

function centimetres(metres: number): number {
  return Math.min(MAX_CM, Math.max(0, Math.round(metres * CM)));
}

/** Roofs are told apart in steps of this many to a metre. */
export const ROOF_STEPS = 50;

/** Knuth's multiplier, because roof heights are close together and their hashes must not be. */
function hashOf(roofStep: number): number {
  return Math.imul(roofStep, 2_654_435_761) >>> 0;
}

/** What a wall under a roof of a certain height is painted, for a bake that gets to choose it. */
export function paintOf(
  roofStep: number,
  wallM: number,
): { readonly colour: number; readonly isShop: boolean; readonly isShed: boolean } {
  const hash = hashOf(roofStep);
  const seed = (hash >>> 20) & 255;
  return {
    colour: (hash >>> 8) % FACADES.length,
    isShop: wallM > TALL_M || seed < SHOP_SEEDS,
    isShed: ((seed / 255) * SF_SHED.spread) % 1 < SF_SHED.share,
  };
}

/**
 * Writes `color`, `surface` (kind and seed) and, for buildings, `facade`: centimetres along the
 * wall, the wall's length, down from its top, and its height above the higher end of its foot.
 * Land that `sf-cut.ts` has cut into lawns and squares has all three already and is left alone.
 *
 * @param horizontalScale What the model's `x` and `y` are multiplied by to be metres. Its `z`,
 *   which is up until the node transforms are applied, already is.
 */
export function paintLayer(name: string, geometry: BufferGeometry, horizontalScale = 1): void {
  if (geometry.hasAttribute('surface')) {
    return;
  }
  const position = geometry.getAttribute('position');
  const colors = new Uint8Array(position.count * 3);
  const surface = new Uint8Array(position.count * 4);
  const write = (vertex: number, color: Color, kind: number, seed: number): void => {
    colors[vertex * 3] = Math.round(color.r * 255);
    colors[vertex * 3 + 1] = Math.round(color.g * 255);
    colors[vertex * 3 + 2] = Math.round(color.b * 255);
    surface[vertex * 4] = kind;
    surface[vertex * 4 + 1] = seed;
  };

  if (/building/i.test(name)) {
    const normal = geometry.getAttribute('normal');
    const index = geometry.getIndex();
    const count = index === null ? position.count : index.count;
    const at = (corner: number): number => (index === null ? corner : index.getX(corner));
    const facade = new Uint16Array(position.count * 4);

    // A wall is two triangles, and one of them touches the ground at only one end. They share the
    // corners of the diagonal, so what one knows of the ground reaches the other through those.
    const foot = new Float32Array(position.count).fill(-Infinity);
    for (let i = 0; i + 2 < count; i += 3) {
      const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
      if (Math.abs(normal.getZ(a)) > LEVEL) {
        continue;
      }
      const top = Math.max(position.getZ(a), position.getZ(b), position.getZ(c));
      let ground = -Infinity;
      for (const vertex of [a, b, c]) {
        const z = position.getZ(vertex);
        if (z < top - 0.01) {
          ground = Math.max(ground, z);
        }
      }
      for (const vertex of [a, b, c]) {
        foot[vertex] = Math.max(foot[vertex] ?? -Infinity, ground);
      }
    }

    for (let i = 0; i + 2 < count; i += 3) {
      const corners = [at(i), at(i + 1), at(i + 2)] as const;
      const [a, b, c] = corners;
      const top = Math.max(position.getZ(a), position.getZ(b), position.getZ(c));
      const hash = hashOf(Math.round(top * ROOF_STEPS));
      const seed = (hash >>> 20) & 255;
      if (Math.abs(normal.getZ(a)) > LEVEL) {
        const roof = ROOFS[(hash >>> 12) % ROOFS.length] ?? LAND;
        for (const vertex of corners) {
          write(vertex, roof, SF_SURFACE.roof, seed);
        }
        continue;
      }

      const paint = FACADES[(hash >>> 8) % FACADES.length] ?? LAND;
      const ground = Math.max(foot[a] ?? top, foot[b] ?? top, foot[c] ?? top);
      const height = centimetres(top - ground);
      const kind = height > TALL_M * CM || seed < SHOP_SEEDS ? SF_SURFACE.shop : SF_SURFACE.home;
      // The corner farthest west, then south, is where the wall starts for both its triangles.
      let from = a;
      let to = a;
      for (const vertex of [b, c]) {
        if (before(position, vertex, from)) {
          from = vertex;
        }
        if (before(position, to, vertex)) {
          to = vertex;
        }
      }
      const run = centimetres(distance(position, from, to) * horizontalScale);
      for (const vertex of corners) {
        write(vertex, paint, kind, seed);
        facade[vertex * 4] = centimetres(distance(position, from, vertex) * horizontalScale);
        facade[vertex * 4 + 1] = run;
        facade[vertex * 4 + 2] = centimetres(top - position.getZ(vertex));
        facade[vertex * 4 + 3] = height;
      }
    }
    geometry.setAttribute('facade', new BufferAttribute(facade, 4));
  } else {
    const road = /highway/i.test(name);
    const flat = road ? ROAD : /footway/i.test(name) ? PAVEMENT : LAND;
    for (let vertex = 0; vertex < position.count; vertex++) {
      write(vertex, flat, road ? SF_SURFACE.road : SF_SURFACE.ground, 0);
    }
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3, true));
  geometry.setAttribute('surface', new BufferAttribute(surface, 4));
}

type Positions = ReturnType<BufferGeometry['getAttribute']>;

function before(position: Positions, one: number, other: number): boolean {
  const dx = position.getX(one) - position.getX(other);
  return dx < 0 || (dx === 0 && position.getY(one) < position.getY(other));
}

function distance(position: Positions, one: number, other: number): number {
  return Math.hypot(
    position.getX(one) - position.getX(other),
    position.getY(one) - position.getY(other),
  );
}
