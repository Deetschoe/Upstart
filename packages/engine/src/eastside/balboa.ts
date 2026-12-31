/** Round Balboa Park station: the yard where old streetcars sleep, the brick car barn, and the college on its hill. */

import { paint, parkBuilder, STONE, WOOD } from '../park/parts.js';
import type { Paint, PlaceBuilder } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { ball, facingOut, outlined, strut } from '../sights/shapes.js';
import { carpet, CONCRETE, fence, slab, STEEL, turned, type Site } from '../squares/kit.js';
import type { SquareLife, SquareTools } from '../squares/near-squares.js';
import type { Spot2 } from '../squares/squares-plan.js';
import { BARN, COLLEGE, YARD } from './east-plan.js';
import { CREAM, DARK, lifeOf, pane, PANE, sign, walls, WARM } from './kit.js';

const BALLAST = paint(0x9a9488);
const SLAB = paint(0xa09a8e);
const RUST = paint(0x6b4a3a);
const BRICK = paint(0xa9563f);
const TRIM = paint(0xd9c7a6);
const SILVER = paint(0xb9bec2);

/** What the cities painted them: the skirt, and what is round the windows. */
const COATS = [
  [0x2f6b4a, 0xf0e4c4],
  [0xb23a2c, 0xf0e4c4],
  [0xe2b23a, 0xf4efe0],
  [0x35608f, 0xe9ecec],
  [0xe07a2f, 0xf0e4c4],
  [0x7f3130, 0xb9bec2],
  [0x3f8f8a, 0xf0e4c4],
].map((pair) => pair.map((hex) => paint(hex))) as unknown as readonly (readonly [Paint, Paint])[];

/** The plan of a car, drawn in by `inset`. */
const plan = (inset: number, half: number, long: number): readonly Spot2[] => {
  const [w, l] = [half - inset, long / 2 - inset];
  return [[w, l - 1], [w * 0.72, l - 0.25], [w * 0.3, l], [-w * 0.3, l], [-w * 0.72, l - 0.25], [-w, l - 1],
    [-w, 1 - l], [-w * 0.72, 0.25 - l], [-w * 0.3, -l], [w * 0.3, -l], [w * 0.72, 0.25 - l], [w, 1 - l]]; // prettier-ignore
};

/** A skin from one plan up to the next. */
function skin(b: PlaceBuilder, low: readonly Spot2[], y0: number, top: readonly Spot2[], y1: number, wears: Paint): void {
  for (const [i, from] of low.entries()) {
    const k = (i + 1) % low.length;
    const [to, d, e] = [low[k]!, top[i]!, top[k]!];
    b.quad([to[0], y0, to[1]], [from[0], y0, from[1]], [d[0], y1, d[1]], [e[0], y1, e[1]], wears);
    b.triangle([0, y1, 0], [d[0], y1, d[1]], [e[0], y1, e[1]], wears);
  }
} // prettier-ignore

/** A streetcar of the round-nosed kind, along z, standing on its rails. */
function streetcar(b: PlaceBuilder, [coat, band]: readonly [Paint, Paint], name: string): void {
  const [half, long] = [1.3, 14.2];
  const at = (inset: number): readonly Spot2[] => plan(inset, half, long);
  for (const z of [-4, 4]) b.box(0, 0.05, z, 1.9, 0.7, 2.6, DARK);
  skin(b, at(0.06), 0.45, at(0), 1.5, coat);
  skin(b, at(0), 1.5, at(0), 1.62, band);
  b.shining(() => {
    skin(b, at(0.05), 1.62, at(0.09), 2.42, PANE);
  });
  skin(b, at(0.02), 2.42, at(0.1), 2.75, band);
  skin(b, at(0.1), 2.75, at(0.6), 3.05, coat);
  for (const side of [-1, 1]) {
    for (let z = -5.6; z <= 5.7; z += 1.6) b.box(side * 1.24, 1.6, z, 0.07, 0.85, 0.32, band);
    // The doors, and the lamp in front.
    b.box(side * 1.27, 0.55, side * 4.8, 0.06, 1.95, 1.2, band);
  }
  for (const end of [-1, 1]) {
    b.box(0, 1.6, end * 7.0, 0.1, 0.85, 0.09, band);
    b.at(0, 0, 0, end > 0 ? 0 : Math.PI, () => {
      b.shining(() => {
        ball(b, 0, 1.15, 7.04, [0.17, 0.17, 0.06], WARM, 8, 4);
        b.panel(0, 2.46, 7.09, 1.1, 0.24, DARK);
      });
      sign(b, [0, 2.5, 7.1], name, 0.15, WARM);
    });
  }
  strut(b, [0, 3.05, -1], [0, 5.5, -4.6], 0.05, DARK, 3);
}

/** It came from a seaside town in England and it is a boat. It runs when the sun does. */
function boat(b: PlaceBuilder): void {
  const at = (inset: number): readonly Spot2[] => plan(inset, 1.25, 12.6).map(([x, z]) => [Math.abs(z) > 5 ? x * 0.75 : x, z * (Math.abs(z) > 6 ? 1.07 : 1)]); // prettier-ignore
  for (const z of [-3, 3]) b.box(0, 0.05, z, 1.8, 0.65, 2.2, DARK);
  skin(b, at(0.25), 0.4, at(0.05), 0.95, COATS[0]![0]);
  skin(b, at(0.05), 0.95, at(0), 1.35, CREAM);
  for (let z = -4.4; z < 4.8; z += 1.1) {
    b.box(0, 1.35, z, 2, 0.42, 0.4, WOOD);
    b.box(0, 1.77, z - 0.18, 2, 0.4, 0.06, WOOD);
  }
  for (const end of [-1, 1]) strut(b, [0, 1.35, end * 6.1], [0, 2.5, end * 6.1], 0.07, SILVER, 3);
  strut(b, [0, 1.35, 0.2], [0, 6, 0.2], 0.1, CREAM);
  b.shining(() => {
    for (const end of [-1, 1])
      for (let i = 1; i < 9; i += 1)
        ball(b, 0, 6 - i * 0.42, 0.2 + (end * i * 5.9) / 9, [0.08, 0.1, 0.08], { hex: [0xffd27a, 0xf07a6a, 0x8fd0ff][i % 3]!, glow: 1 }, 5, 3); // prettier-ignore
  });
}

export function* yard(site: Site, { host, hang }: SquareTools): Building<SquareLife> {
  const { b, ground } = site;
  const [x0, z0, x1, z1] = YARD.within;
  const y = ground(...YARD.at);
  carpet(site, (x, z) => x < x1 - Math.max(0, z - 6342) * 0.6, [x0, z0, x1, z1], (x, z) => (Math.floor(x / 9 + z / 15) & 1 ? BALLAST : SLAB), 0.05, 3); // prettier-ignore
  yield;
  const lines = [...YARD.lines, YARD.drill.x];
  for (const x of lines) {
    for (const side of [-0.72, 0.72]) b.box(x + side, y - 0.1, 6291, 0.09, 0.24, 84, STEEL);
    for (let z = 6251; z < 6333; z += 3) b.box(x, y - 0.15, z, 2.2, 0.23, 0.3, RUST);
    strut(b, [x, y + 5.6, 6249], [x, y + 5.6, 6333], 0.025, DARK, 3);
  }
  yield;
  for (const z of [6249, 6277, 6305, 6333]) {
    strut(b, [x0 + 0.6, y + 5.9, z], [x1 - 6, y + 5.9, z], 0.05, DARK, 3);
    for (const x of [x0 + 0.6, x1 - 6]) {
      b.tin(x, y - 0.4, z, 0.17, 0.11, 7, RUST, { sides: 6 });
      slab(site, [x, z], 0, 0.4, 0.4, 5);
    }
  }
  // Two to a line, as they came home, and one place left for whoever is still out.
  const names = ['F MARKET', 'NO', 'OWL', 'K INGLESIDE', 'SORRY', 'DEPOT', 'LUNCH'];
  for (const [i, x] of YARD.lines.entries()) {
    for (const [k, z] of [6263, 6280.5, 6298].entries()) {
      if ((i * 2 + k) % 4 === 3 || i === YARD.boat) continue;
      const n = (i + k * 3) % 7;
      b.at(x, y + 0.12, z + (i % 2), 0, () => {
        streetcar(b, COATS[n]!, names[n]!);
      });
      slab(site, [x, z + (i % 2)], 0, 2.6, 14.2, 3.2);
      yield;
    }
  }
  const afloat: Spot2 = [YARD.lines[YARD.boat]!, 6317];
  b.at(afloat[0], y + 0.12, afloat[1], 0, () => {
    boat(b);
  });
  slab(site, afloat, 0, 2.5, 13, 2);
  yield;
  fence(site, [[x0, z1], [x0, z0], [x1, z0]], 2.2, STEEL, 3); // prettier-ignore
  b.at(...YARD.board, 0, () => {
    for (const x of [-1.7, 1.7]) b.box(x, -0.4, 0, 0.14, 2.6, 0.14, DARK);
    b.box(0, 1, 0, 3.8, 1.2, 0.1, COATS[0]![0]);
    sign(b, [0, 1.66, 0.07], 'GENEVA YARD', 0.34, CREAM);
    sign(b, [0, 1.18, 0.07], 'QUIET. CARS ASLEEP', 0.2, CREAM);
  });

  const { drill } = YARD;
  const moving = parkBuilder();
  streetcar(moving, [SILVER, COATS[1]![0]], 'LEARNER');
  const learner = hang(
    'balboa-learner',
    'a streetcar and somebody who is learning it',
    moving.finish(),
  );
  // It takes its walls along.
  const wall = { minX: drill.x - 1.3, maxX: drill.x + 1.3, minZ: 0, maxZ: 0, maxY: y + 3.2 };
  site.solids.push(wall);
  let [z, way, waitS, rings] = [drill.from, 1, 0, 0];
  const put = (): void => {
    learner.position.set(drill.x, y + 0.12, z);
    [wall.minZ, wall.maxZ] = [z - 7.1, z + 7.1];
  };
  put();
  const ring = (x: number, at: number, strength: number): void => {
    host.mixer.cue('cableCarBell', { at: { x, z: at }, strength });
  };
  const said = ['Nobody boards. The boat is on rails, in a car park, seven kilometres from the sea', 'Ding. The learner rings back', 'The captain is at lunch. He has been since 1934', 'All ashore']; // prettier-ignore
  return lifeOf(
    [
      {
        at: [afloat[0] - 2.2, afloat[1] + 2],
        within: 3.4,
        prompt: 'Ring the ship’s bell',
        run() {
          ring(...afloat, 0.9);
          host.note(said[rings % said.length]!);
          rings += 1;
        },
      },
    ],
    {
      step({ deltaS, x, z: pz }) {
        const isInWay = Math.abs(x - drill.x) < 3 && (pz - z) * way > 0 && Math.abs(pz - z) < 13;
        if (isInWay) {
          if (waitS <= 0) ring(drill.x, z, 0.8);
          waitS = 2;
        }
        waitS -= deltaS;
        if (waitS > 0) return;
        z += way * deltaS * 1.7;
        if ((z - (way > 0 ? drill.to : drill.from)) * way > 0) [way, waitS] = [-way, 4];
        put();
      },
    },
  );
}

/** A window under a flat arch, on a wall of brick. */
function arched(b: PlaceBuilder, x: number, y: number, w: number, h: number): void {
  pane(b, [x, y, 0], w, h, TRIM, 3, 3);
  b.box(x, y + h, 0.04, w + 0.5, 0.35, 0.14, TRIM);
}

/** The office and car barn of 1901, brick, with a round corner that looks both ways up the street. */
export function* barn(site: Site): Building<void> {
  const { b, ground } = site;
  const corners = BARN.corners;
  const y = Math.max(...corners.map(([x, z]) => ground(x, z)));
  const low = Math.min(...corners.map(([x, z]) => ground(x, z))) - 0.6;
  walls(b, corners, low, y - low + 0.7, STONE, null);
  walls(b, corners, y + 0.7, BARN.high - 0.7, BRICK, TAR_RED, (long) => {
    const n = Math.floor(long / 3.4);
    for (let i = 0; i < n; i += 1) {
      const x = (i - (n - 1) / 2) * 3.4;
      arched(b, x, 0.7, 1.9, 2.6);
      arched(b, x, 5.4, 1.9, 2.3);
    }
    b.box(0, 4.2, 0.06, long, 0.3, 0.14, TRIM);
    b.box(0, BARN.high - 1.6, 0.16, long + 0.3, 0.7, 0.5, TRIM);
  });
  site.solids.push(outlined(facingOut(corners), y + BARN.high));
  yield;
  const [x, z] = BARN.turret;
  b.tin(x, low, z, 4, 4, y - low + BARN.high + 1.6, BRICK, { sides: 14, top: null });
  b.tin(x, y + BARN.high + 1.4, z, 4.5, 4.4, 0.5, TRIM, { sides: 14 });
  b.tin(x, y + BARN.high + 1.9, z, 4.4, 0.1, 4.2, TAR_RED, { sides: 14, top: null });
  strut(b, [x, y + BARN.high + 6, z], [x, y + BARN.high + 9, z], 0.08, STEEL, 3);
  for (let i = -3; i <= 3; i += 1)
    b.at(x, y, z, BARN.yaw + i * 0.449, () => {
      b.at(0, 0, 3.93, 0, () => {
        if (i !== 0) arched(b, 0, 1.5, 1.05, 2.5);
        else pane(b, [0, 0, 0], 1.6, 3.4, TRIM, 2, 3, WARM);
        arched(b, 0, 6.2, 1.05, 2.4);
        arched(b, 0, BARN.high - 1.7, 1.05, 1.6);
      });
    });
  b.at(x, y + 4.6, z, BARN.yaw, () => {
    b.box(0, 0, 4.3, 5.4, 0.9, 0.2, DARK);
    sign(b, [0, 0.24, 4.42], 'CAR BARN 1901', 0.42, WARM);
  });
  const ring: Spot2[] = Array.from({ length: 10 }, (_, i) => [x + Math.sin(i * 0.628) * 4, z + Math.cos(i * 0.628) * 4]); // prettier-ignore
  site.solids.push(outlined(facingOut(ring), y + BARN.high));
}
const TAR_RED = paint(0x7a4a3c);

/** Science Hall: a long cream house over the whole valley, and in the middle a porch for giants. */
export function* college(site: Site, { host }: SquareTools): Building<SquareLife> {
  const { b, ground } = site;
  const { at, yaw, wide, deep, floorY, high } = COLLEGE;
  const PALE = paint(0xe8dcc2);
  const FACE = paint(0xd8c9aa);
  b.at(at[0], floorY, at[1], yaw, () => {
    b.box(0, -6, -deep / 2, wide, high + 6, deep, FACE, PALE);
    b.box(0, high, -deep / 2, wide - 1, 0.05, deep - 1, SILVER);
    b.box(0, high - 0.6, 0.1, wide + 0.4, 0.7, 0.5, FACE);
    b.box(0, 0, -12, 40, high + 3.5, 14, PALE);
    // Bays of glass between piers, three floors to a bay.
    for (const back of [0, 1])
      b.at(0, 0, back ? -deep : 0, back ? Math.PI : 0, () => {
        for (let i = -12; i <= 12; i += 1) {
          if (back === 0 && Math.abs(i) < 4) continue;
          for (const y of [1, 6.2, 11.4]) pane(b, [i * 5.7, y, 0], 4, 3.4, FACE, 4, 2);
        }
      });
  });
  slab(site, turned(at, yaw, 0, -deep / 2), yaw, wide, deep, high + 9);
  yield;
  b.at(at[0], floorY, at[1], yaw, () => {
    b.box(0, -5, 2.6, 28, 5, 5.2, CONCRETE);
    b.box(0, 14.2, 2.6, 27, 2.6, 5.6, PALE);
    b.box(0, 14.9, 5.5, 20, 1.3, 0.1, FACE);
    sign(b, [0, 15.1, 5.62], 'SCIENCE HALL', 0.95, DARK);
    for (let i = -3; i <= 2; i += 1) b.box((i + 0.5) * 4.7, 0, 4.4, 1.15, 14.2, 1.15, PALE);
    for (let i = -2; i <= 2; i += 1) {
      pane(b, [i * 4.7, 0, 0], 2.6, 3, DARK, 2, 1, WARM);
      pane(b, [i * 4.7, 4.4, 0], 3, 8.6, FACE, 3, 6);
    }
    for (let i = 1; i < 9; i += 1) b.box(0, -i * 0.3 - 3, 5.2 + i * 0.42, 20, 3, 0.42, i % 2 ? CONCRETE : STONE); // prettier-ignore
    // Two pictures of small stones, left and right: one is about science, and nobody knows which.
    const stones = [0x2f6f8f, 0xd8a23a, 0xb5482f, 0xf0e4c4, 0x46705a, 0x22303f].map((hex) => paint(hex));
    for (const side of [-1, 1])
      for (let i = 0; i < 10; i += 1)
        for (let k = 0; k < 16; k += 1) {
          const [dx, dy] = [(i - 4.5) * side, k - 8];
          const n = Math.floor(Math.hypot(dx, dy * 0.8) + (Math.atan2(dy, dx) + 3.2) * 1.9) % stones.length;
          b.panel(side * 17.1 + (i - 4.5) * 0.4, 3 + k * 0.55, 0.03, 0.37, 0.52, stones[n]!);
        }
  }); // prettier-ignore
  slab(site, turned(at, yaw, -13, 2.6), yaw, 1.5, 5.2, 9);
  slab(site, turned(at, yaw, 13, 2.6), yaw, 1.5, 5.2, 9);
  yield;
  // The king by the path: a head as high as a door, older than anything it looks at.
  const { king } = COLLEGE;
  const LAVA = paint(0x6f6a62);
  const SHADOW = paint(0x4a4742);
  b.at(king[0], ground(...king), king[1], COLLEGE.looks, () => {
    b.box(0, -0.6, 0, 3, 0.9, 2.6, STONE);
    ball(b, 0, 1.75, 0, [1.05, 1.5, 0.95], LAVA, 10, 7);
    b.tin(0, 2.15, 0, 1.12, 0.95, 0.85, LAVA, { sides: 10 });
    b.box(0, 2.15, 0.98, 1.2, 0.22, 0.16, SHADOW);
    for (const side of [-1, 1]) {
      b.box(side * 0.42, 1.75, 0.8, 0.46, 0.2, 0.2, SHADOW);
      b.box(side * 0.42, 1.8, 0.86, 0.3, 0.1, 0.18, LAVA);
      b.box(side * 1.02, 1.3, 0, 0.18, 0.9, 0.4, SHADOW);
    }
    b.box(0, 1.3, 0.92, 0.56, 0.42, 0.3, LAVA);
    b.box(0, 0.9, 0.84, 0.86, 0.26, 0.24, SHADOW);
  });
  slab(site, king, COLLEGE.looks, 3, 2.6, 3.2);
  let looks = 0;
  const said = ['You blinked. He has three thousand years of practice', 'You blinked again', 'He wins', 'He knows you did not register for this class']; // prettier-ignore
  return lifeOf([
    {
      at: turned(king, COLLEGE.looks, 0, 2.6),
      within: 2.4,
      prompt: 'Stare back',
      run() {
        host.note(said[looks % said.length]!);
        looks += 1;
      },
    },
  ]);
}
