/**
 * The northern shore from a distance. What stands there is left out of the city's houses, and the
 * real thing is only put up for somebody who comes near: until then a few plain blocks of the
 * right size and colour stand in for it, one mesh to a place.
 */

import type { Mesh } from 'three';

import { type Paint, PlaceBuilder } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import { meshOf, strut } from '../sights/shapes.js';
import type { Rect, Spot2 } from '../wharf/wharf-plan.js';
import { cutOf } from './hangars.js';
import { HOUSE_ROW } from './houses.js';
import {
  BATH_Y,
  BATHHOUSE,
  CURVED_HALF,
  CURVED_PIER,
  CURVED_Y,
  EAST_DOCKS,
  FERRY_BOAT,
  HANGAR_Y,
  HANGARS,
  HOUSES,
  type Mooring,
  PIER_SHEDS,
  PORT,
  QUAY_Y,
  SHIP_PIER,
  SHIP_PIER_Y,
  SQUARE_RIGGER,
  WARMING_HUT,
  WATER_Y,
  WEST_DOCKS,
} from './shore-plan.js';
import { NORTH_SITES } from './sites-plan.js';

/** Farther than this they are lost in the haze. */
const SEEN_M = 2600;
/** By day the lamps behind the glass are out, and it is only a little paler than the rest. */
const DAY_LAMPS = 0.35;

const paint = (hex: number): Paint => Object.freeze({ hex });
const STUCCO = paint(0xe9dbbb);
const TILES = paint(0xb8553a);
const GLASS = paint(0x54606a);
/** Behind some of the windows somebody is at home, once it is dark. */
const LAMPLIT = paint(0xffc477);
/** One window to so much of a wall: from here two or three of them are one. */
const PANE_M = 5;
const WHITE = paint(0xf0ede2);
const TIN = paint(0xe6dfcd);
const RED = paint(0xb04a35);
const STONE = paint(0xaaa498);
const PLANKS = paint(0x8d7a63);
const HULL = paint(0x2c3438);

/** A house round its own middle: walls, a band of windows to every floor, and a roof. */
function mass(
  b: PlaceBuilder,
  wide: number,
  deep: number,
  high: number,
  rise: number,
  [wall, roof]: readonly [Paint, Paint],
  floors: number,
): void {
  const [x, z] = [wide / 2, deep / 2];
  b.box(0, 0, 0, wide, high, deep, wall);
  for (let i = 0; i < 4; i += 1) {
    const [half, out] = i % 2 === 0 ? [x, z] : [z, x];
    const many = Math.max(1, Math.round((half * 2) / PANE_M));
    const each = (half * 2) / many;
    b.at(0, 0, 0, (i * Math.PI) / 2, () => {
      for (let k = 0; k < floors * many; k += 1) {
        const [across, up] = [((k % many) + 0.5) * each - half, Math.floor(k / many) + 0.35];
        const pane = (glass: Paint): void => {
          b.panel(across, (high * up) / floors, out + 0.12, each * 0.6, (high * 0.36) / floors, glass); // prettier-ignore
        };
        if ((k * 7 + i * 3) % 5 < 2)
          b.shining(() => {
            pane(LAMPLIT);
          });
        else pane(GLASS);
      }
    });
  }
  if (rise <= 0) return;
  // The ridge runs along whichever side is the longer.
  const isAcross = wide > deep;
  b.at(0, high, 0, isAcross ? Math.PI / 2 : 0, () => {
    const [w, l] = isAcross ? [z + 0.8, x + 0.8] : [x + 0.8, z + 0.8];
    b.quad([-w, 0, l], [w, 0, l], [0, rise, l - w * 0.6], [0, rise, l - w * 0.6], roof);
    b.quad([w, 0, -l], [-w, 0, -l], [0, rise, w * 0.6 - l], [0, rise, w * 0.6 - l], roof);
    b.quad([w, 0, l], [w, 0, -l], [0, rise, w * 0.6 - l], [0, rise, l - w * 0.6], roof);
    b.quad([-w, 0, -l], [-w, 0, l], [0, rise, l - w * 0.6], [0, rise, w * 0.6 - l], roof);
  });
}

function fortMason(b: PlaceBuilder): void {
  b.at(PORT.x, 0, PORT.z, PORT.yawRad, () => {
    const put = (
      [x0, z0, x1, z1]: Rect,
      y: number,
      high: number,
      rise: number,
      floors: number,
    ): void => {
      // prettier-ignore
      b.at((x0 + x1) / 2, y, (z0 + z1) / 2, 0, () => {
        mass(b, x1 - x0, z1 - z0, high, rise, [STUCCO, TILES], floors);
      });
    };
    for (const rect of Object.values(HOUSES)) put(rect, QUAY_Y, 12, 3.4, 3);
    for (const rect of PIER_SHEDS) {
      put(rect, QUAY_Y, 7.6, 3.6, 1);
      const [x0, z0, x1, z1] = rect;
      b.box((x0 + x1) / 2, WATER_Y - 1, (z0 + z1) / 2 + 2, x1 - x0 + 10, QUAY_Y - WATER_Y + 1, z1 - z0 + 6, STONE); // prettier-ignore
    }
  });
}

/** A deck along a line, with the wall under either edge. */
function deckAlong(b: PlaceBuilder, line: readonly Spot2[], half: number, y: number): void {
  for (let i = 0; i + 1 < line.length; i += 1) {
    const [p, q] = [line[i], line[i + 1]];
    if (p === undefined || q === undefined) continue;
    const [dx, dz] = [q[0] - p[0], q[1] - p[1]];
    b.at((p[0] + q[0]) / 2, y - 1.4, (p[1] + q[1]) / 2, Math.atan2(dx, dz), () => {
      b.box(0, 0, 0, half * 2, 1.4, Math.hypot(dx, dz) + half * 0.5, STONE);
    });
  }
}

function aquatic(b: PlaceBuilder): void {
  deckAlong(b, CURVED_PIER, CURVED_HALF, CURVED_Y);
  const { x, z, yawRad, long, wide } = BATHHOUSE;
  b.at(x, BATH_Y, z, yawRad, () => {
    mass(b, wide, long, 4.6, 0, [WHITE, WHITE], 1);
    b.at(-1, 4.6, 0, 0, () => {
      mass(b, wide * 0.7, long * 0.62, 3.8, 0, [WHITE, WHITE], 1);
    });
    b.at(-1, 8.4, 0, 0, () => {
      mass(b, wide * 0.45, long * 0.2, 3, 0, [WHITE, WHITE], 1);
    });
  });
  const corner = (k: number): Spot2 => SHIP_PIER[k] ?? [0, 0];
  const mid = (p: Spot2, q: Spot2): Spot2 => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const [a, c] = [mid(corner(1), corner(8)), mid(corner(4), corner(5))];
  b.at(
    (a[0] + c[0]) / 2,
    SHIP_PIER_Y - 1.2,
    (a[1] + c[1]) / 2,
    Math.atan2(c[0] - a[0], c[1] - a[1]),
    () => {
      // prettier-ignore
      b.box(0, 0, 0, 17, 1.2, Math.hypot(c[0] - a[0], c[1] - a[1]), PLANKS);
    },
  );
  const rigger = SQUARE_RIGGER;
  b.at(rigger.x, WATER_Y, rigger.z, rigger.yawRad, () => {
    b.tin(0, 0, 0, 5.4, 6, 5.2, HULL, { sides: 4 });
    b.box(0, 0, 0, 10, 5.2, rigger.long * 0.78, HULL);
    for (const [on, high] of [
      [-20, 36],
      [0, 42],
      [20, 40],
    ] as const) {
      // prettier-ignore
      b.tin(0, 5, on, 0.45, 0.2, high, paint(0xb98a4a), { sides: 4 });
      for (const up of [14, 21, 28]) b.box(0, up, on, 20 - up * 0.35, 0.35, 0.35, HULL);
    }
  });
  const ferry = FERRY_BOAT;
  b.at(ferry.x, WATER_Y, ferry.z, ferry.yawRad, () => {
    b.box(0, 0, 0, 20, 2.6, ferry.long * 0.94, HULL);
    b.at(0, 2.6, 0, 0, () => {
      mass(b, 19, ferry.long * 0.84, 8, 0, [WHITE, WHITE], 2);
    });
    b.tin(0, 10.6, 0, 1.5, 1.4, 9, HULL, { sides: 7 });
  });
}

/** The docks of a harbour, with a hull and a mast in every other berth. */
function harbour(b: PlaceBuilder, docks: readonly Mooring[]): void {
  for (const { from, to, everyM, left, right } of docks) {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.hypot(dx, dz);
    b.at(from[0], WATER_Y, from[1], Math.atan2(dx, dz), () => {
      b.box(0, 0, long / 2, 2.4, 0.5, long, STONE);
      for (let on = 14, i = 0; on < long - 4; on += everyM, i += 1)
        for (const s of [left > 0 ? 1 : 0, right > 0 ? -1 : 0]) {
          if (s === 0 || (i * 5 + s) % 3 === 0) continue;
          b.box(s * 7, 0, on, 8.5, 1.1, 2.4, WHITE);
          strut(b, [s * 7.4, 1, on], [s * 7.4, 11 + (i % 3) * 1.4, on], 0.16, WHITE, 3);
        }
    });
  }
}

/** The street before the row rises by a metre and a half: the walls go down far enough. */
const ROW_Y = 5;
const FRONT_HEX = [0xe8d3b0, 0xd9b8a4, 0xc7d2cf, 0xe9e2d2, 0xd8c08e, 0xc9b7c2] as const;
function marina(b: PlaceBuilder): void {
  harbour(b, WEST_DOCKS);
  harbour(b, EAST_DOCKS);
  for (const { x, z, yaw, wide, seed } of HOUSE_ROW)
    b.at(x, ROW_Y, z, yaw, () => {
      b.at(0, 0, -8.5, 0, () => {
        mass(b, wide, 17, 11.4, seed % 2 === 0 ? 1.6 : 0, [paint(FRONT_HEX[seed % 6] ?? FRONT_HEX[0]), TILES], 3); // prettier-ignore
      });
    });
}

function crissy(b: PlaceBuilder): void {
  for (const plan of HANGARS) {
    const { nave, eaves, aisle, clere, ridge } = cutOf(plan);
    b.at(plan.x, HANGAR_Y - 0.1, plan.z, plan.yawRad, () => {
      mass(b, plan.wide, plan.deep, eaves, 0, [TIN, TIN], 1);
      b.at(0, eaves, 0, 0, () => {
        b.box(0, 0, 0, nave * 2, clere - eaves, plan.deep, TIN);
        const [l, w] = [plan.deep / 2 + 0.4, plan.wide / 2 + 0.4];
        for (const yaw of [Math.PI / 2, -Math.PI / 2])
          b.at(0, 0, 0, yaw, () => {
            b.quad([-l, 0, w], [l, 0, w], [l, aisle - eaves, nave], [-l, aisle - eaves, nave], RED);
            b.quad([-l, clere - eaves, nave], [l, clere - eaves, nave], [l, ridge - eaves, 0], [-l, ridge - eaves, 0], RED); // prettier-ignore
          });
        for (const yaw of [0, Math.PI])
          b.at(0, 0, 0, yaw, () => {
            b.triangle([-nave, clere - eaves, l - 0.4], [nave, clere - eaves, l - 0.4], [0, ridge - eaves, l - 0.4], TIN); // prettier-ignore
          });
      });
    });
  }
  b.at(WARMING_HUT.x, 3.2, WARMING_HUT.z, WARMING_HUT.yawRad, () => {
    mass(b, WARMING_HUT.wide, WARMING_HUT.long, 4.8, 3, [WHITE, STONE], 1);
  });
}

export interface FarShore {
  readonly meshes: readonly Mesh[];
  /** `standing` is the place that is up as it really is, if any. */
  step(x: number, z: number, standing: string | null, night: boolean, boost: number): void;
  dispose(): void;
}

export function* farShore(host: WorldHost): Building<FarShore> {
  const all: { id: string; at: { readonly x: number; readonly z: number }; mesh: Mesh; light: (k: number) => void }[] = []; // prettier-ignore
  for (const [id, at, raise] of [
    ['fort-mason', NORTH_SITES.fortMason, fortMason],
    ['aquatic-park', NORTH_SITES.aquatic, aquatic],
    ['marina', NORTH_SITES.marina, marina],
    ['crissy-field', NORTH_SITES.crissy, crissy],
  ] as const) {
    const b = new PlaceBuilder();
    b.at(-at.x, 0, -at.z, 0, () => {
      raise(b);
    });
    yield;
    const built = b.finish();
    const mesh = meshOf(host, `far-${id}`, built.body, { x: at.x, y: 0, z: at.z });
    mesh.visible = false;
    all.push({ id, at, mesh, light: built.light });
    yield;
  }
  let shown = -1;
  return {
    meshes: all.map(({ mesh }) => mesh),
    step(x, z, standing, night, boost): void {
      const lamps = night ? boost : DAY_LAMPS;
      const isNew = Math.abs(shown - lamps) > 0.04;
      if (isNew) shown = lamps;
      for (const { id, at, mesh, light } of all) {
        mesh.visible = id !== standing && Math.hypot(at.x - x, at.z - z) < SEEN_M;
        if (isNew) light(lamps);
      }
    },
    dispose(): void {
      for (const { mesh } of all) mesh.geometry.dispose();
    },
  };
}
