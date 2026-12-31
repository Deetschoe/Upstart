/**
 * The Castro: the theatre with its neon and its marquee, whose film anybody may change, the big
 * flag at Market Street, and the painted crossings at 18th.
 */

import { parkBuilder, paint, WHITE } from '../park/parts.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { textWide, write } from '../missionbay/letters.js';
import type { Building } from '../sights/scene.js';
import { ball, lathe, layOut, strut } from '../sights/shapes.js';
import { court, pillar, under as groundUnder, type Site } from '../squares/kit.js';
import type { SquareLife, SquareTools } from '../squares/near-squares.js';
import { CASTRO } from './south-plan.js';
import { archWindow, mirrored, under } from './walls.js';

const BUFF = paint(0xf1e3c2);
const PINK = paint(0xefc9ba);
const TRIM = paint(0xfbf4e2);
const TILE = paint(0xb4553a);
const QUARRY = paint(0xb9583c);
const SIGN_RED = paint(0xb3202a);
const GOLD = paint(0xe9b93c);
const SIGN_BLUE = paint(0x2f5fa8);
const DARK = paint(0x2b2a33);
const OAK = paint(0x6b4226);
const PANE = paint(0x8fa6ad);
const LAMPS: Paint = Object.freeze({ hex: 0xffdf9a, glow: 1.15 });
const PAPER: Paint = Object.freeze({ hex: 0xfaf6e6, glow: 1.05 });
const NEON: Paint = Object.freeze({ hex: 0xfff4e0, glow: 1.6 });
const NEON_EDGE: Paint = Object.freeze({ hex: 0xffc62e, glow: 1.4 });
const NEON_BLUE: Paint = Object.freeze({ hex: 0x4ea0ff, glow: 1.4 });
export const RAINBOW: readonly Paint[] = Object.freeze(
  [0xe03a3e, 0xf5821f, 0xfdd43b, 0x3fa34d, 0x2f6fc0, 0x7d3f98].map(paint),
);

/** What may be on tonight. A line is sixteen letters at most, or it runs off the marquee. */
export const FILMS: readonly (readonly [string, string])[] = Object.freeze([
  ['BURN RATE', 'IN 70 MM'],
  ['PIVOT', 'A LOVE STORY'],
  ['THE LAST PARKING', 'SPOT'],
  ['SING ALONG', 'TERMS OF SERVICE'],
  ['FOG 2', 'IT CAME BACK'],
  ['12 ANGRY', 'ROOMMATES'],
  ['RENT', 'THE HORROR CUT'],
]);

const HALF_M = 15.1;
const FOYER = Object.freeze({ half: 5, deep: 5, high: 3.6 });
const MARQUEE = Object.freeze({ wall: 5.6, front: 4.5, out: 4, low: 3.7, high: 5.9 });
const BLADE = Object.freeze({ x: -5.4, near: 0.5, far: 2.1, low: 6.6, high: 18.2, thick: 0.62 });
const LETTER_M = 1.3;
const FILM_M = 0.6;
const BLINK_S = 0.4;

/** In a row down the blade, on both of its faces. */
function letters(b: PlaceBuilder, face: Paint, edge: Paint, proud: number): readonly number[] {
  const ends: number[] = [];
  [...'CASTRO'].forEach((letter, i) => {
    const y = BLADE.high - 2.1 - i * 1.62;
    for (const side of [-1, 1])
      b.at(
        BLADE.x + side * (BLADE.thick / 2 + proud),
        y,
        (BLADE.near + BLADE.far) / 2,
        (side * Math.PI) / 2,
        () => {
          write(b, letter, LETTER_M, edge, LETTER_M * 0.3);
          b.at(0, 0, 0.012, 0, () => {
            write(b, letter, LETTER_M, face, LETTER_M * 0.15);
          });
        },
      );
    ends.push(b.triangles * 3);
  });
  return ends;
}

function blade(b: PlaceBuilder): void {
  const { x, near, far, low, high, thick } = BLADE;
  const middle = (near + far) / 2;
  b.box(x, low, middle, thick, high - low, far - near, SIGN_RED);
  for (const z of [near, far]) b.box(x, low, z, thick + 0.12, high - low, 0.14, GOLD);
  for (const y of [low, high - 0.14]) b.box(x, y, middle, thick + 0.12, 0.14, far - near, GOLD);
  b.shining(() => {
    for (const side of [-1, 1])
      b.box(x + side * (thick / 2 + 0.05), low, far + 0.09, 0.05, high - low, 0.05, NEON_BLUE);
  });
  letters(b, WHITE, GOLD, 0.02);
  // A flower on top, a diamond below, and two arms that hold all of it to the wall.
  b.at(x, high + 0.55, middle, 0, () => {
    for (let i = 0; i < 8; i += 1) {
      const turn = (i / 8) * Math.PI * 2;
      ball(b, 0, Math.cos(turn) * 0.52, Math.sin(turn) * 0.52, [0.2, 0.26, 0.26], i % 2 === 0 ? GOLD : SIGN_RED, 5, 4); // prettier-ignore
    }
    ball(b, 0, 0, 0, [0.3, 0.34, 0.34], SIGN_BLUE, 6, 4);
  });
  lathe(b, x, low - 1, middle, [[0.02, 0], [0.62, 0.5], [0.3, 1]], GOLD, 4); // prettier-ignore
  for (const y of [low + 1.4, high - 1.4])
    strut(b, [x, y, near + 0.1], [x, y, -0.2], 0.16, DARK, 4);
}

/** The corners of the marquee, from the wall round the front and back to it. */
const RIM: readonly (readonly [number, number])[] = [
  [-MARQUEE.wall, 0],
  [-MARQUEE.front, MARQUEE.out],
  [MARQUEE.front, MARQUEE.out],
  [MARQUEE.wall, 0],
];
const sides = RIM.slice(1).map((to, i) => {
  const from = RIM[i]!;
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
  const wide = Math.hypot(dx, dz);
  return {
    x: (from[0] + to[0]) / 2,
    z: (from[1] + to[1]) / 2,
    wide,
    // It faces away from the wall, with its left where `from` is.
    yaw: Math.atan2(-dz, dx),
  };
});

function marquee(b: PlaceBuilder): void {
  const { low, high } = MARQUEE;
  for (const { x, z, wide, yaw } of sides)
    b.at(x, 0, z, yaw, () => {
      b.panel(0, low, 0, wide, high - low, SIGN_RED);
      b.shining(() => {
        b.panel(0, low + 0.36, 0.02, wide - 0.4, high - low - 0.72, PAPER);
      });
      // Teeth of yellow and blue, as on a tin toy.
      const teeth = Math.round(wide / 0.42);
      for (let i = 0; i < teeth; i += 1) {
        const [l, r] = [-wide / 2 + (wide * i) / teeth, -wide / 2 + (wide * (i + 1)) / teeth];
        const wears = i % 2 === 0 ? GOLD : SIGN_BLUE;
        b.triangle([l, low + 0.02, 0.03], [r, low + 0.02, 0.03], [(l + r) / 2, low + 0.32, 0.03], wears); // prettier-ignore
        b.triangle([r, high - 0.02, 0.03], [l, high - 0.02, 0.03], [(l + r) / 2, high - 0.32, 0.03], wears); // prettier-ignore
      }
      b.box(0, high, 0, wide, 0.1, 0.16, GOLD);
      b.box(0, low - 0.1, 0, wide, 0.1, 0.16, GOLD);
    });
  const corner = (i: number, y: number): Point => [RIM[i]![0], y, RIM[i]![1]];
  b.quad(corner(1, high), corner(2, high), corner(3, high), corner(0, high), TILE);
  b.quad(corner(0, low), corner(3, low), corner(2, low), corner(1, low), PINK);
  b.shining(() => {
    for (let x = -4; x <= 4; x += 1)
      for (let z = 0.6; z < 3.8; z += 0.8) b.box(x, low - 0.12, z, 0.15, 0.11, 0.15, LAMPS);
  });
  b.at(0, high + 0.12, MARQUEE.out - 0.1, 0, () => {
    write(b, 'CASTRO', 1.05, SIGN_BLUE, 0.3);
    b.at(0, 0, 0.03, 0, () => {
      write(b, 'CASTRO', 1.05, WHITE, 0.17);
    });
  });
}

/** Every film's letters after one another, so that one of them can be shown. */
function films(b: PlaceBuilder): readonly number[] {
  const middle = (MARQUEE.low + MARQUEE.high) / 2;
  return FILMS.map((lines) => {
    for (const { x, z, wide, yaw } of sides)
      b.at(x, 0, z, yaw, () => {
        const longest = Math.max(...lines.map((line) => textWide(line, 1)));
        const high = Math.min(FILM_M, (wide - 0.7) / longest);
        lines.forEach((line, i) => {
          b.at(0, middle + (i === 0 ? 0.08 : -high - 0.08), 0.05, 0, () => {
            write(b, line, high, i === 0 ? DARK : SIGN_RED);
          });
        });
      });
    return b.triangles * 3;
  });
}

function poster(
  b: PlaceBuilder,
  x: number,
  z: number,
  yaw: number,
  wears: Paint,
  sun: Paint,
): void {
  b.at(x, 0.9, z, yaw, () => {
    b.box(0, 0, 0.05, 1.2, 1.9, 0.1, GOLD);
    b.shining(() => {
      b.panel(0, 0.1, 0.11, 1, 1.7, wears);
    });
    b.at(0, 1.15, 0.12, 0, () => {
      b.tin(0, 0, -0.3, 0.01, 0.01, 0.01, sun, { sides: 3 });
      for (let i = 0; i < 10; i += 1) {
        const [a, c] = [(i / 10) * Math.PI * 2, ((i + 1) / 10) * Math.PI * 2];
        b.triangle([0, 0, 0], [Math.sin(c) * -0.3, Math.cos(c) * 0.3, 0], [Math.sin(a) * -0.3, Math.cos(a) * 0.3, 0], sun); // prettier-ignore
      }
    });
    for (const y of [0.25, 0.4, 0.55]) b.box(0, y, 0.115, 0.75 - y * 0.4, 0.06, 0.01, WHITE);
  });
}

function foyer(b: PlaceBuilder): void {
  const { half, deep, high } = FOYER;
  b.quad([-half, -3, 0], [-half, -3, -deep], [-half, high, -deep], [-half, high, 0], PINK);
  b.quad([half, -3, -deep], [half, -3, 0], [half, high, 0], [half, high, -deep], PINK);
  b.quad([-half, high, -deep], [half, high, -deep], [half, high, 0], [-half, high, 0], TRIM);
  b.quad([-half, -3, -deep], [half, -3, -deep], [half, high, -deep], [-half, high, -deep], BUFF);
  for (const side of [-1, 1])
    b.box(side * (half - 0.03), -3, -deep / 2, 0.06, 3.8, deep, SIGN_BLUE);
  for (let i = -2; i <= 2; i += 1) {
    if (i === 0) continue;
    b.at(i * 1.75, 0, -deep, 0, () => {
      b.box(0, -0.5, 0.05, 1.6, 3.2, 0.1, OAK);
      b.shining(() => {
        for (const side of [-1, 1]) b.panel(side * 0.38, 0.9, 0.11, 0.5, 1.4, LAMPS);
      });
      for (const side of [-1, 1]) b.box(side * 0.09, 1, 0.14, 0.05, 0.5, 0.05, GOLD);
    });
  }
  poster(b, 0, -deep, 0, SIGN_BLUE, GOLD);
  poster(b, -half, -2.4, Math.PI / 2, paint(0xe2763a), DARK);
  poster(b, half, -2.4, -Math.PI / 2, paint(0x3b7a6a), PINK);
}

/** The box where the tickets are sold, all by itself in the middle of the foyer. */
function booth(b: PlaceBuilder): void {
  lathe(b, 0, -0.6, -1.5, [[0.95, 0], [0.95, 1.6]], (_, side) => (side % 2 === 0 ? SIGN_BLUE : TILE), 8); // prettier-ignore
  lathe(b, 0, 1, -1.5, [[1.05, 0], [1.05, 0.1], [0.9, 0.1]], GOLD, 8); // prettier-ignore
  b.shining(() => {
    lathe(b, 0, 1.1, -1.5, [[0.88, 0], [0.88, 1.15]], LAMPS, 8); // prettier-ignore
  });
  for (let i = 0; i < 8; i += 1) {
    const turn = (i / 8) * Math.PI * 2;
    b.box(Math.sin(turn) * 0.9, 1.1, -1.5 + Math.cos(turn) * 0.9, 0.09, 1.15, 0.09, GOLD);
  }
  lathe(b, 0, 2.25, -1.5, [[1.08, 0], [1.08, 0.16], [0.7, 0.42], [0.12, 0.6], [0.02, 0.85]], SIGN_RED, 8); // prettier-ignore
}

function shopfront(b: PlaceBuilder, x: number, wide: number, awning: Paint): void {
  b.at(x, 0, 0, 0, () => {
    b.box(0, -3, 0.06, wide, 3.6, 0.12, DARK);
    b.shining(() => {
      b.panel(-0.5, 0.65, 0.08, wide - 1.6, 1.9, PANE);
    });
    b.box(wide / 2 - 0.65, -0.4, 0.09, 0.95, 2.95, 0.08, OAK);
    b.box(0, 2.6, 0.08, wide, 0.5, 0.16, TRIM);
    b.quad([-wide / 2, 2.45, 1.15], [wide / 2, 2.45, 1.15], [wide / 2, 3.2, 0.1], [-wide / 2, 3.2, 0.1], awning); // prettier-ignore
    b.quad([wide / 2, 2.45, 1.15], [-wide / 2, 2.45, 1.15], [-wide / 2, 3.2, 0.1], [wide / 2, 3.2, 0.1], awning); // prettier-ignore
    b.box(0, 2.25, 1.15, wide, 0.22, 0.03, awning);
  });
}

function front(b: PlaceBuilder): void {
  // The wall over the foyer and on either side of it, up to a gable of steps and scrolls.
  const top = mirrored([
    [-10, 14.1],
    [-7.4, 14.1],
    [-6.9, 14.9],
    [-6, 15.4],
    [-5.1, 15.5],
    [-5, 16.5],
    [-3.6, 16.6],
    [-3.1, 17.6],
    [-2, 18.5],
    [-0.9, 18.9],
    [0, 19],
  ]);
  const over = top.filter(([x]) => Math.abs(x) <= 5);
  under(b, over, FOYER.high, 0, 0.9, BUFF, TRIM);
  under(b, top.filter(([x]) => x <= -5), -3, 0, 0.9, PINK, TRIM); // prettier-ignore
  under(b, top.filter(([x]) => x >= 5), -3, 0, 0.9, PINK, TRIM); // prettier-ignore
  // The lines of the gable once more, standing out of the wall.
  top.slice(1).forEach(([x1, y1], i) => {
    const [x0, y0] = top[i]!;
    strut(b, [x0, y0 - 0.12, 0.14], [x1, y1 - 0.12, 0.14], 0.34, TRIM, 4);
  });
  for (const side of [-1, 1]) {
    b.box(side * 5, FOYER.high, 0.2, 0.8, 12.4, 0.4, TRIM);
    b.box(side * 9.7, -3, 0.2, 0.7, 17.4, 0.4, TRIM);
    lathe(b, side * 9.7, 14.4, 0, [[0.3, 0], [0.55, 0.5], [0.42, 0.95], [0.12, 1.2], [0.05, 1.7]], TRIM, 8); // prettier-ignore
    lathe(b, side * 5, 16.4, 0, [[0.28, 0], [0.5, 0.45], [0.38, 0.85], [0.05, 1.5]], TRIM, 8); // prettier-ignore
    b.at(side * 7.3, 7.4, 0, 0, () => {
      archWindow(b, { wide: 1.9, spring: 2.5, rise: 0.95, bars: [3, 1] }, PANE, TRIM);
    });
    b.at(side * 7.3, 12.4, 0, 0, () => {
      lathe(b, 0, 0, 0.05, [[0.62, 0], [0.62, 0.02]], TRIM, 8); // prettier-ignore
      ball(b, 0, 0, 0.05, [0.5, 0.6, 0.18], TRIM, 8, 5);
    });
  }
  b.at(0, 7.1, 0, 0, () => {
    archWindow(b, { wide: 5.4, spring: 3.4, rise: 2.7, bars: [4, 5] }, LAMPS, TRIM);
  });
  // The niche at the very top, with nobody in it.
  b.at(0, 14.6, 0, 0, () => {
    archWindow(b, { wide: 1.3, spring: 1.6, rise: 0.65, bars: [0, 0] }, TILE, TRIM, false);
  });
  b.box(0, 6.4, 0.15, 20.2, 0.36, 0.3, TRIM);
  b.box(0, 13.5, 0.12, 19.6, 0.28, 0.24, TRIM);
}

/** What is behind and beside the front. */
function body(b: PlaceBuilder): void {
  b.box(0, FOYER.high, -10.6, 19.8, 14.1 - FOYER.high, 19.2, BUFF);
  for (const side of [-1, 1]) b.box(side * 7.45, -3, -10.6, 4.9, 6.6, 19.2, BUFF);
  b.box(0, -3, -12.5, 10, 6.6, 15, BUFF);
  // The hall, whose long roof is all of it that the hill sees.
  b.box(-1, -3, -33.8, 27.2, 17, 27.2, PINK);
  for (const side of [-1, 1])
    b.quad(
      [side * 13.9 - 1, 14, side > 0 ? -20 : -47.6],
      [side * 13.9 - 1, 14, side > 0 ? -47.6 : -20],
      [-1, 17.4, side > 0 ? -47.6 : -20],
      [-1, 17.4, side > 0 ? -20 : -47.6],
      TILE,
    );
  b.triangle([-14.6, 14, -20.2], [12.6, 14, -20.2], [-1, 17.4, -20.2], PINK);
  b.triangle([12.6, 14, -47.4], [-14.6, 14, -47.4], [-1, 17.4, -47.4], PINK);
  for (const side of [-1, 1]) {
    const x = side * 12.55;
    b.box(x, -3, -9, 5.1, 11.2, 18, BUFF);
    b.quad([x - 2.7, 8, 0.5], [x + 2.7, 8, 0.5], [x + 2.7, 9.3, -1.6], [x - 2.7, 9.3, -1.6], TILE);
    b.box(x, 7.8, 0.2, 5.4, 0.22, 0.6, TRIM);
    for (const by of [-1.2, 1.2])
      b.at(x + by, 4.6, 0, 0, () => {
        archWindow(b, { wide: 1.2, spring: 1.7, rise: 0.5, bars: [2, 1] }, PANE, TRIM);
      });
    shopfront(b, x, 4.7, side < 0 ? SIGN_BLUE : SIGN_RED);
  }
  for (const side of [-1, 1]) poster(b, side * 7.4, 0, 0, side < 0 ? DARK : GOLD, side < 0 ? SIGN_RED : DARK); // prettier-ignore
}

/** A few bars on the organ that comes up out of the stage before every film. */
const ORGAN = [262, 330, 392, 523, 494, 392, 440, 523, 659, 523].map((hz, i) => ({
  hz,
  atS: i * 0.17,
}));

export function* theatre(site: Site, { host, hang }: SquareTools): Building<SquareLife> {
  const { b, ground, solids } = site;
  const { front: at, yaw } = CASTRO;
  // Asked in the street: behind the front there is the old house's roof until it is taken out.
  const walk = layOut({ x: at.x, y: 0, z: at.z }, yaw);
  const steps = [-12, -6, 0, 6, 12].map((x) => ground(...walk.out(x, 2)));
  const y = ground(...walk.out(0, 2));
  const laid = layOut({ x: at.x, y, z: at.z }, yaw);
  yield;
  for (const part of [front, body, foyer, booth, marquee, blade]) {
    b.at(at.x, y, at.z, yaw, () => {
      part(b);
    });
    yield;
  }
  b.at(at.x, y, at.z, yaw, () => {
    b.quad([-5, 0.05, 0], [5, 0.05, 0], [5, 0.05, -5], [-5, 0.05, -5], QUARRY);
    b.box(0, Math.min(...steps) - y - 0.3, 0.02, 10, y - Math.min(...steps) + 0.35, 0.06, QUARRY);
  });
  solids.push(
    laid.solid(-HALF_M, -20, -FOYER.half, 0.05, 14),
    laid.solid(FOYER.half, -20, HALF_M, 0.05, 14),
    laid.solid(-14.6, -47.6, 12.6, -FOYER.deep, 14),
    laid.solid(-0.95, -2.45, 0.95, -0.55, 2.6),
  );
  yield;

  const film = parkBuilder();
  let filmEnds: readonly number[] = [];
  film.at(at.x, y, at.z, yaw, () => {
    filmEnds = films(film);
  });
  const shown = hang('castro-film', 'the film on the marquee of the Castro Theatre', film.finish());
  let on = Math.floor(site.roll() * FILMS.length);
  const show = (): void => {
    const from = filmEnds[on - 1] ?? 0;
    shown.geometry.setDrawRange(from, (filmEnds[on] ?? 0) - from);
  };
  show();
  yield;

  const neon = parkBuilder();
  let neonEnds: readonly number[] = [];
  neon.at(at.x, y, at.z, yaw, () => {
    neonEnds = letters(neon, NEON, NEON_EDGE, 0.05);
  });
  const lit = hang('castro-neon', 'the neon letters of the Castro Theatre', neon.finish());
  lit.visible = false;

  const [boothX, boothZ] = laid.out(0, -0.4);
  const isNear = (x: number, z: number): boolean => Math.hypot(x - boothX, z - boothZ) < 2.2;
  const change = {
    prompt: 'Change the film',
    run(): void {
      on = (on + 1) % FILMS.length;
      show();
      host.mixer.play('placeItem', { rate: 0.8, gain: 0.6 });
      host.mixer.musicBox(ORGAN);
    },
  };
  return {
    above: { solids: [], fromY: Infinity },
    inSeat: false,
    // The tiles of the foyer lie a hand over the ground, whatever that does.
    landAt(x, z) {
      const [px, pz] = laid.into(x, z);
      return Math.abs(px) < FOYER.half && pz < 0 && pz > -FOYER.deep ? y + 0.05 : null;
    },
    step({ night, elapsedS }) {
      lit.visible = night;
      if (!night) return;
      // One letter after the other, then all of them, then twice off and on.
      const beat = Math.floor(elapsedS / BLINK_S) % 16;
      const many = beat < 6 ? beat + 1 : beat === 11 || beat === 13 ? 0 : 6;
      lit.geometry.setDrawRange(0, neonEnds[many - 1] ?? 0);
    },
    offer: ({ onFoot, x, z }) => (onFoot && isNear(x, z) ? change : null),
    leave() {
      lit.visible = false;
    },
  };
}

/** The flag over Harvey Milk Plaza, which can be seen from half the city. */
const FLAG = Object.freeze({ highM: 21.5, longM: 9.2, tallM: 6, cuts: 14, wind: 0.42 });

export function* castroFlag(site: Site, { hang }: SquareTools): Building<SquareLife> {
  const { b, ground } = site;
  const [x, z] = CASTRO.flag;
  const [low] = groundUnder(ground, x, z, 2);
  const y = ground(x, z);
  lathe(b, x, low - 0.3, z, [[1.7, 0], [1.7, y - low + 0.75], [1.45, y - low + 0.8], [0, y - low + 0.8]], paint(0xb9b2a4), 10); // prettier-ignore
  b.tin(x, y + 0.4, z, 0.17, 0.08, FLAG.highM, WHITE, { sides: 8 });
  ball(b, x, y + FLAG.highM + 0.55, z, [0.22, 0.22, 0.22], GOLD, 8, 6);
  pillar(site, [x, z], 1.7, 1.1);
  yield;

  const cloths = parkBuilder();
  const { longM, tallM, cuts } = FLAG;
  /** Laid flat first, both sides of it; it is the step that blows it about. */
  const flat: [number, number, number][] = [];
  for (const face of [1, -1])
    RAINBOW.forEach((wears, row) => {
      const [up, down] = [1 - row / 6, 1 - (row + 1) / 6];
      for (let i = 0; i < cuts; i += 1) {
        const [l, r] = face > 0 ? [i / cuts, (i + 1) / cuts] : [(i + 1) / cuts, i / cuts];
        const at = (share: number, high: number): Point => [share * longM, high * tallM, 0];
        cloths.quad(at(l, down), at(r, down), at(r, up), at(l, up), wears);
        for (const [share, high] of [
          [l, down],
          [r, down],
          [r, up],
          [l, down],
          [r, up],
          [l, up],
        ] as const)
          // prettier-ignore
          flat.push([share, high, face]);
      }
    });
  const mesh = hang('castro-flag-cloth', 'the flag over Harvey Milk Plaza', cloths.finish());
  mesh.position.set(x + 0.1, y + FLAG.highM - tallM, z);
  mesh.rotation.y = -FLAG.wind;
  mesh.frustumCulled = false;
  const points = mesh.geometry.getAttribute('position');
  const blow = (elapsedS: number): void => {
    flat.forEach(([share, high], i) => {
      const wave = Math.sin(share * 7.5 - elapsedS * 3.4 + high * 0.9);
      const slack = share * share;
      points.setXYZ(
        i,
        share * longM * (1 - 0.04 * share),
        high * tallM - slack * 1.1 + Math.sin(share * 5 - elapsedS * 2.6) * 0.18 * share,
        wave * 0.75 * share ** 0.7,
      );
    });
    points.needsUpdate = true;
  };
  blow(0);
  return {
    above: { solids: [], fromY: Infinity },
    inSeat: false,
    landAt: () => null,
    step({ held, elapsedS }) {
      if (!held) blow(elapsedS);
    },
    offer: () => null,
    leave: () => undefined,
  };
}

/**
 * The four arms as `render/street-shader.ts` paints them: which way out, half of the road there, and
 * how far from the middle of the corner the road begins. Its own white bars lie 0.6 to 3.4 m further
 * out, up to 0.55 m from the kerb, and the colours cover them.
 */
const ARMS = Object.freeze([
  { turn: 0, half: 6.6, mouth: 4.7 },
  { turn: Math.PI, half: 6.95, mouth: 4.87 },
  { turn: Math.PI / 2, half: 4.2, mouth: 7.07 },
  { turn: -Math.PI / 2, half: 4.8, mouth: 7 },
]);
const STRIPES = Object.freeze({ from: 0.55, to: 3.45, kerbM: 0.5, edgeM: 0.18, many: 12 });

/** Whether the road is drawn already: until then wheels are told the steps that feet go by. */
export function isRoadDrawn({ wheelAt, streetAt }: SquareTools['host']): boolean {
  const { x, z } = CASTRO.corner;
  return (
    wheelAt === undefined ||
    [-9, 0, 9].every((off) => wheelAt(x + off, z + off / 2) !== streetAt(x + off, z + off / 2))
  );
}

/** All four crossings of 18th Street, in the colours of the flag. */
export function* crossings(town: Site, { host }: SquareTools): Building<void> {
  // On the road as it is drawn: a hand's breadth beside it the colours would be under the tar.
  const ground = (x: number, z: number): number => host.wheelAt?.(x, z) ?? host.streetAt(x, z);
  const site: Site = { ...town, ground };
  const { corner } = CASTRO;
  const { from, to, kerbM, edgeM, many } = STRIPES;
  for (const { turn, half, mouth } of ARMS) {
    const side = half - kerbM;
    const wide = (side * 2) / many;
    const [near, far] = [mouth + from, mouth + to];
    court(
      site,
      [corner.x, corner.z],
      corner.yaw + turn,
      [
        [[-side, near - edgeM, side, far + edgeM], WHITE],
        ...Array.from(
          { length: many },
          (_, i) =>
            [
              [-side + wide * i, near, -side + wide * (i + 1), far] as const,
              RAINBOW[i % RAINBOW.length]!,
            ] as const,
        ),
      ],
      0.02,
      1.2,
    );
    yield;
  }
}
