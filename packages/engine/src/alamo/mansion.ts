/**
 * The mansion on the corner of Steiner Street and Golden Gate Avenue, built in 1892 like a small
 * French château in a dozen colours, and the long house with two turrets behind it.
 *
 * Where its walls are and how high is the city's model; what is on them is after photographs.
 */

import { CHEEK_M, type Entry, planEntry } from './entry.js';
import { type Flat, Kit, paint, rgb } from './kit.js';
import { hipped } from './ladies.js';
import {
  archBoard,
  bay,
  door,
  gable,
  garage,
  type House,
  picker,
  post,
  sash,
  type Scheme,
  spike,
  stairs,
} from './parts.js';
import { groundOf, type Plot } from './plots.js';

const ROSE: Scheme = Object.freeze({
  body: 0xc48b7a,
  trim: 0x5a9a8f,
  accent: 0x9dbccb,
  door: 0x2f6a66,
  roof: 0xa65a4c,
  foot: 0x7d7772,
});
const CREAM = 0xf0e6c6;
const SLATE = 0x77706f;
const GOLD = 0xc9982f;
const WINE = 0x6d2b30;
/** The bands of the slates, decimetres. */
const BANDS = 9;

/** How many windows the bell can light: one to a note, from the door up to the tower. */
export const STAINED = 12;

export function mansionEntry(plot: Plot): Entry {
  return planEntry(plot, { u0: 9.45, u1: 11.35, riseM: 1.35, headW: 0.35 });
}

const arc = ([cu, cw]: Flat, r: number, from: number, to: number, sides: number): Flat[] =>
  Array.from({ length: sides + 1 }, (_, i): Flat => {
    const turn = from + ((to - from) * i) / sides;
    return [cu + Math.sin(turn) * r, cw + Math.cos(turn) * r];
  });

export function buildMansion(plot: Plot, leastM: number): Kit {
  const { x, z, headingRad, ground, foot } = plot;
  const kit = new Kit({ x, z, y: Math.max(...ground), headingRad }, leastM);
  const entry = mansionEntry(plot);
  const house: House = { kit, plot, scheme: ROSE, entry, pick: picker(plot.index) };
  const trim = paint('paint', ROSE.trim);
  const cream = paint('paint', CREAM);
  const gold = paint('gold', GOLD);
  const wine = paint('paint', WINE);
  const frieze = paint('frieze', ROSE.accent);
  const roof = paint('shingles', SLATE);
  const chimney = paint('stone', 0xb4623e);
  const wall = paint('boards', ROSE.body);
  const first = entry.floorY;
  const second = first + 3.75;
  const eaveY = second + 3.55;
  const ridgeY = eaveY + 5.1;
  const right = 24.2;

  // The arcade the door is behind, and the way in through the wall.
  const [p0, p1] = [7.6, 13.2];
  const porchW = 1.15;
  const porchTop = second - 0.12;
  const beam = porchTop - 0.62;
  const [in0, in1] = [entry.u0 - CHEEK_M, entry.u1 + CHEEK_M];

  // The walls the model has: a grey basement, boards, and a band of white scrolls below the eaves.
  const { ring } = plot;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length] ?? a;
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.05) return;
    kit.wall(a, b, foot, first - 0.1, paint('stone', ROSE.foot));
    const isBack = b[0] < a[0] - 1;
    if (Math.abs(a[1]) < 0.2 && Math.abs(b[1]) < 0.2 && a[0] < in0 && b[0] > in1) {
      // Its front has the doorway cut out of it, or nobody ever sees the door.
      const at = (u: number): Flat => [u, a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0])];
      const high = eaveY - first + 0.1;
      kit.wall(a, at(in0), first - 0.1, eaveY, wall, 0, high);
      kit.wall(at(in1), b, first - 0.1, eaveY, wall, 0, high);
      kit.wall(at(in0), at(in1), beam, eaveY, wall, beam - first + 0.1, high);
    } else kit.wall(a, b, first - 0.1, eaveY, isBack ? paint('storeys', ROSE.body, 9) : wall);
    if (isBack) return;
    kit.against(a, b, (long) => {
      if (long < 0.9) return;
      kit.wall([0, 0.05], [long, 0.05], second - 0.62, second - 0.06, frieze);
      kit.wall([0, 0.05], [long, 0.05], eaveY - 0.72, eaveY - 0.12, frieze);
      kit.box([0, long], [first - 0.2, first + 0.02], [0, 0.12], trim, 'nothing under');
      kit.moulding(
        [
          [0, 0],
          [long, 0],
        ],
        second - 0.1,
        [
          [0.05, 0],
          [0.18, 0.08],
          [0.18, 0.2],
          [0, 0.26],
        ],
        cream,
      );
      kit.moulding(
        [
          [0, 0],
          [long, 0],
        ],
        eaveY - 0.16,
        [
          [0.05, 0],
          [0.45, 0.1],
          [0.45, 0.24],
          [0, 0.3],
        ],
        trim,
      );
    });
  });

  // One steep roof, slate and red by turns, with a chimney through it.
  hipped(kit, [0.9, right + 0.35], [-9.2, 0.35], eaveY + 0.06, ridgeY, roof);
  kit.box([16.4, 17.5], [eaveY, ridgeY + 2.6], [-6, -5], chimney, 'nothing under');
  kit.box([16.28, 17.62], [ridgeY + 2.2, ridgeY + 2.45], [-6.1, -4.88], cream, 'all');
  kit.wall([17.5, -6], [16.4, -6], eaveY, ridgeY + 2.6, chimney);
  const crest = [(0.9 + right + 0.35) / 2 - 7.8, (0.9 + right + 0.35) / 2 + 7.8] as const;
  if (kit.isFine) {
    kit.wall(
      [crest[0], -4.42],
      [crest[1], -4.42],
      ridgeY - 0.05,
      ridgeY + 0.4,
      paint('rail', GOLD, 2),
    );
    kit.wall(
      [crest[1], -4.43],
      [crest[0], -4.43],
      ridgeY - 0.05,
      ridgeY + 0.4,
      paint('rail', GOLD, 2),
    );
  }
  for (const u of crest) spike(kit, [u, -4.42], ridgeY - 0.1, 1.5, gold);

  // Dormers.
  const dormer = (u: number, stained: number): void => {
    const [a, b] = [u - 0.85, u + 0.85];
    const w = -0.55;
    kit.wall([a, w], [b, w], eaveY, eaveY + 1.75, wall);
    kit.wall([b, w], [b, w - 1.6], eaveY, eaveY + 1.75, wall);
    kit.wall([a, w - 1.6], [a, w], eaveY, eaveY + 1.75, wall);
    kit.against([a, w], [b, w], () => {
      sash(house, 0.85, 1.15, eaveY + 0.35, 1.3, { hood: 'flat', stained });
    });
    gable(house, {
      u0: a - 0.08,
      u1: b + 0.08,
      eaveY: eaveY + 1.75,
      ridgeY: eaveY + 3.15,
      faceW: w + 0.02,
      backW: w - 2.9,
      face: paint('sunburst', GOLD),
      roof,
      overM: 0.28,
      finial: true,
    });
  };
  dormer(8.2, 8);
  dormer(14.8, 9);

  const base: Flat[] = [
    [p0, 0],
    [p0, porchW],
    [entry.u0 - CHEEK_M, porchW],
  ];
  const other: Flat[] = [
    [entry.u1 + CHEEK_M, porchW],
    [p1, porchW],
    [p1, 0],
  ];
  const stone = paint('stone', ROSE.foot);
  const floor = paint('steps', rgb(0x9c958c));
  for (const line of [base, other]) {
    kit.walls(line, foot, first, stone);
    kit.walls(line, first + 0.08, first + 0.78, paint('rail', ROSE.trim));
    kit.moulding(
      line,
      first + 0.76,
      [
        [-0.08, 0],
        [0.08, 0],
        [0.08, 0.12],
        [-0.08, 0.12],
      ],
      cream,
    );
  }
  kit.level(
    [
      [p0, porchW],
      [entry.u0 - CHEEK_M, porchW],
      [entry.u0 - CHEEK_M, 0],
      [p0, 0],
    ],
    first,
    floor,
  );
  kit.level(
    [
      [entry.u1 + CHEEK_M, porchW],
      [p1, porchW],
      [p1, 0],
      [entry.u1 + CHEEK_M, 0],
    ],
    first,
    floor,
  );
  const rose = paint('paint', ROSE.body);
  const posts = [p0 + 0.16, entry.u0 - 0.14, entry.u1 + 0.14, p1 - 0.16];
  for (const u of posts) {
    // They stand in pairs, turquoise with a gold head.
    for (const du of [-0.13, 0.13]) {
      post(
        kit,
        [u + du, porchW - 0.16],
        first + 0.8,
        beam - 0.55,
        0.095,
        paint('paint', 0x3f9c97),
        gold,
      );
    }
    kit.box(
      [u - 0.3, u + 0.3],
      [first, first + 0.8],
      [porchW - 0.34, porchW + 0.03],
      rose,
      'nothing under',
    );
    // What the arches leave open over a pair of them.
    const [from, to] = [Math.max(p0, u - 0.13), Math.min(p1, u + 0.13)];
    kit.wall([from, porchW - 0.02], [to, porchW - 0.02], beam - 0.6, beam + 0.02, rose);
  }
  posts.slice(1).forEach((to, i) => {
    const from = posts[i] ?? to;
    archBoard(kit, [from + 0.12, to - 0.12], beam - 0.6, beam + 0.02, porchW - 0.02, rose);
  });
  const deck: Flat[] = [
    [p0, 0],
    [p0, porchW],
    [p1, porchW],
    [p1, 0],
  ];
  kit.walls(deck, beam, porchTop, frieze);
  kit.level(deck, beam, paint('paint', WINE), true);
  kit.level(deck, porchTop, paint('deck', 0x6f6a66));
  kit.moulding(
    deck,
    porchTop - 0.12,
    [
      [0, 0],
      [0.18, 0.06],
      [0.18, 0.16],
      [0, 0.22],
    ],
    cream,
  );
  kit.walls(deck, porchTop + 0.1, porchTop + 0.72, paint('rail', ROSE.trim));
  // What the door is in: a dark red wall with a light over it.
  const inner = entry.doorW;
  kit.walls(
    [
      [in0, 0.02],
      [in0, inner],
      [in1, inner],
      [in1, 0.02],
    ],
    first,
    beam,
    wine,
  );
  kit.level(
    [
      [in0, 0],
      [in1, 0],
      [in1, inner],
      [in0, inner],
    ],
    beam,
    wine,
    true,
  );
  door(house, 2.75, 1.7);
  // The bell: a brass plate beside the door, and a white button on it.
  kit.box(
    [in1 - 0.15, in1 - 0.05],
    [first + 1.12, first + 1.4],
    [inner, inner + 0.03],
    gold,
    'all',
  );
  kit.box(
    [in1 - 0.125, in1 - 0.075],
    [first + 1.235, first + 1.285],
    [inner + 0.03, inner + 0.055],
    cream,
    'all',
  );
  kit.against([0, 0], [right, 0], () => {
    sash(house, 8.45, 1.05, first + 0.7, 2.05, { stained: 2, arched: false });
    sash(house, 12.35, 1.05, first + 0.7, 2.05, { stained: 1 });
    for (const [u, turn] of [
      [8.6, 5],
      [10.4, 4],
      [12.2, 3],
    ] as const) {
      sash(house, u, 1.1, second + 0.6, 2.05, { hood: 'gable', stained: turn });
    }
    // Plain ones where the wall is plain.
    sash(house, 19.3, 1, first + 0.8, 1.9, {});
    sash(house, 19.3, 1, second + 0.8, 1.7, {});
  });
  stairs(house);

  // A bow window, and over it an open loggia with a rail and three arches.
  const bow = arc([15.5, -0.55], 2, -1.29, 1.29, 6);
  bay(house, {
    line: bow,
    y0: foot,
    y1: second - 0.1,
    floors: [first],
    storeyM: 3.7,
    between: 'frieze',
    sash: { hood: 'flat' },
  });
  kit.level(bow, second - 0.08, paint('deck', 0x6f6a66));
  kit.moulding(
    bow,
    second - 0.62,
    [
      [0.03, 0],
      [0.05, 0.4],
      [0.24, 0.48],
      [0.24, 0.6],
      [0, 0.66],
    ],
    cream,
  );
  kit.walls(bow, second, second + 0.74, paint('rail', ROSE.trim));
  kit.moulding(
    bow,
    second + 0.72,
    [
      [-0.06, 0],
      [0.08, 0],
      [0.08, 0.1],
      [-0.06, 0.1],
    ],
    cream,
  );
  const [l0, l1] = [13.75, 17.25];
  kit.wall([l0, 0.03], [l1, 0.03], second, eaveY - 0.75, wine);
  kit.against([l0, 0.03], [l1, 0.03], (long) => {
    sash(house, long / 2, 1.5, second + 0.5, 2.3, { stained: 6, hood: 'none' });
    sash(house, long / 2 - 1.3, 0.75, second + 0.6, 2, { hood: 'none' });
    sash(house, long / 2 + 1.3, 0.75, second + 0.6, 2, { hood: 'none' });
  });
  const pillars = [l0 + 0.1, 14.95, 16.05, l1 - 0.1];
  for (const u of pillars)
    post(kit, [u, 0.72], second + 0.72, eaveY - 1.35, 0.1, paint('paint', 0x3f9c97), gold);
  pillars.slice(1).forEach((to, i) => {
    archBoard(
      kit,
      [(pillars[i] ?? to) + 0.1, to - 0.1],
      eaveY - 1.4,
      eaveY - 0.5,
      0.78,
      paint('paint', ROSE.body),
    );
  });
  const hood: Flat[] = [
    [l0 - 0.1, 0],
    [l0 - 0.1, 0.8],
    [l1 + 0.1, 0.8],
    [l1 + 0.1, 0],
  ];
  kit.level(hood, eaveY - 0.5, wine, true);
  kit.walls(hood, eaveY - 0.5, eaveY + 0.1, frieze);
  kit.moulding(
    hood,
    eaveY - 0.02,
    [
      [0, 0],
      [0.3, 0.1],
      [0.3, 0.22],
      [0, 0.28],
    ],
    trim,
  );
  gable(house, {
    u0: l0 - 0.1,
    u1: l1 + 0.1,
    eaveY: eaveY + 0.2,
    ridgeY: eaveY + 2.1,
    faceW: 0.78,
    backW: -1.6,
    face: paint('sunburst', GOLD),
    roof,
    overM: 0.3,
    finial: true,
  });

  tower(house, [22.75, -1.35], 2.05, second, eaveY, foot);
  turret(house, [3.5, -1.75], 1.75, first, second, eaveY);
  pavilion(house, first, second, eaveY);

  // The garden: a fence of lattice, and two lamps at the gate.
  const gate = gateOf(plot);
  const lattice = (u0: number, u1: number): void => {
    const y = Math.min(groundOf(plot, u0, gate), groundOf(plot, u1, gate));
    const [low, high] = [
      y - 0.3,
      Math.max(groundOf(plot, u0, gate), groundOf(plot, u1, gate)) + 1.15,
    ];
    kit.wall([u0, gate], [u1, gate], low, y + 0.42, paint('paint', ROSE.body));
    kit.wall([u0, gate], [u1, gate], y + 0.42, high, paint('rail', CREAM, 1));
    kit.wall([u1, gate - 0.08], [u0, gate - 0.08], low, high, paint('rail', CREAM, 1));
    kit.box([u0, u1], [high, high + 0.1], [gate - 0.13, gate + 0.05], trim, 'nothing under');
    kit.box(
      [u0 + 0.05, u1 - 0.05],
      [y, y + 0.7],
      [gate - 0.75, gate - 0.12],
      paint('flowers', 0xd36a86),
      'nothing under',
    );
  };
  for (const [a, b] of GARDEN) lattice(a, b);
  for (const u of GATE_LAMPS) {
    const y = groundOf(plot, u, gate);
    kit.box(
      [u - 0.17, u + 0.17],
      [y - 0.3, y + 1.55],
      [gate - 0.25, gate + 0.09],
      paint('paint', ROSE.body),
      'nothing under',
    );
    kit.box(
      [u - 0.22, u + 0.22],
      [y + 1.5, y + 1.6],
      [gate - 0.3, gate + 0.14],
      trim,
      'nothing under',
    );
    lantern(kit, [u, gate - 0.08], y + 1.6);
  }
  const height = (u: number, w: number): number => groundOf(plot, u, w) + 0.03;
  kit.slab([-0.2, right + 0.4], [-1.2, plot.pathM + 0.3], height, paint('slabs', 0xa39c92));
  return kit;
}

/** How far out of the front the fence and the gate are. */
export function gateOf(plot: Plot): number {
  return Math.min(plot.pathM, 2.35) - 0.1;
}

/** Where the fence of the mansion runs, along its front, and where the lamps of its gate stand. */
export const GARDEN: readonly Flat[] = Object.freeze([
  [1.2, 8.2],
  [12.6, 24],
]);
export const GATE_LAMPS: readonly number[] = Object.freeze([8.75, 12.05]);

function lantern(kit: Kit, at: Flat, y: number): void {
  const teal = paint('paint', 0x2f7f78);
  kit.turned(
    at,
    [
      [0.05, y],
      [0.05, y + 0.22],
      [0.12, y + 0.28],
    ],
    6,
    teal,
  );
  kit.turned(
    at,
    [
      [0.12, y + 0.28],
      [0.17, y + 0.62],
    ],
    6,
    paint('lamp', 0xffd9a0),
  );
  kit.turned(
    at,
    [
      [0.22, y + 0.62],
      [0.12, y + 0.78],
      [0, y + 1],
    ],
    6,
    teal,
  );
}

/** The round tower at the corner: it hangs over the street on a striped bowl and has a red hat. */
function tower(
  house: House,
  c: Flat,
  r: number,
  second: number,
  eaveY: number,
  foot: number,
): void {
  const { kit } = house;
  const [from, to] = [-1.75, 2.9];
  const cream = paint('paint', CREAM);
  const rose = paint('paint', ROSE.body);
  const teal = paint('paint', ROSE.trim);
  const wine = paint('paint', WINE);
  kit.turned(
    c,
    [
      [r * 0.86, foot],
      [r * 0.86, second - 2.1],
    ],
    12,
    paint('stone', ROSE.foot),
    [from, to],
  );
  const bowl: [number, number][] = [
    [r * 0.6, second - 2.1],
    [r * 0.76, second - 1.75],
    [r * 0.8, second - 1.6],
    [r * 0.9, second - 1.2],
    [r * 0.94, second - 1.05],
    [r * 1.0, second - 0.6],
    [r * 1.07, second - 0.45],
    [r * 1.07, second - 0.1],
    [r, second],
  ];
  kit.turned(c, bowl, 12, [rose, cream, teal, cream, rose, wine, cream, teal], [from, to]);
  const line = arc(c, r, from, to, 8);
  const third = eaveY + 0.2;
  bay(house, {
    line,
    y0: second - 0.02,
    y1: third,
    floors: [second],
    storeyM: 3.65,
    between: 'frieze',
    sash: { stained: 7, hood: 'flat' },
  });
  kit.moulding(
    line,
    third - 0.75,
    [
      [0.03, 0],
      [0.05, 0.42],
      [0.42, 0.56],
      [0.42, 0.72],
      [0, 0.8],
    ],
    cream,
  );
  // A storey more, narrower, with an iron balcony round it.
  const upper = r * 0.82;
  const high = 2.55;
  kit.turned(
    c,
    [
      [r + 0.3, third],
      [upper, third + 0.05],
    ],
    12,
    paint('shingles', ROSE.roof, 0, BANDS),
  );
  kit.turned(
    c,
    [
      [upper + 0.32, third + 0.05],
      [upper + 0.32, third + 0.72],
    ],
    12,
    paint('rail', 0x2d3638),
  );
  const ringLine = arc(c, upper, from - 0.5, to + 0.5, 9);
  bay(house, {
    line: ringLine,
    y0: third,
    y1: third + high,
    floors: [third],
    storeyM: high + 0.35,
    between: 'boards',
    sash: { stained: 10, hood: 'none' },
  });
  kit.turned(
    c,
    [
      [upper, third],
      [upper, third + high],
    ],
    9,
    paint('boards', ROSE.body),
    [to + 0.5, from - 0.5 + 2 * Math.PI],
  );
  const capY = third + high;
  kit.turned(
    c,
    [
      [upper + 0.04, capY - 0.3],
      [upper + 0.36, capY - 0.08],
      [upper + 0.36, capY + 0.06],
    ],
    12,
    teal,
  );
  const cone = capY + 4.1;
  kit.turned(
    c,
    [
      [upper + 0.4, capY + 0.04],
      [upper * 0.72, capY + 1.25],
      [0, cone],
    ],
    12,
    paint('shingles', ROSE.roof, 0, 6),
  );
  // Four small pointed windows in the hat, and gold on top of it all.
  for (const turn of [-1.1, 0.1, 1.3, 2.5]) {
    const at = (rr: number, side: number): Flat => [
      c[0] + Math.sin(turn) * rr + Math.cos(turn) * side,
      c[1] + Math.cos(turn) * rr - Math.sin(turn) * side,
    ];
    kit.against(at(upper * 0.95, -0.42), at(upper * 0.95, 0.42), () => {
      kit.box([0.05, 0.79], [capY + 0.1, capY + 0.95], [-0.8, 0.05], teal, 'front and sides');
      sash(house, 0.42, 0.62, capY + 0.18, 0.72, { hood: 'none', stained: 12 });
      kit.piece(
        [
          [-0.06, capY + 0.92, 0.1],
          [0.9, capY + 0.92, 0.1],
          [0.42, capY + 1.6, 0.1],
        ],
        paint('sunburst', GOLD),
      );
      kit.piece(
        [
          [-0.08, capY + 0.9, -1],
          [-0.08, capY + 0.9, 0.12],
          [0.42, capY + 1.66, 0.12],
          [0.42, capY + 1.66, -1],
        ],
        wine,
      );
      kit.piece(
        [
          [0.92, capY + 0.9, 0.12],
          [0.92, capY + 0.9, -1],
          [0.42, capY + 1.66, -1],
          [0.42, capY + 1.66, 0.12],
        ],
        wine,
      );
    });
  }
  spike(kit, c, cone - 0.15, 1.7, paint('gold', GOLD));
}

/** The second one, at the far end. */
function turret(
  house: House,
  c: Flat,
  r: number,
  first: number,
  second: number,
  eaveY: number,
): void {
  const { kit, plot } = house;
  const line = arc(c, r, -1.9, 1.9, 6);
  const high = eaveY + 1.1;
  bay(house, {
    line,
    y0: plot.foot,
    y1: high,
    floors: [first, second],
    storeyM: 3.7,
    between: 'frieze',
    sash: { hood: 'flat', stained: 11 },
  });
  kit.moulding(
    line,
    high - 0.7,
    [
      [0.03, 0],
      [0.05, 0.36],
      [0.36, 0.5],
      [0.36, 0.64],
      [0, 0.7],
    ],
    paint('paint', CREAM),
  );
  kit.turned(
    c,
    [
      [r + 0.4, high - 0.02],
      [r * 0.62, high + 1.2],
      [0, high + 3.7],
    ],
    10,
    paint('shingles', ROSE.roof, 0, 6),
  );
  spike(kit, c, high + 3.55, 1.3, paint('gold', GOLD));
}

/** On the avenue: a wing with a gold sun in its gable, an open porch and the garages under it. */
function pavilion(house: House, first: number, second: number, eaveY: number): void {
  const { kit, plot } = house;
  const [a, b] = [plot.ring.find(([u]) => u > 25.4), plot.ring.find(([u, w]) => u > 25 && w < -8)];
  if (a === undefined || b === undefined) return;
  const teal = paint('paint', 0x3f9c97);
  const gold = paint('gold', GOLD);
  kit.against(a, b, (long) => {
    const top = eaveY + 0.1;
    const out = 0.5;
    const line: Flat[] = [
      [0.05, 0],
      [0.05, out],
      [long - 0.05, out],
      [long - 0.05, 0],
    ];
    kit.walls(line, second - 0.75, second - 0.05, paint('frieze', ROSE.accent));
    kit.level(line, second - 0.75, paint('paint', WINE), true);
    kit.level(line, second - 0.05, paint('deck', 0x6f6a66));
    kit.walls(line, second, second + 0.72, paint('rail', ROSE.trim));
    for (const y of [first, second]) {
      const head = y === first ? second - 0.75 : top - 0.55;
      for (const u of [0.3, 0.56, long - 0.56, long - 0.3]) {
        post(kit, [u, out - 0.14], y === first ? y : y + 0.7, head - 0.5, 0.1, teal, gold);
      }
      archBoard(
        kit,
        [0.62, long - 0.62],
        head - 1.15,
        head + 0.02,
        out - 0.04,
        paint('paint', ROSE.body),
      );
      sash(house, long / 2, 1.7, y + 0.5, 2.3, { hood: 'none', stained: y === first ? 1 : 6 });
    }
    kit.walls(line, top - 0.55, top, paint('frieze', ROSE.accent));
    kit.level(line, top - 0.55, paint('paint', WINE), true);
    kit.moulding(
      line,
      top - 0.1,
      [
        [0, 0],
        [0.24, 0.06],
        [0.24, 0.18],
        [0, 0.24],
      ],
      paint('paint', CREAM),
    );
    gable(house, {
      u0: 0.02,
      u1: long - 0.02,
      eaveY: top + 0.1,
      ridgeY: top + 2.6,
      faceW: out,
      backW: -4.2,
      face: paint('sunburst', GOLD),
      roof: paint('shingles', ROSE.roof, 0, BANDS),
      overM: 0.36,
      finial: true,
    });
    const ground = plot.ground[1];
    const high = first - ground - 0.25;
    if (high > 1.4) {
      kit.wall(
        [0.6, 0.06],
        [long - 0.6, 0.06],
        ground - 0.4,
        ground + high,
        paint('garage', 0x3f4a4c, 0),
      );
    }
  });
}

const TEAL: Scheme = Object.freeze({
  body: 0x3d6678,
  trim: 0xc3a45a,
  accent: 0x74333c,
  door: 0x4a2a24,
  roof: 0x9a5247,
  foot: 0x5b6266,
});

/** The long blue house next door but one, with a round turret at either end of its front. */
export function turretsEntry(plot: Plot): Entry {
  const middle = plot.widthM / 2;
  return planEntry(plot, { u0: middle - 0.95, u1: middle + 0.95, riseM: 1.9, headW: -0.06 });
}

export function buildTurrets(plot: Plot, leastM: number): Kit {
  const { x, z, headingRad, ground, foot, ring, widthM: wide } = plot;
  const kit = new Kit({ x, z, y: Math.max(...ground), headingRad }, leastM);
  const middle = wide / 2;
  const entry = turretsEntry(plot);
  const house: House = { kit, plot, scheme: TEAL, entry, pick: picker(plot.index) };
  const trim = paint('paint', TEAL.trim);
  const wine = paint('paint', TEAL.accent);
  const wall = paint('boards', TEAL.body);
  const first = entry.floorY;
  const storeyM = 4.3;
  const eaveY = first + 3 * storeyM;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length] ?? a;
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const isFront = Math.min(a[1], b[1]) > -4;
    // Its front has the doorway cut out of it.
    if (long < 0.05 || (isFront && long > wide * 0.8)) return;
    kit.wall(a, b, foot, eaveY, isFront ? wall : paint('storeys', TEAL.body, 40));
  });
  const [a, b] = [entry.u0 - CHEEK_M, entry.u1 + CHEEK_M];
  const arch = first + 3.25;
  for (const [p, q, y] of [
    [0, a, foot],
    [b, wide, foot],
    [a, b, arch],
  ] as const) {
    kit.wall([p, 0], [q, 0], y, eaveY, wall, y - foot, eaveY - foot);
  }
  kit.walls(
    [
      [a, 0],
      [a, entry.doorW],
      [b, entry.doorW],
      [b, 0],
    ],
    first,
    arch,
    wine,
  );
  kit.level(
    [
      [a, 0],
      [b, 0],
      [b, entry.doorW],
      [a, entry.doorW],
    ],
    arch,
    wine,
    true,
  );
  archBoard(kit, [a, b], arch - 1.2, arch + 0.5, 0.06, trim);
  door(house, 2.6, 1.6);
  stairs(house);
  kit.against([0, 0], [wide, 0], () => {
    kit.wall(
      [a - 0.5, 0.05],
      [b + 0.5, 0.05],
      arch + 0.35,
      first + storeyM - 0.02,
      paint('frieze', TEAL.accent),
    );
    for (let floor = 1; floor < 3; floor += 1) {
      const y = first + floor * storeyM;
      for (const u of [-1.95, -0.98, 0.98, 1.95])
        sash(house, middle + u, 0.94, y + 0.7, 2.15, { hood: 'flat' });
      kit.moulding(
        [
          [0, 0],
          [wide, 0],
        ],
        y - 0.12,
        [
          [0.03, 0],
          [0.22, 0.1],
          [0.22, 0.22],
          [0, 0.3],
        ],
        trim,
      );
    }
    garage(house, [0.1, a - 0.1], 0);
  });
  // The pediment.
  kit.moulding(
    [
      [0, 0],
      [wide, 0],
    ],
    eaveY - 0.6,
    [
      [0.04, 0],
      [0.06, 0.3],
      [0.5, 0.42],
      [0.5, 0.58],
      [0, 0.66],
    ],
    trim,
  );
  gable(house, {
    u0: 0.05,
    u1: wide - 0.05,
    eaveY,
    ridgeY: eaveY + 2.6,
    faceW: 0.12,
    backW: -6,
    face: paint('frieze', TEAL.accent),
    roof: paint('shingles', TEAL.roof, 0, BANDS),
    overM: 0.4,
    finial: false,
  });
  const reach = [Math.min(...ring.map(([u]) => u)), Math.max(...ring.map(([u]) => u))] as const;
  for (const [end, side] of [
    [reach[0] + 2, -1],
    [reach[1] - 2, 1],
  ] as const) {
    const c: Flat = [end, -0.55];
    const r = 1.75;
    const line = arc(c, r, -1.8, 1.8, 7);
    bay(house, {
      line,
      y0: foot,
      y1: eaveY + 0.6,
      floors: [first, first + storeyM, first + 2 * storeyM],
      storeyM,
      between: 'frieze',
      sash: { hood: 'flat' },
    });
    kit.moulding(
      line,
      eaveY - 0.1,
      [
        [0.03, 0],
        [0.05, 0.36],
        [0.4, 0.5],
        [0.4, 0.64],
        [0, 0.72],
      ],
      trim,
    );
    const top = eaveY + 0.6;
    kit.turned(
      c,
      [
        [r * 0.72, top],
        [r * 0.72, top + 1.5],
      ],
      8,
      wall,
    );
    kit.turned(
      c,
      [
        [r * 0.72, top + 1.3],
        [r * 0.95, top + 1.5],
        [r * 0.95, top + 1.62],
      ],
      8,
      wine,
    );
    kit.turned(
      c,
      [
        [r, top + 1.6],
        [r * 0.5, top + 2.9],
        [0, top + 4.3],
      ],
      8,
      paint('shingles', TEAL.roof, 0, 5),
    );
    spike(kit, c, top + 4.15, 1.1, trim);
    const outer = side < 0 ? reach[0] : reach[1];
    kit.level(
      [
        [Math.min(outer, end), 0],
        [Math.max(outer, end), 0],
        [Math.max(outer, end), -3],
        [Math.min(outer, end), -3],
      ],
      eaveY,
      paint('deck', 0x6f6a66),
    );
  }
  hipped(
    kit,
    [reach[0], reach[1]],
    [-22, -2.2],
    eaveY,
    eaveY + 2.4,
    paint('shingles', TEAL.roof, 0, BANDS),
  );
  const height = (u: number, w: number): number => groundOf(plot, u, w) + 0.03;
  kit.slab([reach[0], reach[1]], [-3, plot.pathM + 0.3], height, paint('slabs', 0xa39c92));
  return kit;
}
