/**
 * 24th Street, la calle: cut paper on strings from house to house over two blocks, and a car from
 * another time at the kerb that does not need a road to move.
 */

import { ease, paint, parkBuilder } from '../park/parts.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { write } from '../missionbay/letters.js';
import type { Building } from '../sights/scene.js';
import { ball, lathe, layOut, strut } from '../sights/shapes.js';
import type { Site } from '../squares/kit.js';
import type { SquareLife, SquareTools } from '../squares/near-squares.js';
import { CALLE } from './south-plan.js';

/** From the bodywork, so that behind the bumper is as near as beside the door. */
const REACH_M = 2.6;

const PAPERS = [0xe5307c, 0x19a4c4, 0xf6c22d, 0x7b3fa0, 0x2fa35a, 0xf0702a].map(paint);
const TWINE = paint(0xe9e2d2);
const FLAG = Object.freeze({ wide: 0.78, high: 0.66, gap: 0.98 });
/** So far away the paper need not move. */
const BLOWS_M = 110;

/** What is cut out: a hash is paper, everything else is sky. */
export const CUTS: readonly (readonly string[])[] = Object.freeze([
  // A skull that is having a good time.
  ['#########', '#.......#', '#..###..#', '#.#.#.#.#', '#.#####.#', '#..#.#..#', '##.....##', '#.##.##.#', '.#..#..#.'],
  // A flower.
  ['#########', '#...#...#', '#.#.#.#.#', '#..###..#', '####.####', '#..###..#', '#.#.#.#.#', '#...#...#', '.#.#.#.#.'],
  // Two birds at a fountain, if one knows.
  ['#########', '#.##.##.#', '#..#.#..#', '##..#..##', '#..###..#', '#...#...#', '#.#####.#', '##..#..##', '#.#.#.#.#'],
]); // prettier-ignore

/** One sheet, from its left edge at nought down from the string, as few pieces as its rows allow. */
function sheet(b: PlaceBuilder, cut: readonly string[], wears: Paint): void {
  const [w, h] = [FLAG.wide / 9, FLAG.high / cut.length];
  cut.forEach((row, r) => {
    for (const { index, 0: run } of row.matchAll(/#+/g)) {
      const [x0, x1] = [index * w - FLAG.wide / 2, (index + run.length) * w - FLAG.wide / 2];
      const [y1, y0] = [-r * h, -(r + 1) * h];
      b.quad([x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0], wears);
      b.quad([x1, y0, 0], [x0, y0, 0], [x0, y1, 0], [x1, y1, 0], wears);
    }
  });
}

const CANDY = paint(0x7a1f7e);
const CANDY_DARK = paint(0x5b1468);
const PEARL = paint(0xf0d9ee);
const GOLD = paint(0xe6b84a);
const CHROME = paint(0xdfe5ea);
const GLASS = paint(0x2f3e4c);
const VELVET = paint(0xb0236b);
const RUBBER = paint(0x26242a);
const TAIL: Paint = Object.freeze({ hex: 0xe23a2e, glow: 0.8 });
const BULB: Paint = Object.freeze({ hex: 0xfff0c4, glow: 0.7 });
const NEON: Paint = Object.freeze({ hex: 0xc04cff, glow: 1.3 });

const CAR = Object.freeze({ half: 0.98, axle: 1.62, wheel: 0.33, front: 2.72, rear: -2.75 });

const wheels = (b: PlaceBuilder): void => {
  for (const z of [-CAR.axle, CAR.axle])
    for (const side of [-1, 1])
      b.at(side * (CAR.half - 0.14), CAR.wheel, z, (side * Math.PI) / 2, () => {
        const disc = (r: number, out: number, wears: Paint, n: number): void => {
          for (let i = 0; i < n; i += 1) {
            const [a, c] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
            b.triangle([0, 0, out], [Math.cos(a) * r, Math.sin(a) * r, out], [Math.cos(c) * r, Math.sin(c) * r, out], wears); // prettier-ignore
            if (out > 0.12) continue;
            b.quad([Math.cos(a) * r, Math.sin(a) * r, -0.1], [Math.cos(c) * r, Math.sin(c) * r, -0.1], [Math.cos(c) * r, Math.sin(c) * r, out], [Math.cos(a) * r, Math.sin(a) * r, out], wears); // prettier-ignore
          }
        };
        disc(CAR.wheel, 0.1, RUBBER, 14);
        disc(CAR.wheel * 0.82, 0.125, PEARL, 14);
        disc(CAR.wheel * 0.62, 0.13, GOLD, 12);
        for (let i = 0; i < 9; i += 1) {
          const a = (i / 9) * Math.PI * 2;
          strut(b, [0, 0, 0.15], [Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.14], 0.018, CHROME, 3);
        }
        ball(b, 0, 0, 0.15, [0.055, 0.055, 0.05], CHROME, 6, 3);
      });
};

/** Its side as it is seen from the left, from the tail to the nose: how high the body is where. */
const LINE: readonly (readonly [z: number, low: number, high: number])[] = [
  [CAR.rear, 0.42, 0.86],
  [-2.55, 0.3, 0.98],
  [-1.2, 0.25, 0.97],
  [0.9, 0.25, 0.95],
  [2.35, 0.28, 0.92],
  [CAR.front, 0.4, 0.84],
];

const shell = (b: PlaceBuilder): void => {
  const w = CAR.half;
  for (let i = 0; i + 1 < LINE.length; i += 1) {
    const [[z0, l0, h0], [z1, l1, h1]] = [LINE[i]!, LINE[i + 1]!];
    const [m0, m1] = [l0 + (h0 - l0) * 0.55, l1 + (h1 - l1) * 0.55];
    for (const side of [-1, 1]) {
      const quad = (a: Point, c: Point, d: Point, e: Point, wears: Paint): void => {
        if (side > 0) b.quad(a, c, d, e, wears);
        else b.quad(c, a, e, d, wears);
      };
      const x = side * w;
      quad([x * 0.95, l1, z1], [x * 0.95, l0, z0], [x, m0, z0], [x, m1, z1], CANDY_DARK);
      quad([x, m1, z1], [x, m0, z0], [x * 0.94, h0, z0], [x * 0.94, h1, z1], CANDY);
      strut(b, [x * 1.005, m0, z0], [x * 1.005, m1, z1], 0.035, CHROME, 3);
    }
    b.quad([-w * 0.94, h1, z1], [w * 0.94, h1, z1], [w * 0.94, h0, z0], [-w * 0.94, h0, z0], CANDY);
    b.quad(
      [w * 0.95, l1, z1],
      [-w * 0.95, l1, z1],
      [-w * 0.95, l0, z0],
      [w * 0.95, l0, z0],
      RUBBER,
    );
  }
  // The arches are dark, so that the wheels stand in something.
  for (const z of [-CAR.axle, CAR.axle])
    for (const side of [-1, 1]) {
      b.at(side * (w + 0.004), 0.3, z, (side * Math.PI) / 2, () => {
        for (let i = 0; i < 8; i += 1) {
          const [a, c] = [(i / 8) * Math.PI, ((i + 1) / 8) * Math.PI];
          b.triangle([0, 0, 0], [Math.cos(a) * 0.43, Math.sin(a) * 0.36, 0], [Math.cos(c) * 0.43, Math.sin(c) * 0.36, 0], RUBBER); // prettier-ignore
        }
      });
    }
  const [front, rear] = [LINE[LINE.length - 1]!, LINE[0]!];
  b.quad([-w * 0.95, front[1], CAR.front], [w * 0.95, front[1], CAR.front], [w * 0.94, front[2], CAR.front], [-w * 0.94, front[2], CAR.front], CHROME); // prettier-ignore
  b.quad([w * 0.95, rear[1], CAR.rear], [-w * 0.95, rear[1], CAR.rear], [-w * 0.94, rear[2], CAR.rear], [w * 0.94, rear[2], CAR.rear], CANDY_DARK); // prettier-ignore
  b.box(0, 0.32, CAR.front + 0.06, 1.98, 0.16, 0.16, CHROME);
  b.box(0, 0.34, CAR.rear - 0.06, 1.98, 0.16, 0.16, CHROME);
  for (let i = 0; i < 7; i += 1) b.box(0, 0.51 + i * 0.045, CAR.front + 0.015, 1.05, 0.018, 0.03, RUBBER); // prettier-ignore
  b.shining(() => {
    for (const side of [-1, 1]) {
      for (const [k, x] of [0.63, 0.83].entries())
        b.at(side * x, 0.66, CAR.front + 0.03, 0, () => {
          lathe(b, 0, -0.085, 0, [[0.02, 0], [0.085, 0.05], [0.085, 0.12], [0.02, 0.17]], k === 0 ? BULB : CHROME, 7); // prettier-ignore
        });
      for (const x of [0.42, 0.6, 0.78])
        b.box(side * x, 0.6, CAR.rear - 0.02, 0.13, 0.12, 0.05, TAIL);
    }
    // Light under the doors, for the evening.
    for (const side of [-1, 1]) b.box(side * 0.86, 0.225, 0, 0.05, 0.03, 2.1, NEON);
  });
};

/** The seats, the roof and what is painted on the lids. */
const cabin = (b: PlaceBuilder): void => {
  const [low, high] = [0.96, 1.4];
  const [f0, f1, r1, r0] = [0.78, 0.22, -1.02, -1.62];
  for (const side of [-1, 1]) {
    const [x, t] = [side * 0.88, side * 0.7];
    const pane = (za: number, zb: number, zc: number, zd: number): void => {
      const [a, c, d, e]: Point[] = [[x, low, za], [x, low, zb], [t, high, zc], [t, high, zd]]; // prettier-ignore
      if (side > 0) b.quad(a!, c!, d!, e!, GLASS);
      else b.quad(c!, a!, e!, d!, GLASS);
    };
    pane(f0, -0.38, -0.38, f1);
    pane(-0.38, r0, r1, -0.38);
    strut(b, [x, low, -0.38], [t, high, -0.38], 0.05, CHROME, 3);
    strut(b, [x, low, f0], [t, high, f1], 0.06, CHROME, 3);
    strut(b, [x, low, r0], [t, high, r1], 0.1, PEARL, 3);
  }
  b.quad([-0.88, low, f0], [0.88, low, f0], [0.7, high, f1], [-0.7, high, f1], GLASS);
  b.quad([0.88, low, r0], [-0.88, low, r0], [-0.7, high, r1], [0.7, high, r1], GLASS);
  b.box(0, high - 0.01, (f1 + r1) / 2, 1.44, 0.05, f1 - r1 + 0.06, PEARL);
  b.box(0, high + 0.041, (f1 + r1) / 2, 0.9, 0.004, 0.8, CANDY);
  b.box(0, high + 0.046, (f1 + r1) / 2, 0.6, 0.004, 0.5, GOLD);
  // Dice, of course.
  for (const [x, y] of [[-0.05, 1.2], [0.05, 1.14]] as const) b.box(x, y, 0.42, 0.07, 0.07, 0.07, VELVET); // prettier-ignore
  // A rose over the whole bonnet, and scrolls on the lid of the boot.
  b.at(0, 0.945, 1.6, 0, () => {
    for (let ring = 3; ring > 0; ring -= 1)
      for (let i = 0; i < ring * 3; i += 1) {
        const a = (i / (ring * 3)) * Math.PI * 2 + ring;
        const r = ring * 0.11;
        lathe(b, Math.sin(a) * r, 0.012 * (4 - ring) - 0.02, Math.cos(a) * r, [[0.12, 0], [0.1, 0.02], [0, 0.03]], ring % 2 === 0 ? VELVET : PAPERS[0]!, 6); // prettier-ignore
      }
    for (const side of [-1, 1])
      b.quad([side * 0.3, 0.012, 0.1], [side * 0.72, 0.012, 0.3 + side * 0.06], [side * 0.62, 0.012, -0.1 + side * 0.1], [side * 0.3, 0.012, -0.2], PAPERS[4]!); // prettier-ignore
  });
  for (const side of [-1, 1])
    for (let i = 0; i < 9; i += 1) {
      const at = (k: number): Point => {
        const a = (k / 9) * Math.PI * 2.6;
        const r = 0.36 * (1 - k / 11);
        return [side * (0.42 + Math.cos(a) * r * 0.8), 0.985, -2.1 + Math.sin(a) * r];
      };
      strut(b, at(i), at(i + 1), 0.022, GOLD, 3);
    }
  b.at(0, 0.52, CAR.rear - 0.14, Math.PI, () => {
    b.box(0, -0.05, 0, 0.42, 0.18, 0.02, GOLD);
    b.at(0, 0, 0.014, 0, () => {
      write(b, 'LENTO', 0.075, CANDY_DARK, 0.014);
    });
  });
};

export interface Stance {
  readonly lift: number;
  /** Nose up, and up on its left. */
  readonly pitch: number;
  readonly roll: number;
}
const LOW: Stance = Object.freeze({ lift: 0, pitch: 0, roll: 0 });
const HOP_S = 0.62;

/**
 * How it stands so long after the switch: it gets up, the nose goes higher with every hop, then it
 * rocks from side to side, stands on three wheels for a moment and lets the air out.
 */
export function stanceAt(sinceS: number): Stance {
  if (sinceS < 0) return LOW;
  const up = Math.min(1, sinceS / 0.5) * 0.2;
  let t = sinceS - 0.7;
  if (t < 0) return { lift: up, pitch: 0, roll: 0 };
  if (t < HOP_S * 5) {
    const n = Math.floor(t / HOP_S);
    const share = (t % HOP_S) / HOP_S;
    return { lift: up, pitch: 4 * share * (1 - share) * (0.07 + n * 0.055), roll: 0 };
  }
  t -= HOP_S * 5;
  if (t < 2.4) return { lift: up, pitch: 0, roll: Math.sin((t / 2.4) * Math.PI * 6) * 0.13 };
  t -= 2.4;
  if (t < 2) {
    const held = Math.sin((Math.min(1, t / 0.35) - Math.max(0, (t - 1.65) / 0.35)) * (Math.PI / 2));
    return { lift: up, pitch: held * 0.09, roll: held * 0.15 };
  }
  t -= 2;
  return { lift: Math.max(0, up - t * 0.16), pitch: 0, roll: 0 };
}
/** Everything, until it is down again. */
export const SHOW_S = 0.7 + HOP_S * 5 + 2.4 + 2 + 1.3;

/** Eight slow bars for driving nowhere. */
const CRUISE: readonly { readonly hz: number; readonly atS: number }[] = [
  [0, 131], [0.62, 196], [0.93, 233], [1.24, 262], [1.86, 233], [2.17, 196],
  [2.48, 175], [3.1, 208], [3.41, 262], [3.72, 311], [4.34, 262], [4.65, 208],
  [4.96, 156], [5.58, 233], [5.89, 294], [6.2, 311], [6.82, 294], [7.13, 233], [7.44, 262],
].map(([atS, hz]) => ({ atS: atS!, hz: hz! })); // prettier-ignore

export function* calle(site: Site, { host, hang }: SquareTools): Building<SquareLife> {
  const { b, ground, roll, solids } = site;
  const { from, to, strings, car } = CALLE;
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const [ux, uz] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
  /** So far along the street, so far to the south of its middle. */
  const at = (along: number, south: number): readonly [number, number] => [
    from[0] + ux * along - uz * south,
    from[1] + uz * along + ux * south,
  ];

  const paper = parkBuilder();
  /** Which corners belong to which sheet, and where its string is. */
  const sheets: { readonly end: number; readonly y: number; readonly beat: number }[] = [];
  for (const [n, [along, south, north]] of strings.entries()) {
    const [a, c] = [at(along, south), at(along, -north)];
    const [ya, yc] = [ground(...at(along, 6)) + 5.7, ground(...at(along, -6)) + 5.7];
    const wide = south + north;
    const flags = Math.floor((wide - 1.6) / FLAG.gap);
    const sag = (t: number): Point => [
      a[0] + (c[0] - a[0]) * t,
      ya + (yc - ya) * t - 4 * t * (1 - t) * 0.65,
      a[1] + (c[1] - a[1]) * t,
    ];
    for (let i = 0; i < 10; i += 1) strut(b, sag(i / 10), sag((i + 1) / 10), 0.025, TWINE, 3);
    for (const end of [0, 1]) ball(b, ...sag(end), [0.07, 0.07, 0.07], TWINE, 5, 3);
    const yaw = Math.atan2(-(c[1] - a[1]), c[0] - a[0]);
    for (let i = 0; i < flags; i += 1) {
      const [x, y, z] = sag((0.8 + (i + 0.5) * ((wide - 1.6) / flags)) / wide);
      paper.at(x, y, z, yaw, () => {
        sheet(paper, CUTS[(i + n) % CUTS.length]!, PAPERS[(i * 5 + n * 2) % PAPERS.length]!);
      });
      sheets.push({ end: paper.triangles * 3, y, beat: n * 1.7 + i * 0.5 + roll() * 0.6 });
    }
    yield;
  }
  const papers = hang('calle-papers', 'the cut paper over 24th Street', paper.finish());
  const points = papers.geometry.getAttribute('position');
  const still = Float32Array.from(points.array);
  papers.frustumCulled = false;
  const blow = (elapsedS: number): void => {
    let corner = 0;
    for (const { end, y, beat } of sheets) {
      const gust = 0.5 + 0.5 * Math.sin(elapsedS * 0.6 + beat * 0.4);
      const swing = Math.sin(elapsedS * 2.3 + beat) * 0.22 + gust * 0.3;
      for (; corner < end; corner += 1) {
        const down = y - still[corner * 3 + 1]!;
        const out = down * swing + Math.sin(down * 9 - elapsedS * 6 + beat) * 0.035 * down;
        points.setX(corner, still[corner * 3]! + ux * out);
        points.setZ(corner, still[corner * 3 + 2]! + uz * out);
      }
    }
    points.needsUpdate = true;
  };
  yield;

  const [carX, carZ] = at(car.along, car.south);
  const road = (x: number, z: number): number => host.streetAt(x, z);
  const carY = road(carX, carZ);
  const yaw = Math.atan2(ux, uz);
  const slope = Math.atan2(road(carX - ux * 1.6, carZ - uz * 1.6) - road(carX + ux * 1.6, carZ + uz * 1.6), 3.2); // prettier-ignore
  const laid = layOut({ x: carX, y: carY, z: carZ }, yaw);
  solids.push(laid.solid(-1, CAR.rear, 1, CAR.front, 1.4));
  const under = parkBuilder();
  wheels(under);
  const rolling = hang('calle-wheels', 'the wheels of the car on 24th Street', under.finish());
  yield;
  const over = parkBuilder();
  shell(over);
  yield;
  cabin(over);
  const top = hang('calle-car', 'the car on 24th Street that hops', over.finish());
  for (const mesh of [rolling, top]) {
    mesh.rotation.order = 'YXZ';
    mesh.position.set(carX, carY + 0.02, carZ);
    mesh.rotation.set(slope, yaw, 0);
  }
  let sinceS = -1;
  let hops = 0;
  let wide = BLOWS_M;
  const stand = ({ lift, pitch, roll: over3 }: Stance): void => {
    // It turns about the axle that stays down, not about its middle.
    const raise = lift + Math.sin(pitch) * CAR.axle + Math.abs(Math.sin(over3)) * 0.35;
    top.position.y = carY + 0.02 + raise;
    top.rotation.set(slope - pitch, yaw, over3);
    // The wheels come along as far as the springs do not reach.
    const off = Math.max(0, pitch - 0.1);
    rolling.position.y = carY + 0.02 + Math.sin(off) * CAR.axle;
    rolling.rotation.set(slope - off, yaw, 0);
  };
  const hop = {
    prompt: 'Hit the switches',
    run(): void {
      sinceS = 0;
      hops = -1;
      host.mixer.cue('airBrake', { at: { x: carX, z: carZ }, strength: 0.7, rate: 1.5 });
      host.mixer.musicBox(CRUISE);
    },
  };
  return {
    above: { solids: [], fromY: Infinity },
    inSeat: false,
    landAt: () => null,
    step({ held, deltaS, elapsedS, x, z }) {
      if (held) return;
      wide = ease(wide, Math.hypot(x - carX, z - carZ), 4, deltaS);
      if (wide < BLOWS_M) blow(elapsedS);
      if (sinceS < 0) return;
      sinceS += deltaS;
      stand(stanceAt(sinceS));
      const now = Math.floor((sinceS - 0.7) / HOP_S);
      if (now > hops && now <= 5) {
        hops = now;
        if (now > 0) host.mixer.cue('stepMetal', { at: { x: carX, z: carZ }, strength: 0.9, rate: 0.5 }); // prettier-ignore
        if (now < 5) host.mixer.cue('airBrake', { at: { x: carX, z: carZ }, strength: 0.35, rate: 2 }); // prettier-ignore
      }
      if (sinceS > SHOW_S) {
        sinceS = -1;
        stand(LOW);
      }
    },
    offer({ onFoot, x, z }) {
      if (!onFoot || sinceS >= 0) return null;
      const [aside, ahead] = laid.into(x, z).map(Math.abs) as [number, number];
      const awayM = Math.hypot(Math.max(0, aside - CAR.half), Math.max(0, ahead - CAR.front));
      return awayM < REACH_M ? hop : null;
    },
    leave() {
      sinceS = -1;
      stand(LOW);
    },
  };
}
