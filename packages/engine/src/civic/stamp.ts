/** The stamp on the desk: off its pad, down on the paper, and the paper goes home with you. */

import { Mesh, type Material } from 'three';

import { PlaceBuilder, type Paint } from '../places/place-builder.js';
import { DESK, MIDDLE_M } from './hall-plan.js';

const HITS_S = 0.46;
const LIFTS_S = 0.62;
const RESTS_S = 1;
const TAKEN_S = 1.05;
const GONE_S = 1.95;
const NEXT_S = 2.35;

/** From the middle of the hall, on top of the leather. */
const PAPER = Object.freeze({ x: DESK.x - 0.1, z: DESK.z - 0.5 });
const PAD = Object.freeze({ x: DESK.x - 0.08, z: DESK.z - 0.1 });
const TOP = DESK.top + 0.006;
const PAD_TOP = DESK.top + 0.042;
const HEAP_Z = DESK.z + 1.1;

const RED: Paint = Object.freeze({ hex: 0xb4262c });
const INK: Paint = Object.freeze({ hex: 0x6f6a63 });
const SHEET: Paint = Object.freeze({ hex: 0xfbf6ea });

export type StampMoment = 'hit' | 'taken' | 'next';

export interface Stamp {
  readonly meshes: readonly Mesh[];
  readonly isBusy: boolean;
  press(): void;
  /**
   * @param to Where the paper goes when it is done, from the middle of the hall.
   * @param on Told of the moments that make a sound.
   */
  update(
    deltaS: number,
    to: { readonly x: number; readonly y: number; readonly z: number },
    on: (moment: StampMoment) => void,
  ): void;
  dispose(): void;
}

const ease = (t: number): number => t * t * (3 - 2 * t);
const part = (atS: number, fromS: number, toS: number): number =>
  Math.min(1, Math.max(0, (atS - fromS) / (toS - fromS)));

/** A form, read from the front of the desk, which is the side of -x. */
function form(b: PlaceBuilder, isStamped: boolean): void {
  b.at(0, 0, 0, -Math.PI / 2, () => {
    b.box(0, 0, 0, 0.27, 0.005, 0.37, SHEET);
    const flat = (x: number, z: number, w: number, d: number, paint: Paint, y = 0.0075): void => {
      b.quad(
        [x - w / 2, y, z + d / 2],
        [x + w / 2, y, z + d / 2],
        [x + w / 2, y, z - d / 2],
        [x - w / 2, y, z - d / 2],
        paint,
      );
    };
    flat(0, -0.145, 0.15, 0.02, { hex: 0x1f3a68 });
    for (let line = 0; line < 6; line += 1) {
      flat(
        line % 3 === 2 ? -0.03 : 0,
        -0.1 + line * 0.026,
        line % 3 === 2 ? 0.15 : 0.21,
        0.006,
        INK,
      );
    }
    if (!isStamped) return;
    // A seal: a ring with teeth, and the dome in it.
    b.at(0.035, 0, 0.095, -0.22, () => {
      const y = 0.0095;
      const sides = 20;
      for (let i = 0; i < sides; i += 1) {
        const [a0, a1] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
        const spot = (angle: number, r: number): [number, number, number] => [
          Math.cos(angle) * r,
          y,
          Math.sin(angle) * r,
        ];
        b.quad(spot(a1, 0.057), spot(a0, 0.057), spot(a0, 0.068), spot(a1, 0.068), RED);
      }
      flat(0, 0.026, 0.07, 0.008, RED, y);
      for (let i = -2; i <= 2; i += 1) flat(i * 0.014, 0.012, 0.006, 0.018, RED, y);
      flat(0, 0, 0.06, 0.005, RED, y);
      for (let i = 0; i < 6; i += 1) {
        const [a0, a1] = [(i / 6) * Math.PI, ((i + 1) / 6) * Math.PI];
        b.triangle(
          [0, y, -0.004],
          [Math.cos(a0) * 0.024, y, -0.004 - Math.sin(a0) * 0.026],
          [Math.cos(a1) * 0.024, y, -0.004 - Math.sin(a1) * 0.026],
          RED,
        );
      }
      flat(0, -0.036, 0.004, 0.016, RED, y);
    });
  });
}

function block(b: PlaceBuilder): void {
  const wood: Paint = { hex: 0x5b2f1c };
  b.box(0, 0, 0, 0.13, 0.012, 0.13, RED);
  b.box(0, 0.012, 0, 0.14, 0.035, 0.14, wood);
  b.tin(0, 0.047, 0, 0.032, 0.02, 0.05, wood, { sides: 8 });
  b.tin(0, 0.097, 0, 0.022, 0.036, 0.045, { hex: 0x7a4327 }, { sides: 8 });
  b.tin(0, 0.142, 0, 0.036, 0.018, 0.022, { hex: 0x8f5534 }, { sides: 8, top: { hex: 0x8f5534 } });
}

/** @param origin The street door of the hall, in the world, which everything here is counted from. */
export function createStamp(
  material: Material,
  origin: { readonly x: number; readonly y: number; readonly z: number },
): Stamp {
  const base = { x: origin.x, y: origin.y, z: origin.z + MIDDLE_M };
  const make = (name: string, build: (b: PlaceBuilder) => void): Mesh => {
    const b = new PlaceBuilder();
    build(b);
    const mesh = new Mesh(b.build(), material);
    mesh.name = name;
    return mesh;
  };
  const blank = make('hall-paper', (b) => {
    form(b, false);
  });
  const stamped = make('hall-paper-stamped', (b) => {
    form(b, true);
  });
  const stamp = make('hall-stamp', block);
  const meshes = [blank, stamped, stamp];
  let atS = Number.POSITIVE_INFINITY;

  function pose(to: { readonly x: number; readonly y: number; readonly z: number }): void {
    const s = Number.isFinite(atS) ? atS : NEXT_S;
    // Up off the pad and over, down hard, and back at leisure.
    const over = s < LIFTS_S ? ease(part(s, 0.05, 0.34)) : 1 - ease(part(s, LIFTS_S, RESTS_S));
    const down = s < LIFTS_S ? part(s, 0.36, HITS_S) ** 3 : 1;
    const lift =
      s < LIFTS_S ? Math.sin(Math.min(1, s / 0.34) * Math.PI * 0.5) * 0.26 * (1 - down) : 0;
    const back = s > LIFTS_S ? Math.sin(part(s, LIFTS_S, RESTS_S) * Math.PI) * 0.16 : 0;
    stamp.position.set(
      base.x + PAD.x + (PAPER.x - 0.09 - PAD.x) * over,
      base.y + PAD_TOP + (TOP + 0.005 - PAD_TOP) * over + lift + back,
      base.z + PAD.z + (PAPER.z + 0.035 - PAD.z) * over,
    );
    stamp.rotation.set(
      0,
      0.2 * over,
      0.35 * Math.sin(Math.min(1, s / 0.34) * Math.PI) * (s < 0.34 ? 1 : 0),
    );

    stamp.visible = true;
    const isOut = s >= HITS_S && s < GONE_S;
    stamped.visible = isOut;
    const away = ease(part(s, TAKEN_S, GONE_S));
    stamped.position.set(
      base.x + PAPER.x + (to.x - PAPER.x) * away,
      base.y + TOP + (to.y - TOP) * away + Math.sin(away * Math.PI) * 0.28,
      base.z + PAPER.z + (to.z - PAPER.z) * away,
    );
    // It turns to be read on its way, and is folded into a pocket at the end.
    stamped.rotation.set(0, 0, Math.sin(Math.min(1, away * 1.6) * Math.PI * 0.5) * 1.15);
    stamped.scale.setScalar(1 - 0.75 * part(away, 0.72, 1));

    blank.visible = s < HITS_S || s >= GONE_S;
    const next = s < HITS_S ? 1 : ease(part(s, GONE_S, NEXT_S));
    blank.position.set(
      base.x + PAPER.x,
      base.y + TOP + Math.sin(next * Math.PI) * 0.08,
      base.z + HEAP_Z + (PAPER.z - HEAP_Z) * next,
    );
  }
  pose({ x: 0, y: 0, z: 0 });

  return {
    meshes,
    get isBusy() {
      return Number.isFinite(atS);
    },
    press(): void {
      if (!Number.isFinite(atS)) atS = 0;
    },
    update(deltaS, to, on): void {
      if (!Number.isFinite(atS)) {
        // It may have been out of sight in the meantime.
        if (!stamp.visible) pose(to);
        return;
      }
      if (deltaS <= 0) return;
      const before = atS;
      atS += deltaS;
      const passed = (moment: number): boolean => before < moment && atS >= moment;
      if (passed(HITS_S)) on('hit');
      if (passed(TAKEN_S)) on('taken');
      if (passed(GONE_S)) on('next');
      if (atS >= NEXT_S) atS = Number.POSITIVE_INFINITY;
      pose(to);
    },
    dispose(): void {
      for (const mesh of meshes) mesh.geometry.dispose();
    },
  };
}
