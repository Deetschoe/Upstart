/**
 * The bike rack and the hydrant, generated for the same reason as the props in `block-props.ts`:
 * their packed models came out crushed, and a rack that is a smear of triangles reads as broken.
 *
 * Shapes only. They are drawn by whoever builds props, which is what {@link PropPen} describes, so
 * they share that one material and add no draw call.
 */

type Point = readonly [x: number, y: number, z: number];

/** The part of the prop builder these use. */
export interface PropPen {
  tube(
    from: Point,
    to: Point,
    radii: readonly [from: number, to: number],
    sides: number,
    swatch: 'steel' | 'charcoal' | 'cream' | 'blue' | 'rubber',
    cap?: 'steel' | 'charcoal' | 'cream' | 'blue' | 'rubber' | null,
  ): void;
}

const ARCH_STEPS = 7;

/** A steel staple: two legs, one round shoulder, bolted down at both feet. Runs along `x`. */
export function drawBikeRack(pen: PropPen): void {
  const half = 0.36;
  const shoulder = 0.49;
  const radius = 0.027;
  const at = (index: number): Point => {
    const angle = (index / ARCH_STEPS) * Math.PI;
    return [-Math.cos(angle) * half, shoulder + Math.sin(angle) * half, 0];
  };
  for (let index = 0; index < ARCH_STEPS; index += 1) {
    pen.tube(at(index), at(index + 1), [radius, radius], 6, 'steel');
  }
  for (const x of [-half, half]) {
    pen.tube([x, 0, 0], [x, shoulder, 0], [radius, radius], 6, 'steel');
    pen.tube([x, 0, 0], [x, 0.02, 0], [0.085, 0.085], 8, 'charcoal', 'charcoal');
  }
  // The rail across it, which is what a frame is locked to.
  pen.tube([-half, 0.42, 0], [half, 0.42, 0], [0.018, 0.018], 5, 'steel');
}

/** The city's low white hydrant: flanged foot, three capped outlets, and a blue bonnet. */
export function drawHydrant(pen: PropPen): void {
  pen.tube([0, 0, 0], [0, 0.05, 0], [0.17, 0.17], 10, 'charcoal', 'charcoal');
  pen.tube([0, 0.05, 0], [0, 0.5, 0], [0.115, 0.11], 10, 'cream');
  pen.tube([0, 0.3, 0], [0, 0.34, 0], [0.135, 0.135], 10, 'cream', 'cream');
  pen.tube([0, 0.5, 0], [0, 0.55, 0], [0.15, 0.15], 10, 'cream', 'cream');
  pen.tube([0, 0.55, 0], [0, 0.68, 0], [0.13, 0.05], 10, 'blue', 'blue');
  pen.tube([0, 0.68, 0], [0, 0.75, 0], [0.028, 0.028], 5, 'blue', 'blue');
  for (const [x, z, size] of [
    [0, 1, 0.075],
    [1, 0, 0.055],
    [-1, 0, 0.055],
  ] as const) {
    pen.tube([x * 0.09, 0.42, z * 0.09], [x * 0.17, 0.42, z * 0.17], [size, size], 8, 'cream');
    pen.tube(
      [x * 0.17, 0.42, z * 0.17],
      [x * 0.21, 0.42, z * 0.21],
      [size * 1.15, size * 1.05],
      8,
      'steel',
      'steel',
    );
  }
}
