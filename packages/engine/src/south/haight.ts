/**
 * Haight and Ashbury: the clock on the corner that has said 4:20 for as long as anybody can
 * remember, the pair of legs out of the window over the boutique, somebody with a guitar who has
 * been about to leave since 1967, and the van he came in.
 */

import { clockFace, dress } from './haight-things.js';
import { paint, parkBuilder } from '../park/parts.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { utcMsToClockMinutes } from '../gameplay/city-clock.js';
import type { Building } from '../sights/scene.js';
import { ball, lathe, layOut, strut } from '../sights/shapes.js';
import { pillar, type Site } from '../squares/kit.js';
import type { SquareLife, SquareTools } from '../squares/near-squares.js';
import { HAIGHT } from './south-plan.js';

/** What the clock says, in minutes after midnight. */
export const ALWAYS = 4 * 60 + 20;
const HANDS_S = 2.2;
const RIGHT_S = 4;
const BACK_S = 3;

const SKIN = paint(0xd99a72);
const HAIR = paint(0x5a3a24);
const PONCHO = [0xd2452f, 0xf0b23c, 0x2f8f8a, 0xf0e6d0].map(paint);
const JEANS = paint(0x4a6488);
const BOOT = paint(0x5c4030);
const GUITAR = paint(0xc77a34);
const NECK = paint(0x4a2f20);
const CASE = paint(0x2c2a2e);
const PLUSH = paint(0xb23350);
const COIN = paint(0xe6c25a);
const NOTE = paint(0x8fb58a);
const DOG = paint(0xcaa06a);
const EAR = paint(0x8f6a42);

/** How far round the big hand has gone at `sinceS` after somebody wound it, in minutes to add. */
export function windOn(sinceS: number, toMinutes: number): number {
  if (sinceS < 0 || sinceS > HANDS_S + RIGHT_S + BACK_S) return 0;
  const soft = (t: number): number => t * t * (3 - 2 * t);
  if (sinceS < HANDS_S) return toMinutes * soft(sinceS / HANDS_S);
  if (sinceS < HANDS_S + RIGHT_S) return toMinutes;
  // It does not fall back in one go: it holds on for a moment, slips, and gives up.
  const t = (sinceS - HANDS_S - RIGHT_S) / BACK_S;
  return toMinutes * (1 - soft(Math.min(1, t * t * 1.05)));
}

/** Three tunes of his own, all of them unfinished. A bar is a second and a half. */
const TUNES: readonly (readonly number[])[] = [
  [196, 247, 294, 392, 294, 247, 220, 262, 330, 440, 330, 262, 196, 247, 294, 494],
  [165, 208, 247, 330, 370, 330, 247, 208, 185, 220, 277, 370, 330, 277, 220, 247],
  [220, 330, 262, 440, 392, 330, 294, 262, 196, 294, 247, 392, 330, 294, 262, 220],
];
const PLUCK_S = 0.24;

function busker(b: PlaceBuilder): void {
  // An amplifier to sit on. It has not been plugged in.
  b.box(0, 0, -0.1, 0.62, 0.46, 0.4, CASE);
  b.box(0, 0.05, 0.105, 0.5, 0.34, 0.02, paint(0x8c7a5c));
  for (const side of [-1, 1]) {
    strut(b, [side * 0.11, 0.54, -0.05], [side * 0.17, 0.52, 0.38], 0.15, JEANS);
    strut(b, [side * 0.17, 0.52, 0.38], [side * 0.16, 0.08, 0.44], 0.12, JEANS);
    b.box(side * 0.16, 0, 0.49, 0.11, 0.1, 0.27, BOOT);
  }
  lathe(b, 0, 0.46, -0.08, [[0.2, 0], [0.19, 0.2], [0.17, 0.42], [0.06, 0.52]], JEANS, 8); // prettier-ignore
  // The poncho in its rings.
  lathe(b, 0, 0.6, -0.06, [[0.36, 0], [0.33, 0.09], [0.3, 0.17], [0.26, 0.26], [0.2, 0.36], [0.07, 0.42]], (ring) => PONCHO[ring % PONCHO.length]!, 9); // prettier-ignore
  b.tin(0, 1, -0.06, 0.055, 0.055, 0.1, SKIN, { sides: 6 });
  ball(b, 0, 1.18, -0.04, [0.105, 0.14, 0.12], SKIN, 8, 6);
  // Hair to the shoulders, a beard, round glasses, a band with a flower.
  ball(b, 0, 1.22, -0.08, [0.13, 0.13, 0.13], HAIR, 8, 5);
  for (const side of [-1, 1]) {
    strut(b, [side * 0.1, 1.25, -0.08], [side * 0.14, 0.93, -0.04], 0.09, HAIR);
    b.at(side * 0.043, 1.18, 0.083, 0, () => {
      lathe(b, 0, -0.028, 0, [[0.012, 0], [0.032, 0.02], [0.032, 0.036], [0.012, 0.056]], PONCHO[1]!, 6); // prettier-ignore
    });
  }
  ball(b, 0, 1.08, 0.03, [0.075, 0.1, 0.06], HAIR, 6, 4);
  b.tin(0, 1.255, -0.045, 0.137, 0.135, 0.028, PONCHO[0]!, { sides: 9 });
  ball(b, 0.09, 1.27, 0.06, [0.035, 0.035, 0.03], PONCHO[1]!, 6, 3);
  // The guitar lies over his right knee, and both of his hands are on it.
  const [body, head]: readonly [Point, Point] = [[-0.16, 0.68, 0.27], [0.56, 0.93, 0.24]]; // prettier-ignore
  strut(b, body, head, 0.045, NECK);
  strut(b, [0.54, 0.92, 0.24], [0.66, 0.965, 0.235], 0.075, NECK);
  ball(b, -0.24, 0.65, 0.26, [0.18, 0.19, 0.06], GUITAR, 9, 5);
  ball(b, -0.05, 0.71, 0.265, [0.14, 0.15, 0.055], GUITAR, 9, 5);
  ball(b, -0.09, 0.7, 0.312, [0.05, 0.05, 0.015], CASE, 7, 3);
  for (const [side, hand] of [[-1, [-0.13, 0.72, 0.35]], [1, [0.4, 0.9, 0.29]]] as const) {
    const elbow: Point = [side * 0.32, 0.76, 0.08];
    strut(b, [side * 0.2, 0.94, -0.05], elbow, 0.1, PONCHO[3]!);
    strut(b, elbow, hand, 0.07, SKIN);
    ball(b, hand[0], hand[1], hand[2], [0.045, 0.045, 0.04], SKIN, 5, 3);
  } // prettier-ignore
}

/** What the hat would be if he had one: the open case, with what people think it is worth. */
function takings(b: PlaceBuilder, roll: () => number): void {
  b.box(0.05, 0, 1.05, 1.15, 0.05, 0.42, CASE);
  b.box(0.05, 0.05, 1.05, 1.05, 0.02, 0.34, PLUSH);
  b.quad([-0.52, 0.05, 0.84], [0.62, 0.05, 0.84], [0.62, 0.42, 0.72], [-0.52, 0.42, 0.72], PLUSH);
  b.quad([0.62, 0.05, 0.84], [-0.52, 0.05, 0.84], [-0.52, 0.42, 0.72], [0.62, 0.42, 0.72], CASE);
  for (let i = 0; i < 9; i += 1)
    b.tin(-0.35 + roll() * 0.8, 0.07, 0.93 + roll() * 0.24, 0.022, 0.022, 0.008, COIN, { sides: 6 }); // prettier-ignore
  for (let i = 0; i < 3; i += 1)
    b.at(-0.25 + i * 0.28, 0.075 + i * 0.003, 1.05, roll() * 2, () => {
      b.box(0, 0, 0, 0.15, 0.004, 0.065, NOTE);
    });
  // His dog has heard all of it before.
  b.at(-0.85, 0, 0.45, 0.5, () => {
    ball(b, 0, 0.13, 0, [0.2, 0.14, 0.32], DOG, 8, 5);
    ball(b, 0.06, 0.1, 0.4, [0.1, 0.09, 0.13], DOG, 7, 4);
    ball(b, 0.06, 0.09, 0.53, [0.05, 0.05, 0.07], EAR, 6, 3);
    for (const side of [-1, 1]) {
      ball(b, 0.06 + side * 0.09, 0.12, 0.37, [0.03, 0.08, 0.06], EAR, 5, 3);
      strut(b, [side * 0.13, 0.05, 0.15], [side * 0.16, 0.04, 0.38], 0.07, DOG);
    }
    strut(b, [0, 0.12, -0.28], [0.22, 0.04, -0.45], 0.05, EAR);
  });
}

const WHITE_GLOW: Paint = Object.freeze({ hex: 0xfff8e4, glow: 0.35 });

export function* haight(site: Site, { host, hang }: SquareTools): Building<SquareLife> {
  const { b, ground, roll, solids } = site;
  const { clock, shop, player, van } = HAIGHT;
  yield;
  // The clock on its arm, over whoever stands at the corner.
  const clockY = ground(...clock.under) + clock.high;
  b.at(clock.at[0], clockY, clock.at[1], clock.yaw, () => {
    clockFace(b, WHITE_GLOW);
  });
  const hands = parkBuilder();
  // Both stand at twelve; the corners of the first are the hour's.
  const pointer = (long: number, wide: number, out: number): void => {
    const h = wide / 2;
    hands.quad([-h, -0.1, out], [h, -0.1, out], [h * 0.6, long, out], [-h * 0.6, long, out], CASE);
  };
  pointer(0.34, 0.09, 0.2);
  const hourEnds = hands.triangles * 3;
  pointer(0.52, 0.06, 0.21);
  const turning = hang('haight-clock', 'the hands of the clock at Haight and Ashbury', hands.finish()); // prettier-ignore
  turning.position.set(clock.at[0], clockY, clock.at[1]);
  turning.rotation.y = clock.yaw;
  const points = turning.geometry.getAttribute('position');
  const twelve = Float32Array.from(points.array);
  const show = (minutes: number): void => {
    for (let i = 0; i < points.count; i += 1) {
      const turn = (minutes / (i < hourEnds ? 720 : 60)) * Math.PI * 2;
      const [x, y] = [twelve[i * 3]!, twelve[i * 3 + 1]!];
      points.setXY(i, x * Math.cos(turn) + y * Math.sin(turn), y * Math.cos(turn) - x * Math.sin(turn)); // prettier-ignore
    }
    points.needsUpdate = true;
  };
  show(ALWAYS);
  yield;

  const shopLaid = layOut({ x: shop.at[0], y: 0, z: shop.at[1] }, shop.yaw);
  const shopY = Math.max(ground(...shopLaid.out(-6, 1.2)), ground(...shopLaid.out(6, 1.2)));
  yield* dress.shop(b, [shop.at[0], shopY, shop.at[1]], shop.yaw, roll);
  for (const x of [-3.4, 3.4]) solids.push(shopLaid.solid(x - 1, 1, x + 1, 1.7, shopY + 1.5));
  const legs = parkBuilder();
  const ends = dress.legs(legs);
  const kicking = hang('haight-legs', 'the legs out of the window on Haight Street', legs.finish());
  const window = shopLaid.out(dress.legsM, 0);
  kicking.position.set(window[0], shopY, window[1]);
  kicking.rotation.y = shop.yaw;
  const bones = kicking.geometry.getAttribute('position');
  const hanging = Float32Array.from(bones.array);
  const kick = (elapsedS: number): void => {
    ends.forEach(({ from, to, knee }, side) => {
      const beat = Math.sin(elapsedS * 1.7 + side * Math.PI);
      const turn = -0.12 - Math.max(0, beat) ** 2 * 0.75;
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
      for (let i = from; i < to; i += 1) {
        const [y, z] = [hanging[i * 3 + 1]! - knee[1], hanging[i * 3 + 2]! - knee[2]];
        bones.setY(i, knee[1] + y * cos - z * sin);
        bones.setZ(i, knee[2] + y * sin + z * cos);
      }
    });
    bones.needsUpdate = true;
  };
  kick(0);
  yield;

  const spot = player.at;
  const spotY = ground(...spot);
  b.at(spot[0], spotY, spot[1], player.yaw, () => {
    busker(b);
    takings(b, roll);
  });
  pillar(site, spot, 0.45, 1.3);
  yield;
  const vanY = host.streetAt(...van.at);
  b.at(van.at[0], vanY, van.at[1], van.yaw, () => {
    dress.van(b, roll);
  });
  solids.push(layOut({ x: van.at[0], y: vanY, z: van.at[1] }, van.yaw).solid(-0.95, -2.2, 0.95, 2.2, 2)); // prettier-ignore

  let sinceS = -1;
  let toMinutes = 0;
  let isTold = false;
  let tune = 0;
  let playsS = 0;
  const wind = {
    prompt: 'Set the clock',
    run(): void {
      const now = utcMsToClockMinutes(host.skyMs?.() ?? Date.now());
      // Forwards only, and once round more, or it would not look like much.
      toMinutes = ((now - ALWAYS + 720 * 4) % 720) + 720;
      sinceS = 0;
      isTold = false;
      host.mixer.musicBox(Array.from({ length: 11 }, (_, i) => ({ hz: 880 + (i % 2) * 90, atS: i * 0.2 }))); // prettier-ignore
    },
  };
  const tip = {
    prompt: 'Drop a dollar',
    run(): void {
      if (!host.wallet.spend(1)) {
        host.note('Not even a dollar');
        return;
      }
      const notes = TUNES[tune % TUNES.length]!;
      tune += 1;
      playsS = notes.length * PLUCK_S;
      host.mixer.cue('pickup', { at: { x: spot[0], z: spot[1] }, strength: 0.5 });
      host.mixer.musicBox(notes.map((hz, i) => ({ hz, atS: 0.4 + i * PLUCK_S })));
    },
  };
  const near = (x: number, z: number, at: readonly [number, number], within: number): boolean =>
    Math.hypot(x - at[0], z - at[1]) < within;
  return {
    above: { solids: [], fromY: Infinity },
    inSeat: false,
    landAt: () => null,
    step({ held, deltaS, elapsedS, x, z }) {
      if (held) return;
      playsS = Math.max(0, playsS - deltaS);
      if (near(x, z, shop.at, 90)) kick(elapsedS);
      if (sinceS < 0) return;
      sinceS += deltaS;
      show(ALWAYS + windOn(sinceS, toMinutes));
      if (!isTold && sinceS > HANDS_S + RIGHT_S) {
        isTold = true;
        host.mixer.musicBox([440, 392, 349, 330, 220].map((hz, i) => ({ hz, atS: i * 0.42 })));
      }
      if (sinceS > HANDS_S + RIGHT_S + BACK_S) sinceS = -1;
    },
    offer({ onFoot, x, z }) {
      if (!onFoot) return null;
      if (playsS <= 0 && near(x, z, spot, 2.4)) return tip;
      return sinceS < 0 && near(x, z, clock.under, 2.6) ? wind : null;
    },
    leave() {
      sinceS = -1;
      show(ALWAYS);
    },
  };
}
