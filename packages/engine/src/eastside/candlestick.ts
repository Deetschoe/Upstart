/** Candlestick: where the stadium was, and the point behind it, where the wind that beat it still works. */

import type { Mesh } from 'three';

import { DARK_WOOD, paint, parkBuilder, STONE, WHITE } from '../park/parts.js';
import { DARK_LEAF } from '../park/plants.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { ball, strut } from '../sights/shapes.js';
import { CONCRETE, LINE, picnic, pillar, slab, STEEL, turned, WOOD, type Site } from '../squares/kit.js'; // prettier-ignore
import type { SquareLife, SquareTools } from '../squares/near-squares.js';
import type { Spot2 } from '../squares/squares-plan.js';
import { BEACH, STADIUM } from './east-plan.js';
import { DARK, lifeOf, sign, torus, WARM } from './kit.js';

const ORANGE = paint(0xe0642c);
const YELLOW = paint(0xe8b92f);
const SAILS = [0xe8542f, 0x2f7fb8, 0xf0c23a, 0x3f9a74, 0xd94f8a].map((hex) => paint(hex));

/** Seen from both sides: sails, paper and cloth. */
function sheet(b: PlaceBuilder, p: Point, q: Point, r: Point, wears: Paint): void {
  b.triangle(p, q, r, wears);
  b.triangle(r, q, p, wears);
}

/** A line of chalk that goes with the ground. */
function chalk({ b, ground }: Site, from: Spot2, to: Spot2): void {
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
  const long = Math.hypot(dx, dz);
  const [sx, sz] = [(dz / long) * 0.13, (-dx / long) * 0.13];
  const n = Math.ceil(long / 7);
  const point = (i: number, side: number): Point => {
    const [x, z] = [from[0] + (dx * i) / n + sx * side, from[1] + (dz * i) / n + sz * side];
    return [x, ground(x, z) + 0.07, z];
  };
  for (let i = 0; i < n; i += 1) b.quad(point(i + 1, -1), point(i + 1, 1), point(i, 1), point(i, -1), LINE); // prettier-ignore
}

export function* stadium(site: Site, { hang, host }: SquareTools): Building<SquareLife> {
  const { b, ground, roll } = site;
  const { at, yaw, seats, mast, board, lever } = STADIUM;
  const spot = (along: number, out: number): Spot2 => turned(at, yaw, along, out);
  // Somebody comes and draws the field again after every rain.
  for (let i = -5; i <= 5; i += 1) chalk(site, spot(i * 9.14, -24.4), spot(i * 9.14, 24.4));
  for (const side of [-24.4, 24.4]) chalk(site, spot(-54.8, side), spot(54.8, side));
  for (const end of [-54.8, 54.8]) chalk(site, spot(end, -24.4), spot(end, 24.4));
  yield;
  // The feet of the stands, all the way round, as the diggers left them.
  for (let i = 0; i < 44; i += 1) {
    const a = (i / 44) * Math.PI * 2;
    const [high, wide] = [0.35 + roll() * 1.5, 1.6 + roll() * 2.6];
    if (roll() < 0.25) continue;
    const foot = spot(Math.sin(a) * 86, Math.cos(a) * 66);
    const turn = yaw + a + roll() * 0.3;
    b.at(foot[0], ground(...foot), foot[1], turn, () => {
      b.box(0, -0.6, 0, wide, high + 0.6, 1.1, i % 5 === 0 ? ORANGE : CONCRETE, CONCRETE);
      for (const x of [-0.5, 0.1, 0.6]) strut(b, [x, high - 0.1, 0], [x + roll() * 0.5, high + 0.5 + roll() * 0.5, roll() - 0.5], 0.05, DARK_WOOD, 3); // prettier-ignore
    });
    slab(site, foot, turn, wide, 1.1, high);
  }
  // One post of the two. The other went to Santa Clara.
  const post = spot(-54.8, 0);
  b.at(post[0], ground(...post), post[1], yaw + Math.PI / 2, () => {
    strut(b, [0, -0.3, 0], [0, 3.05, 0], 0.34, YELLOW);
    strut(b, [-2.82, 3.05, 0], [2.82, 3.05, 0], 0.2, YELLOW);
    for (const x of [-2.82, 2.82]) strut(b, [x, 3.05, 0], [x, 11, 0], 0.16, YELLOW);
  });
  pillar(site, post, 0.3, 3);
  yield;
  // Section 42, row 1, or what a fan could carry back.
  const row = spot(...seats);
  b.at(row[0], ground(...row), row[1], yaw, () => {
    b.box(0, -0.5, -0.1, 6.6, 0.62, 1.3, CONCRETE);
    for (let i = 0; i < 10; i += 1) {
      const x = i * 0.6 - 2.7;
      // One seat has been taken, in the other sense.
      if (i === 6) continue;
      b.box(x, 0.4, 0.04, 0.5, 0.06, 0.44, ORANGE);
      b.box(x, 0.44, -0.24, 0.5, 0.5, 0.06, ORANGE);
      b.box(x, 0.1, -0.1, 0.07, 0.34, 0.3, STEEL);
    }
  });
  // The one mast that was too much trouble.
  const top = 34;
  const face = Math.atan2(at[0] - mast[0], at[1] - mast[1]);
  const lamps: Point[] = Array.from({ length: 18 }, (_, i) => [(i % 6) * 1.7 - 4.25, 1.1 + Math.floor(i / 6) * 1.7, 0.36]); // prettier-ignore
  const mastY = ground(...mast);
  b.at(mast[0], mastY, mast[1], face, () => {
    const legs: readonly Spot2[] = [[-1.4, -1.2], [1.4, -1.2], [1.4, 1.2], [-1.4, 1.2]]; // prettier-ignore
    const on = ([x, z]: Spot2, y: number): Point => [x * (1 - y / 60), y, z * (1 - y / 60)];
    for (const [i, leg] of legs.entries()) {
      strut(b, on(leg, -1), on(leg, top), 0.24, STEEL);
      for (let y = 0; y < top - 4; y += 5) strut(b, on(leg, y), on(legs[(i + 1) % 4]!, y + 5), 0.1, STEEL, 3); // prettier-ignore
    }
    b.box(0, top, 0, 10.6, 5.4, 0.5, DARK);
    for (const [x, y, z] of lamps) b.at(x, top + y, z - 0.08, 0, () => { b.box(0, -0.62, 0, 1.3, 1.24, 0.12, STEEL); }); // prettier-ignore
  });
  slab(site, mast, face, 3, 2.6, 9);
  const bank = parkBuilder();
  bank.shining(() => {
    for (const [x, y, z] of lamps) bank.panel(x, y - 0.55, z, 1.14, 1.1, WARM);
  });
  const lit: Mesh = hang('candlestick-lamps', 'the lamps of the last mast', bank.finish());
  lit.position.set(mast[0], mastY + top, mast[1]);
  lit.rotation.y = face;
  lit.visible = false;
  b.at(lever[0], ground(...lever), lever[1], yaw, () => {
    b.box(0, -0.2, -0.1, 0.12, 1.1, 0.12, DARK_WOOD);
    b.box(0, 0.85, 0, 0.5, 0.7, 0.24, YELLOW);
    strut(b, [0.12, 1.15, 0.14], [0.12, 1.42, 0.3], 0.07, DARK);
  });
  slab(site, lever, yaw, 0.5, 0.3, 1.6);
  yield;
  // What is coming, and since when.
  const by = ground(board[0], board[1]);
  b.at(board[0], by, board[1], board[2], () => {
    for (const x of [-3.4, 3.4]) b.box(x, -0.6, 0, 0.3, 3.4, 0.3, DARK_WOOD);
    b.box(0, 1.6, 0, 9, 4.4, 0.24, WOOD, WHITE);
    sign(b, [0, 4.7, 0.14], 'COMING SOON', 0.8, SAILS[1]!);
    for (const [i, year] of ['2016', '2019', '2023', '2027'].entries()) {
      const x = i * 2 - 3;
      sign(b, [x, 3.36, 0.14], year, 0.5, DARK);
      if (i < 3) strut(b, [x - 0.8, 3.38, 0.2], [x + 0.8, 3.84, 0.2], 0.12, ORANGE);
    }
    sign(b, [0, 2.1, 0.14], 'BRING A JACKET', 0.42, DARK);
  });
  slab(site, [board[0], board[1]], board[2], 9, 0.4, 5);

  // Napkins from the last game. They have not come down yet.
  const paper = parkBuilder();
  for (let i = 0; i < 18; i += 1) {
    const [a, r, y] = [i * 2.4, 0.7 + i * 0.12, 0.2 + i * 0.19];
    paper.at(Math.sin(a) * r, y, Math.cos(a) * r, a * 1.7, () => {
      sheet(paper, [-0.17, 0, 0], [0.17, 0.05, 0.06], [0.05, 0.3, -0.05], i % 4 === 0 ? ORANGE : WHITE); // prettier-ignore
    });
  }
  const napkins = hang('candlestick-napkins', 'napkins in the wind', paper.finish());
  let throws = 0;
  return lifeOf(
    [
      {
        at: lever,
        within: 2.2,
        prompt: 'Throw the switch',
        run() {
          lit.visible = !lit.visible;
          host.mixer.cue('stepMetal', { at: { x: lever[0], z: lever[1] }, strength: 1, rate: 0.6 });
          throws += 1;
          host.note(lit.visible ? (throws === 1 ? 'It still works. The bill goes to a team in Santa Clara' : 'Somewhere in Santa Clara, a meter turns') : 'Dark. The wind did not notice'); // prettier-ignore
        },
      },
    ],
    {
      step({ elapsedS: t }) {
        const [x, z] = spot(Math.sin(t * 0.11) * 40, Math.sin(t * 0.17 + 1) * 20);
        napkins.position.set(x, ground(x, z), z);
        napkins.rotation.y = t * 2.6;
      },
    },
  );
}

/** A cypress that has had the same wind from the same side for sixty years. */
function bent(site: Site, [x, z]: Spot2, high: number): void {
  const { b, ground, roll } = site;
  b.at(x, ground(x, z), z, BEACH.wind, () => {
    let from: Point = [0, -0.4, 0];
    for (let i = 1; i <= 4; i += 1) {
      const to: Point = [(roll() - 0.5) * 0.3, (high * i) / 4 - 0.2 * i, i * i * 0.2];
      strut(b, from, to, 0.42 - i * 0.07, DARK_WOOD);
      from = to;
      if (i > 1) ball(b, to[0], to[1] + 0.5, to[2] + i * 0.55, [1 + i * 0.25, 0.55, 0.9 + i * 0.5], DARK_LEAF, 7, 4); // prettier-ignore
    }
  });
  pillar(site, [x, z], 0.35, high);
}

/** Boards against the wind, and a table behind them that does not blow away. */
function shelter(site: Site, at: Spot2, yaw: number): void {
  const { b, ground } = site;
  b.at(at[0], ground(...at), at[1], yaw, () => {
    for (const [x, z, w, d] of [[0, -1.9, 5, 0.12], [-2.5, -0.6, 0.12, 2.6]] as const) // prettier-ignore
      for (let i = 0; i < 6; i += 1) b.box(x, i * 0.34 - 0.2, z, w, 0.3, d, i % 2 ? WOOD : DARK_WOOD); // prettier-ignore
  });
  slab(site, turned(at, yaw, 0, -1.9), yaw, 5, 0.3, 1.9);
  slab(site, turned(at, yaw, -2.5, -0.6), yaw, 0.3, 2.6, 1.9);
  picnic(site, at, yaw);
}

/** A sail with its mast on z 0, the boom at a man's chest and its colours in bands. */
function rig(b: PlaceBuilder, kind: number): void {
  const edge = (y: number): number => (y < 1.4 ? 0.6 + y : 2.1 - (y - 1.4) * 0.52);
  for (let i = 0; i < 6; i += 1) {
    const [y0, y1] = [0.35 + i * 0.72, 0.35 + (i + 1) * 0.72];
    const wears = i % 3 === 1 ? WHITE : SAILS[(kind + i) % 5]!;
    sheet(b, [0, y0, 0], [0.12, y0, -edge(y0)], [0.12, y1, -edge(y1)], wears);
    sheet(b, [0, y0, 0], [0.12, y1, -edge(y1)], [0, y1, 0], wears);
  }
  strut(b, [0, 0, 0], [0, 4.7, 0], 0.07, DARK, 3);
  for (const x of [-0.16, 0.24]) strut(b, [0, 1.45, 0.06], [x, 1.4, -2.1], 0.05, DARK, 3);
}

const BOARD = [1.35, 0.09, 0.34] as const;

/** Board, sail, and somebody who hangs from it by both arms. */
function surfer(kind: number): PlaceBuilder {
  const b = parkBuilder();
  ball(b, 0, 0.04, -0.2, [BOARD[2], BOARD[1], BOARD[0]], WHITE, 8, 4);
  b.at(0, 0.1, 0.3, 0, () => {
    rig(b, kind);
  });
  // What it leaves behind on the water.
  for (const x of [-0.5, 0.5]) sheet(b, [x * 0.3, 0.02, -1.3], [x * 1.3, 0.02, -5.5], [x * 2.2, 0.02, -5], WHITE); // prettier-ignore
  const skin = paint(0xc98f68);
  for (const z of [-0.75, -0.35]) strut(b, [0.12, 0.1, z], [0.62, 0.82, -0.6], 0.17, DARK);
  strut(b, [0.6, 0.78, -0.6], [0.95, 1.4, -0.62], 0.34, DARK);
  ball(b, 1.05, 1.66, -0.62, [0.14, 0.17, 0.14], skin, 6, 5);
  ball(b, 1.08, 1.74, -0.64, [0.15, 0.12, 0.16], DARK, 6, 4);
  for (const z of [-0.9, -0.35]) strut(b, [0.9, 1.32, z * 0.9], [0.22, 1.5, z], 0.1, skin, 3);
  return b;
}

/** A kite at the end of its string, which starts at the origin and goes to +z. */
function kite(long: number, size: number, colours: readonly [Paint, Paint]): PlaceBuilder {
  const b = parkBuilder();
  strut(b, [0, 0, 0], [0, 0, long], 0.035, WHITE, 3);
  const [l, r, u, d]: readonly Point[] = [[-size, size * 0.3, long + 0.2], [size, size * 0.3, long + 0.2], [0, size * 1.2, long], [0, -size * 1.5, long]] as const; // prettier-ignore
  const mid: Point = [0, size * 0.3, long];
  for (const [p, q, wears] of [[u, l, colours[0]], [l, d, colours[1]], [d, r, colours[0]], [r, u, colours[1]]] as const) sheet(b, mid, p!, q!, wears); // prettier-ignore
  let from = d!;
  for (let i = 1; i <= 7; i += 1) {
    const to: Point = [Math.sin(i * 1.1) * size * 0.45, -size * (1.5 + i * 0.7), long + i * 0.16];
    strut(b, from, to, 0.04, WHITE, 3);
    sheet(b, [to[0] - size * 0.24, to[1], to[2]], [to[0], to[1] + 0.12, to[2]], [to[0] + size * 0.24, to[1] + 0.05, to[2]], colours[i % 2]!); // prettier-ignore
    from = to;
  }
  return b;
}

/** How long a loop takes, and how many of them the string can take. */
export const LOOPS = Object.freeze({ s: 2.2, count: 4, goneS: 9 });

export function* point(site: Site, { hang, host }: SquareTools): Building<SquareLife> {
  const { b, ground, roll } = site;
  const { reel, wind, hands, tables, trees, name, racks, sail } = BEACH;
  for (const [x, z, turn] of tables) shelter(site, [x, z], turn);
  for (const [i, tree] of trees.entries()) bent(site, tree, 3.6 + (i % 3) * 0.7);
  yield;
  b.at(name[0], ground(name[0], name[1]), name[1], name[2], () => {
    for (const x of [-2.6, 2.6]) b.box(x, -0.5, 0, 0.36, 2.6, 0.36, DARK_WOOD);
    b.box(0, 0.7, 0, 5.6, 1.2, 0.2, WOOD);
    for (const turn of [0, Math.PI]) {
      b.at(0, 1.3, 0, turn, () => {
        sign(b, [0, 0, 0.11], 'CANDLESTICK POINT', 0.36, YELLOW);
        sign(b, [0, -0.42, 0.11], 'STATE PARK / WIND INCLUDED', 0.17, WHITE);
      });
    }
  });
  slab(site, [name[0], name[1]], name[2], 5.6, 0.4, 2.1);
  // Sails that dry, and the boards that go with them.
  for (const [i, [x, z]] of racks.entries()) {
    b.at(x, ground(x, z), z, wind + 0.4 * i, () => {
      b.at(0, 0.02, 0, 0, () => {
        ball(b, 1.1, 0.12, -0.2, [0.34, 0.09, 1.35], SAILS[(i + 3) % 5]!, 8, 4);
        for (let k = 0; k < 5; k += 1) {
          const [p, q] = [k * 0.85, (k + 1) * 0.85];
          const [a, c] = [2 - k * 0.38, 2 - (k + 1) * 0.38];
          b.quad([-a, 0.09, -p], [0, 0.13, -p], [0, 0.13, -q], [-c, 0.09, -q], k % 2 ? WHITE : SAILS[(i + k) % 5]!); // prettier-ignore
        }
        strut(b, [0, 0.14, 0.3], [0, 0.14, -4.4], 0.07, DARK, 3);
      });
    });
  }
  yield;
  // Stones where the land stops. It was all made of them, and of what the city threw away.
  for (let i = 0; i < 30; i += 1) {
    const [x0, z0] = [BEACH.shore[0] - i * 3.1, BEACH.shore[1] + i * 5.3];
    for (let out = 0; out < 60; out += 1.5) {
      const [x, z] = [x0 + out * 0.86, z0 + out * 0.5];
      if (ground(x, z) > 0.25) continue;
      if (out > 0) ball(b, x - roll(), ground(x, z) + 0.1, z + roll(), [0.6 + roll() * 0.8, 0.4 + roll() * 0.5, 0.6 + roll() * 0.6], i % 4 ? STONE : CONCRETE, 6, 4); // prettier-ignore
      break;
    }
  }
  // A winch off some boat, bolted to a post: whoever comes may fly it.
  const reelY = ground(...reel);
  b.at(reel[0], reelY, reel[1], wind, () => {
    b.box(0, -0.4, 0, 0.26, 1.5, 0.26, DARK_WOOD);
  });
  torus(b, [reel[0], reelY + 1.08, reel[1]], 0.17, 0.06, () => YELLOW, 9, 5);
  pillar(site, reel, 0.25, 1.4);
  yield;
  const kites = [
    { mesh: hang('candlestick-kite', 'the kite on the post', kite(27, 1.25, [SAILS[0]!, YELLOW]).finish()), at: reel, up: 1.2 },
    ...hands.map(([x, z], i) => ({
      mesh: hang(`candlestick-kite-${String(i + 1)}`, 'a kite', kite(19 + i * 16, 0.8 + i * 0.5, [SAILS[1 + i]!, SAILS[4 - i]!]).finish()),
      at: [x, z] as Spot2, up: 1.35,
    })),
  ]; // prettier-ignore
  for (const { mesh, at, up } of kites) {
    mesh.position.set(at[0], ground(...at) + up, at[1]);
    mesh.rotation.order = 'YXZ';
  }
  const surfers = [0, 1].map((i) => hang(`candlestick-surfer-${String(i)}`, 'somebody on a sailing board', surfer(i * 2).finish())); // prettier-ignore

  let [loops, inLoop, gone] = [0, 0, 0];
  const said = ['A loop. The wind did most of it', 'Two. A dog has sat down to watch', 'Three. The string has opinions about a fourth']; // prettier-ignore
  return lifeOf(
    [
      {
        at: reel,
        within: 2.4,
        prompt: 'Fly a loop',
        isOpen: () => inLoop === 0 && gone === 0,
        run() {
          inLoop = LOOPS.s;
          loops += 1;
          host.mixer.cue('swing', { at: { x: reel[0], z: reel[1] }, strength: 0.8 });
          if (loops < LOOPS.count) host.note(said[loops - 1]!);
        },
      },
    ],
    {
      step({ deltaS, elapsedS: t }) {
        if (inLoop > 0) {
          inLoop = Math.max(0, inLoop - deltaS);
          if (inLoop === 0 && loops === LOOPS.count) {
            [gone, loops] = [LOOPS.goneS, 0];
            host.note('It is on its way to Oakland. There is another one in the box');
          }
        }
        gone = Math.max(0, gone - deltaS);
        for (const [i, { mesh, at, up }] of kites.entries()) {
          const own = i === 0;
          const a = own ? (1 - inLoop / LOOPS.s) * Math.PI * 2 : 0;
          mesh.rotation.set(
            -(0.72 + Math.sin(t * 0.7 + i * 2) * 0.05 + (own && inLoop > 0 ? (1 - Math.cos(a)) * 0.2 : 0)),
            wind + (i - 1) * 0.16 + Math.sin(t * 0.43 + i) * 0.09 + (own && inLoop > 0 ? Math.sin(a) * 0.3 : 0),
            Math.sin(t * 1.9 + i) * 0.14 + (own && inLoop > 0 ? a : 0),
          ); // prettier-ignore
          if (!own) continue;
          // Off the hook it goes where everything goes here.
          const away = gone > 0 ? (LOOPS.goneS - gone) * 11 : 0;
          mesh.position.set(at[0] + Math.sin(wind) * away, reelY + up + away * 0.55, at[1] + Math.cos(wind) * away); // prettier-ignore
          mesh.visible = gone === 0 || gone > 2;
        }
        for (const [i, mesh] of surfers.entries()) {
          // An eight on the water, so that both of them come by the shore on the same tack.
          const w = t * (0.115 + i * 0.017) + i * 2.4;
          const [s, c] = [Math.sin(w), Math.cos(w)];
          const [x, z] = turned(sail.at, sail.yaw, s * 78, Math.sin(w * 2) * 17 + i * 9);
          const [vx, vz] = turned([0, 0], sail.yaw, c * 78, Math.cos(w * 2) * 34);
          mesh.position.set(x, sail.y + Math.sin(t * 2.3 + i) * 0.06, z);
          // Who hangs out on the one side leans the sail over to the other.
          mesh.rotation.set(Math.sin(t * 2.9 + i * 2) * 0.05 - 0.04, Math.atan2(vx, vz), -0.2 + Math.sin(t * 1.3 + i) * 0.07, 'YXZ'); // prettier-ignore
        }
      },
    },
  );
}
