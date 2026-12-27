/** What is seen out of a window upstairs. No picture: flat houses, far enough away to slide. */

import type { PlaceBuilder } from '../places/place-builder.js';
import type { RoomSize } from '../places/room-kit.js';

/** Eyes, from the floor. */
const EYE_M = 1.6;
export const STOREY_M = 3.6;
/** From the glass to the picture. Near enough to be cheap, far enough to slide past. */
const AWAY_M = 8;
const SKY_UP_M = 30;
const SKY_DOWN_M = 24;

interface Colours {
  readonly sky: readonly [number, number, number];
  readonly land: number;
  readonly walls: readonly number[];
  readonly windows: number;
}
const DAY: Colours = Object.freeze<Colours>({
  sky: [0xdfeaf0, 0xb9d8ea, 0x8fc0e2],
  land: 0x9fb0a8,
  walls: [0xd8cdbb, 0xc7bfb4, 0xb9c4cc, 0xd3b8a2, 0xa9b4bd],
  windows: 0x7f93a3,
});
const NIGHT: Colours = Object.freeze<Colours>({
  sky: [0x3a3550, 0x232845, 0x151a32],
  land: 0x181b28,
  walls: [0x23263a, 0x2a2b3f, 0x1f2334, 0x2d2a38, 0x262c40],
  windows: 0xf0c982,
});

const pick = (from: readonly number[], at: number): number =>
  from[Math.floor(at * from.length)] ?? 0;

/**
 * Sky, land and houses all round a room, for walls with holes in them.
 * A house that is far away is drawn small and near: what counts is where its roof is against the
 * horizon, and that is what the floor the room is on decides.
 */
export function addSkyline(
  b: PlaceBuilder,
  size: RoomSize,
  how: { readonly floor: number; readonly night: boolean; readonly random: () => number },
): void {
  const { random } = how;
  const { sky, land, walls, windows } = how.night ? NIGHT : DAY;
  const eyeUpM = (how.floor - 1) * STOREY_M + EYE_M;
  // All the way round, the wall with the elevator too: past its ends one can see that way.
  const middle = size.depth / 2;
  const [halfW, halfD] = [size.width / 2 + AWAY_M, middle + AWAY_M];
  for (const [yaw, out, across] of [
    [0, halfD, halfW * 2],
    [Math.PI, halfD, halfW * 2],
    [Math.PI / 2, halfW, halfD * 2],
    [-Math.PI / 2, halfW, halfD * 2],
  ] as const) {
    // Facing back into the room, so that local z is minus the distance to the pane.
    b.at(0, EYE_M, middle, yaw, () => {
      b.panel(0, -SKY_DOWN_M, -out, across, SKY_DOWN_M, { hex: land, glow: 1 });
      b.panel(0, 0, -out, across, 2, { hex: sky[0], glow: 1 });
      b.panel(0, 2, -out, across, 5, { hex: sky[1], glow: 1 });
      b.panel(0, 7, -out, across, SKY_UP_M - 7, { hex: sky[2], glow: 1 });
      const count = Math.round(across * 1.1);
      for (let i = 0; i < count; i += 1) {
        const awayM = 90 + random() * 420;
        const small = out / awayM;
        const tallM = 9 + random() * 20 + (random() > 0.72 ? 30 + random() * 90 : 0);
        const wide = (14 + random() * 16) * small;
        // Nearer to the glass the nearer they are, or two at the same place would flicker.
        const z = -out + 0.05 + (1 - awayM / 520) * 1.6;
        const x = ((i + random()) / count - 0.5) * (across - wide - 1);
        // Down to the bottom of the picture: what is at its foot is the roof of a nearer one.
        const [low, high] = [-SKY_DOWN_M, (tallM - eyeUpM) * small];
        b.panel(x, low, z, wide, high - low, { hex: pick(walls, random()), glow: 0.95 });
        const storeyM = Math.max(0.2, 7 * small);
        for (let row = 1; row < 6; row += 1) {
          const y = high - row * storeyM;
          if (!how.night) {
            b.panel(x, y, z + 0.01, wide * 0.76, storeyM * 0.3, { hex: windows, glow: 1 });
            continue;
          }
          // After hours, a room here and there.
          for (const third of [-0.27, 0, 0.27]) {
            if (random() > 0.4) continue;
            b.panel(x + third * wide, y, z + 0.01, wide * 0.18, storeyM * 0.3, {
              hex: windows,
              glow: 1,
            });
          }
        }
      }
    });
  }
}

/** A window with something flat in it, for everywhere that has no view to speak of. */
export function addPane(
  b: PlaceBuilder,
  at: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
  how: { readonly night: boolean; readonly trim: number; readonly random: () => number },
): void {
  const { x, y, w, h } = at;
  const { sky, walls } = how.night ? NIGHT : DAY;
  b.panel(x, y, 0.012, w, h, { hex: sky[1], glow: 1 });
  const count = Math.max(2, Math.round(w / 0.6));
  const wide = w / count;
  for (let i = 0; i < count; i += 1) {
    const tall = h * (0.25 + how.random() * 0.45);
    const hex = pick(walls, how.random());
    b.panel(x - w / 2 + (i + 0.5) * wide, y, 0.016, wide, tall, { hex, glow: 0.95 });
  }
  b.box(x, y - 0.06, 0.06, w + 0.14, 0.06, 0.16, { hex: how.trim });
  b.box(x, y + h, 0.04, w + 0.14, 0.08, 0.08, { hex: how.trim });
  for (const side of [-1, 0, 1])
    b.box(x + (side * w) / 2, y, 0.03, 0.06, h, 0.06, { hex: how.trim });
}
