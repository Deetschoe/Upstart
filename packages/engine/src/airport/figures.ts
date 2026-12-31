/**
 * People who are put where the timetable has them, frame by frame: out of a plane in a line, round
 * a carousel, under a wing with two wands. The wharf's crowd lives by itself; these are told.
 *
 * One mesh for everybody in a set, whose corners are turned about their joints here.
 */

import { type BufferAttribute, DynamicDrawUsage, type Mesh } from 'three';

import { createExtra, offerExtras, type ExtraDoing, type ExtraPlace } from '../people/extras.js';
import { PlaceBuilder } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { meshOf, type Origin } from '../sights/shapes.js';
import { buildVisitor, JOINTS, PART, PARTS, type Looks } from '../wharf/folk.js';

/** What the arms are up to. */
export type Bearing = 'free' | 'pull' | 'wave' | 'lift' | 'hold' | 'point';

export interface Stance {
  readonly x: number;
  /** The floor under them. */
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  /** How far somebody has walked, or `null` for whoever stands. */
  readonly walkedM: number | null;
  readonly bearing?: Bearing;
  readonly mps?: number;
  /** Whether the suitcase of whoever has one is with them. It is unless this says otherwise. */
  readonly hasCase?: boolean;
}

export interface FigureLooks {
  readonly wears?: Looks['wears'];
  readonly size?: number;
  /** A suitcase on wheels behind them, in this colour. */
  readonly trolley?: number;
  /** Bands of light round a waistcoat. */
  readonly isRamp?: boolean;
  readonly place?: ExtraPlace;
  /** Whoever works here has left the backpack at home. */
  readonly isStaff?: boolean;
}

export interface Figures {
  readonly mesh: Mesh;
  readonly count: number;
  /** Begin with nobody there. */
  clear(): void;
  put(n: number, at: Stance, elapsedS: number): void;
  /** Hands over what was put. */
  show(): void;
}

interface Figure {
  readonly from: number;
  readonly ends: readonly number[];
  readonly size: number;
  readonly beat: number;
}

const STRIDE_M = 0.72;

export function createFigures(
  host: WorldHost,
  name: string,
  at: Origin,
  looks: readonly FigureLooks[],
  seed = 71,
): Figures {
  const roll = dice(seed);
  const b = new PlaceBuilder();
  const extras: ReturnType<typeof createExtra>[] = [];
  const all: Figure[] = looks.map(({ wears, size: tall, trolley, isRamp, place, isStaff }) => {
    const from = b.triangles * 3;
    const ends: number[] = [];
    const size = tall ?? 0.94 + roll() * 0.12;
    const clothes = buildVisitor(
      b,
      roll,
      { size, hasPhone: false, isSeated: false, ...(wears === undefined ? {} : { wears }) },
      (part) => {
        if (part === PART.body && isRamp === true) {
          for (const y of [1.02, 1.24])
            b.tin(0, y * size, 0, 0.2 * size, 0.2 * size, 0.045 * size, { hex: 0xf4f4ea }, { sides: 6, top: null });
        }
        if (part === PART.armR && isRamp === true)
          b.box(-0.23 * size, 0.42 * size, 0.03 * size, 0.045, 0.36 * size, 0.045, { hex: 0xff7a2a });
        if (part === PART.armL && isRamp === true)
          b.box(0.23 * size, 0.42 * size, 0.03 * size, 0.045, 0.36 * size, 0.045, { hex: 0xff7a2a });
        ends.push(b.triangles * 3);
      },
    );
    // The case comes along behind, and is a part that never turns.
    if (trolley !== undefined) {
      b.box(-0.3, 0.07, -0.62, 0.36, 0.56, 0.24, { hex: trolley });
      b.box(-0.3, 0.63, -0.55, 0.2, 0.3, 0.025, { hex: 0x33383d });
      for (const x of [-0.43, -0.17]) b.box(x, 0, -0.62, 0.04, 0.08, 0.08, { hex: 0x23282e });
    }
    ends.push(b.triangles * 3);
    extras.push(
      createExtra({ clothes: isRamp === true || isStaff === true ? { ...clothes, hasPack: false } : clothes, place: place ?? 'airport', isChild: false, isSeated: false, doing: 'stand', size }),
    );
    return { from, ends, size, beat: roll() * 20 };
  }); // prettier-ignore
  const geometry = b.build();
  const position = geometry.getAttribute('position') as BufferAttribute;
  position.setUsage(DynamicDrawUsage);
  const flat = Float32Array.from(position.array);
  const out = position.array;
  const mesh = meshOf(host, name, geometry, at);
  mesh.castShadow = true;
  // They are wherever they are sent.
  mesh.frustumCulled = false;
  geometry.addEventListener('dispose', offerExtras(extras));
  const index = geometry.getIndex();
  const here = new Set<number>();
  let drawn = 'nobody';
  const turns = new Float32Array(PARTS);

  function turn(one: Figure, stance: Stance, elapsedS: number): void {
    const t = elapsedS + one.beat;
    const walks = stance.walkedM !== null;
    const swing = Math.sin(((stance.walkedM ?? 0) / (STRIDE_M * one.size)) * Math.PI) * (walks ? 0.52 : 0);
    turns[PART.body] = Math.sin(t * 0.9) * 0.012 + (walks ? 0.03 : 0);
    turns[PART.head] = walks ? 0 : Math.sin(t * 0.5) * 0.06;
    turns[PART.armL] = -swing;
    turns[PART.armR] = swing;
    turns[PART.legL] = swing;
    turns[PART.legR] = -swing;
    switch (stance.bearing ?? 'free') {
      case 'pull':
        turns[PART.armR] = 0.5;
        break;
      case 'wave': {
        // Both wands up and back: come on, come on.
        const beat = -2.55 + Math.sin(t * 3.4) * 0.62;
        turns[PART.armL] = beat;
        turns[PART.armR] = beat;
        break;
      }
      case 'lift': {
        const lift = Math.sin(t * 1.9);
        turns[PART.body] = 0.18 + lift * 0.2;
        turns[PART.armL] = -0.95 - lift * 0.35;
        turns[PART.armR] = -0.95 - lift * 0.35;
        break;
      }
      case 'hold':
        turns[PART.armL] = -1.05;
        turns[PART.armR] = -1.05;
        break;
      case 'point':
        turns[PART.armR] = -1.5 + Math.sin(t * 1.2) * 0.1;
        break;
      case 'free':
    }
  }

  return {
    mesh,
    count: all.length,
    clear() {
      here.clear();
      position.clearUpdateRanges();
      for (const extra of extras) extra.isShown = false;
    },
    put(n, stance, elapsedS) {
      const one = all[n];
      const extra = extras[n];
      if (one === undefined || extra === undefined) return;
      const doing: ExtraDoing = stance.walkedM === null ? 'stand' : 'walk';
      // Whoever is being talked to stays where they are, and catches up after.
      if (!extra.isHeld) {
        turn(one, stance, elapsedS);
        extra.x = stance.x;
        extra.y = stance.y;
        extra.z = stance.z;
        extra.floor = stance.y;
        extra.yaw = stance.yaw;
        extra.doing = doing;
        extra.mps = stance.walkedM === null ? 0 : (stance.mps ?? 1.2);
        turns.forEach((by, part) => (extra.swing[part] = -by));
      }
      extra.isShown = true;
      if (extra.isPlayed) return;
      here.add(n);
      if (extra.isHeld) return;
      const [ox, oy, oz] = [stance.x - at.x, stance.y - at.y, stance.z - at.z];
      const [s, c] = [Math.sin(stance.yaw), Math.cos(stance.yaw)];
      const [bs, bc] = [Math.sin(turns[0] ?? 0), Math.cos(turns[0] ?? 0)];
      const hip = (JOINTS[0]?.[1] ?? 0) * one.size;
      let k = one.from;
      for (let part = 0; part <= PARTS; part += 1) {
        const end = one.ends[part] ?? k;
        const jy = (JOINTS[part]?.[1] ?? 0) * one.size;
        const by = part < PARTS ? (turns[part] ?? 0) : 0;
        const [ps, pc] = [Math.sin(by), Math.cos(by)];
        const isCarried = part > 0 && part < 4;
        // Left at home: every corner of it in one place.
        if (part === PARTS && stance.hasCase === false) {
          for (; k < end; k += 1) out.set([ox, oy, oz], k * 3);
          break;
        }
        for (; k < end; k += 1) {
          const x = flat[k * 3] ?? 0;
          const y0 = (flat[k * 3 + 1] ?? 0) - jy;
          const z0 = flat[k * 3 + 2] ?? 0;
          let y = jy + y0 * pc - z0 * ps;
          let z = z0 * pc + y0 * ps;
          if (isCarried) {
            const over = y - hip;
            y = hip + over * bc - z * bs;
            z = z * bc + over * bs;
          }
          out[k * 3] = ox + x * c + z * s;
          out[k * 3 + 1] = oy + y;
          out[k * 3 + 2] = oz - x * s + z * c;
        }
      }
      position.addUpdateRange(one.from * 3, (k - one.from) * 3);
    },
    show() {
      mesh.visible = here.size > 0;
      if (here.size > 0) position.needsUpdate = true;
      const word = [...here].join();
      if (word === drawn || index === null) return;
      drawn = word;
      let n = 0;
      for (const who of here) {
        const one = all[who];
        if (one === undefined) continue;
        const end = one.ends.at(-1) ?? one.from;
        for (let k = one.from; k < end; k += 1) index.array[n++] = k;
      }
      geometry.setDrawRange(0, n);
      index.needsUpdate = true;
    },
  };
} // prettier-ignore
