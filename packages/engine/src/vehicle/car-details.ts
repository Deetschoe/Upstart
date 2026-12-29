/**
 * What is stuck on the player's car: trim, lamps, seams, plates, and the stripe somebody paid for.
 *
 * All of it goes into the shell's own buffer, so the car is still three draw calls. Everything
 * that lies on a panel stands a few millimetres off it, which wins against the panel at any
 * distance the camera reaches.
 */

import { Color, type BufferGeometry } from 'three';

import { FINISH } from '../render/car-finish.js';
import { PALETTE } from '../render/materials.js';
import { Shape, type Point } from '../traffic/shape.js';

const PLASTIC = new Color(PALETTE.carPlastic);
const CHROME = new Color(PALETTE.carRim);
const CREAM = new Color(PALETTE.carPlate);
const DARK = new Color(PALETTE.tyre);
const HEAD_LAMP = new Color(PALETTE.carHeadLamp);
const TAIL_LAMP = new Color(PALETTE.carTailLamp);
/** The indicators. Unlit: the car has no way to say that it is turning. */
export const INDICATOR_HEX = 0xd98a24;
const AMBER = new Color(INDICATOR_HEX);

const FINISHES: ReadonlyMap<Color, number> = new Map([
  [PLASTIC, FINISH.plastic],
  [CHROME, FINISH.chrome],
  // Stripes go under the lacquer like the rest of the paint.
  [CREAM, FINISH.paint],
  [AMBER, FINISH.prisms],
  [HEAD_LAMP, FINISH.lens],
  [TAIL_LAMP, FINISH.prisms],
]);

/** The plate is 32 cm wide, which is five letters. */
const PLATE = 'FUN 1';

export interface CarPanels {
  /** Half-width of the side at a height, along the doors. */
  sideX(y: number): number;
  /** Where the side stops leaning out and starts leaning in. */
  readonly creaseY: number;
  readonly axleZ: number;
  readonly archRadiusM: number;
  readonly archDegrees: readonly number[];
  readonly wheelY: number;
  readonly sillY: number;
}

const MIRRORED = Object.freeze([1, -1] as const);

export function buildCarDetails(panels: CarPanels): BufferGeometry {
  const shape = new Shape((colour) => FINISHES.get(colour) ?? FINISH.none);
  const onSide = (side: number, y: number, z: number, offM: number): Point => [
    side * (panels.sideX(y) + offM),
    y,
    z,
  ];
  /** A strip along the doors, bent where the panel is. */
  const strip = (
    side: number,
    rearZ: number,
    frontZ: number,
    low: number,
    high: number,
    colour: Color,
    offM = 0.005,
  ): void => {
    const { creaseY } = panels;
    const cuts = low < creaseY && high > creaseY ? [low, creaseY, high] : [low, high];
    for (let i = 0; i + 1 < cuts.length; i += 1) {
      const y0 = cuts[i] ?? low;
      const y1 = cuts[i + 1] ?? high;
      shape.around([0, y0, 0]);
      shape.face(
        [
          onSide(side, y0, rearZ, offM),
          onSide(side, y0, frontZ, offM),
          onSide(side, y1, frontZ, offM),
          onSide(side, y1, rearZ, offM),
        ],
        colour,
      );
    }
  };

  for (const side of MIRRORED) {
    sides(shape, panels, side, strip, onSide);
    lamps(shape, side);
  }
  nose(shape);
  tail(shape);
  roof(shape);
  return shape.build(true);
}

type Strip = (
  side: number,
  rearZ: number,
  frontZ: number,
  low: number,
  high: number,
  colour: Color,
  offM?: number,
) => void;

function sides(
  shape: Shape,
  panels: CarPanels,
  side: number,
  strip: Strip,
  onSide: (side: number, y: number, z: number, offM: number) => Point,
): void {
  const { axleZ, archRadiusM, wheelY, sillY } = panels;
  const doorRear = -(axleZ - archRadiusM);
  const doorFront = axleZ - archRadiusM;

  // The skirt, the rub strip with its bright line, and a thin cream line at the shoulder.
  strip(side, doorRear + 0.05, doorFront - 0.05, sillY, sillY + 0.075, PLASTIC);
  strip(side, doorRear + 0.05, doorFront - 0.05, 0.475, 0.535, PLASTIC, 0.012);
  strip(side, doorRear + 0.05, doorFront - 0.05, 0.499, 0.511, CHROME, 0.015);

  // Black lips round the arches, which make the wheels look like they fill them.
  for (const axle of [-axleZ, axleZ]) {
    const rim = (radiusM: number): readonly (readonly [number, number])[] => [
      [-radiusM, sillY],
      ...panels.archDegrees.map((degrees): readonly [number, number] => {
        const angle = (degrees * Math.PI) / 180;
        return [-Math.cos(angle) * radiusM, wheelY + Math.sin(angle) * radiusM];
      }),
      [radiusM, sillY],
    ];
    const inner = rim(archRadiusM - 0.004);
    const outer = rim(archRadiusM + 0.042);
    shape.around([0, wheelY, axle]);
    for (let i = 0; i + 1 < inner.length; i += 1) {
      const corners = [inner[i], outer[i], outer[i + 1], inner[i + 1]].flatMap((at) =>
        at === undefined ? [] : [onSide(side, at[1], axle + at[0], 0.009)],
      );
      shape.face(corners, PLASTIC);
    }
  }

  // The fuel flap is only on one side, as it is on every car, and never the one at the pump.
  if (side < 0) {
    const flap: readonly (readonly [number, number, number, number])[] = [
      [-0.87, -0.72, 0.715, 0.722],
      [-0.87, -0.72, 0.6, 0.607],
      [-0.877, -0.87, 0.6, 0.722],
      [-0.72, -0.713, 0.6, 0.722],
    ];
    for (const [rear, front, low, high] of flap) strip(side, rear, front, low, high, PLASTIC);
  }
  // A small repeater on the wing, and the keyhole beside the handle.
  strip(side, 0.83, 0.9, 0.655, 0.685, AMBER, 0.008);
  strip(side, -0.4, -0.375, 0.655, 0.68, CHROME, 0.006);
  // The seal along the bottom of the side windows.
  shape.around([0, 0.7, 0]);
  shape.face(
    [
      [side * 0.846, 0.772, 0.81],
      [side * 0.846, 0.772, -1.25],
      [side * 0.836, 0.79, -1.24],
      [side * 0.836, 0.79, 0.795],
    ],
    PLASTIC,
  );
}

/** Lens dividers, corner indicators and reversing lamps, over the lamps of the shell. */
function lamps(shape: Shape, side: number): void {
  // In front: the lamp the shell has, a surround, an amber corner and a fog lamp under it.
  shape.box([side * 0.765, 0.645, 2.0], [0.07, 0.13, 0.15], AMBER);
  shape.box([side * 0.57, 0.724, 2.02], [0.34, 0.016, 0.165], PLASTIC);
  shape.box([side * 0.575, 0.645, 2.099], [0.014, 0.14, 0.012], PLASTIC);
  shape.box([side * 0.55, 0.285, 2.1], [0.17, 0.075, 0.03], DARK);
  shape.box([side * 0.55, 0.285, 2.112], [0.12, 0.05, 0.02], HEAD_LAMP, 0.6);
  // Behind: red on top, amber and white underneath, a dark bar between.
  shape.box([side * 0.65, 0.692, -2.108], [0.262, 0.012, 0.012], PLASTIC);
  shape.box([side * 0.7, 0.643, -2.106], [0.15, 0.084, 0.014], AMBER);
  shape.box([side * 0.568, 0.643, -2.106], [0.092, 0.084, 0.014], CREAM);
  // Low in the bumper, a reflector.
  shape.box([side * 0.66, 0.29, -2.112], [0.14, 0.035, 0.012], TAIL_LAMP, 0.9);
}

function nose(shape: Shape): void {
  // Two bright slats across the grille, and an intake under the plate.
  shape.box([0, 0.612, 2.1], [0.7, 0.012, 0.014], CHROME);
  shape.box([0, 0.65, 2.1], [0.7, 0.012, 0.014], CHROME);
  shape.box([0, 0.285, 2.105], [0.62, 0.075, 0.02], DARK);
  // A cream line round the bumper.
  shape.box([0, 0.51, 2.142], [1.54, 0.014, 0.008], CREAM);
  shape.text(PLATE, [0, 0.44, 2.158], [1, 0, 0], [0, 0, 1], 0.062, PLASTIC);

  // The bonnet: its edges, its leading edge, two vents and the washers.
  shape.around([0, 0, 1]);
  const line = (from: Point, to: Point, wide: number, colour = PLASTIC): void => {
    const run = Math.hypot(to[0] - from[0], to[2] - from[2]);
    const across = ((to[2] - from[2]) / run) * wide;
    const along = ((to[0] - from[0]) / run) * -wide;
    shape.face(
      [
        [from[0] - across, from[1], from[2] - along],
        [from[0] + across, from[1], from[2] + along],
        [to[0] + across, to[1], to[2] + along],
        [to[0] - across, to[1], to[2] - along],
      ],
      colour,
    );
  };
  for (const side of MIRRORED) {
    line([side * 0.66, 0.934, 0.97], [side * 0.62, 0.874, 1.75], 0.006);
    line([side * 0.62, 0.874, 1.75], [side * 0.585, 0.834, 1.93], 0.006);
    line([side * 0.2, 0.9195, 1.12], [side * 0.42, 0.9195, 1.12], 0.018, DARK);
    line([side * 0.2, 0.914, 1.19], [side * 0.42, 0.914, 1.19], 0.018, DARK);
    // The racing stripes. They add nothing, at any speed.
    line([side * 0.09, 0.9345, 0.95], [side * 0.09, 0.8735, 1.75], 0.045, CREAM);
    line([side * 0.09, 0.8735, 1.75], [side * 0.09, 0.8335, 1.94], 0.045, CREAM);
    line([side * 0.09, 0.8335, 1.94], [side * 0.09, 0.7235, 2.08], 0.045, CREAM);
  }
  line([-0.585, 0.834, 1.93], [0.585, 0.834, 1.93], 0.006);

  // Wipers, parked, both asleep on the same side.
  const wiper = (x: number): void => {
    shape.bar([x, 0.945, 0.915], [x - 0.5, 0.985, 0.7], 0.014, DARK);
  };
  wiper(0.62);
  wiper(0.02);
}

function tail(shape: Shape): void {
  // A dark panel between the lamps, with the plate standing on it.
  shape.box([0, 0.7, -2.082], [1.05, 0.2, 0.016], PLASTIC);
  shape.text(PLATE, [0, 0.68, -2.103], [-1, 0, 0], [0, 0, -1], 0.066, PLASTIC);
  shape.box([0, 0.755, -2.09], [0.36, 0.022, 0.035], CHROME);
  shape.box([0, 0.532, -2.142], [1.6, 0.014, 0.008], CREAM);
  // Seams of the tailgate, and its wiper.
  shape.box([0, 0.588, -2.082], [1.32, 0.01, 0.01], DARK);
  shape.bar([0.02, 0.945, -1.76], [0.4, 1.0, -1.72], 0.013, DARK);
  // The exhaust. One pipe, with ambitions.
  shape.drum([0.48, 0.235, -2.1], 'z', 0.038, 0.09, 8, CHROME, DARK);
}

function roof(shape: Shape): void {
  // Gutters, the stripes again, and a stub of an aerial.
  for (const side of MIRRORED) {
    shape.bar([side * 0.735, 1.4, 0.35], [side * 0.735, 1.4, -1.2], 0.016, PLASTIC);
    shape.around([0, 0, -0.4]);
    shape.face(
      [
        [side * 0.045, 1.443, 0.19],
        [side * 0.135, 1.443, 0.19],
        [side * 0.135, 1.443, -1.07],
        [side * 0.045, 1.443, -1.07],
      ],
      CREAM,
    );
  }
  shape.bar([0, 1.43, -0.98], [0, 1.62, -1.12], 0.01, DARK);
}
