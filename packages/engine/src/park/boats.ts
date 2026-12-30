/** The pedal boats of Blue Heron Lake: some are out on it already, and one is for the player. */

import type { PlaceBuilder } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Step } from '../sights/scene.js';
import { ball, strut } from '../sights/shapes.js';
import { buildVisitor, JOINTS, PARTS } from '../wharf/folk.js';
import { createExtra, offerExtras, type Extra } from '../people/extras.js';
import { createHelm } from './helm.js';
import { curved } from './laid.js';
import { holds, ISLETS, LAKE_SHORE, LAKE_Y, STRAWBERRY_HILL, type Spot2 } from './park-plan.js';
import { paint, turnBetween, WHITE } from './parts.js';
import { createPuppets, type Body, type Puppets } from './puppets.js';

const HULLS = [0xd0342c, 0xf3f1ea, 0x2f78b8, 0xd0342c, 0xe8b23a, 0xf3f1ea] as const;
/** Round the island, between it and the shore. */
// prettier-ignore
const ROUND: readonly Spot2[] = Object.freeze([
  [-5056, 1000], [-4990, 1006], [-4930, 1018], [-4883, 1042], [-4822, 1066], [-4775, 1062], [-4724, 1062],
  [-4714, 1090], [-4734, 1122], [-4752, 1160], [-4764, 1200], [-4778, 1240], [-4822, 1246], [-4895, 1260],
  [-4985, 1239], [-5040, 1217], [-5082, 1200], [-5107, 1170], [-5107, 1110], [-5113, 1060], [-5118, 1015],
  [-5088, 1008],
]);
const LINE = curved(ROUND, 4, true);
const OUT = 5;

export function isOnLake(x: number, z: number): boolean {
  return (
    holds(LAKE_SHORE, x, z) &&
    !holds(STRAWBERRY_HILL, x, z) &&
    ISLETS.every((one) => Math.hypot(one.x - x, one.z - z) > one.r)
  );
}

/** A hull with a bench in it, facing +z. */
export function hull(b: PlaceBuilder, hex: number): void {
  const [skin, inside] = [paint(hex), hex === 0xf3f1ea ? paint(0x2f78b8) : WHITE];
  for (const s of [1, -1]) {
    // Two floats, with the wheel between them.
    ball(b, s * 0.62, 0.08, 0, [0.3, 0.26, 1.55], WHITE, 6, 4);
    b.box(s * 0.78, 0.2, -0.1, 0.16, 0.42, 2.1, skin);
  }
  b.box(0, 0.2, 0, 1.5, 0.1, 2.3, inside);
  b.box(0, 0.24, 1.05, 1.5, 0.4, 0.5, skin);
  b.quad([-0.75, 0.3, 1.5], [0.75, 0.3, 1.5], [0.75, 0.64, 1.28], [-0.75, 0.64, 1.28], skin);
  b.box(0, 0.3, -0.35, 1.36, 0.2, 0.5, inside);
  b.box(0, 0.45, -0.66, 1.36, 0.55, 0.12, skin);
  strut(b, [0, 0.4, 0.5], [0, 0.75, 0.35], 0.05, paint(0x8d9498), 3);
}

/** Him who took one out, as he looks in the game. */
const HIM = Object.freeze({
  skin: 0xc98f62,
  top: 0x17697a,
  legs: 0x2a3c66,
  hair: 0x3b2318,
  pack: 0xd8452a,
});

/** Where they sit: how far under the water their feet are built, and how far behind the middle. */
const [UP, BACK] = [-0.33, -0.3] as const;
const ABREAST = [0.34, -0.34] as const;
/** Before the first of them come the hull and the wheel. */
const FIRST = 2;

function boatBody(
  hex: number,
  seats: readonly number[],
  roll: () => number,
  wears: Extra['clothes'][] = [],
): Body {
  return {
    joints: [
      [0, 0, 0],
      [0, 0.18, -1.05],
      ...seats.flatMap((x) => JOINTS.map(([jx, jy]) => [jx + x, jy + UP, BACK] as const)),
    ],
    build(b, mark): void {
      hull(b, hex);
      mark();
      // The wheel at the back that the pedals turn.
      for (let i = 0; i < 4; i += 1) b.at(0, 0.18, -1.05, 0, () => { const a = (i / 4) * Math.PI; strut(b, [0, -Math.cos(a) * 0.34, -Math.sin(a) * 0.34], [0, Math.cos(a) * 0.34, Math.sin(a) * 0.34], 0.3, WHITE, 3); }); // prettier-ignore
      mark();
      for (const x of seats)
        b.at(x, UP, BACK, 0, () => {
          const one = buildVisitor(
            b,
            roll,
            {
              size: 1,
              hasPhone: false,
              isSeated: true,
              ...(seats.length === 1 ? { wears: HIM } : {}),
            },
            mark,
          );
          wears.push(one);
        });
    },
  };
}

export interface Boats {
  readonly puppets: Puppets;
  readonly isOut: boolean;
  /** Off from the pier, or brought back. */
  launch(x: number, z: number, yaw: number): void;
  land(): void;
  readonly at: { x: number; z: number; yaw: number; mps: number };
  step(now: Readonly<Step>, towardRad: number): void;
}

export function createBoats(host: WorldHost): Boats {
  const roll = dice(1893);
  const wears: Extra['clothes'][] = [];
  const puppets = createPuppets(host, 'boats', [
    boatBody(0xd0342c, [0.3], roll),
    ...Array.from({ length: OUT }, (_, i) =>
      boatBody(HULLS[(i + 1) % HULLS.length]!, ABREAST, roll, wears),
    ),
  ]);
  const riders = wears.map((clothes, n) => {
    const from = FIRST + (n % 2) * PARTS;
    const { swing, out } = puppets.all[1 + Math.floor(n / 2)]!;
    const is = {
      clothes,
      place: 'lake',
      isChild: false,
      isSeated: true,
      doing: 'row',
      size: 1,
    } as const;
    // The very limbs of the boat's puppet, so that there is nothing to copy.
    return createExtra(is, {
      swing: swing.subarray(from, from + PARTS),
      out: out.subarray(from, from + PARTS),
    });
  });
  // The park takes its meshes down itself, and these go with them.
  puppets.mesh.geometry.addEventListener('dispose', offerExtras(riders));
  /** How long each has lain still while somebody in it was talking. */
  const lateS = new Float64Array(OUT);
  const helm = createHelm({
    isClear: isOnLake,
    topMps: 3.4,
    turnRadps: 0.9,
    gather: 0.7,
    reachM: 1.7,
  });
  const { at } = helm;
  let isOut = false;
  const lengths: number[] = [0];
  for (let i = 1; i < LINE.length; i += 1)
    lengths.push(lengths[i - 1]! + Math.hypot(LINE[i]![0] - LINE[i - 1]![0], LINE[i]![1] - LINE[i - 1]![1])); // prettier-ignore
  const long = lengths[lengths.length - 1]!;

  function pose(i: number, x: number, z: number, yaw: number, mps: number, t: number): void {
    const puppet = puppets.all[i]!;
    puppet.x = x;
    puppet.z = z;
    puppet.yaw = yaw;
    puppet.y = LAKE_Y + 0.02 + Math.sin(t * 1.7 + i) * 0.03;
    puppet.tilt = Math.sin(t * 1.3 + i * 2) * 0.03;
    puppet.lean = Math.sin(t * 1.1 + i) * 0.015;
    const pedal = t * (1.5 + mps * 2) + i;
    puppet.swing[1] = -pedal * 1.4;
    for (let r = 2; r + 5 < puppet.swing.length; r += 6) {
      puppet.swing[r + 1] = Math.sin(t * 0.8 + r + i) * 0.1;
      puppet.swing[r + 2] = 0.6 + Math.max(0, Math.sin(t * 0.6 + r + i)) * 0.6;
      puppet.swing[r + 3] = 0.7;
      puppet.swing[r + 4] = 0.2 + Math.sin(pedal) * 0.22;
      puppet.swing[r + 5] = 0.2 - Math.sin(pedal) * 0.22;
    }
    puppets.pose(i);
  }

  /** Tells the street where the two in it are, and leaves out whoever it stands in for. */
  function seat(i: number, isShown: boolean): void {
    const puppet = puppets.all[i]!;
    const [sin, cos] = [Math.sin(puppet.yaw), Math.cos(puppet.yaw)];
    ABREAST.forEach((aside, k) => {
      const rider = riders[(i - 1) * 2 + k]!;
      rider.isShown = isShown;
      rider.x = puppet.x + aside * cos + BACK * sin;
      rider.z = puppet.z - aside * sin + BACK * cos;
      rider.y = puppet.y + UP;
      rider.floor = puppet.y + 0.3;
      rider.yaw = puppet.yaw;
      rider.lean = puppet.lean;
      rider.tilt = puppet.tilt;
      rider.mps = 0.85;
      puppets.without(i, FIRST + k * PARTS, PARTS, rider.isPlayed);
    });
  }

  return {
    puppets,
    at,
    get isOut() {
      return isOut;
    },
    launch(x, z, yaw): void {
      Object.assign(at, { x, z, yaw, mps: 0.6 });
      isOut = true;
    },
    land(): void {
      isOut = false;
    },
    step(now, towardRad): void {
      for (let i = 0; i < OUT; i += 1) {
        if (riders[i * 2]!.isHeld || riders[i * 2 + 1]!.isHeld) lateS[i]! += now.deltaS;
        const t = now.elapsedS - lateS[i]!;
        const s = (((t * 0.85 + (i / OUT) * long) % long) + long) % long;
        let k = 0;
        while (k + 2 < lengths.length && lengths[k + 1]! < s) k += 1;
        const [p, q] = [LINE[k]!, LINE[k + 1]!];
        const u = (s - lengths[k]!) / (lengths[k + 1]! - lengths[k]! || 1);
        const [x, z] = [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u];
        if (now.night || Math.hypot(x - now.x, z - now.z) > 230) {
          puppets.hide(i + 1);
          seat(i + 1, false);
        } else {
          const r = LINE[(k + 2) % LINE.length]!;
          const [a, c] = [Math.atan2(q[0] - p[0], q[1] - p[1]), Math.atan2(r[0] - q[0], r[1] - q[1])]; // prettier-ignore
          pose(i + 1, x, z, a + turnBetween(a, c) * u, 0.85, t);
          seat(i + 1, true);
        }
      }
      if (!isOut) puppets.hide(0);
      else {
        if (helm.step(now.deltaS, towardRad)) host.mixer.cue('stepWood', { strength: 0.7, rate: 0.7 }); // prettier-ignore
        pose(0, at.x, at.z, at.yaw, at.mps, now.elapsedS);
      }
      puppets.send();
    },
  };
}
