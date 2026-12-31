/**
 * The sundial of Ingleside Terraces: a white wedge longer than a van on a round of concrete, in the
 * middle of a circle of houses. Round it are four beds like hearts, four columns with an urn each,
 * and trees from New Zealand that flower red in summer.
 */

import { write } from '../missionbay/letters.js';
import { layOver } from '../missionbay/over-street.js';
import { lampPost, paint, parkBuilder, WHITE } from '../park/parts.js';
import { flowerBed } from '../park/plants.js';
import type { Paint, Point } from '../places/place-builder.js';
import type { Building, Spot } from '../sights/scene.js';
import { ball, facingOut, lathe, outlined, strut } from '../sights/shapes.js';
import { pillar, slab, type Site } from '../squares/kit.js';
import type { SquareLife, SquareTools } from '../squares/near-squares.js';
import type { Spot2 } from '../squares/squares-plan.js';
import { LEAN_RAD, readDial, shadowOf, shadowRad } from './dial.js';
import { lively } from './life.js';
import { DIAL } from './west-plan.js';

type Builder = ReturnType<typeof parkBuilder>;

const DISC = paint(0xe4ddcc);
const RIM = paint(0xb9b09c);
const SHADE = paint(0x8f8b88);
const PATH = paint(0xcfc6b3);
const BENCH = paint(0xd6cfc0);
const INK = paint(0x3a3f42);
const BRONZE = paint(0x8a6a3a);
const BARK = paint(0x6b5442);
const PALE_LAMP = paint(0xf6e9c4);
const LAWN = [paint(0x7c9a4e), paint(0x82a153), paint(0x769349)] as const;
const LEAF = paint(0x4a6b47);
const PALE_LEAF = paint(0x62805a);
const RED = paint(0xc5303a);
const ROSE = paint(0xe8748f);
const GOLD = paint(0xe9b94a);

const [CX, CZ] = DIAL.at;
const WEDGE = Object.freeze({
  r: DIAL.r,
  toe: DIAL.toe,
  long: 6.7,
  high: 6.7 * Math.tan(LEAN_RAD),
  wide: 0.42,
});
const SHADE_SIDES = 36;
const HOURS = ['VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'I', 'II', 'III', 'IV', 'V', 'VI'];

/** A sheet of ground between two circles, and between two directions from the north. */
function sector(
  { b, ground }: Site,
  [r0, r1]: readonly [number, number],
  [from, to]: readonly [number, number],
  wears: Paint | null,
): void {
  const steps = Math.max(1, Math.ceil(((to - from) * r1) / 1.3));
  const rings = Math.max(1, Math.ceil((r1 - r0) / 1.3));
  const point = (i: number, k: number): Point => {
    const [turn, r] = [from + ((to - from) * i) / steps, r0 + ((r1 - r0) * k) / rings];
    const [x, z] = [CX + Math.sin(turn) * r, CZ - Math.cos(turn) * r];
    return [x, ground(x, z) + 0.1, z];
  };
  for (let i = 0; i < steps; i += 1)
    for (let k = 0; k < rings; k += 1)
      b.quad(
        point(i, k),
        point(i + 1, k),
        point(i + 1, k + 1),
        point(i, k + 1),
        wears ?? LAWN[(i * 7 + k * 5) % 3]!,
      );
}

/** A line of ink on the dial, from one place on it to another. */
function ink(b: Builder, [ax, az]: Spot2, [bx, bz]: Spot2, wide: number, wears = INK): void {
  const long = Math.hypot(bx - ax, bz - az);
  const [u, v] = [((az - bz) / long) * (wide / 2), ((bx - ax) / long) * (wide / 2)];
  const y = 0.024;
  b.quad([ax + u, y, az + v], [bx + u, y, bz + v], [bx - u, y, bz - v], [ax - u, y, az - v], wears);
}

/** A number of the Romans, its foot towards the wedge. They only ever needed straight lines. */
function roman(b: Builder, text: string, [x, z]: Spot2, turn: number): void {
  const [h, gap] = [0.36, 0.13];
  const wide = [...text].map((letter) => (letter === 'I' ? 0.09 : 0.42));
  let u = -(wide.reduce((sum, w) => sum + w + gap, -gap) / 2);
  const [s, c] = [Math.sin(turn), Math.cos(turn)];
  const on = (right: number, up: number): Spot2 => [x + right * c + up * s, z + right * s - up * c];
  [...text].forEach((letter, i) => {
    const w = wide[i]!;
    if (letter === 'I') ink(b, on(u + w / 2, -h), on(u + w / 2, h), 0.1);
    if (letter === 'V') {
      ink(b, on(u, h), on(u + w / 2, -h), 0.11);
      ink(b, on(u + w, h), on(u + w / 2, -h), 0.07);
    }
    if (letter === 'X') {
      ink(b, on(u, h), on(u + w, -h), 0.11);
      ink(b, on(u + w, h), on(u, -h), 0.07);
    }
    u += w + gap;
  });
}

/** The dial itself, about its middle, x to the east and z to the south. */
function dial(b: Builder): void {
  const { r, toe } = DIAL;
  b.tin(0, -1.2, 0, r + 0.35, r + 0.35, 1.08, RIM, { sides: 48, top: RIM });
  b.tin(0, -0.2, 0, r, r, 0.2, DISC, { sides: 48, top: DISC });
  HOURS.forEach((text, i) => {
    const turn = shadowRad(6 + i);
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    // From the toe of the wedge out to the rim, whose middle is somewhere else.
    const far = toe * c + Math.sqrt(toe * toe * c * c + r * r - toe * toe);
    const at = (m: number): Spot2 => [s * m, toe - c * m];
    ink(b, at(text === 'XII' ? WEDGE.long + 0.1 : 1.1), at(far - 1.35), 0.05);
    roman(b, text, at(far - 0.72), turn);
  });
  for (let half = 6.5; half < 18; half += 1) {
    const turn = shadowRad(half);
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    const far = toe * c + Math.sqrt(toe * toe * c * c + r * r - toe * toe);
    ink(b, [s * (far - 0.75), toe - c * (far - 0.75)], [s * (far - 0.35), toe - c * (far - 0.35)], 0.05, BRONZE); // prettier-ignore
  }
  // The wedge: its long edge points at the one star that stays where it is.
  const [w, north] = [WEDGE.wide / 2, toe - WEDGE.long];
  const top = WEDGE.high;
  b.triangle([-w, 0, north], [-w, 0, toe], [-w, top, north], WHITE);
  b.triangle([w, 0, toe], [w, 0, north], [w, top, north], WHITE);
  b.quad([-w, 0, toe], [w, 0, toe], [w, top, north], [-w, top, north], WHITE);
  b.quad([w, 0, north], [-w, 0, north], [-w, top, north], [w, top, north], WHITE);
  for (const side of [-1, 1])
    for (const z of [north + 0.7, north + 2.6]) {
      b.box(side * 0.62, 0, z, 0.2, 0.1, 0.44, BRONZE);
      b.shining(() => {
        b.box(side * 0.55, 0.1, z, 0.1, 0.03, 0.36, PALE_LAMP);
      });
    }
}

/** A column with an urn on it: the four differ in how much they have to say at the top. */
function column(site: Site, [x, z]: Spot2, yaw: number, kind: number): void {
  const { b, ground } = site;
  const high = [2.6, 3, 3.4, 2.8][kind]!;
  const y = ground(x, z) + 0.1;
  b.at(x, y, z, yaw, () => {
    b.box(0, -0.5, 0, 0.9, 0.85, 0.9, WHITE);
    b.tin(0, 0.35, 0, 0.36, 0.36, 0.14, WHITE, { sides: 12 });
    b.tin(0, 0.49, 0, 0.28, 0.23, high, WHITE, { sides: 12, top: null });
    const cap = 0.49 + high;
    b.tin(0, cap, 0, 0.24, 0.36, 0.2, WHITE, { sides: 12 });
    if (kind === 1)
      for (const s of [-1, 1]) for (const f of [-1, 1]) ball(b, s * 0.33, cap + 0.12, f * 0.27, [0.13, 0.13, 0.07], WHITE, 6, 4); // prettier-ignore
    if (kind === 2)
      for (let i = 0; i < 8; i += 1) {
        const a = (i * Math.PI) / 4;
        b.tin(Math.sin(a) * 0.3, cap - 0.2, Math.cos(a) * 0.3, 0.05, 0.12, 0.36, WHITE, { sides: 4 }); // prettier-ignore
      }
    b.box(0, cap + 0.2, 0, 0.82, 0.14, 0.82, WHITE);
    lathe(b, 0, cap + 0.34, 0, [[0.2, 0], [0.08, 0.12], [0.3, 0.42], [0.32, 0.62], [0.2, 0.72], [0.27, 0.8], [0, 0.8]], BRONZE, 10); // prettier-ignore
  });
  pillar(site, [x, z], 0.5, 3);
}

/** One of the twelve trees: a short crooked trunk, a wide dark head, and red all over it. */
function redTree(site: Site, x: number, z: number): void {
  const { b, ground, roll } = site;
  const y = ground(x, z);
  const top: Point = [x + (roll() - 0.5) * 0.5, y + 2 + roll() * 0.4, z + (roll() - 0.5) * 0.5];
  strut(b, [x, y - 0.3, z], top, 0.36, BARK, 4);
  for (let i = 0; i < 4; i += 1) {
    const a = ((i + roll() * 0.5) * Math.PI) / 2;
    const r = 1.05 + roll() * 0.35;
    const [px, py, pz] = [top[0] + Math.sin(a) * 1.05, top[1] + 0.8 + roll() * 0.5, top[2] + Math.cos(a) * 1.05]; // prettier-ignore
    strut(b, top, [px, py, pz], 0.16, BARK, 3);
    ball(b, px, py + 0.3, pz, [r, r * 0.75, r], i % 2 ? LEAF : PALE_LEAF, 7, 4);
    for (let k = 0; k < 5; k += 1) {
      const [t, up] = [roll() * Math.PI * 2, roll() * 0.9];
      const flat = Math.sqrt(1 - up * up) * r;
      b.tin(px + Math.sin(t) * flat, py + 0.24 + up * r * 0.75, pz + Math.cos(t) * flat, 0.2, 0.04, 0.24, RED, { sides: 5, top: null }); // prettier-ignore
    }
  }
  pillar(site, [x, z], 0.25, 2.6);
}

/** Whether a place is in a heart about the origin, `m` metres big, whose point is at -v. */
const inHeart = (u: number, v: number, m: number): boolean => {
  const [x, y] = [(u / m) * 1.15, (v / m) * 1.15 + 0.1];
  return (x * x + y * y - 1) ** 3 - x * x * y ** 3 < 0;
};

/** The shadow on the dial, laid again whenever the sun has moved on. */
function shade(hang: SquareTools['hang']): (skyMs: number) => void {
  const own = parkBuilder();
  for (let i = 0; i < SHADE_SIDES; i += 1) own.triangle([0, 0, 0], [0, 0, 1], [1, 0, 0], SHADE);
  const mesh = hang('sundial-shade', 'the shadow on the sundial', own.finish());
  layOver(mesh);
  const { geometry } = mesh;
  const position = geometry.getAttribute('position');
  let laidMs = Number.NaN;
  return (skyMs) => {
    if (Math.abs(skyMs - laidMs) < 20_000) return;
    laidMs = skyMs;
    const ring = shadowOf(WEDGE, skyMs);
    for (let i = 0; i < SHADE_SIDES; i += 1)
      [0, i + 1, i + 2].forEach((corner, k) => {
        const [x, z] = ring[Math.min(corner, ring.length - 1)] ?? [0, 0];
        position.setXYZ(i * 3 + k, CX + x, DIAL.y + 0.012, CZ + z);
      });
    position.needsUpdate = true;
    geometry.computeBoundingSphere();
  };
}

export function* sundial(site: Site, { host, hang }: SquareTools): Building<SquareLife> {
  const { b, ground, roll, solids } = site;
  const { r, y, toe } = DIAL;
  const out = (turn: number, m: number): Spot2 => [
    CX + Math.sin(turn) * m,
    CZ - Math.cos(turn) * m,
  ];
  b.at(CX, y, CZ, 0, () => dial(b));
  yield;
  sector(site, [r + 0.2, DIAL.walk], [0, Math.PI * 2], PATH);
  for (let i = 0; i < 4; i += 1) {
    const from = Math.PI / 4 + (i * Math.PI) / 2;
    // The lawn, up to the walks on either side of it.
    sector(site, [DIAL.walk, 11], [from + 0.09, from + Math.PI / 2 - 0.09], null);
    sector(site, [11, 14.6], [from + 0.17, from + Math.PI / 2 - 0.17], null);
    sector(site, [14.6, 18.7], [from + 0.055, from + Math.PI / 2 - 0.055], null);
    // Between the hearts four walks go out, each round a column and on to the kerb.
    const turn = Math.PI / 4 + (i * Math.PI) / 2;
    sector(site, [DIAL.walk, 11], [turn - 0.09, turn + 0.09], PATH);
    sector(site, [11, 14.6], [turn - 0.17, turn + 0.17], PATH);
    sector(site, [14.6, 19.6], [turn - 0.055, turn + 0.055], PATH);
    const at = out(turn, 12.8);
    column(site, at, -turn, i);
    for (const side of [-1, 1]) {
      const [x, z] = out(turn + side * 0.235, 12.8);
      const yaw = -turn - (side * Math.PI) / 2;
      b.at(x, ground(x, z), z, yaw, () => {
        b.box(0, 0.38, 0, 2, 0.12, 0.55, BENCH);
        for (const s of [-1, 1]) b.box(s * 0.7, -0.3, 0, 0.25, 0.68, 0.45, RIM);
      });
      slab(site, [x, z], yaw, 2, 0.55, 0.5);
    }
    const [lx, lz] = out(turn + 0.14, 16.4);
    lampPost(b, lx, ground(lx, lz), lz, 3.4);
    pillar(site, [lx, lz], 0.14, 3);
    yield;
  }
  for (let i = 0; i < 4; i += 1) {
    const turn = (i * Math.PI) / 2;
    const [hx, hz] = out(turn, 11.2);
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    const wears = (x: number, z: number): Paint | null => {
      const [dx, dz] = [x - hx, z - hz];
      const [u, v] = [dx * c + dz * s, dx * s - dz * c];
      if (!inHeart(u, v, 2.3)) return null;
      return inHeart(u, v, 1.45) ? (i % 2 ? GOLD : ROSE) : RED;
    };
    flowerBed(b, ground, wears, [hx - 3, hz - 3, hx + 3, hz + 3], 0.5, roll);
    yield;
  }
  for (let i = 0; i < 12; i += 1) {
    const [x, z] = out(((i + 0.5) * Math.PI) / 6 + (i % 3 === 1 ? 0.26 : 0), 17);
    redTree(site, x, z);
    if (i % 4 === 3) yield;
  }
  const [px, pz] = DIAL.plaque;
  b.at(px, ground(px, pz), pz, DIAL.plaqueYaw, () => {
    b.box(0, -0.4, 0, 1.6, 1.15, 0.36, BENCH);
    // Before the houses this was a race track, and the street round the outside is still its shape.
    const sides = [['OPENED 1913', 'STILL ON TIME'], ['HORSES RAN HERE', 'UNTIL 1905']] as const; // prettier-ignore
    sides.forEach(([first, second], i) => {
      b.at(0, 0, 0, i * Math.PI, () => {
        b.box(0, 0.12, 0.18, 1.4, 0.52, 0.05, BRONZE);
        b.at(0, 0.42, 0.215, 0, () => write(b, first, 0.12, DISC, 0.02));
        b.at(0, 0.21, 0.215, 0, () => write(b, second, 0.12, DISC, 0.02));
      });
    });
  });
  slab(site, [px, pz], DIAL.plaqueYaw, 1.5, 0.5, 0.9);
  const [w, d] = [WEDGE.wide / 2 + 0.1, WEDGE.long];
  const ring: Spot2[] = [[CX - w, CZ + toe - d], [CX + w, CZ + toe - d], [CX + w, CZ + toe], [CX - w, CZ + toe]]; // prettier-ignore
  solids.push(outlined(facingOut(ring), y + 3));

  const time: Spot = {
    prompt: 'to ask the sun what time it is',
    run(): void {
      host.mixer.cue('shopBell', { strength: 0.25, rate: 0.7 });
      host.note(readDial(host.skyMs?.() ?? Date.now()));
    },
  };
  const lay = shade(hang);
  lay(host.skyMs?.() ?? Date.now());
  return lively({
    step: ({ skyMs }) => {
      lay(skyMs);
    },
    landAt: (x, z) => (Math.hypot(x - CX, z - CZ) < r + 0.3 ? y : null),
    offer: (now) => (now.onFoot && Math.hypot(now.x - CX, now.z - CZ) < r + 0.8 ? time : null),
  });
}
