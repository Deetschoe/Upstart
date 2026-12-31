/**
 * The golden hydrant above Dolores Park. After the earthquake of 1906 it was the one that still had
 * water, and it is painted once a year for that. Whoever has a minute may help.
 */

import { paint, parkBuilder } from '../park/parts.js';
import type { Paint, PlaceBuilder } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { ball, lathe, strut } from '../sights/shapes.js';
import { CONCRETE, pillar, type Site } from '../squares/kit.js';
import type { SquareLife, SquareTools } from '../squares/near-squares.js';
import { HYDRANT } from './south-plan.js';

const GOLD = paint(0xd9a22e);
const DEEP = paint(0xb07f1f);
const WET: Paint = Object.freeze({ hex: 0xffd45e, glow: 0.55 });
const CAN = paint(0xb9bec2);
const BRISTLE = paint(0x6b4a2c);
const PETALS = [0xe8485c, 0xf6f0e2, 0xf0a13a].map(paint);
const STEM = paint(0x4f8a45);
const JAR = paint(0xa9c9c6);
const DRIES_S = 90;

/** As fat as `more` over its iron, for the coat that goes on top. */
function hydrant(b: PlaceBuilder, more: number, main: Paint, dark: Paint): void {
  const ring = (r: number, y: number): readonly [number, number] => [r + more, y];
  lathe(b, 0, 0, 0, [ring(0.24, 0), ring(0.24, 0.07), ring(0.17, 0.09), ring(0.16, 0.52), ring(0.21, 0.55), ring(0.21, 0.61)], main, 10); // prettier-ignore
  lathe(b, 0, 0.61, 0, [ring(0.19, 0), ring(0.17, 0.12), ring(0.1, 0.2), ring(0.045, 0.22), ring(0.045, 0.3), [0, 0.3 + more]], main, 10); // prettier-ignore
  for (const turn of [0, Math.PI / 2, -Math.PI / 2])
    b.at(0, 0.4, 0, turn, () => {
      strut(b, [0, 0, 0.1], [0, 0, 0.25 + more], 0.17 + more, main);
      strut(b, [0, 0, 0.24], [0, 0, 0.3 + more], 0.22 + more, dark);
      strut(b, [0, 0, 0.3], [0, 0, 0.34 + more], 0.07 + more, dark);
    });
}

export function* goldenHydrant(site: Site, { host, hang }: SquareTools): Building<SquareLife> {
  const { b, ground, roll } = site;
  const { x, z, yaw } = HYDRANT;
  const y = ground(x, z);
  b.at(x, y, z, yaw, () => {
    b.box(0, -0.4, 0, 0.9, 0.43, 0.9, CONCRETE);
    b.at(0, 0.03, 0, 0, () => {
      hydrant(b, 0, GOLD, DEEP);
    });
    // The tin of last year with the brush across it, and flowers from somebody.
    lathe(b, 0.62, 0, 0.25, [[0.09, 0], [0.09, 0.19], [0.075, 0.19], [0.075, 0.15], [0, 0.15]], (row) => (row < 2 ? CAN : GOLD), 9); // prettier-ignore
    strut(b, [0.5, 0.21, 0.2], [0.72, 0.21, 0.31], 0.025, BRISTLE);
    strut(b, [0.72, 0.21, 0.31], [0.79, 0.21, 0.345], 0.05, GOLD);
    lathe(
      b,
      -0.52,
      0,
      0.32,
      [
        [0.05, 0],
        [0.06, 0.16],
        [0.045, 0.18],
      ],
      JAR,
      8,
    );
    for (let i = 0; i < 9; i += 1) {
      const [dx, dz] = [(roll() - 0.5) * 0.28, (roll() - 0.5) * 0.28];
      const high = 0.3 + roll() * 0.14;
      strut(b, [-0.52, 0.12, 0.32], [-0.52 + dx, high, 0.32 + dz], 0.012, STEM, 3);
      ball(b, -0.52 + dx, high, 0.32 + dz, [0.04, 0.03, 0.04], PETALS[i % 3]!, 6, 3);
    }
  });
  pillar(site, [x, z], 0.36, 0.9);
  yield;

  const coat = parkBuilder();
  coat.at(x, y + 0.03, z, yaw, () => {
    coat.shining(() => {
      hydrant(coat, 0.012, WET, GOLD);
    });
  });
  const wet = hang('golden-hydrant-coat', 'wet paint on the golden hydrant', coat.finish());
  wet.visible = false;
  let driesS = 0;
  const brush = {
    prompt: 'Paint it gold',
    run(): void {
      driesS = DRIES_S;
      wet.visible = true;
      host.mixer.play('placeItem', { rate: 1.5, gain: 0.5 });
      host.mixer.cue('windChime', { at: { x, z } });
      // What runs through it.
      host.mixer.cue('splash', { at: { x, z }, strength: 0.35, delayS: 0.7 });
    },
  };
  return {
    above: { solids: [], fromY: Infinity },
    inSeat: false,
    landAt: () => null,
    step({ held, deltaS }) {
      if (held || driesS <= 0) return;
      driesS -= deltaS;
      wet.visible = driesS > 0;
    },
    offer: (now) =>
      now.onFoot && driesS <= 0 && Math.hypot(now.x - x, now.z - z) < 1.9 ? brush : null,
    leave() {
      driesS = 0;
      wet.visible = false;
    },
  };
}
