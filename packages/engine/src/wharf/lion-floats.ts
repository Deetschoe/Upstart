/** The floats of K-Dock: one mesh that rocks with whoever is on it, and the piles between them. */

import { type BufferAttribute, DynamicDrawUsage, type Mesh } from 'three';

import { PlaceBuilder, type Paint } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { writeFlat } from '../sights/letters.js';
import { meshOf, strut, type Origin } from '../sights/shapes.js';
import type { Raft } from './lion-mind.js';
import { FLOAT, FLOATS, WATER_Y } from './wharf-plan.js';

const BOARD = [0xc8bda9, 0xb1a591, 0xd8cebb, 0xbdb19c, 0xa39785] as const;
const BOARDS = 9;
const EDGE: Paint = Object.freeze({ hex: 0x6e5d4c });
const TAR: Paint = Object.freeze({ hex: 0x2c2723 });
const PILE: Paint = Object.freeze({ hex: 0x51453a });
/** The float with the sign that says where one is, for the photographs. */
export const NAMED = 15;

/** One float, its boards at nought, z along it. */
function float(b: PlaceBuilder, i: number): void {
  const [hw, hl] = [FLOAT.wide / 2, FLOAT.long / 2];
  // Across it, every one weathered in its own way.
  const each = FLOAT.long / BOARDS;
  for (let k = 0; k < BOARDS; k += 1) {
    const [z0, z1] = [k * each - hl, (k + 1) * each - hl - 0.035];
    const y = ((k * 7 + i * 3) % 4) * 0.004;
    b.quad([-hw, y, z1], [hw, y, z1], [hw, y, z0], [-hw, y, z0], {
      hex: BOARD[(k * 3 + i * 2 + ((k * i) % 3)) % BOARD.length] ?? BOARD[0],
    });
  }
  b.quad([-hw, -0.03, hl], [hw, -0.03, hl], [hw, -0.03, -hl], [-hw, -0.03, -hl], TAR);
  const deep = FLOAT.y + 0.45;
  for (const s of [-1, 1]) {
    b.box(s * (hw + 0.03), -0.17, 0, 0.1, 0.2, FLOAT.long + 0.1, EDGE);
    b.at(s * hw, -deep, 0, (s * Math.PI) / 2, () => {
      b.panel(0, 0, -0.06, FLOAT.long, deep, TAR);
    });
    b.at(0, -deep, s * hl, s > 0 ? 0 : Math.PI, () => {
      b.panel(0, 0, 0, FLOAT.wide, deep, TAR);
      b.panel(0, deep - 0.19, 0.03, FLOAT.wide, 0.2, EDGE);
    });
  }
}

/** Which way the sign has to look to be read from the rail. */
const SIGN_YAW = 2.5;

/** A board on two legs with the name of the pier on either side, blue on white. */
function sign(b: PlaceBuilder): void {
  const wood: Paint = { hex: 0x8b6b48 };
  for (const x of [-1.37, 1.37]) b.box(x, 0, 0, 0.12, 2.1, 0.12, wood);
  b.box(0, 1.02, 0, 2.62, 0.86, 0.06, { hex: 0x1d3f97 });
  b.box(0, 1.08, 0, 2.5, 0.74, 0.1, { hex: 0xf4f4ef });
  for (const back of [0, Math.PI]) {
    b.at(0, 1.25, 0, back, () => {
      b.at(0, 0, 0.062, 0, () => {
        writeFlat(b, 'PIER 39', 0.4, 0.075, { hex: 0x1d3f97 });
      });
    });
  }
}

export interface Floats {
  readonly mesh: Mesh;
  step(rafts: readonly Raft[]): void;
}

export function createFloats(host: WorldHost, name: string, at: Origin): Floats {
  const b = new PlaceBuilder();
  const ends: number[] = [];
  FLOATS.forEach((_, i) => {
    float(b, i);
    if (i === NAMED) {
      b.at(0, 0, -2.3, SIGN_YAW, () => {
        sign(b);
      });
    }
    ends.push(b.triangles * 3);
  });
  const geometry = b.build();
  const position = geometry.getAttribute('position') as BufferAttribute;
  position.setUsage(DynamicDrawUsage);
  const flat = Float32Array.from(position.array);
  const mesh = meshOf(host, name, geometry, at);
  mesh.receiveShadow = true;
  if (geometry.boundingSphere !== null) geometry.boundingSphere.radius = 60;

  return {
    mesh,
    step(rafts): void {
      const out = position.array;
      let from = 0;
      rafts.forEach((raft, i) => {
        const [s, c] = [Math.sin(raft.yaw), Math.cos(raft.yaw)];
        const [ox, oy, oz] = [raft.x - at.x, FLOAT.y - raft.sink - at.y, raft.z - at.z];
        const to = ends[i] ?? from;
        for (let k = from * 3; k < to * 3; k += 3) {
          const x = flat[k] ?? 0;
          const y = flat[k + 1] ?? 0;
          const z = flat[k + 2] ?? 0;
          out[k] = ox + x * c + z * s;
          out[k + 1] = oy + y + z * raft.tiltLong + x * raft.tiltWide;
          out[k + 2] = oz - x * s + z * c;
        }
        from = to;
      });
      position.needsUpdate = true;
    },
  };
}

/** What stands still between them: tall timbers, white with what the gulls leave. */
export function addPiles(b: PlaceBuilder, at: Origin): void {
  FLOATS.forEach(([x, z, yaw], i) => {
    // None in front of the sign either.
    if (i % 3 === 2 || i === NAMED) return;
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    const [u, v] = [i % 2 === 0 ? 2.1 : -2.3, FLOAT.wide / 2 + 0.33];
    const [px, pz] = [x + u * s + v * c - at.x, z + u * c - v * s - at.z];
    const high = 3.6 + ((i * 7) % 5) * 0.55;
    const foot = WATER_Y - 1 - at.y;
    b.tin(px, foot, pz, 0.2, 0.17, high, PILE, { sides: 5, top: { hex: 0xe8e6dc } });
    b.tin(
      px,
      foot + high - 0.35,
      pz,
      0.185,
      0.18,
      0.34,
      { hex: 0xcfcabd },
      { sides: 5, top: null },
    );
    strut(b, [px, foot + 1.35, pz], [px - v * c * 0.2, foot + 1.35, pz + v * s * 0.2], 0.07, TAR);
  });
}
