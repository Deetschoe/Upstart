/**
 * What moves in St Mary's without anybody touching it: the light of the four windows, which goes
 * over the floor as the day does, and the glints that run through the rods over the altar.
 */

import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Vector3 } from 'three';

import type { Point } from '../../places/place-builder.js';
import { dice } from '../../places/sheet.js';
import { solarPosition } from '../../render/solar.js';
import { sunDirection } from '../../render/sky-state.js';
import { stainAt } from './mary-art.js';
import { MARY, roofAt } from './mary-plan.js';

const ROWS = 58;
const ACROSS = 4;
/** The sun never shines through more than two of the four at once. */
const PIECES = ROWS * ACROSS * 2;
const LOWEST_RAD = 0.07;
const FLOOR_Y = 0.012;
const REDRAW_MS = 60_000;

const ARMS = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;

interface Pane {
  readonly up: number;
  readonly high: number;
  readonly off: number;
  readonly wide: number;
  readonly hue: Color;
}

/** Brick under coloured light: the light wins, but it is still brick. */
const BRICK = new Color(0x7d3d30);

function panesOf(side: number): readonly Pane[] {
  const roll = dice(400 + side);
  const panes: Pane[] = [];
  const [low, wide] = [MARY.peak + 0.5, (MARY.wide - 0.3) * 2];
  for (let row = 0; row < ROWS; row += 1) {
    const share = row / ROWS;
    for (let i = 0; i < ACROSS; i += 1) {
      const hue = new Color(stainAt(side, share, roll));
      panes.push({
        up: low + (MARY.top - low) * share,
        high: ((MARY.top - low) / ROWS) * (0.72 + roll() * 0.2),
        off: ((i + 0.5) / ACROSS - 0.5) * wide + (roll() - 0.5) * 0.1,
        wide: (wide / ACROSS) * (0.68 + roll() * 0.2),
        hue: hue.multiplyScalar(1.15).lerp(BRICK, 0.16 + roll() * 0.18),
      });
    }
  }
  return panes;
}

export interface FloorLight {
  readonly geometry: BufferGeometry;
  /** Lays it where the sun of that moment throws it. */
  lay(skyMs: number): void;
}

/** `middle` is how far down the hall the church has its middle. */
export function createFloorLight(middle: number): FloorLight {
  const sides = [0, 1, 2, 3].map(panesOf);
  const positions = new Float32Array(PIECES * 18);
  const colours = new Float32Array(PIECES * 18);
  const normals = new Float32Array(PIECES * 18);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  const geometry = new BufferGeometry();
  const place = new BufferAttribute(positions, 3).setUsage(DynamicDrawUsage);
  const tint = new BufferAttribute(colours, 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', place);
  geometry.setAttribute('color', tint);
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setDrawRange(0, 0);
  const sun = new Vector3();
  let laidMs = NaN;
  const edge = MARY.half - 0.6;
  return {
    geometry,
    lay(skyMs): void {
      if (Math.abs(skyMs - laidMs) < REDRAW_MS) return;
      laidMs = skyMs;
      const { altitudeRad, azimuthRad } = solarPosition(skyMs);
      let count = 0;
      if (altitudeRad > LOWEST_RAD) {
        // A real winter sun would only reach the roof across. It keeps its way round the sky, and
        // is held high enough for the colours to come down to where people are.
        sunDirection(azimuthRad, 0.8 + altitudeRad * 0.45, sun);
        const [s, c] = [Math.sin(MARY.turnRad), Math.cos(MARY.turnRad)];
        const [sx, sz] = [sun.x * c - sun.z * s, sun.x * s + sun.z * c];
        ARMS.forEach(([ax, az], side) => {
          const facing = sx * ax + sz * az;
          if (facing < 0.06) return;
          for (const pane of sides[side] ?? []) {
            if (count >= PIECES) return;
            const corners = [
              [pane.off - pane.wide / 2, pane.up],
              [pane.off + pane.wide / 2, pane.up],
              [pane.off + pane.wide / 2, pane.up + pane.high],
              [pane.off - pane.wide / 2, pane.up + pane.high],
            ].map(([off = 0, up = 0]) => {
              const out = roofAt(up).arm;
              const falls = up / sun.y;
              return [ax * out + az * off - sx * falls, az * out - ax * off - sz * falls] as const;
            });
            if (corners.some(([x, z]) => Math.abs(x) > edge || Math.abs(z) > edge)) continue;
            // Thinner the flatter it comes through, and never the wrong side up.
            const [p, q, r, t] = corners;
            if (!p || !q || !r || !t) continue;
            const turn = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
            const order = turn < 0 ? [p, q, r, p, r, t] : [p, r, q, p, t, r];
            const loud = 0.7 + 0.5 * Math.min(1, facing * 1.6);
            order.forEach(([x, z], k) => {
              const n = (count * 6 + k) * 3;
              positions.set([x, FLOOR_Y, middle + z], n);
              colours.set([pane.hue.r * loud, pane.hue.g * loud, pane.hue.b * loud], n);
            });
            count += 1;
          }
        });
      }
      geometry.setDrawRange(0, count * 6);
      place.needsUpdate = tint.needsUpdate = true;
    },
  };
}

export interface Glints {
  readonly geometry: BufferGeometry;
  /** `stir` is how hard they have been set ringing, from 0 to 1. */
  step(elapsedS: number, stir: number): void;
}

/** Four-cornered sparks that open and close on the rods, seen from the front and the back. */
export function createGlints(at: readonly Point[]): Glints {
  const roll = dice(71);
  const phases = at.map(() => [roll() * 6.3, 0.5 + roll() * 0.9] as const);
  const positions = new Float32Array(at.length * 36);
  const colours = new Float32Array(at.length * 36).fill(1.9);
  const normals = new Float32Array(at.length * 36);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  const geometry = new BufferGeometry();
  const place = new BufferAttribute(positions, 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', place);
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  return {
    geometry,
    step(elapsedS, stir): void {
      at.forEach(([x, y, z], i) => {
        const [phase, pace] = phases[i] ?? [0, 1];
        const wave = Math.max(0, Math.sin(elapsedS * pace * (1 + stir) + phase));
        const r = 0.13 * wave ** (14 - stir * 10) * (1 + stir * 0.5);
        const [w, h] = [r * 0.28, r];
        let n = i * 36;
        // An upright sliver and a level one, from both sides.
        for (const [a, b] of [
          [w, h],
          [h, w],
        ] as const) {
          for (const way of [1, -1]) {
            positions.set([x - a * way, y, z, x, y - b, z, x + a * way, y, z], n);
            // The upper half of a sliver is left out of one side and the lower of the other.
            if (way < 0) positions.set([x + a, y, z, x, y - b, z, x - a, y, z], n);
            else positions.set([x - a, y, z, x + a, y, z, x, y + b, z], n);
            n += 9;
          }
        }
      });
      place.needsUpdate = true;
    },
  };
}
