/** Gulls: a handful of them in one mesh, some riding the wind in circles and some on a perch. */

import { BufferAttribute, DynamicDrawUsage, type Mesh } from 'three';

import { type Paint, PlaceBuilder } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Step } from './scene.js';
import { ball, meshOf, type Origin } from './shapes.js';
import { playSound, sound } from './sounds.js';

/** The colours of a bird: its breast, the top of its wings, and their tips. */
export type Plumage = readonly [breast: Paint, back: Paint, tip: Paint];

const GULL: Plumage = Object.freeze([{ hex: 0xf7f8f6 }, { hex: 0x9aa6b0 }, { hex: 0x2c3138 }]);
const HEARD_M = 70;

export interface Flight {
  /** The middle of the circle, and how wide and how high it is flown. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
  /** Metres a second. Nought sits on its perch, facing `turn`. */
  readonly mps: number;
  readonly turn: number;
}

export interface Gulls {
  readonly mesh: Mesh;
  step(now: Readonly<Pick<Step, 'x' | 'z' | 'elapsedS' | 'deltaS' | 'night'>>): void;
}

/** One gull with its wings out flat, looking along +z. */
export function bird(b: PlaceBuilder, [breast, back, tip]: Plumage = GULL): void {
  ball(b, 0, 0, 0, [0.12, 0.11, 0.3], breast, 6, 4);
  ball(b, 0, 0.09, 0.27, [0.075, 0.075, 0.09], breast, 5, 4);
  b.triangle([-0.02, 0.08, 0.35], [0.02, 0.08, 0.35], [0, 0.06, 0.45], { hex: 0xf0b23a });
  b.triangle([-0.02, 0.08, 0.35], [0, 0.06, 0.45], [0.02, 0.08, 0.35], { hex: 0xf0b23a });
  b.triangle([-0.09, 0.02, -0.46], [0.09, 0.02, -0.46], [0, 0.02, -0.2], breast);
  b.triangle([0.09, 0.02, -0.46], [-0.09, 0.02, -0.46], [0, 0.02, -0.2], breast);
  for (const s of [-1, 1]) {
    // Both sides of each, for a wing is seen from above and from below.
    const wing = [
      [0, 0.32, 0.13, -0.14, back],
      [0.32, 0.6, 0.07, -0.16, tip],
    ] as const;
    for (const [from, to, front, rear, paint] of wing) {
      const [p, q] = [s * (0.08 + from), s * (0.08 + to)];
      b.quad([p, 0.04, rear], [q, 0.04, rear], [q, 0.04, front], [p, 0.04, front], paint);
      b.quad([q, 0.04, rear], [p, 0.04, rear], [p, 0.04, front], [q, 0.04, front], breast);
    }
  }
}

/** Two or three falling cries, thin and a little hoarse. */
const cry = (): Float32Array =>
  sound('gull', 1.1, () => {
    let phase = 0;
    return (t) => {
      const one = t % 0.36;
      const loud = Math.sin(Math.min(1, one / 0.26) * Math.PI) ** 0.7 * (1 - t * 0.6);
      phase += (1500 - one * 1700 + Math.sin(t * 160) * 60) / 22050;
      const saw = 2 * (phase % 1) - 1;
      return one < 0.26 ? loud * (Math.sin(phase * Math.PI * 2) * 0.55 + saw * 0.18) : 0;
    };
  });

export function createGulls(
  host: WorldHost,
  name: string,
  at: Origin,
  flights: readonly Flight[],
): Gulls {
  const b = new PlaceBuilder();
  for (let i = 0; i < flights.length; i += 1) bird(b);
  const geometry = b.build();
  const position = geometry.getAttribute('position');
  const flat = Float32Array.from(position.array);
  const each = position.count / Math.max(1, flights.length);
  if (position instanceof BufferAttribute) position.setUsage(DynamicDrawUsage);
  const mesh = meshOf(host, name, geometry, at);
  // They are all over the place, and never where they were built.
  mesh.frustumCulled = false;
  let cryS = 3;

  return {
    mesh,
    step(now): void {
      const out = position.array;
      flights.forEach((flight, i) => {
        const flies = flight.mps > 0;
        const angle = flies ? now.elapsedS * (flight.mps / flight.r) + flight.turn : 0;
        const x0 = flight.x + (flies ? Math.sin(angle) * flight.r : 0);
        const z0 = flight.z + (flies ? Math.cos(angle) * flight.r : 0);
        const y0 = flight.y + (flies ? Math.sin(angle * 1.7 + i) * 1.4 : 0);
        const heading = flies
          ? angle + Math.PI / 2
          : flight.turn + Math.sin(now.elapsedS * 0.4 + i) * 0.5;
        // A few beats, then a long glide.
        const beats = Math.max(0, Math.sin(now.elapsedS * 0.7 + i * 2.1));
        const flap = flies ? 0.25 + Math.sin(now.elapsedS * 9 + i) * 0.75 * beats : 0;
        const [s, c] = [Math.sin(heading), Math.cos(heading)];
        for (let k = i * each; k < (i + 1) * each; k += 1) {
          let x = flat[k * 3] ?? 0;
          let y = flat[k * 3 + 1] ?? 0;
          const z = flat[k * 3 + 2] ?? 0;
          const past = Math.abs(x) - 0.075;
          if (past > 0 && Math.abs(z) < 0.2) {
            if (flies) y += past * flap;
            else {
              // Folded: along the back.
              y += 0.03 - past * 0.12;
              x = Math.sign(x) * (0.08 + past * 0.06);
              const back = z - past * 0.5;
              out[k * 3] = x0 + x * c + back * s;
              out[k * 3 + 1] = y0 + y;
              out[k * 3 + 2] = z0 - x * s + back * c;
              continue;
            }
          }
          // It leans into its turn.
          if (flies) y += x * 0.35;
          out[k * 3] = x0 + x * c + z * s;
          out[k * 3 + 1] = y0 + y;
          out[k * 3 + 2] = z0 - x * s + z * c;
        }
      });
      position.needsUpdate = true;
      cryS -= now.deltaS;
      if (cryS > 0) return;
      cryS = 5 + ((now.elapsedS * 7.3) % 9);
      const away = Math.hypot(now.x - at.x, now.z - at.z);
      if (away < HEARD_M && !now.night) playSound(host.mixer, cry(), 0.09 * (1 - away / HEARD_M));
    },
  };
}
