/** Before the Exploratorium: a ball of a thousand lights, and a bridge that makes its own fog. */

import { IRON, lampPost, paint } from '../../park/parts.js';
import type { Paint, Point } from '../../places/place-builder.js';
import type { Building } from '../../sights/scene.js';
import { ball, outlined, strut } from '../../sights/shapes.js';
import { playSound } from '../../sights/sounds.js';
import type { Blocker } from '../../world/blockers.js';
import { DARK_GRANITE, pillar, STEEL, turned, under, WOOD, type Site } from '../kit.js';
import type { SquareLife, SquareTools } from '../near-squares.js';
import { along, livesOn } from './parts.js';
import { FOG } from './plan.js';
import { hiss } from './sounds.js';
import { swarm } from './swarm.js';

const PUFFS = 48;
/** How long it is let out for, and how long nobody has to do it before it comes by itself. */
const POURS_S = 16;
const WAITS_S = 55;
const FADE_S = 5;
const MIST = [paint(0xf6f8f8), paint(0xe9eef0), paint(0xffffff)] as const;
const LIGHTS = [0xff5d8f, 0x5dc8ff, 0xffd35d, 0x8dff9a, 0xc08dff].map((hex): Paint => ({ hex }));

/** The sixty corners of a football. */
function football(): readonly Point[] {
  const g = (1 + Math.sqrt(5)) / 2;
  const seeds: readonly Point[] = [[0, 1, 3 * g], [1, 2 + g, 2 * g], [g, 2, 2 * g + 1]];
  const all: Point[] = [];
  for (const [p, q, r] of seeds)
    for (const sp of p === 0 ? [1] : [1, -1])
      for (const sq of [1, -1])
        for (const sr of [1, -1]) {
          const [x, y, z] = [p * sp, q * sq, r * sr];
          all.push([x, y, z], [y, z, x], [z, x, y]);
        }
  const long = Math.hypot(...seeds[0]!);
  return all.map(([x, y, z]) => [x / long, y / long, z / long]);
} // prettier-ignore

function* buckyball(site: Site): Generator<void, void, void> {
  const { b } = site;
  const [x, z] = FOG.ball;
  const [low, high] = under(site.ground, x, z, 3);
  b.tin(x, low - 0.2, z, 3.1, 3, high - low + 0.5, DARK_GRANITE, { sides: 20 });
  const corners = football();
  for (const [r, thick] of [[3.7, 0.13], [2.2, 0.09]] as const) {
    const middle = high + 0.3 + 3.9;
    const at = corners.map(([px, py, pz]): Point => [x + px * r, middle + py * r, z + pz * r]);
    at.forEach((from, i) => {
      for (const to of at.slice(i + 1)) {
        const long = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
        if (long < r * 0.45) strut(b, from, to, thick, STEEL, 3);
      }
    });
    yield;
    b.shining(() => {
      at.forEach(([px, py, pz], i) => {
        ball(b, px, py, pz, [thick, thick, thick], LIGHTS[i % LIGHTS.length]!, 5, 3);
      });
    });
    yield;
  }
  round3((dx, dz) => {
    strut(b, [x + dx * 1.6, high + 0.2, z + dz * 1.6], [x + dx * 1.25, high + 1.3, z + dz * 1.25], 0.2, STEEL);
  });
  pillar(site, FOG.ball, 3, 8);
} // prettier-ignore

const round3 = (each: (dx: number, dz: number) => void): void => {
  for (const turn of [0.4, 2.5, 4.6]) each(Math.sin(turn), Math.cos(turn));
};

/** Anything higher is the roof of a shed, and anything lower is the bay. */
const [LOWEST_M, HIGHEST_M] = [1.1, 5];
const QUAY_M = 2.4;
/** The bridge as a line that can be measured along. */
const [HEAD, FOOT] = [FOG.bridge[0]!, FOG.bridge.at(-1)!];
const LONG = Math.hypot(FOOT[0] - HEAD[0], FOOT[1] - HEAD[1]);
const YAW = Math.atan2(FOOT[0] - HEAD[0], FOOT[1] - HEAD[1]);
/** How far along it and how far off its middle somewhere is. */
export function onBridge(x: number, z: number): readonly [along: number, off: number] {
  const [dx, dz] = [x - HEAD[0], z - HEAD[1]];
  return [dx * Math.sin(YAW) + dz * Math.cos(YAW), dx * Math.cos(YAW) - dz * Math.sin(YAW)];
}

export function* fogBridge(site: Site, { host }: SquareTools): Building<SquareLife> {
  const { b, ground, solids } = site;
  yield* buckyball(site);
  // It lands on either pier a few steps past the edge, on the first of the quay there is.
  const ends = [HEAD, FOOT].map((at, i) => {
    const quay = [1.5, 2.5, 3.5, 4.5, 6]
      .map((out) => ground(...turned(at, YAW, 0, i === 0 ? -out : out)))
      .find((y) => y > LOWEST_M && y < HIGHEST_M);
    return (quay ?? QUAY_M) + 0.06;
  }) as [number, number];
  const deckAt = (gone: number): number => {
    const t = Math.min(1, Math.max(0, gone / LONG));
    return ends[0] + (ends[1] - ends[0]) * t;
  };
  along([HEAD, FOOT], 0.62, (x, z, yaw, i) => {
    const y = deckAt((i + 0.5) * 0.62);
    b.at(x, y - 0.1, z, yaw, () => {
      b.box(0, 0, 0, FOG.halfM * 2, 0.1, 0.56, i % 5 === 2 ? paint(0x8a6a4c) : WOOD);
    });
  });
  yield;
  along([HEAD, FOOT], 6.4, (x, z, yaw, i) => {
    const y = deckAt((i + 0.5) * 6.4);
    b.at(x, 0, z, yaw, () => {
      b.box(0, y - 0.55, 0, FOG.halfM * 2 + 0.3, 0.45, 0.5, DARK_GRANITE);
      for (const s of [-1, 1]) b.tin(s * 2, -2, 0, 0.24, 0.24, y + 1.5, DARK_GRANITE, { sides: 7 });
    });
  });
  const posts = 28;
  for (const s of [-1, 1])
    for (let i = 0; i <= posts; i += 1) {
      const at = (k: number): readonly [number, number, number] => {
        const gone = (k / posts) * LONG;
        const [x, z] = turned(HEAD, YAW, s * (FOG.halfM - 0.08), gone);
        return [x, deckAt(gone), z];
      };
      const [x, y, z] = at(i);
      strut(b, [x, y, z], [x, y + 1.08, z], 0.07, STEEL, 3);
      // The nozzles stand along the foot of the rail.
      b.tin(x, y, z, 0.05, 0.02, 0.16, paint(0xd8b04a), { sides: 5 });
      if (i === posts) continue;
      const to = at(i + 1);
      for (const up of [0.36, 0.72, 1.08])
        strut(b, [x, y + up, z], [to[0], to[1] + up, to[2]], up > 1 ? 0.09 : 0.04, STEEL, 3);
    }
  yield;
  // A brass wheel on a post, by the end where one comes from the plaza.
  const valve = turned(FOOT, YAW, -FOG.halfM + 0.5, -1.3);
  const valveY = deckAt(LONG - 1.3);
  b.at(valve[0], valveY, valve[1], YAW, () => {
    b.tin(0, 0, 0, 0.12, 0.09, 0.95, IRON, { sides: 8 });
    for (let k = 0; k < 10; k += 1) {
      const [p, q] = [k, k + 1].map((n) => (n / 10) * Math.PI * 2) as [number, number];
      strut(b, [Math.sin(p) * 0.24, 1, Math.cos(p) * 0.24], [Math.sin(q) * 0.24, 1, Math.cos(q) * 0.24], 0.05, paint(0xc8453a), 3); // prettier-ignore
      if (k % 5 === 0) strut(b, [Math.sin(p) * 0.24, 1, Math.cos(p) * 0.24], [-Math.sin(p) * 0.24, 1, -Math.cos(p) * 0.24], 0.04, paint(0xc8453a), 3); // prettier-ignore
    }
  });
  for (const [px, pz] of [
    [1836, -2511],
    [1812, -2503],
  ] as const) {
    if (ground(px, pz) < 1 || ground(px, pz) > 5) continue;
    lampPost(b, px, ground(px, pz), pz, 4);
    pillar(site, [px, pz], 0.14, 4);
  }

  /** Rails on both sides, for who is on the deck. The water has nothing in it. */
  const deckSolids: Blocker[] = [-1, 1].map((s) => {
    const ring = [[s * FOG.halfM, 0.4], [s * (FOG.halfM + 0.4), 0.4], [s * (FOG.halfM + 0.4), LONG - 0.4], [s * FOG.halfM, LONG - 0.4]].map(([off = 0, out = 0]) => turned(HEAD, YAW, off, out));
    const area = ring.reduce((sum, [x, z], i) => { const [nx, nz] = ring[(i + 1) % 4]!; return sum + x * nz - nx * z; }, 0);
    return outlined(area < 0 ? ring : [...ring].reverse(), ends[0] + 1.3);
  }); // prettier-ignore
  solids.push(...deckSolids);

  const mist = swarm(host, 'fog-bridge-mist', 'the fog on the bridge by the Exploratorium', PUFFS, (own, i) => {
    // Low lumps of many sizes, as the clouds are made: one round one is a boulder.
    for (let k = 0; k < 5; k += 1) {
      const [turn, out] = [k * 2.4 + i, k === 0 ? 0 : 0.5 + (k % 3) * 0.2];
      const wide = k === 0 ? 0.62 : 0.24 + ((i + k) % 4) * 0.07;
      ball(own, Math.sin(turn) * out, k === 0 ? 0 : -0.06, Math.cos(turn) * out * 0.8, [wide, wide * 0.5, wide], MIST[(i + k) % MIST.length]!, 7, 4);
    }
  }); // prettier-ignore
  let pouredS = POURS_S + FADE_S;
  let waitedS = WAITS_S - 6;
  let isNear = false;
  const pour = (): void => {
    pouredS = 0;
    waitedS = 0;
    if (isNear) playSound(host.mixer, hiss(), 0.5);
  };
  const spot = { prompt: 'to let the fog out', run: pour };
  return livesOn({
    landAt(x, z, who) {
      const [gone, off] = onBridge(x, z);
      if (gone < -1.2 || gone > LONG + 1.2 || Math.abs(off) > FOG.halfM + 0.1) return null;
      const y = deckAt(gone);
      return Math.abs(who.y - y) < 3 ? y : null;
    },
    step(now): void {
      mist.up();
      isNear = Math.hypot(now.x - FOOT[0], now.z - FOOT[1]) < 90;
      pouredS += now.deltaS;
      waitedS += now.deltaS;
      if (waitedS > WAITS_S) pour();
      const thick = Math.min(1, pouredS / 3, Math.max(0, (POURS_S + FADE_S - pouredS) / FADE_S));
      mist.show(thick > 0);
      if (thick === 0) return;
      for (let i = 0; i < PUFFS; i += 1) {
        // Each rolls out over the side, grows, and is gone, and then the next is there.
        const age = (now.elapsedS * 0.13 + i * 0.381) % 1;
        const s = i % 2 === 0 ? -1 : 1;
        const gone = ((i + 0.5) / PUFFS) * LONG + Math.sin(i * 5.1) * 1.2;
        const [x, z] = turned(
          HEAD,
          YAW,
          s * (0.4 + age * 3.6) + Math.sin(i * 2.3) * 0.8,
          gone + age * 2.2,
        );
        const size =
          Math.sin(Math.min(1, age * 1.15) * Math.PI) ** 0.7 * (0.75 + (i % 5) * 0.2) * thick;
        mist.place(
          i,
          x,
          deckAt(gone) + 0.2 + age * (0.3 + (i % 3) * 0.35),
          z,
          i + now.elapsedS * 0.1,
          size,
        );
      }
    },
    offer(now) {
      const isThere = Math.hypot(now.x - valve[0], now.z - valve[1]) < 2;
      return now.onFoot && isThere && pouredS > POURS_S ? spot : null;
    },
    leave: mist.down,
  });
}
