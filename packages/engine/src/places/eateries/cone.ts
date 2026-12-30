/**
 * Eating an ice cream while walking about with it: up to the mouth, a lick, down again, and
 * less of it every time. One small mesh, there only while there is any left.
 */

import type { BufferGeometry, Mesh } from 'three';

import type { HandsAt } from '../../character/hand-pose.js';
import type { WorldFrame, WorldHost } from '../../runtime/world-layer.js';
import { ball, lathe, meshOf, strut } from '../../sights/shapes.js';
import { PlaceBuilder, type Point } from '../place-builder.js';
import type { Flavour, Scoop, Vessel } from './flavours.js';
import { scoopOf } from './flavours.js';
import { toned } from './food.js';

const LICKS = 7;
const LICK_S = 1.7;
/** Of the time of a lick: up to the mouth, and there. */
const UP = 0.3;
const THERE = 0.62;
/** From the feet. To the right, or the camera behind sees only a back. */
const HELD = Object.freeze({ rightM: 0.3, upM: 1.16, aheadM: 0.34 });
const MOUTH = Object.freeze({ rightM: 0.1, upM: 1.42, aheadM: 0.24 });
/** The hand is round the cone, this far under its mouth. */
const GRIP_M = 0.045;
const CONE_M = 0.15;

/** With its mouth at nought. `left` goes from 1 to 0. */
export function serving(
  b: PlaceBuilder,
  vessel: Vessel,
  { scoop, swirl }: Flavour,
  left: number,
): void {
  if (vessel === 'cone') {
    lathe(b, 0, -CONE_M, 0, [[0.008, 0], [0.043, CONE_M]], (_, side) => ({ hex: side % 2 === 0 ? 0xe0aa62 : 0xc48a45 }), 10); // prettier-ignore
    b.tin(0, -0.075, 0, 0.032, 0.046, 0.062, { hex: 0xfff8ec }, { sides: 10, top: null });
  } else {
    b.tin(0, -0.075, 0, 0.038, 0.052, 0.08, { hex: 0xfff8ec }, { sides: 12, top: { hex: scoop }, under: { hex: 0xe8dccb } }); // prettier-ignore
    b.tin(0, -0.052, 0, 0.0425, 0.049, 0.036, { hex: 0xe4545c }, { sides: 12, top: null });
    strut(b, [0.02, 0, 0.01], [0.075, 0.1, 0.02], 0.009, { hex: 0xe4545c }, 4);
  }
  if (left <= 0) return;
  const r = 0.03 + 0.03 * left;
  const high = 0.02 + 0.045 * left;
  ball(b, 0, 0.012 + high * 0.55, 0, [r, high, r], { hex: scoop }, 10, 7);
  // The skirt it has where the scoop let go of it, and a ribbon of the other colour.
  b.tin(0, -0.004, 0, 0.044, 0.05 * (0.7 + left * 0.3), 0.016, { hex: toned(scoop, 0.92) }, { sides: 11 }); // prettier-ignore
  if (left < 0.35) return;
  for (let k = 0; k < 7; k += 1) {
    const at = (n: number): Point => {
      const turn = n * 0.75;
      const y = 0.25 + (n / 7) * 0.62;
      const out = Math.sin(Math.acos(y * 1.6 - 0.9)) || 0.5;
      return [Math.sin(turn) * r * out * 1.02, 0.012 + high * (0.55 + y * 1.6 - 0.9), Math.cos(turn) * r * out * 1.02]; // prettier-ignore
    };
    strut(b, at(k), at(k + 1), 0.009, { hex: swirl }, 3);
  }
}

export interface ConeMeal {
  readonly busy: boolean;
  readonly hands: HandsAt | null;
  start(scoop: Scoop | undefined): void;
  step(frame: WorldFrame): void;
  stop(): void;
}

const ease = (t: number): number => t * t * (3 - 2 * t);

export function createConeMeal(host: WorldHost): ConeMeal {
  const { budget, mixer } = host;
  let mesh: Mesh | null = null;
  /** The same thing with less and less on it. */
  let stages: readonly BufferGeometry[] = [];
  let atS = 0;
  let licked = 0;
  let hands: HandsAt | null = null;

  function stop(): void {
    if (mesh !== null) budget.remove(mesh.name);
    for (const geometry of stages) geometry.dispose();
    mesh = null;
    stages = [];
    hands = null;
  }

  return {
    get busy(): boolean {
      return mesh !== null;
    },
    get hands(): HandsAt | null {
      return hands;
    },
    start(scoop): void {
      stop();
      const served = scoopOf(scoop);
      if (served === null) return;
      stages = Array.from({ length: LICKS + 1 }, (_, n) => {
        const b = new PlaceBuilder();
        serving(b, served.vessel, served.flavour, 1 - n / LICKS);
        return b.build();
      });
      const [whole] = stages;
      if (whole === undefined) return;
      mesh = meshOf(host, 'ice-cream', whole, { x: 0, y: 0, z: 0 });
      // Moved every frame, and small enough to be drawn wherever it is.
      mesh.frustumCulled = false;
      mesh.visible = false;
      budget.addMergedStatic('ice-cream', mesh, 'an ice cream in the hand');
      atS = licked = 0;
    },
    step({ player, deltaS, held }): void {
      if (mesh === null) return;
      if (!player.alive || player.mode !== 'onFoot') {
        stop();
        return;
      }
      if (!held) atS += deltaS;
      const lick = Math.floor(atS / LICK_S);
      if (lick >= LICKS) {
        stop();
        mixer.cue('eat', { strength: 0.5 });
        return;
      }
      const t = atS / LICK_S - lick;
      const up = t < UP ? ease(t / UP) : t < THERE ? 1 : 1 - ease((t - THERE) / (1 - THERE));
      // Across the tongue and back.
      const across =
        t > UP && t < THERE ? Math.sin(((t - UP) / (THERE - UP)) * Math.PI * 2) * 0.012 : 0;
      const between = (from: number, to: number): number => from + (to - from) * up;
      const rightM = between(HELD.rightM, MOUTH.rightM) + across;
      const upM = between(HELD.upM, MOUTH.upM);
      const aheadM = between(HELD.aheadM, MOUTH.aheadM);
      const [sin, cos] = [Math.sin(player.headingRad), Math.cos(player.headingRad)];
      mesh.position.set(player.x + sin * aheadM - cos * rightM, player.y + upM, player.z + cos * aheadM + sin * rightM); // prettier-ignore
      mesh.rotation.set(-0.25 * up, player.headingRad, 0, 'YXZ');
      mesh.visible = true;
      const { x, y, z } = mesh.position;
      hands = { right: [x - sin * 0.03 - cos * 0.02, y - GRIP_M, z - cos * 0.03 + sin * 0.02], left: null }; // prettier-ignore
      if (t > (UP + THERE) / 2 && licked <= lick) {
        licked = lick + 1;
        const less = stages[licked];
        if (less !== undefined) mesh.geometry = less;
        if (licked % 2 === 1) mixer.cue('eat', { strength: 0.35 });
      }
    },
    stop,
  };
}
