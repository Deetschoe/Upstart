/** The ride: a small panelled cabin, a folding gate, and the inside of the tower going by. */

import { PlaceBuilder, type Paint } from '../../places/place-builder.js';
import type { Building, Hall, SightHost } from '../scene.js';
import { meshesOf, strut, type Origin } from '../shapes.js';
import { noise, playSound, sound } from '../sounds.js';
import { COIT_ART } from './coit-art.js';

const RIDE_S = 4.8;
/** The gate runs shut in this, and open again at the end. */
const GATE_S = 0.8;
const HALF = 1.15;
const DEEP = 1.9;
const HIGH = 2.45;
const OPEN = 0.72;
/** The shaft is drawn once over this height and starts again. */
const FLOOR_M = 3;
const WOOD: Paint = Object.freeze({ region: 'wood', hex: 0x9a6a40 });
const BRASS: Paint = Object.freeze({ hex: 0xc99a3f });

/** Gate, motor, gate and the bell, in one piece, so that they can never fall apart. */
const rideSound = (): Float32Array =>
  sound('coit-lift', RIDE_S, () => {
    const [rattle, air] = [noise(0.1), noise(0.93)];
    return (t) => {
      const shut = t < GATE_S || (t > RIDE_S - GATE_S - 0.25 && t < RIDE_S - 0.25);
      const beat = Math.max(0, Math.sin(t * Math.PI * 2 * 21)) ** 6;
      const run = Math.min(1, Math.max(0, (t - 0.7) * 2), Math.max(0, (RIDE_S - 1.1 - t) * 2));
      const hum =
        Math.sin(t * 2 * Math.PI * (58 + 26 * run)) * 0.16 +
        Math.sin(t * 2 * Math.PI * (116 + 52 * run) + 0.4) * 0.07;
      const since = t - (RIDE_S - 1.05);
      const bell =
        since > 0
          ? (Math.sin(since * 2 * Math.PI * 1318) + 0.5 * Math.sin(since * 2 * Math.PI * 2637)) *
            Math.exp(-since * 5) *
            0.22
          : 0;
      return (shut ? rattle() * beat * 0.4 : 0) + run * (hum + air() * 0.5) + bell;
    };
  });

const smooth = (t: number): number => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

export function* coitLift(
  { host }: SightHost,
  at: Origin,
  isGoingUp: () => boolean,
  arrive: () => void,
): Building<Hall> {
  // The camera stands at nought with its back to the wall and looks towards +z.
  const cabin = new PlaceBuilder(([, y], [, ny], out) => {
    const level = 0.62 + Math.min(1, Math.max(0, y) / HIGH) * 0.4 + (ny < -0.5 ? 0.1 : 0);
    out.r = level * 1.08;
    out.g = level;
    out.b = level * 0.82;
  });
  const front = DEEP;
  for (const side of [-1, 1]) {
    cabin.at(side * HALF, 0, DEEP / 2, (-side * Math.PI) / 2, () => {
      cabin.tiledPanel(0, 0, 0, DEEP, HIGH, 0.95, WOOD);
      cabin.box(0, 0.95, 0.06, DEEP, 0.06, 0.05, BRASS);
      cabin.box(0, 0, 0.02, DEEP, 0.16, 0.04, BRASS);
    });
    const [x0, x1] = side < 0 ? [-HALF, -OPEN] : [OPEN, HALF];
    // Seen from inside, towards the gate: its face is the one towards -z.
    cabin.quad([x1, 0, front], [x0, 0, front], [x0, HIGH, front], [x1, HIGH, front], WOOD);
    cabin.box(side * OPEN, 0, front, 0.08, 2.12, 0.1, BRASS);
  }
  cabin.quad(
    [OPEN, 2.1, front],
    [-OPEN, 2.1, front],
    [-OPEN, HIGH, front],
    [OPEN, HIGH, front],
    WOOD,
  );
  cabin.tiledFloor(0, 0, DEEP / 2, HALF * 2, DEEP, 1.1, { uv: COIT_ART.floor });
  cabin.tiledFloor(0, HIGH, DEEP / 2, HALF * 2, DEEP, 1.1, { hex: 0xd9c08d }, 'down');
  cabin.tin(
    0,
    HIGH - 0.12,
    0.95,
    0.26,
    0.3,
    0.12,
    { hex: 0xffe6b4, glow: 1.8 },
    {
      sides: 12,
      under: { hex: 0xffe6b4, glow: 1.8 },
    },
  );
  cabin.at(0, 2.13, front - 0.02, Math.PI, () => {
    cabin.panel(0, 0, 0, 0.3, 0.3, { uv: COIT_ART.dial, glow: 1.2 });
  });
  cabin.box(0.93, 1.05, front - 0.05, 0.12, 0.34, 0.05, BRASS);
  yield;

  const shaft = new PlaceBuilder();
  for (let i = -2; i < 4; i += 1) {
    const y = i * FLOOR_M;
    shaft.at(0, y, front + 0.55, Math.PI, () => {
      shaft.quad([-1.6, 0, 0], [1.6, 0, 0], [1.6, FLOOR_M, 0], [-1.6, FLOOR_M, 0], {
        uv: COIT_ART.shaft,
        hex: 0x8d8578,
      });
      shaft.box(0, 0, 0.1, 3.2, 0.34, 0.2, { hex: 0x5c554b });
      shaft.box(-0.45, 1.75, 0.05, 0.2, 0.14, 0.1, { hex: 0xffdc9a, glow: 1.9 });
      for (const x of [-0.62, 0.62]) shaft.box(x, 0, 0.12, 0.07, FLOOR_M, 0.07, { hex: 0x3c3832 });
    });
  }
  const gate = new PlaceBuilder();
  // Drawn shut, its fixed side at nought: squeezed along x it is a folded one.
  const [wide, high, cells] = [OPEN * 2, 2.06, 7];
  for (let i = 0; i <= cells; i += 1)
    gate.box((i / cells) * wide, 0.02, 0, 0.024, high, 0.03, { hex: 0xa8854a });
  for (let i = 0; i < cells; i += 1) {
    const [x0, x1] = [(i / cells) * wide, ((i + 1) / cells) * wide];
    for (let k = 0; k < 5; k += 1) {
      const [y0, y1] = [0.12 + k * 0.38, 0.5 + k * 0.38];
      strut(gate, [x0, y0, 0.012], [x1, y1, 0.012], 0.016, { hex: 0x8c6c38 });
      strut(gate, [x0, y1, -0.012], [x1, y0, -0.012], 0.016, { hex: 0x8c6c38 });
    }
  }
  const needle = new PlaceBuilder();
  needle.box(0, -0.01, 0, 0.012, 0.105, 0.008, { hex: 0x8a2a1c, glow: 1.1 });
  yield;
  const made = {
    cabin: meshesOf(host, 'sight-coit-cabin', cabin.finish(), at),
    shaft: meshesOf(host, 'sight-coit-shaft', shaft.finish(), at),
    gate: meshesOf(host, 'sight-coit-gate', gate.finish(), {
      x: at.x - OPEN,
      y: at.y,
      z: at.z + front - 0.06,
    }),
    needle: meshesOf(host, 'sight-coit-needle', needle.finish(), {
      x: at.x,
      y: at.y + 2.13 + 0.127,
      z: at.z + front - 0.05,
    }),
  };
  let atS = -1;
  let hasArrived = false;
  return {
    meshes: Object.values(made).flat(),
    light: { sky: 2.4, sun: 0.4 },
    farM: 40,
    room: {
      id: 'coit-lift',
      floorAt: () => at.y,
      blockers: [],
      armClear: () => 1,
    },
    exits: [],
    inSeat: true,
    busy: true,
    step(now): void {
      if (atS < 0) {
        atS = 0;
        hasArrived = false;
        playSound(host.mixer, rideSound(), 0.75);
      }
      atS += now.deltaS;
      const up = isGoingUp();
      const t = Math.min(1, Math.max(0, (atS - GATE_S) / (RIDE_S - GATE_S * 2 - 0.3)));
      const ease = smooth(t);
      const height = (up ? ease : 1 - ease) * FLOOR_M * 14;
      for (const mesh of made.shaft) mesh.position.y = at.y - (height % FLOOR_M);
      const shut = Math.min(smooth(atS / GATE_S), smooth((RIDE_S - 0.2 - atS) / GATE_S));
      for (const mesh of made.gate) mesh.scale.x = 0.14 + shut * 0.86;
      for (const mesh of made.needle)
        mesh.rotation.z = Math.PI / 2 - (up ? ease : 1 - ease) * Math.PI;
      const shake = t > 0 && t < 1 ? Math.sin(atS * 41) * 0.0035 : 0;
      now.camera.position.set(at.x, at.y + 1.62 + shake, at.z + 0.18);
      now.camera.lookAt(at.x + shake, at.y + 1.55 + shake, at.z + 3);
      if (atS > RIDE_S - 0.25 && !hasArrived) {
        hasArrived = true;
        arrive();
      }
    },
    leave(): void {
      atS = -1;
    },
  };
}
