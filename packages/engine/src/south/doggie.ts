/**
 * The big dachshund with the cook's hat over Sloat Boulevard, last of the signs of a chain of hot
 * dog stands. He turned once, on a motor. Whistle, and he turns again, and looks who it was.
 */

import { paint, parkBuilder, WHITE } from '../park/parts.js';
import type { PlaceBuilder } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { ball, lathe, strut } from '../sights/shapes.js';
import { pillar, type Site } from '../squares/kit.js';
import type { SquareLife, SquareTools } from '../squares/near-squares.js';
import { DOGGIE } from './south-plan.js';

const COAT = paint(0xa4592c);
const MUZZLE = paint(0xd79a5b);
const EAR = paint(0x6e3519);
const NOSE = paint(0x221c1e);
const LIPS = paint(0x7c1f22);
const TIE = paint(0xc9322f);
const LINEN = paint(0xf7f3ea);
const STEEL = paint(0x9aa2a6);
const KERB = paint(0xb9b4a8);
const BRONZE = paint(0x8a6a3b);
const LEAVES = [0x55803f, 0x6f9a4b, 0x44702f].map(paint);
const BLOOMS = [0xf2b134, 0xe9695c].map(paint);

const POLE_M = 5.2;
/** The strip between the lanes is 3 m wide. */
const BED_M = 1.4;
/** One turn on his pole, and how far off whoever whistled is still worth looking at. */
export const TURN_S = 3.2;
const LOOKS_M = 60;
const HEARS_M = 3.6;

function head(b: PlaceBuilder): void {
  lathe(b, 0, -0.25, 0, [[0.2, 0], [0.44, 0.12], [0.4, 0.6], [0.46, 0.9]], COAT, 12); // prettier-ignore
  ball(b, 0, 1.05, 0, [0.6, 0.6, 0.64], COAT, 14, 9);
  // Most of him is nose.
  ball(b, 0, 0.92, 0.72, [0.4, 0.36, 0.62], COAT, 12, 7);
  ball(b, 0, 0.88, 1.26, [0.3, 0.25, 0.56], COAT, 12, 7);
  ball(b, 0, 0.72, 1, [0.33, 0.19, 0.74], MUZZLE, 12, 6);
  ball(b, 0, 1.06, 1.76, [0.17, 0.15, 0.15], NOSE, 10, 6);
  for (const side of [-1, 1]) {
    const smile = [
      [0, 0.72, 1.77],
      [side * 0.2, 0.75, 1.6],
      [side * 0.34, 0.79, 1.1],
      [side * 0.43, 0.88, 0.66],
      [side * 0.5, 1.02, 0.44],
    ] as const;
    smile.slice(1).forEach((to, i) => {
      strut(b, smile[i]!, to, 0.055, LIPS, 4);
    });
    ball(b, side * 0.23, 1.36, 0.47, [0.19, 0.24, 0.16], WHITE, 10, 7);
    ball(b, side * 0.2, 1.33, 0.6, [0.085, 0.125, 0.06], NOSE, 8, 5);
    strut(b, [side * 0.1, 1.62, 0.56], [side * 0.4, 1.58, 0.44], 0.06, EAR, 4);
    // Ears that never heard of standing up.
    ball(b, side * 0.6, 1.2, -0.02, [0.16, 0.3, 0.26], EAR, 8, 6);
    ball(b, side * 0.72, 0.68, 0.02, [0.15, 0.58, 0.32], EAR, 10, 8);
    // The bow, with dots.
    ball(b, side * 0.4, 0, 0.5, [0.38, 0.28, 0.13], TIE, 8, 6);
    for (const [x, y] of [
      [0.28, 0.1],
      [0.5, 0.13],
      [0.42, -0.08],
      [0.6, -0.03],
    ] as const)
      // prettier-ignore
      ball(b, side * x, y, 0.6, [0.05, 0.05, 0.03], WHITE, 6, 3);
  }
  ball(b, 0, 0, 0.55, [0.13, 0.15, 0.13], TIE, 8, 5);
  // The hat sits a little to one side, as he does think something of himself.
  lathe(b, 0.05, 1.5, -0.06, [[0.44, 0], [0.47, 0.42], [0.5, 0.44]], LINEN, 14); // prettier-ignore
  for (let i = 0; i < 7; i += 1) {
    const turn = (i / 7) * Math.PI * 2;
    ball(b, 0.09 + Math.sin(turn) * 0.38, 2.08, -0.06 + Math.cos(turn) * 0.38, [0.32, 0.27, 0.32], LINEN, 8, 5); // prettier-ignore
  }
  ball(b, 0.09, 2.22, -0.06, [0.44, 0.24, 0.44], LINEN, 10, 5);
}

/** The shorter way round from one heading to another. */
const between = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function* doggie(site: Site, { host, hang }: SquareTools): Building<SquareLife> {
  const { b, roll } = site;
  const { x, z, yaw } = DOGGIE;
  const y = host.wheelAt?.(x, z) ?? host.groundAt(x, z);
  b.at(x, y, z, yaw, () => {
    lathe(b, 0, -0.5, 0, [[BED_M, 0], [BED_M, 0.68], [BED_M - 0.2, 0.68], [BED_M - 0.2, 0.6], [0.05, 0.74]], (row) => (row < 3 ? KERB : LEAVES[2]!), 14); // prettier-ignore
    for (let i = 0; i < 26; i += 1) {
      const turn = roll() * Math.PI * 2;
      const out = 0.4 + roll() * (BED_M - 0.8);
      const r = 0.13 + roll() * 0.14;
      const [dx, dz] = [Math.sin(turn) * out, Math.cos(turn) * out];
      ball(b, dx, 0.2 + r * 0.5, dz, [r * 1.3, r, r * 1.3], LEAVES[i % 3]!, 6, 4);
      if (i % 2 === 0) ball(b, dx, 0.24 + r * 1.4, dz, [0.05, 0.05, 0.05], BLOOMS[i % 4 ? 0 : 1]!, 5, 3); // prettier-ignore
    }
    lathe(b, 0, 0, 0, [[0.3, 0], [0.3, 0.3], [0.13, 0.34], [0.13, POLE_M - 0.3], [0.24, POLE_M - 0.26], [0.24, POLE_M - 0.1]], STEEL, 10); // prettier-ignore
    // What it says there: that he is a landmark. He always knew.
    b.at(0, 0.1, BED_M - 0.42, 0, () => {
      b.box(0, 0, 0, 0.8, 0.5, 0.26, KERB);
      b.box(0, 0.12, 0.13, 0.64, 0.3, 0.03, BRONZE);
      ball(b, -0.2, 0.52, 0, [0.09, 0.045, 0.045], TIE, 6, 4);
    });
  });
  pillar(site, [x, z], BED_M * 0.85, 0.8);
  pillar(site, [x, z], 0.16, POLE_M);
  yield;

  const face = parkBuilder();
  head(face);
  const turning = hang('doggie-head', 'the head of the Doggie of Sloat Boulevard', face.finish());
  turning.position.set(x, y + POLE_M + 0.05, z);
  turning.rotation.y = yaw;

  let sinceS = Infinity;
  let isLooking = false;
  const whistle = {
    prompt: 'Whistle',
    run(): void {
      sinceS = 0;
      isLooking = true;
      host.mixer.cue('birdCall', { at: { x, z } });
      host.mixer.cue('stepMetal', { at: { x, z }, delayS: 0.3 });
      host.mixer.cue('laugh', { at: { x, z }, delayS: TURN_S });
    },
  };
  return {
    above: { solids: [], fromY: Infinity },
    inSeat: false,
    landAt: () => null,
    step(now) {
      if (now.held) return;
      const [dx, dz] = [now.x - x, now.z - z];
      if (Math.hypot(dx, dz) > LOOKS_M) isLooking = false;
      const { rotation } = turning;
      if (sinceS < TURN_S) {
        sinceS += now.deltaS;
        rotation.y += (now.deltaS / TURN_S) * Math.PI * 2;
      } else {
        const off = between(rotation.y, isLooking ? Math.atan2(dx, dz) : yaw);
        // As fast as an old motor allows, and not at all for what he can see anyway.
        const most = now.deltaS * 0.9;
        if (Math.abs(off) > 0.04) rotation.y += Math.max(-most, Math.min(most, off));
      }
    },
    offer: (now) =>
      now.onFoot && sinceS >= TURN_S && Math.hypot(now.x - x, now.z - z) < HEARS_M ? whistle : null,
    leave: () => undefined,
  };
}
