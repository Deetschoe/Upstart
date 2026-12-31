/** McLaren Park: the blue water tower, the two green tanks, and the amphitheater with a band that is not done yet. */

import { lampPost, paint, parkBuilder, STONE, WOOD } from '../park/parts.js';
import { createPlayer, tuneOf } from '../park/music.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { ball, facingOut, lathe, outlined, strut } from '../sights/shapes.js';
import { carpet, CONCRETE, pillar, slab, STEEL, turned, under, type Site } from '../squares/kit.js';
import type { SquareLife, SquareTools } from '../squares/near-squares.js';
import type { Spot2 } from '../squares/squares-plan.js';
import { AMPH, LAKE, TANKS, TOWER } from './east-plan.js';
import { CREAM, DARK, lifeOf, sign, type Deed } from './kit.js';

const AQUA = paint(0x86cfdb);
const AQUA_DARK = paint(0x74c0cd);
const TANK_GREEN = paint(0x6d8a62);
const TANK_DARK = paint(0x647f5b);
const DUST = paint(0xb7a37c);
const SHADE = paint(0x9a958b);

/** Plates in rings, every other one a little darker, as they were welded. */
function tank(
  site: Site,
  [x, z]: Spot2,
  r: number,
  high: number,
  rise: number,
  [light, dark]: readonly [Paint, Paint],
): number {
  const [low, top] = under(site.ground, x, z, r);
  const [y, h] = [low - 0.4, top - low + high + 0.4];
  const rings = 5;
  lathe(
    site.b,
    x,
    y,
    z,
    [
      ...Array.from({ length: rings + 1 }, (_, i) => [r, (h * i) / rings] as const),
      [r + 0.18, h],
      [r + 0.18, h + 0.3],
      [r * 0.5, h + rise * 0.8],
      [0, h + rise],
    ],
    (ring, side) => (ring < rings ? ((ring + (side >> 1)) % 2 === 0 ? light : dark) : ring === rings + 2 ? dark : light),
    28,
  ); // prettier-ignore
  site.solids.push(
    outlined(facingOut(Array.from({ length: 14 }, (_, i): Spot2 => [x + Math.sin((i / 7) * Math.PI) * r, z + Math.cos((i / 7) * Math.PI) * r])), y + h), // prettier-ignore
  );
  return y + h;
}

/** A ladder up the side in its cage. */
function ladder(b: PlaceBuilder, [x, z]: Spot2, r: number, yaw: number, y0: number, y1: number): void {
  b.at(x, y0, z, yaw, () => {
    const high = y1 - y0;
    for (const side of [-0.25, 0.25]) b.box(side, 0, r + 0.2, 0.06, high + 0.9, 0.06, STEEL);
    for (let y = 0.4; y < high; y += 0.55) b.box(0, y, r + 0.2, 0.5, 0.05, 0.05, STEEL);
    for (let y = 3; y < high; y += 2.4) {
      b.box(0, y, r + 0.85, 0.9, 0.07, 0.05, STEEL);
      for (const side of [-0.45, 0.45]) b.box(side, y, r + 0.5, 0.05, 0.07, 0.7, STEEL);
    }
  });
} // prettier-ignore

/** A plank without a back, looking away from the tower. */
function plank({ b, ground }: Site, [x, z]: Spot2, yaw: number): void {
  b.at(x, ground(x, z), z, yaw, () => {
    b.box(0, 0.4, 0, 2.2, 0.08, 0.42, WOOD);
    for (const leg of [-0.8, 0.8]) b.box(leg, -0.3, 0, 0.14, 0.7, 0.34, STONE);
  });
}

/** The tank at the top of La Grande Avenue: as blue as the sky is supposed to be. */
export function* tower(site: Site, { host }: SquareTools): Building<SquareLife> {
  const { b, ground } = site;
  const [x, z] = TOWER.at;
  const top = tank(site, TOWER.at, TOWER.r, TOWER.high, 1.6, [AQUA, AQUA_DARK]);
  yield;
  ladder(b, TOWER.at, TOWER.r, 2.2, ground(x, z), top);
  carpet(site, (px, pz) => Math.hypot(px - x, pz - z) < TOWER.r + 4, [x - 12, z - 12, x + 12, z + 12], () => DUST, 0.04, 1.5); // prettier-ignore
  yield;
  // Where somebody measured the plates with a rifle, and a plumber came with a plug.
  b.at(x, top - 9, z, TOWER.door, () => {
    ball(b, 0.9, 0, TOWER.r, [0.12, 0.12, 0.06], STEEL, 7, 3);
  });
  const door = turned(TOWER.at, TOWER.door, 0, TOWER.r + 0.02);
  b.at(door[0], ground(...door), door[1], TOWER.door, () => {
    b.box(0, 1.2, 0, 1.5, 1, 0.06, CREAM);
    sign(b, [0, 1.78, 0.05], 'LA GRANDE', 0.17, DARK);
    sign(b, [0, 1.36, 0.05], 'FULL', 0.24, paint(0x2f7f94));
  });
  for (const turn of [-0.9, 0, 0.9]) plank(site, turned(TOWER.at, TOWER.door + turn, 0, TOWER.r + 6), TOWER.door + turn); // prettier-ignore
  yield;
  let knocks = 0;
  const said = ['Full', 'Still full', 'Somebody knocked back', 'Twenty three metres of water, waiting']; // prettier-ignore
  return lifeOf([
    {
      at: turned(TOWER.at, TOWER.door, 0, TOWER.r + 0.9),
      within: 2,
      prompt: 'Knock',
      run() {
        for (const [i, atS] of [0, 0.21].entries()) host.mixer.musicBox([{ hz: 74 - i * 9, atS }, { hz: 111, atS }]); // prettier-ignore
        host.mixer.cue('stepMetal', { at: { x: door[0], z: door[1] }, strength: 1, rate: 0.5 });
        host.note(said[knocks % said.length]!);
        knocks += 1;
      },
    },
  ]);
}

/** Two of them behind the hill, painted like the trees so that nobody notices. */
export function* tanks(site: Site): Building<void> {
  for (const at of TANKS.at) {
    const top = tank(site, at, TANKS.r, TANKS.high, 2.2, [TANK_GREEN, TANK_DARK]);
    ladder(site.b, at, TANKS.r, 0.7, site.ground(...turned(at, 0.7, 0, TANKS.r + 1)), top);
    yield;
  }
}

/** A trough of concrete on its end, open to the hill. The sound goes up it, and out. */
function trough(b: PlaceBuilder, high: number): void {
  for (const side of [-1, 1])
    b.at(side * 0.62, 0, 0.25, side * -0.75, () => {
      b.box(0, 0, 0, 1.5, high, 0.22, SHADE, CONCRETE);
    });
  b.box(0, 0, -0.3, 0.9, high, 0.25, CONCRETE);
}

function amplifier(b: PlaceBuilder, x: number, z: number, high: number): void {
  b.box(x, 0, z, 1, high, 0.55, DARK);
  for (let y = 0.45; y < high; y += 0.75)
    b.tin(x, y - 0.02, z + 0.28, 0.01, 0.01, 0.01, STEEL, { sides: 3 });
  b.panel(x, 0.12, z + 0.285, 0.84, high - 0.24, SHADE);
}

function drumKit(b: PlaceBuilder): void {
  const RED = paint(0xb63a30);
  b.at(0, 0.34, 0.35, 0, () => {
    // The big one lies on its side.
    for (let i = 0; i < 12; i += 1) {
      const [p, q] = [(i / 12) * Math.PI * 2, ((i + 1) / 12) * Math.PI * 2];
      const [a, c] = [p, q].map((t): readonly [number, number] => [
        Math.cos(t) * 0.33,
        Math.sin(t) * 0.33,
      ]);
      b.triangle(
        [0, 0, 0.2],
        [...a!, 0.2] as unknown as Point,
        [...c!, 0.2] as unknown as Point,
        CREAM,
      );
      b.quad(
        [...a!, -0.2] as unknown as Point,
        [...c!, -0.2] as unknown as Point,
        [...c!, 0.2] as unknown as Point,
        [...a!, 0.2] as unknown as Point,
        RED,
      );
    }
  });
  for (const [x, z, y, r] of [
    [-0.6, 0.05, 0.5, 0.2],
    [0.55, 0, 0.35, 0.25],
    [0, 0.35, 0.72, 0.17],
  ] as const)
    b.tin(x, y, z, r, r, 0.24, RED, { sides: 9, top: CREAM });
  for (const x of [-0.85, 0.85]) {
    strut(b, [x, 0, 0.4], [x, 1.15, 0.4], 0.03, STEEL, 3);
    b.tin(x, 1.15, 0.4, 0.28, 0.02, 0.05, paint(0xd9b24a), { sides: 9 });
  }
}

/** The bowl off Shelley Drive: planks all the way up the hill, and a stage like a set of organ pipes. */
export function* amphitheater(site: Site, { host }: SquareTools): Building<SquareLife> {
  const { b, ground } = site;
  const { stage, yaw, deckY, wide, deep, rows, halfRad } = AMPH;
  const [low] = under(ground, stage[0], stage[1], 9);
  b.at(stage[0], deckY, stage[1], yaw, () => {
    b.box(0, low - deckY - 1, 0, wide, deckY - low + 1, deep, CONCRETE);
    for (const step of [1, 2]) b.box(-wide / 2 + 2, -step * 0.45 - 1, deep / 2 + step * 0.4, 2, 1, 0.8, STONE); // prettier-ignore
    // Three sides of a hexagon. The other three are the audience.
    for (let i = -2; i <= 2; i += 1) b.at(i * 1.9, 0, -deep / 2 + 0.7, 0, () => { trough(b, 7 - Math.abs(i) * 0.35); }); // prettier-ignore
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i += 1)
        b.at(side * (5.7 + i * 0.75), 0, -deep / 2 + 1.7 + i * 1.65, side * -1.12, () => { trough(b, 6 - i * 0.5); }); // prettier-ignore
  }); // prettier-ignore
  yield;
  b.at(stage[0], deckY, stage[1], yaw, () => {
    for (const x of [-3.9, 3.9]) amplifier(b, x, -1.1, 1.8);
    amplifier(b, -1.9, -2, 1.1);
    b.box(0, 0, -1.7, 2.6, 0.25, 2, DARK);
    b.at(0, 0.25, -1.4, 0, () => { drumKit(b); }); // prettier-ignore
    for (const [x, z] of [[-2, 1.7], [0.2, 2], [2.4, 1.6]] as const) {
      strut(b, [x, 0, z], [x, 1.45, z], 0.03, DARK, 3);
      ball(b, x, 1.48, z - 0.05, [0.05, 0.05, 0.08], DARK, 5, 3);
    }
    // A cloth that somebody dyed in a bath.
    const dyes = [0xd8493a, 0xe98f2f, 0xf0cf45, 0x4fa05a, 0x3a78b8, 0x7b4fa3].map((hex) => paint(hex));
    b.shining(() => {
      for (let ring = 6; ring > 0; ring -= 1)
        for (let i = 0; i < 14; i += 1) {
          const [p, q] = [(i / 7) * Math.PI, ((i + 1) / 7) * Math.PI];
          const r = ring * 0.21;
          b.triangle([0, 3.9, -2.75 + (6 - ring) * 0.012], [Math.cos(p) * r, 3.9 + Math.sin(p) * r, -2.75 + (6 - ring) * 0.012], [Math.cos(q) * r, 3.9 + Math.sin(q) * r, -2.75 + (6 - ring) * 0.012], dyes[(ring + (i % 2)) % 6]!);
        }
      for (const x of [-4.6, 4.6]) for (let i = 0; i < 3; i += 1) ball(b, x, 4.4, 0.8 + i * 0.5, [0.16, 0.16, 0.16], { hex: [0xffc36b, 0xf07a9a, 0x8fd0ff][i]!, glow: 1 }, 6, 4);
    });
    for (const x of [-4.6, 4.6]) {
      strut(b, [x, 0, 1.3], [x, 4.6, 1.3], 0.08, DARK, 4);
      strut(b, [x, 4.6, 0.5], [x, 4.6, 2.1], 0.06, DARK, 3);
    }
  }); // prettier-ignore
  slab(site, stage, yaw, wide, deep, deckY - ground(...stage) + 0.1);
  slab(site, turned(stage, yaw, 0, -deep / 2 + 0.6), yaw, wide - 2, 1.4, 8);
  yield;

  const [dx, dz] = [Math.sin(yaw), Math.cos(yaw)];
  carpet(site, (x, z) => {
    const [px, pz] = [x - stage[0], z - stage[1]];
    const out = px * dx + pz * dz;
    return out > deep / 2 && Math.hypot(px, pz) < rows.from - 1.2;
  }, [stage[0] - 18, stage[1] - 18, stage[0] + 18, stage[1] + 18], () => DUST, 0.05, 1.5); // prettier-ignore
  yield;
  for (let row = 0; row < rows.count; row += 1) {
    const r = rows.from + row * rows.every;
    // Two ways up between the benches, as wide at the top as they are at the bottom.
    for (const [from, to] of [[-halfRad, -0.33], [-0.27, 0.27], [0.33, halfRad]] as const) {
      const pieces = Math.max(1, Math.round(((to - from) * r) / 4.6));
      for (let i = 0; i < pieces; i += 1) {
        const turn = from + ((to - from) * (i + 0.5)) / pieces;
        const at = turned(stage, yaw + turn, 0, r);
        const long = 2 * r * Math.tan((to - from) / pieces / 2) - 0.12;
        const y = ground(...at);
        const [end, other] = [-1, 1].map((side) => ground(...turned(at, yaw + turn, (side * long) / 2, 0)));
        const seat = Math.max(y, end!, other!) + 0.42;
        b.at(at[0], seat, at[1], yaw + turn, () => {
          b.box(0, -0.06, 0, long, 0.06, 0.46, (row + i) % 5 === 0 ? STONE : WOOD);
          for (const side of [-1, 1]) b.box(side * (long / 2 - 0.5), -1.1, 0, 0.25, 1.04, 0.36, CONCRETE);
        });
        slab(site, at, yaw + turn, long, 0.4, seat - y);
      }
    }
    yield;
  } // prettier-ignore
  for (const [turn, r] of [
    [-0.95, 24],
    [0.95, 24],
    [-0.8, 58],
    [0.8, 58],
  ] as const) {
    const at = turned(stage, yaw + turn, 0, r);
    lampPost(b, at[0], ground(...at), at[1]);
    pillar(site, at, 0.2, 4);
  }
  yield;

  const tune = yield* tuneOf('funk');
  const band = createPlayer(host, tune, stage[0], stage[1], 130, 0.45);
  const front = turned(stage, yaw, 0, deep / 2 + 1.4);
  let shouts = 0;
  const said = ['They were going to play it anyway', 'It is still the same song', 'Drum solo. Find a seat', 'They nod. It is still the same song', 'Somebody hands you a cowbell. Somebody takes it back']; // prettier-ignore
  const shout: Deed = {
    at: front,
    within: 5,
    prompt: 'Shout a request',
    run() {
      host.mixer.musicBox([0, 0.27, 0.54, 0.68, 0.81].map((atS) => ({ hz: 830, atS })));
      host.note(said[shouts % said.length]!);
      shouts += 1;
    },
  };
  let isNight = false;
  return lifeOf([{ ...shout, isOpen: () => !isNight }], {
    step(now) {
      isNight = now.night;
      band.step(now, !now.night);
    },
    leave() {
      band.stop();
    },
  });
}

/** A duck and what follows her about, all looking to +z. */
function family(b: PlaceBuilder): void {
  const [brown, down, beak] = [paint(0x8a6a48), paint(0xe6c65a), paint(0xe08a2c)];
  const bird = (x: number, z: number, m: number, wears: Paint): void => {
    ball(b, x, 0.1 * m, z, [0.16 * m, 0.13 * m, 0.28 * m], wears, 7, 4);
    strut(b, [x, 0.12 * m, z + 0.18 * m], [x, 0.36 * m, z + 0.24 * m], 0.09 * m, wears, 4);
    ball(b, x, 0.4 * m, z + 0.26 * m, [0.09 * m, 0.09 * m, 0.11 * m], wears, 6, 4);
    b.box(x, 0.36 * m, z + 0.4 * m, 0.08 * m, 0.03 * m, 0.13 * m, beak);
  };
  bird(0, 0, 1.15, brown);
  for (let i = 0; i < 5; i += 1) bird(Math.sin(i * 2.1) * 0.12 - (i === 4 ? 0.5 : 0), -0.62 - i * 0.36, 0.5, down); // prettier-ignore
}

/** How often a stone comes up again: never the same twice running, and seldom seven times. */
export const skipsOf = (n: number): number => [3, 1, 4, 2, 7, 0, 5][n % 7]!;

/** The water by the roundhouse, and somebody who lives on it. */
export function* lake(site: Site, { host, hang }: SquareTools): Building<SquareLife> {
  const { at, r, shore, waterY } = LAKE;
  const b = parkBuilder();
  family(b);
  const ducks = hang('mclaren-ducks', 'a duck of McNab Lake and her five', b.finish());
  const stone = parkBuilder();
  ball(stone, 0, 0, 0, [0.12, 0.05, 0.12], DARK, 5, 3);
  lathe(stone, 0, -0.02, 0, [[0.5, 0], [0.38, 0.05], [0.26, 0]], paint(0xdcecee), 12); // prettier-ignore
  const pebble = hang('mclaren-stone', 'a stone that skips over McNab Lake', stone.finish());
  pebble.visible = false;
  plank(site, turned(shore.at, shore.yaw, -3.4, -1.1), shore.yaw);
  yield;
  let throws = 0;
  let sinceS = Infinity;
  let count = 0;
  let isTold = true;
  return lifeOf(
    [
      {
        at: shore.at,
        within: 5,
        prompt: 'Skip a stone',
        isOpen: () => isTold,
        run() {
          count = skipsOf(throws);
          throws += 1;
          sinceS = 0;
          isTold = false;
          host.mixer.cue('swing', { strength: 0.5 });
        },
      },
    ],
    {
      step({ deltaS, elapsedS }) {
        const turn = elapsedS * 0.035;
        ducks.position.set(at[0] + Math.sin(turn) * r, waterY + Math.sin(elapsedS * 2.2) * 0.015, at[1] + Math.cos(turn) * r); // prettier-ignore
        ducks.rotation.y = turn + Math.PI / 2;
        if (isTold) return;
        const before = Math.floor(sinceS / 0.42);
        sinceS += deltaS;
        const hop = sinceS / 0.42;
        const [x, z] = turned(shore.at, shore.yaw, 0, 4.6 + hop * 1.8);
        pebble.visible = hop < count + 1;
        pebble.position.set(
          x,
          waterY + Math.abs(Math.sin(hop * Math.PI)) * (0.9 / (1 + hop * 0.5)),
          z,
        );
        if (Math.floor(hop) > before && before <= count) host.mixer.cue(before === count ? 'splash' : 'wade', { at: { x, z }, strength: 0.35, rate: 1.4 }); // prettier-ignore
        if (hop < count + 1.4) return;
        isTold = true;
        host.note(count === 0 ? 'It went straight down. The duck saw it' : `${String(count)}${count > 5 ? '. Nobody was looking' : ''}`); // prettier-ignore
      },
    },
  );
}
