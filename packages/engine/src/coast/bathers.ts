/**
 * Those who bathed at the Sutro Baths in 1896: men and women in wool suits, on the slides, on the
 * trapeze, off the springboard and in the water; ladies and gentlemen who only look; and a band.
 */

import type { Extra } from '../people/extras.js';
import type { PlaceBuilder } from '../places/place-builder.js';
import { ball, strut } from '../sights/shapes.js';
import { paintFace } from '../wharf/face.js';
import { BAND, BOARD, SLIDES, TRAPEZE, onSlide } from './baths-plan.js';
import { BATHS } from './coast-plan.js';
import { chance, mix, smooth } from './part.js';
import { stride, type Meets, type Member, type Pose } from './troupe.js';

const { deckY, waterY } = BATHS;
const SKIN = [0xe8bb96, 0xd9a57c, 0xc98f62] as const;
const HAIR = [0x2a1d16, 0x5b3a22, 0x17181a, 0x8a5a2f] as const;
const SUITS = [0x20232b, 0x2a3350, 0x8f2f2f, 0x20232b] as const;
const STRIPE = { hex: 0xf1ead9 };
type Mark = (part: number) => void;

function head(b: PlaceBuilder, n: number): void {
  const skin = { hex: SKIN[n % 3]! };
  b.tin(0, 1.42, 0, 0.06, 0.06, 0.1, skin, { sides: 5, top: null });
  ball(b, 0, 1.62, 0.01, [0.105, 0.135, 0.118], skin, 6, 4);
  ball(b, 0, 1.68, -0.025, [0.12, 0.105, 0.125], { hex: HAIR[n % 4]! }, 5, 3);
  paintFace(b, {
    y: 1.62,
    z: 0.01,
    half: [0.105, 0.135, 0.118],
    skin: skin.hex,
    hair: HAIR[n % 4]!,
  });
}

/** Wool to the knee, with a white band at every end of it. */
function bather(b: PlaceBuilder, n: number, mark: Mark): void {
  const skin = { hex: SKIN[n % 3]! };
  const suit = { hex: SUITS[n % 4]! };
  const isLady = n % 3 === 1;
  b.tin(0, 0.84, 0, 0.16, 0.2, 0.6, suit, { sides: 6 });
  if (isLady) {
    b.tin(0, 0.6, 0, 0.3, 0.17, 0.36, suit, { sides: 7, top: null });
    b.tin(0, 0.57, 0, 0.305, 0.3, 0.05, STRIPE, { sides: 7, top: null });
  } else {
    b.tin(0, 1.12, 0, 0.188, 0.194, 0.06, STRIPE, { sides: 6, top: null });
  }
  mark(0);
  head(b, n);
  if (isLady) ball(b, 0, 1.72, -0.02, [0.135, 0.1, 0.14], { hex: 0xc4453a }, 6, 3);
  mark(1);
  for (const s of [1, -1]) {
    strut(b, [s * 0.2, 1.4, 0], [s * 0.25, 1.2, 0], 0.11, suit, 3);
    strut(b, [s * 0.25, 1.22, 0], [s * 0.25, 0.78, 0.03], 0.08, skin, 3);
    mark(s > 0 ? 2 : 3);
  }
  for (const s of [1, -1]) {
    strut(b, [s * 0.09, 0.86, 0], [s * 0.1, 0.5, 0.01], 0.15, suit, 3);
    strut(b, [s * 0.1, 0.52, 0.01], [s * 0.1, 0.06, 0], 0.1, skin, 3);
    b.box(s * 0.1, 0, 0.05, 0.09, 0.07, 0.22, skin);
    mark(s > 0 ? 4 : 5);
  }
}

/** In long clothes, with a hat, and she with a parasol. */
function guest(b: PlaceBuilder, n: number, mark: Mark): void {
  const isLady = n % 2 === 0;
  const coat = { hex: isLady ? [0xe9d9c0, 0x7d8fb0, 0xb46a72][n % 3]! : [0x2b2d35, 0x4a3b30][n % 2]! }; // prettier-ignore
  b.tin(0, 0.9, 0, isLady ? 0.13 : 0.18, 0.2, 0.54, coat, { sides: 6 });
  if (isLady) b.tin(0, 0.03, 0, 0.42, 0.14, 0.9, coat, { sides: 8, top: null });
  else b.tin(0, 0.6, 0, 0.21, 0.18, 0.34, coat, { sides: 6, top: null });
  mark(0);
  head(b, n);
  if (isLady) {
    b.tin(0, 1.72, -0.02, 0.27, 0.27, 0.03, { hex: 0xf1e2b4 }, { sides: 8 });
    ball(b, 0.06, 1.79, 0, [0.13, 0.09, 0.13], { hex: 0xc4506a }, 5, 3);
  } else {
    b.tin(0, 1.71, -0.01, 0.19, 0.19, 0.025, { hex: 0x1d1e22 }, { sides: 8 });
    b.tin(0, 1.73, -0.01, 0.13, 0.115, 0.13, { hex: 0x1d1e22 }, { sides: 8 });
  }
  mark(1);
  for (const s of [1, -1]) {
    strut(b, [s * 0.2, 1.4, 0], [s * 0.27, 0.8, 0.04], 0.11, coat, 3);
    // Hers is held up, so on her arm it hangs down and forward.
    if (isLady && s > 0) {
      strut(b, [0.27, 0.8, 0.04], [0.27, 0.1, 0.18], 0.03, { hex: 0x5a4632 }, 3);
      for (let k = 0; k < 8; k += 1) {
        const [p, q] = [(k / 8) * 6.283, ((k + 1) / 8) * 6.283];
        const rim = (a: number): [number, number, number] => [0.27 + Math.cos(a) * 0.6, 0.32, 0.12 + Math.sin(a) * 0.6]; // prettier-ignore
        const paint = k % 2 === 0 ? { hex: 0xfaf3e2 } : { hex: 0xd98a8a };
        b.triangle(rim(p), rim(q), [0.27, 0.08, 0.18], paint);
        b.triangle(rim(q), rim(p), [0.27, 0.08, 0.18], paint);
      }
    }
    mark(s > 0 ? 2 : 3);
  }
  if (isLady) return;
  for (const s of [1, -1]) {
    strut(b, [s * 0.09, 0.8, 0], [s * 0.1, 0.05, 0], 0.15, { hex: 0x3a3a40 }, 4);
    b.box(s * 0.1, 0, 0.05, 0.1, 0.08, 0.25, { hex: 0x17181a });
    mark(s > 0 ? 4 : 5);
  }
}

const BRASS = { hex: 0xe0ad3c };
/** Red coats with gold. The arms hold the instrument, which is part of the body. */
function player(b: PlaceBuilder, n: number, mark: Mark): void {
  const coat = { hex: 0xa32f2c };
  b.tin(0, 0.6, 0, 0.21, 0.19, 0.86, coat, { sides: 6 });
  b.tin(0, 0.98, 0, 0.205, 0.205, 0.06, BRASS, { sides: 6, top: null });
  if (n === 0) {
    // The big one goes once round him and opens over his head.
    for (let k = 0; k < 10; k += 1) {
      const at = (t: number): [number, number, number] => {
        const a = mix(-0.4, 5, t);
        return [Math.cos(a) * 0.36, 1.12 + Math.sin(a) * 0.42, 0.1 + Math.cos(a) * 0.16];
      };
      strut(b, at(k / 10), at((k + 1) / 10), 0.11, BRASS, 4);
    }
    b.tin(0.12, 1.75, -0.2, 0.07, 0.38, 0.42, BRASS, { sides: 9, top: { hex: 0x9a6f1f } });
  } else if (n === 3) {
    b.tin(0, 0.72, 0.52, 0.42, 0.42, 0.5, { hex: 0xf3ead6 }, { sides: 10 });
    b.tin(0, 0.7, 0.52, 0.44, 0.44, 0.07, { hex: 0xa32f2c }, { sides: 10, top: null });
  } else {
    const long = n === 1 ? 0.95 : 0.55;
    strut(b, [0, 1.56, 0.12], [0, 1.52, 0.12 + long], 0.05, BRASS, 4);
    strut(b, [0, 1.52, 0.1 + long], [0, 1.51, 0.3 + long], 0.17, BRASS, 4);
    strut(b, [0.05, 1.44, 0.25], [0.05, 1.44, 0.1 + long * 0.8], 0.05, BRASS, 4);
  }
  mark(0);
  head(b, n);
  b.tin(0, 1.7, 0, 0.135, 0.14, 0.12, coat, { sides: 7 });
  b.box(0, 1.69, 0.14, 0.18, 0.025, 0.12, { hex: 0x17181a });
  mark(1);
  for (const s of [1, -1]) {
    strut(b, [s * 0.2, 1.4, 0], [s * 0.26, 0.86, 0.02], 0.11, coat, 3);
    if (n === 3)
      strut(b, [s * 0.26, 0.86, 0.02], [s * 0.2, 0.62, 0.06], 0.05, { hex: 0xd8b98a }, 3);
    mark(s > 0 ? 2 : 3);
  }
  for (const s of [1, -1]) {
    strut(b, [s * 0.09, 0.85, 0], [s * 0.1, 0.05, 0], 0.15, { hex: 0x23262e }, 3);
    mark(s > 0 ? 4 : 5);
  }
}

const built = (n: number, by: (b: PlaceBuilder, n: number, mark: Mark) => void): Member['build'] =>
  (b, _roll, mark) => {
    by(b, n, mark);
    return {
      skin: SKIN[n % 3]!,
      top: SUITS[n % 4]!,
      legs: SUITS[n % 4]!,
      hair: HAIR[n % 4]!,
      shoe: SKIN[n % 3]!,
      isBare: true,
      isLongHaired: by === guest ? n % 2 === 0 : by === bather && n % 3 === 1,
      hat: 'none',
      hasPack: false,
      accent: SUITS[n % 4]!,
    };
  }; // prettier-ignore

/** They can all be talked to but those in the air and on a slide. No wardrobe has their clothes. */
const meets = (doing: Extra['doing']): Meets => ({
  place: 'baths',
  doing,
  keepsFigure: true,
});

const put = (pose: Pose, x: number, y: number, z: number, yaw: number): void => {
  pose.x = x;
  pose.y = y;
  pose.z = z;
  pose.yaw = yaw;
};

/** On his back down a slide, under the water for a moment, and up the ladder again. */
function slider(n: number, at: number): Member {
  const one = SLIDES[at]!;
  const round = 13 + n * 1.7;
  const yaw = Math.atan2(one.dx, one.dz);
  return {
    build: built(n, bather),
    move(now, pose): boolean {
      const s = (now.elapsedS + n * 5.1) % round;
      const upS = one.high / 1.6;
      if (s < upS) {
        const t = s / upS;
        put(pose, one.x + one.dx * t * 0.75 - one.dx * 0.32, deckY + t * one.high, one.z + one.dz * t * 0.75 - one.dz * 0.32, yaw); // prettier-ignore
        stride(pose.turns, s * 0.9, 0.7);
        pose.turns[2]! -= 1.7;
        pose.turns[3]! -= 1.7;
        return true;
      }
      const t = (s - upS - 0.6) / 2.2;
      if (t > 1.02) return false;
      const [x, y, z] = onSlide(one, Math.max(0, t) ** 1.4);
      put(pose, x, y - 0.68, z, yaw);
      pose.pivotY = 0.7;
      pose.pitch = -0.35 - Math.max(0, t) * 0.25;
      pose.turns[4] = pose.turns[5] = -1.45;
      pose.turns[2] = pose.turns[3] = -2.7;
      return true;
    },
  };
}

/** Up and down the long tank, arm over arm. */
function swimmer(n: number): Member {
  const x = -8346 + ((n * 2.9) % 12);
  const mps = 0.8 + chance(n) * 0.35;
  const [from, to] = [-186, -98];
  return {
    build: built(n, bather),
    move(now, pose): boolean {
      const long = to - from;
      const s = (now.elapsedS * mps + n * 31) % (2 * long);
      const isBack = s > long;
      put(pose, x + (isBack ? 1 : 0), waterY - 0.98 + Math.sin(now.elapsedS * 2.6 + n) * 0.04, from + (isBack ? 2 * long - s : s), isBack ? Math.PI : 0); // prettier-ignore
      pose.pivotY = 0.95;
      pose.pitch = 1.42;
      const arm = now.elapsedS * 2.6 + n;
      pose.turns[1] = -0.7;
      pose.turns[2] = -(arm % 6.283);
      pose.turns[3] = -((arm + Math.PI) % 6.283);
      pose.turns[4] = Math.sin(arm * 3) * 0.25;
      pose.turns[5] = -Math.sin(arm * 3) * 0.25;
      return true;
    },
  };
}

/** Stands in the water to the chest and splashes, or on the deck and looks at it. */
function idler(n: number, x: number, z: number, yaw: number, y: number = deckY): Member {
  return {
    meets: meets(y < deckY ? 'swim' : 'look'),
    build: built(n, bather),
    move(now, pose): boolean {
      const t = now.elapsedS;
      put(pose, x, y, z, yaw + Math.sin(t * 0.4 + n) * 0.25);
      if (y < deckY) {
        pose.y += Math.max(0, Math.sin(t * 2.2 + n * 2)) * 0.22;
        pose.turns[2] = -1.5 - Math.sin(t * 4.4 + n) * 0.6;
        pose.turns[3] = -1.5 + Math.sin(t * 4.4 + n) * 0.6;
      } else if (n % 4 === 2) {
        // Somebody he knows is over there.
        pose.turns[2] = -2.9 + Math.sin(t * 6) * 0.25 * smooth(0, 0.4, Math.sin(t * 0.5 + n));
        pose.turns[3] = -0.1;
      } else {
        pose.turns[2] = -0.75;
        pose.turns[3] = -0.75;
      }
      return true;
    },
  };
}

const sitter = (n: number, x: number, z: number, yaw: number): Member => ({
  meets: meets('sit'),
  build: built(n, bather),
  move(now, pose): boolean {
    put(pose, x, deckY - 0.78, z, yaw);
    pose.turns[4] = -1.5 + Math.sin(now.elapsedS * 2 + n) * 0.2;
    pose.turns[5] = -1.5 - Math.sin(now.elapsedS * 2 + n) * 0.2;
    pose.turns[2] = pose.turns[3] = 0.35;
    return true;
  },
});

/** Runs out on the board, up, and in head first. */
const diver = (n: number, round: number, off: number): Member => ({
  build: built(n, bather),
  move(now, pose): boolean {
    const s = (now.elapsedS + off) % round;
    const top = deckY + BOARD.high;
    if (s < 2) {
      put(pose, BOARD.x, top + 0.07, BOARD.z - 1.6 + smooth(0.6, 2, s) * (BOARD.out + 1.4), 0);
      stride(pose.turns, Math.max(0, s - 0.6) * 2.6, 0.6);
      pose.turns[2]! -= s > 1.4 ? 2 : 0;
      pose.turns[3]! -= s > 1.4 ? 2 : 0;
      return true;
    }
    const t = s - 2;
    const y = top + 0.07 + 3.6 * t - 4.9 * t * t;
    if (y < waterY - 1.6) return false;
    put(pose, BOARD.x, y, BOARD.z + BOARD.out - 0.2 + t * 2.4, 0);
    pose.pivotY = 0.95;
    pose.pitch = smooth(0.15, 1.15, t) * 2.75;
    pose.turns[2] = pose.turns[3] = -3.05;
    return true;
  },
});

/** From one end of the ring's way to the other, by his hands. */
const swinger = (n: number, z: number, isAcross: boolean): Member => ({
  build: built(n, bather),
  move(now, pose): boolean {
    const a = Math.sin((now.elapsedS + n * 1.3) * 1.09) * 0.78;
    const { x, topY, long } = TRAPEZE;
    const along = Math.sin(a) * long;
    put(pose, x + (isAcross ? along : 0), topY - Math.cos(a) * long - 1.98, z + (isAcross ? 0 : along), isAcross ? Math.PI / 2 : 0); // prettier-ignore
    pose.pivotY = 1.98;
    pose.pitch = -a;
    pose.turns[2] = pose.turns[3] = -3.05;
    pose.turns[4] = pose.turns[5] = -0.35 - Math.cos((now.elapsedS + n * 1.3) * 1.09) * 0.5;
    return true;
  },
});

/** A couple that walks round the tanks. */
const walker = (n: number): Member => {
  const [x0, x1, z0, z1] = [-8306.6, -8299, -171, -107];
  const [w, l] = [x1 - x0, z1 - z0];
  return {
    meets: { ...meets('walk'), mps: 0.72 },
    build: built(n, guest),
    move(now, pose): boolean {
      const pair = Math.floor(n / 2);
      const beside = n % 2 === 0 ? 0 : 0.62;
      const walked = now.elapsedS * 0.72;
      const s = (walked + pair * 61) % (2 * (w + l));
      if (s < l) put(pose, x0 + beside, deckY, z0 + s, 0);
      else if (s < l + w) put(pose, x0 + (s - l), deckY, z1 - beside, Math.PI / 2);
      else if (s < 2 * l + w) put(pose, x1 - beside, deckY, z1 - (s - l - w), Math.PI);
      else put(pose, x1 - (s - 2 * l - w), deckY, z0 + beside, -Math.PI / 2);
      stride(pose.turns, walked, 0.4);
      if (n % 2 === 0) {
        pose.turns[2] = -2.5;
        pose.turns[3] = 0.1;
      }
      return true;
    },
  };
};

const musician = (n: number): Member => ({
  meets: meets('play'),
  build: built(n, player),
  move(now, pose): boolean {
    const a = -1.2 + n * 0.62;
    const beat = now.elapsedS * 2.6;
    // They look out at the water, the big horn and the drum at the back.
    const back = n === 0 || n === 3 ? 0.9 : -0.7;
    put(pose, BAND.x + back, deckY + 0.7, BAND.z + Math.sin(a) * 2, -Math.PI / 2 + Math.sin(beat * Math.PI) * 0.06); // prettier-ignore
    pose.pitch = Math.max(0, Math.sin(beat * Math.PI * 2)) * 0.05;
    const drum = n === 3 ? Math.sin(beat * Math.PI * 2) * 0.35 : 0;
    pose.turns[2] = (n === 3 ? -0.8 : -1.35) + drum;
    pose.turns[3] = (n === 3 ? -0.8 : -1.35) - drum;
    return true;
  },
});

export function bathersOf1896(): Member[] {
  const inWater = waterY - 1.12;
  const row = Array.from({ length: 4 }, (_, k) =>
    idler(k, -8325.5 + k * 1.7 + (k > 2 ? 9.5 : 0), -76.8, Math.PI, deckY),
  );
  return [
    slider(0, 0), slider(1, 1), slider(2, 2), slider(3, 3), slider(5, 5), slider(6, 0), slider(8, 6),
    ...[0, 1, 2, 3, 5].map(swimmer),
    ...row,
    idler(7, -8321, -89, 0.4, inWater), idler(10, -8318.8, -87.6, 3.6, inWater),
    idler(4, -8317, -150, 2, inWater), idler(11, -8315, -133, 1, inWater),
    sitter(3, -8309.2, -146, -Math.PI / 2), sitter(4, -8309.2, -144.6, -Math.PI / 2), sitter(8, -8331.8, -152, -Math.PI / 2), sitter(1, -8331.8, -150.7, -Math.PI / 2),
    diver(6, 14, 0), diver(2, 14, 7),
    swinger(5, -108, false), swinger(3, -122, true),
    ...Array.from({ length: 4 }, (_, n) => walker(n)),
    ...[0, 1, 2, 3].map(musician),
  ]; // prettier-ignore
}
