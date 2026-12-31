/**
 * What a second-hand vehicle has that the others of its kind have not: the odd door, the fins,
 * the hay. Hung over the ordinary body in the one slot a vehicle has for the words on its side,
 * so it costs nothing to draw that was not drawn already.
 */

import { Color } from 'three';

import { Shape } from '../traffic/shape.js';
import {
  DOOR_BANDS,
  flankPatch,
  HATCH_PROFILE,
  PICKUP_PROFILE,
  SALOON,
  VAN_PROFILE,
  type Profile,
} from '../traffic/vehicle-shapes.js';

const hex = (value: number): Color => new Color(value);
const DARK = hex(0x1b1d21);
const STEEL = hex(0x8d949c);
const CHROME = hex(0xc9ced4);
const RUST = hex(0x8a4a26);
const WICKER = hex(0xb58a52);
const BRASS = hex(0xc79a3e);
const RED = hex(0xd23a2a);
const CREAM = hex(0xf2ead6);
const GLOW = hex(0xfff0c0);

const SIDES = [-1, 1] as const;

/** A door's worth of flank in another colour, following every bend of it. */
function panel(
  shape: Shape,
  profile: Profile,
  [z0, z1]: readonly [number, number],
  bands: readonly (readonly [number, number])[],
  colour: Color,
  sides: readonly number[] = SIDES,
): void {
  for (const [y0, y1] of bands) flankPatch(shape, profile, z0, z1, y0, y1, colour, 0.013, sides);
}

/** Blotches where the paint gave up, low down and round the arches. */
function rust(shape: Shape, profile: Profile, y: number): void {
  for (const [z, long, side] of [
    [-1.02, 0.34, 1],
    [0.9, 0.22, -1],
    [0.42, 0.3, 1],
    [-0.5, 0.42, -1],
  ] as const) {
    flankPatch(shape, profile, z, z + long, y, y + 0.09, RUST, 0.011, [side]);
    flankPatch(shape, profile, z + 0.06, z + long * 0.6, y + 0.09, y + 0.16, RUST, 0.011, [side]);
  }
}

function beige(): Shape {
  const s = new Shape();
  // One door in the green of another car altogether, and its handle.
  panel(s, SALOON.profile, [-0.19, 0.81], DOOR_BANDS, hex(0x4f7a62), [1]);
  flankPatch(s, SALOON.profile, -0.12, 0.06, 0.74, 0.77, DARK, 0.02, [1]);
  rust(s, SALOON.profile, 0.32);
  // A bumper sticker, straightened by nobody.
  s.box([0.42, 0.44, -2.37], [0.34, 0.1, 0.01], CREAM);
  s.box([0.5, 0.44, -2.377], [0.12, 0.05, 0.01], RED);
  // The aerial is a coat hanger.
  s.bar([0.62, 0.9, 1.0], [0.66, 1.62, 0.86], 0.014, STEEL);
  s.bar([0.66, 1.62, 0.86], [0.54, 1.5, 0.88], 0.014, STEEL);
  return s;
}

function leaner(): Shape {
  const s = new Shape();
  panel(s, HATCH_PROFILE, [1.05, 1.62], [[0.62, 0.74]], hex(0x6d7177), [-1]);
  rust(s, HATCH_PROFILE, 0.32);
  // The spare, which has been on for years, on the side it has opinions about.
  s.drum([0.8, 0.31, 1.22], 'x', 0.2, 0.2, 10, hex(0xe0b020));
  // Tape over the rear lamp.
  s.box([-0.66, 0.78, -1.98], [0.22, 0.2, 0.012], hex(0xb9bcc0));
  return s;
}

function lessons(): Shape {
  const s = new Shape();
  s.box([0, 1.66, -0.3], [0.9, 0.3, 0.2], CREAM);
  for (const way of SIDES) {
    s.text('LEARN', [0, 1.72, -0.3 + 0.106 * way], [way, 0, 0], [0, 0, way], 0.12, RED);
    s.text('SLOWLY', [0, 1.58, -0.3 + 0.106 * way], [way, 0, 0], [0, 0, way], 0.075, DARK);
  }
  panel(s, HATCH_PROFILE, [-1.1, 0.74], [[0.56, 0.62]], RED);
  s.box([0.5, 0.5, 1.99], [0.26, 0.26, 0.012], CREAM);
  s.text('L', [0.5, 0.5, 2.0], [1, 0, 0], [0, 0, 1], 0.2, RED);
  return s;
}

function lashes(): Shape {
  const s = new Shape();
  for (const side of SIDES) {
    for (let i = 0; i < 5; i += 1) {
      const x = side * (0.42 + i * 0.075);
      const tip = side * (0.4 + i * 0.105);
      s.bar([x, 0.71, 1.95], [tip, 0.86, 2.1], 0.022, DARK);
    }
  }
  // A smile, and a flower that nods to it.
  for (let i = 0; i < 6; i += 1) {
    const x = -0.3 + i * 0.12;
    const dip = (at: number): number => 0.36 + (at / 0.36) ** 2 * 0.07;
    s.bar([x - 0.06, dip(x - 0.06), 1.985], [x + 0.06, dip(x + 0.06), 1.985], 0.035, RED);
  }
  s.bar([0.6, 0.93, -1.7], [0.6, 1.5, -1.8], 0.016, hex(0x4e8a4a));
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    s.box([0.6 + Math.cos(a) * 0.07, 1.52 + Math.sin(a) * 0.07, -1.8], [0.07, 0.07, 0.02], CREAM);
  }
  s.box([0.6, 1.52, -1.79], [0.07, 0.07, 0.03], hex(0xf2c230));
  return s;
}

function woody(): Shape {
  const s = new Shape();
  const wood = hex(0x9a6a38);
  const plank = hex(0xc99a5a);
  for (const span of [
    [-1.08, -0.22],
    [-0.18, 0.8],
  ] as const) {
    panel(s, SALOON.profile, span, DOOR_BANDS, wood);
    flankPatch(s, SALOON.profile, span[0], span[1], 0.36, 0.41, plank, 0.02);
    flankPatch(s, SALOON.profile, span[0], span[1], 0.76, 0.81, plank, 0.02);
    flankPatch(s, SALOON.profile, span[0], span[0] + 0.05, 0.36, 0.8, plank, 0.02);
    flankPatch(s, SALOON.profile, span[1] - 0.05, span[1], 0.36, 0.8, plank, 0.02);
  }
  // A roof rack with a suitcase on it that was there when he bought it.
  for (const x of [-0.5, 0.5]) s.bar([x, 1.52, -0.95], [x, 1.52, 0.25], 0.035, CHROME);
  for (const z of [-0.9, -0.35, 0.2]) s.bar([-0.52, 1.52, z], [0.52, 1.52, z], 0.03, CHROME);
  s.box([-0.12, 1.64, -0.62], [0.72, 0.2, 0.44], hex(0x6d3f24));
  s.box([-0.12, 1.75, -0.62], [0.08, 0.02, 0.46], BRASS);
  return s;
}

function cab(): Shape {
  const s = new Shape();
  s.box([0, 1.51, -0.32], [0.56, 0.15, 0.2], hex(0x3a3f47));
  for (const way of SIDES) {
    s.text('NOT A CAB', [0, 1.51, -0.32 + 0.105 * way], [way, 0, 0], [0, 0, way], 0.055, CREAM);
  }
  // The chequers, most of them.
  for (let i = 0; i < 18; i += 1) {
    if (i === 7 || i === 12) continue;
    const z = -1.08 + i * 0.105;
    const y = i % 2 === 0 ? 0.56 : 0.62;
    flankPatch(s, SALOON.profile, z, z + 0.105, y, y + 0.06, DARK, 0.013);
  }
  return s;
}

function farm(): Shape {
  const s = new Shape();
  const hay = hex(0xd8b64c);
  s.box([0.28, 1.34, -1.6], [0.86, 0.48, 0.56], hay);
  s.box([-0.3, 1.34, -2.14], [0.9, 0.46, 0.54], hex(0xcaa53e));
  s.box([0.2, 1.8, -1.86], [0.84, 0.42, 0.54], hay);
  for (const z of [-1.72, -1.48]) s.box([0.28, 1.345, z], [0.875, 0.495, 0.02], RUST);
  panel(
    s,
    PICKUP_PROFILE,
    [0.24, 1.04],
    [
      [0.5, 0.72],
      [0.72, 0.98],
    ],
    hex(0x8c9a78),
    [1],
  );
  rust(s, PICKUP_PROFILE, 0.46);
  rust(s, PICKUP_PROFILE, 0.8);
  // Horns, off something that did not need them any more.
  for (const side of SIDES) {
    s.bar([0.06 * side, 1.13, 2.4], [0.44 * side, 1.18, 2.44], 0.07, CREAM);
    s.bar([0.44 * side, 1.18, 2.44], [0.6 * side, 1.4, 2.5], 0.045, CREAM);
  }
  return s;
}

function bakery(): Shape {
  const s = new Shape();
  const crust = hex(0xb06a2c);
  for (const side of SIDES) {
    const x = (VAN_PROFILE.half + 0.012) * side;
    // The old name painted over, and a new idea under it.
    s.text('BREAD', [x, 1.58, -1], [0, 0, -side], [side, 0, 0], 0.34, crust);
    s.text('WAS HERE', [x, 1.22, -1], [0, 0, -side], [side, 0, 0], 0.13, hex(0x8f7a58));
  }
  // The loaf on the roof.
  s.drum([0, 2.42, -0.8], 'z', 0.34, 1.9, 9, hex(0xc98440), hex(0xf0d6a4));
  for (let i = 0; i < 4; i += 1) {
    s.bar([-0.2, 2.72, -1.45 + i * 0.42], [0.2, 2.74, -1.25 + i * 0.42], 0.05, hex(0xf0d6a4));
  }
  return s;
}

function camper(): Shape {
  const s = new Shape();
  const canvas = hex(0xe9e2cf);
  // The roof that lifts at one end, which nobody has got down since 1998.
  s.box([0, 2.24, -0.9], [1.5, 0.06, 2.3], CREAM);
  s.around([0, 2.4, -0.9]);
  for (const side of SIDES) {
    s.face(
      [
        [0.72 * side, 2.26, 0.2],
        [0.72 * side, 2.26, -2],
        [0.72 * side, 2.82, -2],
      ],
      canvas,
    );
  }
  s.face(
    [
      [-0.72, 2.26, -2],
      [0.72, 2.26, -2],
      [0.72, 2.82, -2],
      [-0.72, 2.82, -2],
    ],
    canvas,
  );
  s.around([0, 2, -0.9]);
  s.face(
    [
      [-0.78, 2.28, 0.26],
      [0.78, 2.28, 0.26],
      [0.78, 2.88, -2.06],
      [-0.78, 2.88, -2.06],
    ],
    hex(0xd9743a),
  );
  for (const side of SIDES) {
    const x = (VAN_PROFILE.half + 0.01) * side;
    s.box([x, 1.1, -0.7], [0.01, 0.12, 3.5], CREAM);
    s.box([x, 1.62, -1.1], [0.012, 0.46, 1.5], DARK);
    for (const z of [-1.62, -0.58]) s.box([x, 1.62, z], [0.02, 0.46, 0.34], hex(0xe6c65a));
  }
  s.drum([0.5, 2.5, 0.5], 'y', 0.05, 0.6, 7, STEEL);
  s.drum([0.5, 2.84, 0.5], 'y', 0.1, 0.05, 7, DARK, DARK, 0, 0.02);
  // The spare on the nose, with a cover somebody crocheted.
  s.drum([0, 0.98, 2.62], 'z', 0.3, 0.14, 12, DARK, hex(0x5a9a90));
  return s;
}

function fins(): Shape {
  const s = new Shape();
  s.around([0, 0.8, -1.6]);
  for (const side of SIDES) {
    const x = 0.82 * side;
    const fin = [
      [x, 0.9, -0.7],
      [x, 0.92, -2.3],
      [x + 0.05 * side, 1.26, -2.42],
      [x, 1.05, -1.5],
    ] as const;
    s.around([0, 0.8, -1.6]);
    s.face(fin, hex(0x57b6ae));
    s.around([2 * side, 0.8, -1.6]);
    s.face(
      fin.map(([px, y, z]) => [px - 0.03 * side, y, z] as const),
      hex(0x57b6ae),
    );
    s.drum([x, 1.02, -2.4], 'z', 0.06, 0.16, 8, CHROME, RED, 0.6);
    flankPatch(s, SALOON.profile, -2, 2, 0.6, 0.64, CHROME, 0.018, [side]);
    flankPatch(s, SALOON.profile, -1.9, 0.2, 0.68, 0.8, CREAM, 0.014, [side]);
    s.drum([0.24 * side, 0.55, 2.34], 'z', 0.07, 0.14, 8, CHROME, CHROME, 0, 0.03);
  }
  s.box([0, 0.36, 2.36], [1.7, 0.1, 0.12], CHROME);
  s.box([0, 0.36, -2.36], [1.7, 0.1, 0.12], CHROME);
  s.bar([0, 0.86, 1.4], [0, 0.96, 2.2], 0.05, CHROME);
  // A white roof, which is what one paid extra for.
  s.box([0, 1.455, -0.36], [1.16, 0.03, 1.26], CREAM);
  return s;
}

function lowrider(): Shape {
  const s = new Shape();
  const gold = hex(0xe0b84a);
  const hot = hex(0xd9488f);
  flankPatch(s, SALOON.profile, -2, 2, 0.7, 0.72, gold, 0.014);
  flankPatch(s, SALOON.profile, -1.7, 1.6, 0.64, 0.66, hot, 0.014);
  flankPatch(s, SALOON.profile, -1.0, 0.8, 0.3, 0.36, CHROME, 0.02);
  for (const side of SIDES) {
    s.bar([0.12 * side, 0.93, 1.1], [0.42 * side, 0.83, 1.9], 0.022, gold);
    s.bar([0.42 * side, 0.83, 1.9], [0.12 * side, 0.79, 2.15], 0.022, gold);
    s.bar([0.2 * side, 0.965, -1.7], [0.5 * side, 0.945, -2.1], 0.022, hot);
    // Out over the wheels, thin and very shiny.
    for (const z of [1.38, -1.32]) s.drum([0.93 * side, 0.32, z], 'x', 0.12, 0.05, 10, gold);
  }
  s.box([0, 0.99, -2.0], [1.5, 0.03, 0.2], CHROME);
  // The dice, which are the point.
  s.box([0.05, 1.18, 0.55], [0.07, 0.07, 0.07], CREAM);
  s.box([-0.04, 1.1, 0.55], [0.07, 0.07, 0.07], CREAM);
  return s;
}

function comma(): Shape {
  const s = new Shape();
  const flame = hex(0xff7a1c);
  const hot = hex(0xffd23a);
  // A wing off something that flew.
  for (const side of SIDES) {
    s.bar([0.5 * side, 0.95, -1.72], [0.5 * side, 1.92, -1.98], 0.06, DARK);
    s.box([0.98 * side, 1.95, -2.02], [0.04, 0.34, 0.5], flame);
    for (const [i, z] of [1.5, 1.2, 0.86, 0.44].entries()) {
      flankPatch(s, HATCH_PROFILE, z - 0.42, z, 0.44 + i * 0.05, 0.5 + i * 0.05, flame, 0.014, [
        side,
      ]);
      flankPatch(s, HATCH_PROFILE, z - 0.2, z, 0.5 + i * 0.05, 0.56 + i * 0.05, hot, 0.014, [side]);
    }
    s.drum([0.42 * side, 0.3, -2.02], 'z', 0.1, 0.24, 9, CHROME, DARK);
    s.drum([0.2 * side, 0.3, -2.02], 'z', 0.1, 0.24, 9, CHROME, DARK);
  }
  s.box([0, 1.95, -2.02], [1.94, 0.05, 0.46], DARK);
  // The engine did not fit under the bonnet.
  s.box([0, 1.02, 1.3], [0.52, 0.26, 0.56], STEEL);
  for (const side of SIDES) {
    for (const z of [1.12, 1.3, 1.48]) {
      s.bar([0.2 * side, 1.1, z], [0.46 * side, 1.2, z - 0.1], 0.06, CHROME);
    }
  }
  s.box([0, 1.2, 1.3], [0.34, 0.12, 0.4], RED);
  s.box([0, 0.24, 1.98], [1.7, 0.05, 0.36], DARK);
  s.box([0, 1.535, -0.4], [0.3, 0.012, 1.4], CREAM);
  return s;
}

/** Rear rack, or whatever else goes on one. */
function rack(s: Shape): void {
  s.bar([-0.09, 0.76, -0.36], [-0.09, 0.76, -0.8], 0.02, STEEL);
  s.bar([0.09, 0.76, -0.36], [0.09, 0.76, -0.8], 0.02, STEEL);
  for (const side of SIDES)
    s.bar([0.08 * side, 0.76, -0.7], [0.05 * side, 0.36, -0.54], 0.018, STEEL);
}

function granny(): Shape {
  const s = new Shape();
  s.box([0, 0.98, 0.62], [0.4, 0.24, 0.28], WICKER, 0, 1.16);
  s.box([0, 1.11, 0.62], [0.36, 0.02, 0.24], hex(0x6d4c24));
  s.box([0.04, 1.14, 0.62], [0.12, 0.08, 0.2], hex(0x8fb35a));
  s.bar([-0.1, 1.16, 0.6], [0.12, 1.3, 0.64], 0.05, hex(0xe0b878));
  rack(s);
  s.box([0, 0.93, -0.27], [0.24, 0.05, 0.3], hex(0x7a4a2c));
  s.drum([0.16, 1.05, 0.36], 'y', 0.035, 0.03, 8, CHROME);
  return s;
}

function streamers(): Shape {
  const s = new Shape();
  const colours = [hex(0xe05fa8), CREAM, hex(0x59b7d9)];
  for (const side of SIDES) {
    for (let i = 0; i < 6; i += 1) {
      const colour = colours[i % 3] ?? CREAM;
      const out = side * (0.27 + (i % 3) * 0.035);
      s.bar([side * 0.25, 1, 0.38], [out, 0.72 + (i % 2) * 0.06, 0.28 - i * 0.02], 0.014, colour);
    }
  }
  s.box([0, 0.95, 0.5], [0.28, 0.18, 0.16], CREAM);
  s.box([0, 0.96, 0.585], [0.08, 0.08, 0.01], hex(0xe05fa8));
  // The flag, so that nobody runs her over.
  s.bar([0.06, 0.4, -0.55], [0.1, 2.0, -0.78], 0.014, CREAM);
  s.box([0.1, 1.9, -0.9], [0.01, 0.18, 0.26], hex(0xff8a2a));
  for (let i = 0; i < 4; i += 1) {
    s.box(
      [0, 0.34 + 0.18 * Math.cos(i * 1.6), 0.52 + 0.18 * Math.sin(i * 1.6)],
      [0.05, 0.05, 0.05],
      hot(i),
    );
  }
  return s;
}
const hot = (i: number): Color => hex([0xffd23a, 0x59b7d9, 0xe05fa8, 0x7ed06a][i % 4] ?? 0xffffff);

function fixie(): Shape {
  const s = new Shape();
  s.box([0, 0.92, -0.24], [0.13, 0.04, 0.27], hex(0x9a5f34));
  for (const side of SIDES) s.box([0.21 * side, 1, 0.38], [0.09, 0.05, 0.05], hex(0x2ab3a4));
  // Cards in the spokes of the wheel that never stops.
  s.box([0.02, 0.56, -0.53], [0.012, 0.12, 0.08], RED);
  s.box([-0.02, 0.18, -0.47], [0.012, 0.12, 0.08], hex(0x2f5aa8));
  return s;
}

function cargo(): Shape {
  const s = new Shape();
  const ply = hex(0xc99c62);
  s.box([0, 0.72, 0.78], [0.56, 0.06, 0.66], ply);
  for (const side of SIDES) s.box([0.28 * side, 0.9, 0.78], [0.03, 0.42, 0.68], ply);
  s.box([0, 0.9, 1.11], [0.58, 0.42, 0.03], ply);
  s.box([0, 0.9, 0.45], [0.58, 0.42, 0.03], ply);
  // The amplifier.
  s.box([0, 1.0, 0.76], [0.44, 0.5, 0.3], DARK);
  s.box([0, 0.96, 0.92], [0.38, 0.34, 0.01], hex(0x7a7f86));
  s.box([0, 1.2, 0.92], [0.38, 0.06, 0.012], BRASS);
  s.bar([-0.22, 0.4, 0.5], [-0.22, 0.7, 0.9], 0.03, STEEL);
  s.bar([0.22, 0.4, 0.5], [0.22, 0.7, 0.9], 0.03, STEEL);
  return s;
}

function racer(): Shape {
  const s = new Shape();
  for (const side of SIDES) {
    s.bar([0.2 * side, 1, 0.38], [0.2 * side, 0.99, 0.52], 0.03, CREAM);
    s.bar([0.2 * side, 0.99, 0.52], [0.2 * side, 0.85, 0.48], 0.03, CREAM);
  }
  s.bar([0.03, 0.42, 0.08], [0.03, 0.62, 0.21], 0.07, hex(0xf2f2ee));
  s.bar([0.03, 0.62, 0.21], [0.03, 0.66, 0.235], 0.045, RED);
  s.box([0, 0.93, -0.24], [0.1, 0.035, 0.28], CREAM);
  // A number nobody took off, from a race nobody won.
  s.box([0, 0.66, 0.1], [0.05, 0.14, 0.18], CREAM);
  for (const side of SIDES) {
    s.text('41', [0.028 * side, 0.66, 0.1], [0, 0, -side], [side, 0, 0], 0.09, DARK);
  }
  return s;
}

function electric(): Shape {
  const s = new Shape();
  rack(s);
  // The lunch box: tape, wires, and one lamp that ought to be green.
  s.box([0, 0.87, -0.6], [0.26, 0.2, 0.34], hex(0x3d79c2));
  s.box([0, 0.87, -0.52], [0.27, 0.21, 0.05], STEEL);
  s.box([0, 0.87, -0.7], [0.27, 0.21, 0.05], STEEL);
  s.box([0.1, 0.99, -0.6], [0.04, 0.04, 0.04], RED, 1);
  s.bar([0.1, 0.8, -0.44], [0.05, 0.5, -0.3], 0.018, RED);
  s.bar([-0.06, 0.8, -0.44], [-0.04, 0.48, -0.36], 0.018, hex(0xe8c42a));
  s.drum([0, 0.34, -0.53], 'x', 0.13, 0.12, 12, DARK, STEEL);
  s.box([0.12, 1.06, 0.36], [0.1, 0.07, 0.03], DARK);
  s.box([0.12, 1.065, 0.342], [0.07, 0.04, 0.01], GLOW, 1);
  return s;
}

/** What is left on a free one. */
function wreck(which: number): Shape {
  const s = new Shape();
  // Rust on the joints of all of them.
  for (const at of [
    [0, 0.34, -0.5],
    [0, 0.32, 0.02],
    [0, 0.78, -0.17],
    [0, 0.82, 0.36],
  ] as const) {
    s.box(at, [0.065, 0.085, 0.085], RUST);
  }
  s.bar([0.055, 0.5, 0.2], [0.075, 0.36, 0.03], 0.018, RUST);
  if (which === 0) {
    // Half a mudguard, and the bell without its lid.
    s.bar([0, 0.72, -0.62], [0, 0.6, -0.84], 0.06, STEEL);
    s.bar([0, 0.6, -0.84], [0.05, 0.4, -0.94], 0.05, STEEL);
    s.drum([-0.14, 1.03, 0.38], 'y', 0.03, 0.015, 7, RUST);
  } else if (which === 1) {
    // A crate held on by one strap and a wish.
    rack(s);
    s.box([0.03, 0.86, -0.62], [0.34, 0.18, 0.34], hex(0x7f5a34), 0, 1.06);
    s.box([0.03, 0.86, -0.6], [0.36, 0.2, 0.04], hex(0x2a2c30));
  } else {
    // The saddle is mostly tape.
    s.box([0, 0.93, -0.24], [0.17, 0.05, 0.24], hex(0xb9bcc0));
    s.box([0.02, 0.935, -0.17], [0.18, 0.055, 0.05], hex(0x8f9398));
    s.bar([0.24, 1, 0.38], [0.3, 0.8, 0.36], 0.02, DARK);
  }
  return s;
}

const MADE: Readonly<Record<string, () => Shape>> = Object.freeze({
  beige,
  leaner,
  lessons,
  lashes,
  woody,
  cab,
  farm,
  bakery,
  camper,
  fins,
  lowrider,
  comma,
  granny,
  streamers,
  fixie,
  cargo,
  racer,
  electric,
  'rust-one': () => wreck(0),
  'rust-two': () => wreck(1),
  'rust-three': () => wreck(2),
});

/** Nothing at all, for a model without any. */
export const usedShape = (id: string): Shape => (MADE[id] ?? ((): Shape => new Shape()))();
