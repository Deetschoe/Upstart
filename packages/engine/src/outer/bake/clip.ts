/**
 * Cuts a box out of a mesh, or everything but a box, along straight lines.
 *
 * The squares of open data end where the model or a hand-made place begins, and neither knows of the
 * other's corners. What is cut here ends on the line to the last bit, so nothing overlaps there and
 * no sky shows through.
 */
import { BufferAttribute, BufferGeometry } from 'three';

/** In the units of the geometry, `x` east and `y` north. */
export interface Outline {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

/** One corner: every number of every attribute, position first. */
type Corner = readonly number[];
type Side = (corner: Corner) => number;

const EPSILON = 1e-7;

function sidesOf({ minX, maxX, minY, maxY }: Outline): readonly Side[] {
  // Each is above 0 on the inside.
  return [
    ([x = 0]) => x - minX,
    ([x = 0]) => maxX - x,
    ([, y = 0]) => y - minY,
    ([, y = 0]) => maxY - y,
  ];
}

/** The part of a convex shape on the side where `side` is above 0. */
function cutBy(shape: readonly Corner[], side: Side): Corner[] {
  const out: Corner[] = [];
  shape.forEach((from, at) => {
    const to = shape[(at + 1) % shape.length]!;
    const [a, b] = [side(from), side(to)];
    if (a >= -EPSILON) {
      out.push(from);
    }
    if ((a > EPSILON && b < -EPSILON) || (a < -EPSILON && b > EPSILON)) {
      const share = a / (a - b);
      out.push(from.map((value, n) => value + ((to[n] ?? value) - value) * share));
    }
  });
  return out.length < 3 ? [] : out;
}

function inside(shape: readonly Corner[], sides: readonly Side[]): readonly Corner[] {
  return sides.reduce<readonly Corner[]>((left, side) => cutBy(left, side), shape);
}

function outside(shape: readonly Corner[], sides: readonly Side[]): (readonly Corner[])[] {
  const pieces: (readonly Corner[])[] = [];
  let rest = shape;
  for (const side of sides) {
    const off = cutBy(rest, (corner) => -side(corner));
    if (off.length > 0) {
      pieces.push(off);
    }
    rest = cutBy(rest, side);
    if (rest.length === 0) {
      break;
    }
  }
  return pieces;
}

/** Keeps what is outside every box of `without` and, if given, inside `within`. */
export function clipped(
  geometry: BufferGeometry,
  without: readonly Outline[],
  within?: Outline,
): BufferGeometry {
  const names = Object.keys(geometry.attributes).sort(
    (a, b) => Number(b === 'position') - Number(a === 'position'),
  );
  const attributes = names.map((name) => geometry.getAttribute(name) as BufferAttribute);
  const index = geometry.getIndex();
  const count = index?.count ?? attributes[0]?.count ?? 0;
  const holes = without.map(sidesOf);
  const frame = within === undefined ? null : sidesOf(within);
  const out: number[][] = attributes.map(() => []);

  const read = (vertex: number): Corner =>
    attributes.flatMap((attribute) =>
      Array.from(
        { length: attribute.itemSize },
        (_, n) => attribute.array[vertex * attribute.itemSize + n]!,
      ),
    );
  const write = (corner: Corner): void => {
    let at = 0;
    attributes.forEach(({ itemSize }, n) => {
      for (let part = 0; part < itemSize; part += 1) {
        out[n]!.push(corner[at + part]!);
      }
      at += itemSize;
    });
  };

  for (let at = 0; at + 2 < count; at += 3) {
    const triangle = [0, 1, 2].map((n) => read(index === null ? at + n : index.getX(at + n)));
    let shapes: (readonly Corner[])[] = [frame === null ? triangle : inside(triangle, frame)];
    for (const sides of holes) {
      shapes = shapes.flatMap((shape) =>
        shape.length === 0 || isClear(shape, sides) ? [shape] : outside(shape, sides),
      );
    }
    for (const shape of shapes) {
      for (let corner = 1; corner + 1 < shape.length; corner += 1) {
        [shape[0]!, shape[corner]!, shape[corner + 1]!].forEach(write);
      }
    }
  }

  const result = new BufferGeometry();
  attributes.forEach((attribute, n) => {
    const { array, itemSize, normalized } = attribute;
    const isWhole = !(array instanceof Float32Array);
    const values = isWhole ? out[n]!.map(Math.round) : out[n]!;
    const Kind = array.constructor as new (values: readonly number[]) => typeof array;
    result.setAttribute(names[n]!, new BufferAttribute(new Kind(values), itemSize, normalized));
  });
  return result;
}

/** Wholly beyond one side of the box, so that nothing has to be cut. */
function isClear(shape: readonly Corner[], sides: readonly Side[]): boolean {
  return sides.some((side) => shape.every((corner) => side(corner) <= EPSILON));
}
