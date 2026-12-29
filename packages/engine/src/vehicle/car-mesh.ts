/**
 * The car, as geometry: one merged shell, one merged sheet of glazing, four instanced wheels.
 *
 * This is the three-bucket rule from ENGINE.md applied to a single object. The body is
 * **bucket 1, merged static geometry** — "static" describes the *topology*, not the world
 * transform. The body drives around the city every frame; what makes it bucket 1 is that
 * its vertices never change, so the whole shell is one non-indexed `BufferGeometry` and
 * costs exactly one draw call no matter how many panels — or interior fittings — it is
 * drawn from. The wheels are
 * **bucket 2** — one spoked wheel, four transforms, one more draw call. A car is
 * therefore three draw calls, not seventeen.
 *
 * There are no textures and no UVs. Colour lives in the vertex buffer, which is the GTA III
 * decision restated: a car in flat vertex colour reads better next to a flat-coloured city than
 * a normal-mapped one would, and it costs no sampler. The lamps glow after dark through a
 * per-vertex `lamp` weight (`render/city-shader.ts`), so they need no material either.
 *
 * ## Why there are two shell meshes
 *
 * The glazing has to be see-through — an opaque windscreen hides the character you are
 * driving, which is the one thing the camera is pointed at. Transparency is a material
 * property and a material is per-mesh, so the glass-coloured faces are routed into a second
 * buffer as they are emitted and drawn with `car-glass`. Faces are routed **by colour**,
 * because the colour is already the only thing that distinguishes them: a side of the
 * glasshouse is one plane whose pillars are bodywork and whose panes are not.
 *
 * The second draw call is the entire cost, and a car is now three rather than two.
 *
 * ## The cabin is a real space
 *
 * The interior — liner, floor, steering wheel, underbody skirt — is all vertex colour in the
 * *shell* buffer, so it costs no material, no draw call and no sampler. That is the whole
 * reason it is worth having: a black box the driver sits in, seen through the glass, for a
 * hundred-odd triangles and nothing else.
 *
 * The liner is wound **inward** (`pushSolid(..., true)`), which is what makes it a room
 * rather than a block. Faces you would see from outside are back-facing and culled, so
 * looking in through the near window shows the far wall, with the driver in between.
 *
 * From the driver's own eyes those walls are all there would be to see, so the liner comes last
 * in the buffer and is left off for a camera inside the car.
 *
 * ## Local frame
 *
 * The geometry is authored in the car's own space: `+x` right, `+y` up, `+z` **forward**.
 * That matches the world frame at heading 0, where forward is `(sin 0, 0, cos 0) = +z`
 * (South), so the parent `Group` only ever needs `rotation.y = headingRad`.
 *
 * The origin sits on the road surface, midway between the axles, so `y = 0` is where the
 * tyres touch and the body can be rolled and pitched about a pivot near the real roll
 * centre without the car sinking into the asphalt.
 */

import {
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Euler,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
} from 'three';

import { FINISH } from '../render/car-finish.js';
import { PALETTE, type MaterialRegistry } from '../render/materials.js';
import type { SceneBudget } from '../render/scene-budget.js';
import { buildCarDetails } from './car-details.js';
import { DEFAULT_VEHICLE_TUNING } from './vehicle-math.js';

/** Tyre radius. A 205/55 R16 is 0.317 m; 0.34 reads better against a 1.4 m-tall body. */
const WHEEL_RADIUS_M = 0.34;
/** Half the tread width. 0.11 makes a 220 mm tyre, wide enough to be visible from behind. */
const WHEEL_HALF_WIDTH_M = 0.11;
/**
 * Fourteen sides, and a wheel is 198 triangles.
 *
 * A car is one or two objects near the camera, not a prop repeated down a street, so the wheel
 * can afford a rim with spokes. Without them nothing on it shows that it is turning.
 */
const WHEEL_SIDES = 14;
const RIM_OUTER_M = 0.235;
const RIM_INNER_M = 0.2;
const RIM_SPOKES = 5;

/** Half the track. 1.58 m between tyre centres puts the tread flush with the body sides. */
const HALF_TRACK_M = 0.79;
/** Axles straddle the origin, so the wheelbase the dynamics use is also the one you see. */
const HALF_WHEELBASE_M = DEFAULT_VEHICLE_TUNING.wheelBaseM / 2;

/** Widest half-width of the shell, at the belt line. 1.76 m overall is a mid-size saloon. */
const BODY_HALF_WIDTH_M = 0.88;

const BODY_COLOUR = new Color(PALETTE.carBody);
const GLASS_COLOUR = new Color(PALETTE.carGlass);
const CABIN_COLOUR = new Color(PALETTE.carCabin);
const TRIM_COLOUR = new Color(PALETTE.carTrim);
const TYRE_COLOUR = new Color(PALETTE.tyre);
/** Valances, grille, B pillar and shut lines: unpainted plastic, seen from outside. */
const PLASTIC_COLOUR = new Color(PALETTE.carPlastic);
const HEAD_LAMP_COLOUR = new Color(PALETTE.carHeadLamp);
const TAIL_LAMP_COLOUR = new Color(PALETTE.carTailLamp);
const RIM_COLOUR = new Color(PALETTE.carRim);
const PLATE_COLOUR = new Color(PALETTE.carPlate);
const SEAT_COLOUR = new Color(PALETTE.carSeat);

const FINISHES: ReadonlyMap<Color, number> = new Map([
  [BODY_COLOUR, FINISH.paint],
  [RIM_COLOUR, FINISH.chrome],
  [HEAD_LAMP_COLOUR, FINISH.lens],
  [TAIL_LAMP_COLOUR, FINISH.prisms],
  [PLASTIC_COLOUR, FINISH.plastic],
]);
const finishOfPart = (colour: Color): number => FINISHES.get(colour) ?? FINISH.none;
const WHEEL_FINISHES: ReadonlyMap<Color, number> = new Map([
  [TYRE_COLOUR, FINISH.tyre + WHEEL_RADIUS_M],
  [PLASTIC_COLOUR, FINISH.brake + WHEEL_RADIUS_M],
  [RIM_COLOUR, FINISH.chrome],
]);

/**
 * The belt line: where the bodywork stops and the glazing starts.
 *
 * 0.70 m is low for a car, and it is low on purpose. The driver's hands sit at 0.78 m — the
 * `driving` clip puts them there and the seat height is fixed by the roof — so a belt line at
 * the 0.82 m the shell used to carry buried the hands and the wheel inside opaque bodywork.
 * A GTA III car has a low belt and a lot of glass anyway; that is what makes the driver read.
 */
const BELT_Y = 0.7;

/**
 * Where the steering wheel goes, measured off the `driving` pose rather than guessed.
 *
 * With the seat at its offset, the clip's hands land at y 0.78 m, z 0.21 m, and 0.428 m
 * apart in x about a centre of 0.305 m. Hands at equal height are hands at 9 and 3, so that
 * is the wheel's centre and half their separation is its radius. The rim is set 0.014 m
 * inside the grip so the fingers close around it rather than through it.
 *
 * **It does not turn with the steering.** The hands do not either — `driving` is a single
 * looping pose — and a rim rotating inside two static fists is worse than a static rim.
 */
const WHEEL_CENTRE: Point = [0.305, 0.78, 0.21];
const STEERING_OUTER_M = 0.2;
const STEERING_INNER_M = 0.158;
/** Rake off vertical. 0.35 rad ≈ 20°, which is where a column sits in a saloon. */
const STEERING_RAKE_RAD = 0.35;
/** Ten segments: it is a circle at driving distance. */
const STEERING_SEGMENTS = 10;

/**
 * Two cars in one scene must not fight over one `SceneBudget` id, and the registry throws
 * on a duplicate. The ordinal keeps every car's entries addressable in the budget report.
 */
let carMeshOrdinal = 0;

export interface CarMesh {
  /** Parent of every mesh below. The caller adds *this* to the scene; nothing else. */
  readonly root: Group;
  /**
   * The sprung mass: body and glazing together, and the only thing body roll and pitch are
   * applied to.
   *
   * It exists because the lean used to be set on `body` alone. The shell rolled into a corner
   * and the glazing stayed level, so the windscreen peeled off the roof on any sharp turn. Anything that
   * leans with the car belongs under here; the wheels do not, because they stay on the road.
   */
  readonly tilt: Group;
  readonly body: Mesh;
  /** The windows, drawn with a transparent material of their own. */
  readonly glass: Mesh;
  readonly wheels: InstancedMesh;
  readonly wheelRadiusM: number;
  /**
   * Poses the four wheels for this frame.
   *
   * `steerRad` follows the convention in vehicle-math.ts — positive is the driver turning
   * *right* — and the front pair is yawed by `-steerRad` to mirror it, for the same reason
   * `yawRateRadPerS` carries a minus sign: `+z` is South, so the ground plane reads
   * clockwise and a right turn is a negative rotation about `+y`.
   *
   * `rollRad` is the spin of every wheel about its own axle, unless the driven rear pair is
   * given its own.
   */
  setWheelPose(steerRad: number, rollRad: number, drivenRollRad?: number): void;
  /** Whether the lamps glow after dark. Off until somebody drives it: a parked car is dark. */
  setLamps(on: boolean): void;
}

type Point = readonly [x: number, y: number, z: number];
/**
 * A face's four corners, always in the order rear −x, rear +x, front +x, front −x.
 *
 * Sides are named by axis rather than by "left" and "right": the car faces South at
 * heading 0, so its local +x points East, which is the *driver's* left. Naming the axis
 * keeps that trap out of the geometry code entirely.
 */
type Quad = readonly [Point, Point, Point, Point];

interface Buffers {
  readonly positions: number[];
  readonly normals: number[];
  readonly colours: number[];
  /** How brightly the vertex glows after dark: 0 for everything that is not a lamp. */
  readonly lamps: number[];
  /** What each vertex is made of, see `render/car-finish.ts`. */
  readonly finishes: number[];
  readonly finishOf: (colour: Color) => number;
}

/**
 * One fitting: a six-faced solid that may taper in plan, in section and in height. Everything
 * on the car that is not skin or glass is one of these.
 */
interface SolidSpec {
  readonly rearZ: number;
  readonly frontZ: number;
  readonly bottomY: number;
  readonly topY: number;
  /** Half-width at the rear-bottom corner; the reference for every other corner. */
  readonly halfWidthM: number;
  /** Half-width at the front. Defaults to `halfWidthM` — set it to taper the nose. */
  readonly frontHalfWidthM?: number;
  /** Half-width of the top face. Defaults to `halfWidthM` — set it for tumblehome. */
  readonly topHalfWidthM?: number;
  /** Top-face height at the front. Defaults to `topY` — this is what slopes a bonnet. */
  readonly frontTopY?: number;
  /** Bottom-face height at the front. Defaults to `bottomY`. */
  readonly frontBottomY?: number;
  /** Top face's rear edge in z. Defaults to `rearZ` — this is what rakes a backlight. */
  readonly topRearZ?: number;
  /** Top face's front edge in z. Defaults to `frontZ` — this is what rakes a windscreen. */
  readonly topFrontZ?: number;
  /** Lateral centre. Non-zero for whatever comes in pairs. */
  readonly centreX?: number;
}

/** Per-face colour. Anything unset falls back to `base`. */
interface FaceColours {
  readonly base: Color;
  readonly front?: Color;
  readonly rear?: Color;
  readonly sides?: Color;
  readonly top?: Color;
}

/**
 * Emits one triangle with a flat face normal.
 *
 * Winding is counter-clockwise seen from outside, which is what Three.js culls against;
 * the normal follows from it. The materials use `flatShading`, so the shader derives its
 * own normal from screen-space derivatives — but the attribute is still written, because
 * anything that inspects the geometry offline (a bake, a collider) has no derivatives.
 */
function pushTriangle(buffers: Buffers, a: Point, b: Point, c: Point, colour: Color): void {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const abz = b[2] - a[2];
  const acx = c[0] - a[0];
  const acy = c[1] - a[1];
  const acz = c[2] - a[2];

  const crossX = aby * acz - abz * acy;
  const crossY = abz * acx - abx * acz;
  const crossZ = abx * acy - aby * acx;
  const length = Math.hypot(crossX, crossY, crossZ);
  // A degenerate face would divide by zero and poison the buffer with NaN, which shows up as
  // the whole mesh vanishing. The skin makes some on purpose, where an arch rises past the
  // crease and leaves the panel below it with no height, so they are dropped rather than kept.
  if (length < 1e-9) {
    return;
  }
  const scale = 1 / length;
  const nx = crossX * scale;
  const ny = crossY * scale;
  const nz = crossZ * scale;

  const lamp = colour === HEAD_LAMP_COLOUR ? 1 : colour === TAIL_LAMP_COLOUR ? 0.9 : 0;
  const finish = buffers.finishOf(colour);
  buffers.positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  for (let corner = 0; corner < 3; corner += 1) {
    buffers.normals.push(nx, ny, nz);
    buffers.colours.push(colour.r, colour.g, colour.b);
    buffers.lamps.push(lamp);
    buffers.finishes.push(finish);
  }
}

function pushQuad(buffers: Buffers, a: Point, b: Point, c: Point, d: Point, colour: Color): void {
  pushTriangle(buffers, a, b, c, colour);
  pushTriangle(buffers, a, c, d, colour);
}

function solidFaces(spec: SolidSpec): { readonly bottom: Quad; readonly top: Quad } {
  const centreX = spec.centreX ?? 0;
  const rearBottomHalf = spec.halfWidthM;
  const frontBottomHalf = spec.frontHalfWidthM ?? spec.halfWidthM;
  // The top face narrows by a constant inset per side rather than by a ratio, so a part
  // that already tapers in plan keeps its taper instead of having it multiplied.
  const inset = spec.halfWidthM - (spec.topHalfWidthM ?? spec.halfWidthM);
  const frontBottomY = spec.frontBottomY ?? spec.bottomY;
  const frontTopY = spec.frontTopY ?? spec.topY;
  const topRearZ = spec.topRearZ ?? spec.rearZ;
  const topFrontZ = spec.topFrontZ ?? spec.frontZ;

  const bottom: Quad = [
    [centreX - rearBottomHalf, spec.bottomY, spec.rearZ],
    [centreX + rearBottomHalf, spec.bottomY, spec.rearZ],
    [centreX + frontBottomHalf, frontBottomY, spec.frontZ],
    [centreX - frontBottomHalf, frontBottomY, spec.frontZ],
  ];
  const top: Quad = [
    [centreX - (rearBottomHalf - inset), spec.topY, topRearZ],
    [centreX + (rearBottomHalf - inset), spec.topY, topRearZ],
    [centreX + (frontBottomHalf - inset), frontTopY, topFrontZ],
    [centreX - (frontBottomHalf - inset), frontTopY, topFrontZ],
  ];
  return { bottom, top };
}

/**
 * Chooses the buffer a face belongs in, from the colour it is painted.
 *
 * The alternative — a second per-face structure mirroring `FaceColours` at every call
 * site — would say the same thing twice and let the two drift apart.
 */
type Route = (colour: Color) => Buffers;

/**
 * Twelve triangles: six quads, each free to carry its own colour.
 *
 * `inward` reverses every winding, which turns the solid inside out: the faces you can see
 * are the *far* ones, and the near ones are culled. That is how the cabin is lined — a room
 * is a box seen from inside, and one flag is cheaper than a second geometry with its own
 * material and `side: BackSide`.
 */
function pushSolid(route: Route, spec: SolidSpec, colours: FaceColours, inward = false): void {
  const { bottom, top } = solidFaces(spec);
  const sides = colours.sides ?? colours.base;
  const face = (colour: Color, a: Point, b: Point, c: Point, d: Point): void => {
    const buffers = route(colour);
    if (inward) {
      pushQuad(buffers, d, c, b, a, colour);
      return;
    }
    pushQuad(buffers, a, b, c, d, colour);
  };

  face(colours.top ?? colours.base, top[0], top[3], top[2], top[1]);
  face(colours.base, bottom[0], bottom[1], bottom[2], bottom[3]);
  face(colours.front ?? colours.base, bottom[3], bottom[2], top[2], top[3]);
  face(colours.rear ?? colours.base, bottom[1], bottom[0], top[0], top[1]);
  face(sides, bottom[2], bottom[1], top[1], top[2]);
  face(sides, bottom[0], bottom[3], top[3], top[0]);
}

/**
 * The steering wheel: a flat annulus and three spokes, raked back on the column axis.
 *
 * Flat, not a torus. A tube swept around the rim is 8 triangles a segment against 4 for an
 * annulus emitted both ways round, and the difference is invisible through tinted glass at
 * follow-camera distance. Both windings are emitted because a flat ring seen from its far
 * side is a ring that has vanished, and `car-body` culls back faces like everything else.
 *
 * 52 triangles, which is a lot for a detail you see through a windscreen —
 * and worth it, because it is what turns a seated pose into a driver.
 */
function pushSteeringWheel(route: Route): void {
  const buffers = route(TRIM_COLOUR);
  const [cx, cy, cz] = WHEEL_CENTRE;
  // In-plane basis. `across` runs along the car's x; `up` leans back by the column rake, so
  // the top of the rim is nearer the driver than the bottom is.
  const upY = Math.cos(STEERING_RAKE_RAD);
  const upZ = -Math.sin(STEERING_RAKE_RAD);
  /** A point in the wheel's own plane: `u` across the car, `v` up the raked face. */
  const plane = (u: number, v: number): Point => [cx + u, cy + v * upY, cz + v * upZ];
  const at = (angleRad: number, radiusM: number): Point =>
    plane(Math.cos(angleRad) * radiusM, Math.sin(angleRad) * radiusM);

  // Both windings per quad: `pushQuad(a, b, c, d)` then `pushQuad(d, c, b, a)`.
  const doubleSided = (a: Point, b: Point, c: Point, d: Point): void => {
    pushQuad(buffers, a, b, c, d, TRIM_COLOUR);
    pushQuad(buffers, d, c, b, a, TRIM_COLOUR);
  };

  for (let segment = 0; segment < STEERING_SEGMENTS; segment += 1) {
    const from = (segment / STEERING_SEGMENTS) * Math.PI * 2;
    const to = ((segment + 1) / STEERING_SEGMENTS) * Math.PI * 2;
    doubleSided(
      at(from, STEERING_INNER_M),
      at(from, STEERING_OUTER_M),
      at(to, STEERING_OUTER_M),
      at(to, STEERING_INNER_M),
    );
  }

  // Three spokes, at the hours a three-spoke wheel actually has: 3, 9 and 6 o'clock. Struck
  // as constant-width bars rather than as wedges between two angles, which is the same code
  // either way and the difference between a steering wheel and a ceiling fan.
  const halfWidthM = 0.017;
  for (const angleRad of [0, Math.PI, -Math.PI / 2]) {
    const dirU = Math.cos(angleRad);
    const dirV = Math.sin(angleRad);
    const bar = (radiusM: number, side: number): Point =>
      plane(dirU * radiusM - dirV * halfWidthM * side, dirV * radiusM + dirU * halfWidthM * side);
    doubleSided(bar(0, -1), bar(0, 1), bar(STEERING_INNER_M, 1), bar(STEERING_INNER_M, -1));
  }
}

/**
 * One slice through the bodywork, from the tail to the nose.
 *
 * The body is a skin stretched over these, which is what lets the arches be real holes with a
 * real curve to them. The same car assembled from boxes needs a box flared over each wheel, and
 * reads as a toy brick from every angle.
 */
interface Station {
  readonly z: number;
  /** Lower edge of the side: the sill, or the arch where there is a wheel. */
  readonly bottomY: number;
  /** Where the side ends and the shoulder starts to turn in. */
  readonly shoulderY: number;
  /** Plan taper: 1 along the doors, less at the nose and the tail. */
  readonly plan: number;
}

const SILL_Y = 0.25;
/** 60 mm of daylight round the tyre, enough that it clears the lip at full lock. */
const ARCH_RADIUS_M = 0.4;
/** Angles round an arch, in degrees from its rear foot. Seven chords pass for a curve. */
const ARCH_STEPS_DEG = Object.freeze([28, 54, 78, 102, 126, 152]);
/** The widest point of the side, where it stops leaning out and starts leaning in. */
const CREASE_Y = 0.56;

/** Half-width of the side at a height: tucked in at the sill, full at the crease. */
function sideX(y: number, plan: number): number {
  const x =
    y < CREASE_Y
      ? BODY_HALF_WIDTH_M - 0.06 * ((CREASE_Y - y) / (CREASE_Y - SILL_Y))
      : BODY_HALF_WIDTH_M - 0.12 * (y - CREASE_Y);
  return x * plan;
}

function bodyStations(): readonly Station[] {
  const stations: Station[] = [
    { z: -2.08, bottomY: 0.32, shoulderY: 0.84, plan: 0.92 },
    { z: -1.92, bottomY: 0.27, shoulderY: 0.84, plan: 0.97 },
  ];
  const arch = (axleZ: number, shoulderY: number): void => {
    stations.push({ z: axleZ - ARCH_RADIUS_M, bottomY: SILL_Y, shoulderY, plan: 1 });
    for (const degrees of ARCH_STEPS_DEG) {
      const angle = (degrees * Math.PI) / 180;
      stations.push({
        z: axleZ - Math.cos(angle) * ARCH_RADIUS_M,
        bottomY: WHEEL_RADIUS_M + Math.sin(angle) * ARCH_RADIUS_M,
        shoulderY,
        plan: 1,
      });
    }
    stations.push({ z: axleZ + ARCH_RADIUS_M, bottomY: SILL_Y, shoulderY, plan: 1 });
  };
  arch(-HALF_WHEELBASE_M, 0.83);
  // The shoulder dips to the belt line along the doors, so the driver's hands clear it.
  stations.push({ z: -0.5, bottomY: SILL_Y, shoulderY: 0.76, plan: 1 });
  stations.push({ z: 0.6, bottomY: SILL_Y, shoulderY: 0.75, plan: 1 });
  arch(HALF_WHEELBASE_M, 0.79);
  stations.push({ z: 1.94, bottomY: 0.27, shoulderY: 0.76, plan: 0.95 });
  stations.push({ z: 2.08, bottomY: 0.32, shoulderY: 0.72, plan: 0.87 });
  return stations;
}

/** Emits a quad on the +x side of the car and its mirror image on the other. */
function pushMirrored(route: Route, a: Point, b: Point, c: Point, d: Point, colour: Color): void {
  const mirror = ([x, y, z]: Point): Point => [-x, y, z];
  pushQuad(route(colour), a, b, c, d, colour);
  pushQuad(route(colour), mirror(d), mirror(c), mirror(b), mirror(a), colour);
}

/** The painted skin between the stations, the arch liners behind it, and both end panels. */
function pushSkin(route: Route): void {
  const stations = bodyStations();
  /** Where the dark inner structure starts; the skin's underside is closed back to it. */
  const innerX = 0.64;
  const shoulder = (at: Station): Point => [sideX(at.shoulderY, at.plan), at.shoulderY, at.z];
  const side = (at: Station, y: number): Point => [sideX(y, at.plan), y, at.z];

  for (let index = 0; index + 1 < stations.length; index += 1) {
    const rear = stations[index];
    const front = stations[index + 1];
    if (rear === undefined || front === undefined) {
      continue;
    }
    const rearCrease = Math.max(rear.bottomY, CREASE_Y);
    const frontCrease = Math.max(front.bottomY, CREASE_Y);
    pushMirrored(
      route,
      side(front, front.bottomY),
      side(rear, rear.bottomY),
      side(rear, rearCrease),
      side(front, frontCrease),
      BODY_COLOUR,
    );
    pushMirrored(
      route,
      side(front, frontCrease),
      side(rear, rearCrease),
      shoulder(rear),
      shoulder(front),
      BODY_COLOUR,
    );
    // The roof of the arch, or the underside of the sill: the same strip, facing down.
    pushMirrored(
      route,
      [innerX, front.bottomY, front.z],
      [innerX, rear.bottomY, rear.z],
      side(rear, rear.bottomY),
      side(front, front.bottomY),
      TYRE_COLOUR,
    );
  }

  const ends: readonly (readonly [Station | undefined, number])[] = [
    [stations[stations.length - 1], 1],
    [stations[0], -1],
  ];
  for (const [end, facing] of ends) {
    if (end === undefined) {
      continue;
    }
    const low = side(end, end.bottomY);
    const mid = side(end, CREASE_Y);
    const high = shoulder(end);
    const across = (from: Point, to: Point): void => {
      const corners: Quad = [[-from[0], from[1], from[2]], from, to, [-to[0], to[1], to[2]]];
      const [a, b, c, d] = corners;
      if (facing > 0) {
        pushQuad(route(BODY_COLOUR), a, b, c, d, BODY_COLOUR);
      } else {
        pushQuad(route(BODY_COLOUR), d, c, b, a, BODY_COLOUR);
      }
    };
    across(low, mid);
    across(mid, high);
  }
}

/** A cross-section of a deck: its flat centre, and the shoulder it is chamfered down to. */
interface DeckRow {
  readonly z: number;
  readonly flatX: number;
  readonly flatY: number;
  readonly edgeX: number;
  readonly edgeY: number;
}

/** A crowned panel, rear row first. The bonnet and the ledge under the tailgate glass. */
function pushDeck(route: Route, rows: readonly DeckRow[]): void {
  for (let index = 0; index + 1 < rows.length; index += 1) {
    const rear = rows[index];
    const front = rows[index + 1];
    if (rear === undefined || front === undefined) {
      continue;
    }
    pushQuad(
      route(BODY_COLOUR),
      [-rear.flatX, rear.flatY, rear.z],
      [-front.flatX, front.flatY, front.z],
      [front.flatX, front.flatY, front.z],
      [rear.flatX, rear.flatY, rear.z],
      BODY_COLOUR,
    );
    pushMirrored(
      route,
      [front.edgeX, front.edgeY, front.z],
      [rear.edgeX, rear.edgeY, rear.z],
      [rear.flatX, rear.flatY, rear.z],
      [front.flatX, front.flatY, front.z],
      BODY_COLOUR,
    );
  }
}

/** Where the glasshouse meets the bodywork, and where it meets the roof. */
const GLASS_TOP_Y = 1.4;
const GLASS_BELT_HALF_M = 0.84;
const GLASS_TOP_HALF_M = 0.72;

/**
 * Glazing and pillars.
 *
 * Each side is one leaning plane cut into panes and pillars, so the pillars are flush with the
 * glass and cost two triangles. The screens run the full width between them.
 */
function pushGlasshouse(route: Route): void {
  // z at the belt, z at the roof, and what fills the gap up to the next entry: A pillar, front
  // window, B pillar, rear window, C pillar.
  const cuts: readonly (readonly [number, number, Color])[] = [
    [0.92, 0.32, BODY_COLOUR],
    [0.8, 0.25, GLASS_COLOUR],
    [-0.42, -0.42, PLASTIC_COLOUR],
    [-0.52, -0.5, GLASS_COLOUR],
    [-1.3, -1.0, BODY_COLOUR],
    [-1.8, -1.18, BODY_COLOUR],
  ];
  for (let index = 0; index + 1 < cuts.length; index += 1) {
    const front = cuts[index];
    const rear = cuts[index + 1];
    if (front === undefined || rear === undefined) {
      continue;
    }
    pushMirrored(
      route,
      [GLASS_BELT_HALF_M, BELT_Y, front[0]],
      [GLASS_BELT_HALF_M, BELT_Y, rear[0]],
      [GLASS_TOP_HALF_M, GLASS_TOP_Y, rear[1]],
      [GLASS_TOP_HALF_M, GLASS_TOP_Y, front[1]],
      front[2],
    );
  }
  pushQuad(
    route(GLASS_COLOUR),
    [-GLASS_BELT_HALF_M, BELT_Y, 0.92],
    [GLASS_BELT_HALF_M, BELT_Y, 0.92],
    [GLASS_TOP_HALF_M, GLASS_TOP_Y, 0.32],
    [-GLASS_TOP_HALF_M, GLASS_TOP_Y, 0.32],
    GLASS_COLOUR,
  );
  pushQuad(
    route(GLASS_COLOUR),
    [GLASS_BELT_HALF_M, BELT_Y, -1.8],
    [-GLASS_BELT_HALF_M, BELT_Y, -1.8],
    [-GLASS_TOP_HALF_M, GLASS_TOP_Y, -1.18],
    [GLASS_TOP_HALF_M, GLASS_TOP_Y, -1.18],
    GLASS_COLOUR,
  );
}

/** Seats and dashboard: what tells you there is a room in there before you see the driver. */
function pushInterior(route: Route, liner: Buffers): void {
  // Cabin liner: the dark box the driver sits in, wound inward so you see its far walls through
  // the near glass instead of seeing the street through both windows at once.
  //
  // Every dimension is inset from the glazing it sits behind, and inset *at every height* —
  // hence the tumblehome and the raked screens repeated here. A liner with vertical walls would
  // poke out through the top of the side windows, where the glass has already leaned in by
  // 0.12 m, and print a black band across the outside of the car.
  pushSolid(
    () => liner,
    {
      rearZ: -1.72,
      frontZ: 0.86,
      bottomY: BELT_Y + 0.01,
      topY: 1.35,
      topRearZ: -1.12,
      topFrontZ: 0.3,
      halfWidthM: 0.79,
      topHalfWidthM: 0.68,
    },
    { base: CABIN_COLOUR },
    true,
  );
  pushSolid(
    route,
    { rearZ: 0.4, frontZ: 0.76, bottomY: 0.7, topY: 0.8, halfWidthM: 0.74 },
    { base: TRIM_COLOUR },
  );
  for (const side of [-1, 1]) {
    // Behind the driver's back rather than under it: the pose leans to z -0.33.
    pushSolid(
      route,
      {
        rearZ: -0.56,
        frontZ: -0.42,
        bottomY: 0.7,
        topY: 1.12,
        topRearZ: -0.66,
        topFrontZ: -0.54,
        halfWidthM: 0.22,
        topHalfWidthM: 0.18,
        centreX: side * 0.35,
      },
      { base: SEAT_COLOUR },
    );
    pushSolid(
      route,
      {
        rearZ: -0.68,
        frontZ: -0.59,
        bottomY: 1.14,
        topY: 1.28,
        halfWidthM: 0.12,
        centreX: side * 0.35,
      },
      { base: SEAT_COLOUR },
    );
  }
  pushSteeringWheel(route);
}

/** Bumpers, lamps, plates, mirrors, handles and the shut line of the door. */
function pushFittings(route: Route): void {
  const dark: FaceColours = { base: PLASTIC_COLOUR };
  const body: FaceColours = { base: BODY_COLOUR };
  // The bumpers are plastic with a line round them. In body colour they were one red brick.
  const plate: FaceColours = { base: PLATE_COLOUR };

  // Bumpers, each with a dark valance under it. Both overhang the skin, and the ends are where
  // they were on the old shell, so the length the collision box assumes is unchanged.
  pushSolid(
    route,
    {
      rearZ: 1.92,
      frontZ: 2.14,
      bottomY: 0.36,
      topY: 0.53,
      halfWidthM: 0.87,
      frontHalfWidthM: 0.78,
    },
    dark,
  );
  pushSolid(
    route,
    {
      rearZ: 1.9,
      frontZ: 2.11,
      bottomY: 0.22,
      topY: 0.36,
      halfWidthM: 0.85,
      frontHalfWidthM: 0.76,
    },
    dark,
  );
  pushSolid(
    route,
    {
      rearZ: -2.14,
      frontZ: -1.92,
      bottomY: 0.36,
      topY: 0.55,
      halfWidthM: 0.81,
      frontHalfWidthM: 0.88,
    },
    dark,
  );
  pushSolid(
    route,
    {
      rearZ: -2.11,
      frontZ: -1.9,
      bottomY: 0.22,
      topY: 0.36,
      halfWidthM: 0.79,
      frontHalfWidthM: 0.86,
    },
    dark,
  );

  // Grille and plates.
  pushSolid(
    route,
    { rearZ: 2.02, frontZ: 2.095, bottomY: 0.57, topY: 0.69, halfWidthM: 0.36 },
    dark,
  );
  pushSolid(
    route,
    { rearZ: 2.1, frontZ: 2.155, bottomY: 0.385, topY: 0.495, halfWidthM: 0.16 },
    plate,
  );
  pushSolid(
    route,
    { rearZ: -2.1, frontZ: -2.0, bottomY: 0.62, topY: 0.74, halfWidthM: 0.17 },
    plate,
  );

  // The lip over the tailgate glass, which is what says hatchback from behind.
  pushSolid(
    route,
    { rearZ: -1.36, frontZ: -1.1, bottomY: 1.38, topY: 1.43, halfWidthM: 0.68 },
    body,
  );

  for (const side of [-1, 1]) {
    pushSolid(
      route,
      {
        rearZ: 1.9,
        frontZ: 2.1,
        bottomY: 0.57,
        topY: 0.715,
        halfWidthM: 0.17,
        frontHalfWidthM: 0.15,
        centreX: side * 0.57,
      },
      { base: HEAD_LAMP_COLOUR, sides: PLASTIC_COLOUR, top: PLASTIC_COLOUR },
    );
    pushSolid(
      route,
      {
        rearZ: -2.11,
        frontZ: -1.9,
        bottomY: 0.6,
        topY: 0.8,
        halfWidthM: 0.13,
        centreX: side * 0.65,
      },
      { base: TAIL_LAMP_COLOUR },
    );
    // Door mirror, just behind the A pillar and reaching into it: the glass leans in above the
    // belt, so a mirror that stopped at the door would hang in the air beside it.
    pushSolid(
      route,
      {
        rearZ: 0.5,
        frontZ: 0.63,
        bottomY: 0.8,
        topY: 0.93,
        halfWidthM: 0.1225,
        frontHalfWidthM: 0.0975,
        centreX: side * 0.9025,
      },
      { base: BODY_COLOUR, rear: PLASTIC_COLOUR },
    );
    pushSolid(
      route,
      {
        rearZ: -0.32,
        frontZ: -0.14,
        bottomY: 0.655,
        topY: 0.685,
        halfWidthM: 0.02,
        centreX: side * 0.875,
      },
      { base: RIM_COLOUR },
    );
  }

  // Shut lines, a hair proud of the skin so that they win against it at any distance.
  const proud = 0.004;
  for (const z of [0.78, -0.46]) {
    const at = (y: number, alongZ: number): Point => [sideX(y, 1) + proud, y, alongZ];
    for (const [low, high] of [
      [0.33, CREASE_Y],
      [CREASE_Y, 0.745],
    ] as const) {
      pushMirrored(
        route,
        at(low, z + 0.009),
        at(low, z - 0.009),
        at(high, z - 0.009),
        at(high, z + 0.009),
        PLASTIC_COLOUR,
      );
    }
  }
}

/**
 * The whole car above the wheels, split across two buffers by colour.
 *
 * A two-door hatchback: a short nose, a long roof, a tailgate that is mostly glass, and arches
 * cut to the tyres. Every number is a metre in car space.
 */
function buildBodyGeometry(): {
  readonly shell: BufferGeometry;
  readonly glazing: BufferGeometry;
  /** Vertices of the shell before the cabin liner. */
  readonly openCount: number;
} {
  const shell = emptyBuffers();
  const glazing = emptyBuffers();
  // Identity comparison, not a colour match: every glass face is painted with this exact
  // `Color` instance, and a value comparison would also catch a body colour that happened
  // to be re-tuned to the same hex.
  const route: Route = (colour) => (colour === GLASS_COLOUR ? glazing : shell);

  pushSkin(route);

  // The floor the cabin stands on. Its top is the one surface of the interior you see from
  // outside without looking through glass, down the windscreen, so it is cabin colour.
  pushSolid(
    route,
    { rearZ: -1.8, frontZ: 0.92, bottomY: 0.69, topY: BELT_Y, halfWidthM: 0.82 },
    { base: CABIN_COLOUR },
  );
  // The structure inboard of the wheels, down to the road.
  //
  // This is what hides the driver's feet: the `driving` pose puts the shoes at road level, so
  // from any low angle you would otherwise look under the sills at a pair of legs. Half-width
  // 0.66 m is not cosmetic either: the tyres run from 0.68 m to 0.90 m, and anything wider
  // would pass through the middle of all four. Inboard of the tread it still blocks every ray
  // that could reach the legs. It stops 0.01 m short of the ground so it never z-fights the
  // road, and it is dark, so it reads as the shadow under a car rather than as a panel.
  pushSolid(
    route,
    { rearZ: -1.7, frontZ: 1.7, bottomY: 0.01, topY: 0.69, halfWidthM: 0.66 },
    { base: CABIN_COLOUR },
  );

  // Bonnet: crowned, falling to the nose, and running under the foot of the windscreen.
  pushDeck(route, [
    { z: 0.7, flatX: 0.68, flatY: 0.94, edgeX: sideX(0.75, 1), edgeY: 0.75 },
    { z: 0.95, flatX: 0.68, flatY: 0.93, edgeX: sideX(0.79, 1), edgeY: 0.79 },
    { z: 1.75, flatX: 0.64, flatY: 0.87, edgeX: sideX(0.79, 1), edgeY: 0.79 },
    { z: 1.94, flatX: 0.6, flatY: 0.83, edgeX: sideX(0.76, 0.95), edgeY: 0.76 },
    { z: 2.08, flatX: 0.56, flatY: 0.72, edgeX: sideX(0.72, 0.87), edgeY: 0.72 },
  ]);
  // The ledge the tailgate glass stands on.
  pushDeck(route, [
    { z: -2.08, flatX: 0.66, flatY: 0.84, edgeX: sideX(0.84, 0.92), edgeY: 0.84 },
    { z: -1.98, flatX: 0.66, flatY: 0.92, edgeX: sideX(0.84, 0.95), edgeY: 0.84 },
    { z: -1.55, flatX: 0.72, flatY: 0.93, edgeX: sideX(0.83, 1), edgeY: 0.83 },
  ]);
  // The shoulder between the two, turning in under the side glass.
  const shoulders: readonly (readonly [number, number])[] = [
    [-1.55, 0.83],
    [-0.95, 0.83],
    [-0.5, 0.76],
    [0.6, 0.75],
    [0.7, 0.76],
    [0.95, 0.79],
  ];
  for (let index = 0; index + 1 < shoulders.length; index += 1) {
    const rear = shoulders[index];
    const front = shoulders[index + 1];
    if (rear === undefined || front === undefined) {
      continue;
    }
    pushMirrored(
      route,
      [sideX(front[1], 1), front[1], front[0]],
      [sideX(rear[1], 1), rear[1], rear[0]],
      [0.79, rear[1] + 0.015, rear[0]],
      [0.79, front[1] + 0.015, front[0]],
      BODY_COLOUR,
    );
  }

  pushGlasshouse(route);
  const liner = emptyBuffers();
  pushInterior(route, liner);

  // Roof panel, sitting proud of the glasshouse so the pillars read as pillars.
  pushSolid(
    route,
    {
      rearZ: -1.22,
      frontZ: 0.36,
      bottomY: 1.36,
      topY: 1.44,
      halfWidthM: 0.74,
      topHalfWidthM: 0.64,
      topRearZ: -1.08,
      topFrontZ: 0.2,
    },
    { base: BODY_COLOUR },
  );
  pushFittings(route);
  append(
    shell,
    buildCarDetails({
      sideX: (y) => sideX(y, 1),
      creaseY: CREASE_Y,
      axleZ: HALF_WHEELBASE_M,
      archRadiusM: ARCH_RADIUS_M,
      archDegrees: ARCH_STEPS_DEG,
      wheelY: WHEEL_RADIUS_M,
      sillY: SILL_Y,
    }),
  );

  const openCount = shell.positions.length / 3;
  append(shell, toGeometry(liner));

  return { shell: toGeometry(shell), glazing: toGeometry(glazing), openCount };
}

/** Adds a finished geometry of the same layout to the end of a buffer. */
function append(buffers: Buffers, from: BufferGeometry): void {
  const add = (name: string, into: number[]): void => {
    for (const value of from.getAttribute(name).array) into.push(value);
  };
  add('position', buffers.positions);
  add('normal', buffers.normals);
  add('color', buffers.colours);
  add('lamp', buffers.lamps);
  add('finish', buffers.finishes);
  from.dispose();
}

function emptyBuffers(finishOf: Buffers['finishOf'] = finishOfPart): Buffers {
  return { positions: [], normals: [], colours: [], lamps: [], finishes: [], finishOf };
}

/** The attributes every geometry here carries, in the one layout all three meshes share. */
function toGeometry(buffers: Buffers): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(buffers.positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(buffers.normals, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(buffers.colours, 3));
  geometry.setAttribute('lamp', new Float32BufferAttribute(buffers.lamps, 1));
  geometry.setAttribute('finish', new Float32BufferAttribute(buffers.finishes, 1));
  return geometry;
}

/**
 * One wheel: a tyre with its axis along local `+x`, so an instance can be spun about its own x
 * and yawed about y without the two interfering, and an alloy on **both** faces of it.
 *
 * Both, because one geometry serves both sides of the car and the outer face of a left wheel is
 * the inner face of a right one. Mirroring the instances instead would flip their winding.
 */
function buildWheelGeometry(): BufferGeometry {
  const buffers = emptyBuffers((colour) => WHEEL_FINISHES.get(colour) ?? FINISH.none);
  const ring = (x: number, radius: number, step: number, steps: number): Point => {
    const angle = (step / steps) * Math.PI * 2;
    return [x, Math.cos(angle) * radius, Math.sin(angle) * radius];
  };

  for (let side = 0; side < WHEEL_SIDES; side += 1) {
    pushQuad(
      buffers,
      ring(WHEEL_HALF_WIDTH_M, WHEEL_RADIUS_M, side, WHEEL_SIDES),
      ring(-WHEEL_HALF_WIDTH_M, WHEEL_RADIUS_M, side, WHEEL_SIDES),
      ring(-WHEEL_HALF_WIDTH_M, WHEEL_RADIUS_M, side + 1, WHEEL_SIDES),
      ring(WHEEL_HALF_WIDTH_M, WHEEL_RADIUS_M, side + 1, WHEEL_SIDES),
      TYRE_COLOUR,
    );
  }

  for (const face of [1, -1]) {
    /** Steps run backwards on the far face, which keeps every winding pointing outwards. */
    const at = (depth: number, radius: number, step: number, steps: number): Point =>
      ring(face * (WHEEL_HALF_WIDTH_M - depth), radius, step * face, steps);
    for (let side = 0; side < WHEEL_SIDES; side += 1) {
      pushQuad(
        buffers,
        at(0.012, RIM_OUTER_M, side, WHEEL_SIDES),
        at(0, WHEEL_RADIUS_M, side, WHEEL_SIDES),
        at(0, WHEEL_RADIUS_M, side + 1, WHEEL_SIDES),
        at(0.012, RIM_OUTER_M, side + 1, WHEEL_SIDES),
        TYRE_COLOUR,
      );
      pushQuad(
        buffers,
        at(0.02, RIM_INNER_M, side, WHEEL_SIDES),
        at(0.012, RIM_OUTER_M, side, WHEEL_SIDES),
        at(0.012, RIM_OUTER_M, side + 1, WHEEL_SIDES),
        at(0.02, RIM_INNER_M, side + 1, WHEEL_SIDES),
        RIM_COLOUR,
      );
      pushTriangle(
        buffers,
        at(0.06, 0, 0, 1),
        at(0.06, RIM_OUTER_M, side, WHEEL_SIDES),
        at(0.06, RIM_OUTER_M, side + 1, WHEEL_SIDES),
        PLASTIC_COLOUR,
      );
    }
    for (let spoke = 0; spoke < RIM_SPOKES; spoke += 1) {
      pushQuad(
        buffers,
        at(0.012, 0.05, spoke - 0.32, RIM_SPOKES),
        at(0.02, RIM_INNER_M + 0.01, spoke - 0.1, RIM_SPOKES),
        at(0.02, RIM_INNER_M + 0.01, spoke + 0.1, RIM_SPOKES),
        at(0.012, 0.05, spoke + 0.32, RIM_SPOKES),
        RIM_COLOUR,
      );
      pushTriangle(
        buffers,
        at(0.012, 0, 0, 1),
        at(0.012, 0.052, spoke - 0.5, RIM_SPOKES),
        at(0.012, 0.052, spoke + 0.5, RIM_SPOKES),
        RIM_COLOUR,
      );
    }
  }

  return toGeometry(buffers);
}

interface WheelPlacement {
  readonly x: number;
  readonly z: number;
  /** Only the front pair follows the steering. */
  readonly steered: boolean;
}

const WHEEL_PLACEMENTS: readonly WheelPlacement[] = Object.freeze([
  { x: -HALF_TRACK_M, z: HALF_WHEELBASE_M, steered: true },
  { x: HALF_TRACK_M, z: HALF_WHEELBASE_M, steered: true },
  { x: -HALF_TRACK_M, z: -HALF_WHEELBASE_M, steered: false },
  { x: HALF_TRACK_M, z: -HALF_WHEELBASE_M, steered: false },
]);

/** Between the screens and under the roof, with the doors for the sides. */
function isInCabin({ x, y, z }: Vector3): boolean {
  return Math.abs(x) < BODY_HALF_WIDTH_M && y > 0 && y < GLASS_TOP_Y + 0.1 && z > -1.8 && z < 0.92;
}

/**
 * Builds the car and declares both meshes to the scene budget.
 *
 * ## Why the meshes are added and then immediately re-parented
 *
 * `SceneBudget.addMergedStatic` and `addInstanced` call `scene.add()` themselves — being
 * the only supported route into the scene is the point of the registry. But the body and
 * the wheels have to be children of a moving `Group`, so both are declared first and then
 * re-parented with `root.add(...)`, which removes them from the scene in the same call.
 *
 * Nothing is lost by this. `SceneBudget.audit()` traverses the *whole* graph and skips any
 * object it has declared, wherever that object ended up, so both meshes stay declared,
 * stay counted in `totals()`, and never show up as undeclared. The caller adds `root` — a
 * `Group`, which draws nothing and so needs no bucket — to the scene itself.
 *
 * The geometries and materials remain owned by the budget and the material registry;
 * `SceneBudget.dispose()` releases them.
 */
export function createCarMesh(budget: SceneBudget, materials: MaterialRegistry): CarMesh {
  const ordinal = carMeshOrdinal;
  carMeshOrdinal += 1;

  const root = new Group();
  root.name = `car-${String(ordinal)}`;

  const { shell, glazing, openCount } = buildBodyGeometry();

  const body = budget.addMergedStatic(
    `car-body-${String(ordinal)}`,
    new Mesh(shell, materials.get('car-body')),
    'Car shell: skin, interior and fittings merged into one non-indexed, vertex-coloured buffer.',
  );

  const glass = budget.addMergedStatic(
    `car-glass-${String(ordinal)}`,
    new Mesh(glazing, materials.get('car-glass')),
    'Windows, split out of the shell so they can be drawn transparent.',
  );

  const wheels = budget.addInstanced(
    `car-wheels-${String(ordinal)}`,
    new InstancedMesh(buildWheelGeometry(), materials.get('car-body'), WHEEL_PLACEMENTS.length),
    'Four spoked wheels from one geometry, re-posed every frame for steer and spin.',
  );
  // The matrices change every frame, so the GPU driver is told that up front rather than
  // left to infer it from a STATIC buffer that keeps being re-uploaded.
  wheels.instanceMatrix.setUsage(DynamicDrawUsage);

  // ENGINE.md budgets **exactly one** realtime shadow caster, and this is it: the car is
  // the only thing on screen whose shadow tells the player anything (where the ground is,
  // and whether the car is on it). Terrain receives; the wheels do not cast, because at
  // 0.68 m across their shadow is inside the body's own.
  body.castShadow = true;
  body.receiveShadow = false;
  // Whoever sits in it looks out over the bonnet, in this car and in everybody else's.
  const seenFrom = new Vector3();
  body.onBeforeRender = (_renderer, _scene, camera) => {
    seenFrom.setFromMatrixPosition(camera.matrixWorld);
    const isInside = isInCabin(body.worldToLocal(seenFrom));
    shell.setDrawRange(0, isInside ? openCount : Infinity);
  };
  // A transparent caster would cast an opaque shadow — the shadow map records depth and
  // knows nothing about alpha — so the glass would print a solid black cabin on the road
  // that the shell has already drawn anyway.
  glass.castShadow = false;
  glass.receiveShadow = false;
  wheels.castShadow = false;
  wheels.receiveShadow = false;

  // The pivot sits at the origin, which is on the road between the axles — low enough that a
  // few degrees of roll reads as the body leaning rather than as the whole car sliding.
  const tilt = new Group();
  tilt.name = `car-tilt-${String(ordinal)}`;
  tilt.add(body);
  tilt.add(glass);
  root.add(tilt);
  root.add(wheels);

  // Every car shares one material, so the switch is in the geometry, which is each car's own:
  // the authored lamp weights, or zeros in their place. Swapped only when it changes.
  const lampsLit = shell.getAttribute('lamp');
  const lampsDark = new Float32BufferAttribute(new Float32Array(lampsLit.count), 1);
  let lampsOn = false;
  shell.setAttribute('lamp', lampsDark);

  // Preallocated scratch. `setWheelPose` runs four times a frame for every car on screen;
  // allocating a Matrix4 in there is how a frame-time graph grows a GC sawtooth.
  const scratchMatrix = new Matrix4();
  const scratchRotation = new Quaternion();
  const scratchEuler = new Euler();
  const scratchPosition = new Vector3();
  const unitScale = new Vector3(1, 1, 1);

  const setWheelPose = (steerRad: number, rollRad: number, drivenRollRad = rollRad): void => {
    let index = 0;
    for (const placement of WHEEL_PLACEMENTS) {
      scratchPosition.set(placement.x, WHEEL_RADIUS_M, placement.z);
      // 'YXZ': yaw first, then spin about the *already yawed* axle. The other orders
      // would spin about the car's x axis instead of the wheel's, and a steered front
      // wheel would visibly scrub sideways.
      scratchEuler.set(
        placement.steered ? rollRad : drivenRollRad,
        placement.steered ? -steerRad : 0,
        0,
        'YXZ',
      );
      scratchRotation.setFromEuler(scratchEuler);
      scratchMatrix.compose(scratchPosition, scratchRotation, unitScale);
      wheels.setMatrixAt(index, scratchMatrix);
      index += 1;
    }
    wheels.instanceMatrix.needsUpdate = true;
  };

  setWheelPose(0, 0);

  return {
    setLamps(on: boolean): void {
      if (on !== lampsOn) {
        lampsOn = on;
        shell.setAttribute('lamp', on ? lampsLit : lampsDark);
      }
    },

    root,
    tilt,
    body,
    glass,
    wheels,
    wheelRadiusM: WHEEL_RADIUS_M,
    setWheelPose,
  };
}
