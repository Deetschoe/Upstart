/**
 * The car, as geometry: one merged shell, one merged sheet of glazing, four instanced wheels.
 *
 * This is the three-bucket rule from ENGINE.md applied to a single object. The body is
 * **bucket 1, merged static geometry** — "static" describes the *topology*, not the world
 * transform. The body drives around the city every frame; what makes it bucket 1 is that
 * its vertices never change, so the whole shell is one non-indexed `BufferGeometry` and
 * costs exactly one draw call no matter how many panels — or interior fittings — it is
 * drawn from. The wheels are
 * **bucket 2** — one 10-sided cylinder, four transforms, one more draw call. A car is
 * therefore three draw calls, not seventeen.
 *
 * There are no textures and no UVs. Colour lives in the vertex buffer (`PALETTE.carBody`
 * for panels, `PALETTE.carGlass` for glazing and lamp recesses), which is the GTA III
 * decision restated: a 200-triangle car with flat vertex colour reads better next to a
 * flat-coloured city than a normal-mapped one would, and it costs no sampler.
 *
 * ## Why there are two shell meshes
 *
 * The glazing has to be see-through — an opaque windscreen hides the character you are
 * driving, which is the one thing the camera is pointed at. Transparency is a material
 * property and a material is per-mesh, so the glass-coloured faces are routed into a second
 * buffer as they are emitted and drawn with `car-glass`. Faces are routed **by colour**,
 * because the colour is already the only thing that distinguished them: the glasshouse is
 * a single solid whose roof is bodywork and whose four windows are not.
 *
 * The second draw call is the entire cost, and a car is now three rather than two.
 *
 * ## The cabin is a real space
 *
 * The interior — liner, floor, steering wheel, underbody skirt — is all vertex colour in the
 * *shell* buffer, so it costs no material, no draw call and no sampler. That is the whole
 * reason it is worth having: a black box the driver sits in, seen through the glass, for a
 * hundred triangles and nothing else.
 *
 * The liner is wound **inward** (`pushSolid(..., true)`), which is what makes it a room
 * rather than a block. Faces you would see from outside are back-facing and culled, so
 * looking in through the near window shows the far wall, with the driver in between.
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

import { PALETTE, type MaterialRegistry } from '../render/materials.js';
import type { SceneBudget } from '../render/scene-budget.js';
import { DEFAULT_VEHICLE_TUNING } from './vehicle-math.js';

/** Tyre radius. A 205/55 R16 is 0.317 m; 0.34 reads better against a 1.4 m-tall body. */
const WHEEL_RADIUS_M = 0.34;
/** Half the tread width. 0.11 makes a 220 mm tyre, wide enough to be visible from behind. */
const WHEEL_HALF_WIDTH_M = 0.11;
/**
 * Ten sides, not sixteen.
 *
 * At the distance the follow camera keeps, a decagon is indistinguishable from a circle,
 * and it costs 40 triangles per wheel instead of 64. Four wheels is 160 triangles either
 * way you count it, which is a rounding error next to a 350,000-triangle city — but the
 * same restraint applied to every parked car in a block is not.
 */
const WHEEL_SIDES = 10;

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
/** Ten segments, for the same reason the tyres have ten: it is a circle at driving distance. */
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
   * and the glazing — which is not just the windows but **every lamp lens**, since faces are
   * routed to it by colour — stayed level, so the headlights and tail lights slid out of
   * their recesses and the windscreen peeled off the roof on any sharp turn. Anything that
   * leans with the car belongs under here; the wheels do not, because they stay on the road.
   */
  readonly tilt: Group;
  readonly body: Mesh;
  /** Windows and lamp lenses, drawn with the one transparent material in the game. */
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
   * `rollRad` is the spin of every wheel about its own axle.
   */
  setWheelPose(steerRad: number, rollRad: number): void;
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
}

/**
 * One panel of the shell: a six-faced solid that may taper in plan, in section and in
 * height. Every part of the car is one of these, which is why the whole body is 204
 * triangles of straight-line code rather than a modelling package.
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
  /** Lateral centre. Non-zero for the wheel arches, sills and lamps. */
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
  // A degenerate face would divide by zero and poison the buffer with NaN, which shows up
  // as the whole mesh vanishing rather than as one missing triangle.
  const scale = length === 0 ? 0 : 1 / length;
  const nx = crossX * scale;
  const ny = crossY * scale;
  const nz = crossZ * scale;

  buffers.positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  for (let corner = 0; corner < 3; corner += 1) {
    buffers.normals.push(nx, ny, nz);
    buffers.colours.push(colour.r, colour.g, colour.b);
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
 * The alternative — a second per-face structure mirroring `FaceColours` at all 17 call
 * sites — would say the same thing twice and let the two drift apart.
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
 * 52 triangles, which is a quarter of the car for a detail you see through a windscreen —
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
 * The shell: 21 solids and a steering wheel — 304 triangles, split across two buffers by
 * colour.
 *
 * The silhouette is what carries a low-poly car — three-box saloon, glasshouse set in
 * from the body sides, arches flared past the tyres — so the triangles are spent on the
 * profile and none at all on curvature. Every number below is a metre in car space.
 */
function buildBodyGeometry(): { readonly shell: BufferGeometry; readonly glazing: BufferGeometry } {
  const shell: Buffers = { positions: [], normals: [], colours: [] };
  const glazing: Buffers = { positions: [], normals: [], colours: [] };
  // Identity comparison, not a colour match: every glass face is painted with this exact
  // `Color` instance, and a value comparison would also catch a body colour that happened
  // to be re-tuned to the same hex.
  const route: Route = (colour) => (colour === GLASS_COLOUR ? glazing : shell);
  const body: FaceColours = { base: BODY_COLOUR };
  const glass: FaceColours = { base: GLASS_COLOUR };

  // Lower body, in three pieces rather than one box.
  //
  // It used to be a single solid from -2.0 to 2.0, which made the whole car a brick with a
  // glass box on top: the cabin volume was *filled*, so the driver was buried from the belt
  // line down and looking in through the windscreen hit a red deck. Splitting it at the
  // bulkheads leaves the cabin hollow, and drops the cabin section's top to the belt line so
  // the glazing starts where the tub stops.
  //
  // 0.26 m of ground clearance is generous, because Phase 0 has no suspension travel and no
  // terrain collision: the car must not clip through a kerb it cannot feel.

  // Engine bay. Full height, because the bonnet sits on it and nothing sees inside.
  pushSolid(
    route,
    {
      rearZ: 0.62,
      frontZ: 2.0,
      bottomY: 0.26,
      topY: 0.82,
      halfWidthM: BODY_HALF_WIDTH_M,
      frontHalfWidthM: 0.82,
    },
    body,
  );

  // Boot floor.
  pushSolid(
    route,
    { rearZ: -2.0, frontZ: -0.75, bottomY: 0.26, topY: 0.82, halfWidthM: BODY_HALF_WIDTH_M },
    body,
  );

  // The cabin tub: doors and floor, stopping at the belt line. Its top face is the one
  // surface of the interior you see from outside without looking through glass — down the
  // windscreen — so it is painted cabin colour rather than bodywork.
  pushSolid(
    route,
    { rearZ: -0.75, frontZ: 0.62, bottomY: 0.26, topY: BELT_Y, halfWidthM: BODY_HALF_WIDTH_M },
    { base: BODY_COLOUR, top: CABIN_COLOUR },
  );

  // Underbody skirt, closing the gap between the road and the tub.
  //
  // This is what hides the driver's feet. The `driving` pose puts his shoes at road level and
  // his shins up through 0.34 m, and the tub's floor starts at 0.26 m — so from any low angle
  // you were looking straight under the sills at a pair of legs.
  //
  // Half-width 0.66 m is not cosmetic: the tyres run from 0.68 m to 0.90 m, and a skirt any
  // wider would pass through the middle of all four and show up around them. Inboard of the
  // tread it still blocks every ray that could reach the legs, because a ray shallow enough
  // to get under the sill has to cross this plane below 0.27 m to do it. Stopped 0.01 m
  // short of the ground so it never z-fights the road, and dark, so it reads as the shadow
  // under a car rather than as a panel.
  pushSolid(
    route,
    { rearZ: -1.7, frontZ: 1.7, bottomY: 0.01, topY: 0.27, halfWidthM: 0.66 },
    { base: CABIN_COLOUR },
  );

  // Bonnet — the tapered nose. It narrows 0.86 to 0.76 in plan and drops 0.1 m in height
  // toward the tip, which is the whole reason the front and the rear read differently
  // from above at follow-camera distance.
  pushSolid(
    route,
    {
      rearZ: 0.62,
      frontZ: 2.0,
      bottomY: 0.8,
      topY: 1.02,
      frontTopY: 0.92,
      halfWidthM: 0.86,
      frontHalfWidthM: 0.76,
      topHalfWidthM: 0.8,
    },
    body,
  );

  // Boot lid. Flat and slightly higher at its front edge, so it steps down from the roof.
  pushSolid(
    route,
    {
      rearZ: -2.0,
      frontZ: -0.75,
      bottomY: 0.8,
      topY: 0.98,
      frontTopY: 1.0,
      halfWidthM: 0.86,
      topHalfWidthM: 0.82,
    },
    body,
  );

  // Glasshouse. One solid whose sides, windscreen and backlight are glass and whose roof
  // is body colour — four windows for twelve triangles. The top face is pulled in 0.12 m
  // per side (tumblehome) and set back 0.13 m at the rear and 0.28 m at the front, which
  // is the rake of the screens.
  pushSolid(
    route,
    {
      rearZ: -0.75,
      frontZ: 0.62,
      bottomY: BELT_Y,
      topY: 1.4,
      topRearZ: -0.62,
      topFrontZ: 0.34,
      halfWidthM: 0.84,
      topHalfWidthM: 0.72,
    },
    { base: BODY_COLOUR, sides: GLASS_COLOUR, front: GLASS_COLOUR, rear: GLASS_COLOUR },
  );

  // Cabin liner: the black box the driver sits in, wound inward so you see its far walls
  // through the near glass instead of seeing the street through both windows at once.
  //
  // Every dimension is inset from the glazing it sits behind, and inset *at every height* —
  // hence the tumblehome and the raked screens repeated here. A liner with vertical walls
  // would poke out through the top of the side windows, where the glass has already leaned
  // in by 0.12 m, and print a black band across the outside of the car.
  pushSolid(
    route,
    {
      rearZ: -0.72,
      frontZ: 0.56,
      bottomY: BELT_Y + 0.01,
      topY: 1.35,
      topRearZ: -0.58,
      topFrontZ: 0.3,
      halfWidthM: 0.76,
      topHalfWidthM: 0.66,
    },
    { base: CABIN_COLOUR },
    true,
  );

  pushSteeringWheel(route);

  // Roof panel, sitting proud of the glasshouse so the pillars read as pillars.
  pushSolid(
    route,
    { rearZ: -0.66, frontZ: 0.38, bottomY: 1.36, topY: 1.44, halfWidthM: 0.74 },
    body,
  );

  // Bumpers. Both overhang the shell, which is what stops the car looking like a brick.
  pushSolid(
    route,
    { rearZ: 1.98, frontZ: 2.14, bottomY: 0.34, topY: 0.62, halfWidthM: 0.84 },
    body,
  );
  pushSolid(
    route,
    { rearZ: -2.14, frontZ: -1.98, bottomY: 0.34, topY: 0.62, halfWidthM: 0.86 },
    body,
  );

  // Wheel arches: a flare on each body side, centred on its axle and 0.92 m long so the
  // tyre is covered through its full steering sweep.
  for (const side of [-1, 1]) {
    for (const axleZ of [HALF_WHEELBASE_M, -HALF_WHEELBASE_M]) {
      pushSolid(
        route,
        {
          rearZ: axleZ - 0.46,
          frontZ: axleZ + 0.46,
          bottomY: 0.52,
          topY: 0.84,
          halfWidthM: 0.07,
          centreX: side * 0.85,
        },
        body,
      );
    }
    // Sill, tying the arches together along the bottom of the door.
    pushSolid(
      route,
      {
        rearZ: -1.0,
        frontZ: 1.0,
        bottomY: 0.26,
        topY: 0.44,
        halfWidthM: 0.05,
        centreX: side * 0.86,
      },
      body,
    );
    // Lamp recesses. Dark glass at both ends: Phase 0 has no emissive pass and no lamp
    // lens colour in the palette, and adding one would spend a material on a 24-triangle
    // detail. Unlit recesses read as lamps by shape alone.
    pushSolid(
      route,
      {
        rearZ: 1.94,
        frontZ: 2.04,
        bottomY: 0.72,
        topY: 0.86,
        halfWidthM: 0.2,
        centreX: side * 0.55,
      },
      glass,
    );
    pushSolid(
      route,
      {
        rearZ: -2.04,
        frontZ: -1.94,
        bottomY: 0.78,
        topY: 0.92,
        halfWidthM: 0.2,
        centreX: side * 0.58,
      },
      glass,
    );
  }

  return { shell: toGeometry(shell), glazing: toGeometry(glazing) };
}

/** The three attributes every geometry here carries, in the one layout both meshes share. */
function toGeometry(buffers: Buffers): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(buffers.positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(buffers.normals, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(buffers.colours, 3));
  return geometry;
}

/**
 * One tyre: a decagonal prism with its axis along local `+x`, so an instance can be spun
 * about its own x and yawed about y without the two interfering.
 *
 * 40 triangles — 20 for the tread, 10 per sidewall fan.
 */
function buildWheelGeometry(): BufferGeometry {
  const buffers: Buffers = { positions: [], normals: [], colours: [] };
  // The wheel material is a flat colour rather than a vertex-colour one, so the colour
  // channel written here is never sampled; it is filled anyway so the two geometries share
  // one attribute layout and one code path.
  const tread = new Color(PALETTE.tyre);

  for (let side = 0; side < WHEEL_SIDES; side += 1) {
    const angleFrom = (side / WHEEL_SIDES) * Math.PI * 2;
    const angleTo = ((side + 1) / WHEEL_SIDES) * Math.PI * 2;
    const yFrom = Math.cos(angleFrom) * WHEEL_RADIUS_M;
    const zFrom = Math.sin(angleFrom) * WHEEL_RADIUS_M;
    const yTo = Math.cos(angleTo) * WHEEL_RADIUS_M;
    const zTo = Math.sin(angleTo) * WHEEL_RADIUS_M;

    const outerFrom: Point = [WHEEL_HALF_WIDTH_M, yFrom, zFrom];
    const outerTo: Point = [WHEEL_HALF_WIDTH_M, yTo, zTo];
    const innerFrom: Point = [-WHEEL_HALF_WIDTH_M, yFrom, zFrom];
    const innerTo: Point = [-WHEEL_HALF_WIDTH_M, yTo, zTo];

    pushQuad(buffers, outerFrom, innerFrom, innerTo, outerTo, tread);
    // Sidewalls, as fans from the hub. Opposite winding on each face, since one looks
    // along +x and the other along -x.
    pushTriangle(buffers, [WHEEL_HALF_WIDTH_M, 0, 0], outerFrom, outerTo, tread);
    pushTriangle(buffers, [-WHEEL_HALF_WIDTH_M, 0, 0], innerTo, innerFrom, tread);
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

  const { shell, glazing } = buildBodyGeometry();

  const body = budget.addMergedStatic(
    `car-body-${String(ordinal)}`,
    new Mesh(shell, materials.get('car-body')),
    'Car shell: 17 hand-built solids merged into one non-indexed buffer, vertex-coloured.',
  );

  const glass = budget.addMergedStatic(
    `car-glass-${String(ordinal)}`,
    new Mesh(glazing, materials.get('car-glass')),
    'Windows and lamp lenses, split out of the shell so they can be drawn transparent.',
  );

  const wheels = budget.addInstanced(
    `car-wheels-${String(ordinal)}`,
    new InstancedMesh(buildWheelGeometry(), materials.get('car-wheel'), WHEEL_PLACEMENTS.length),
    'Four wheels from one 10-sided cylinder, re-posed every frame for steer and spin.',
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

  // Preallocated scratch. `setWheelPose` runs four times a frame for every car on screen;
  // allocating a Matrix4 in there is how a frame-time graph grows a GC sawtooth.
  const scratchMatrix = new Matrix4();
  const scratchRotation = new Quaternion();
  const scratchEuler = new Euler();
  const scratchPosition = new Vector3();
  const unitScale = new Vector3(1, 1, 1);

  const setWheelPose = (steerRad: number, rollRad: number): void => {
    let index = 0;
    for (const placement of WHEEL_PLACEMENTS) {
      scratchPosition.set(placement.x, WHEEL_RADIUS_M, placement.z);
      // 'YXZ': yaw first, then spin about the *already yawed* axle. The other orders
      // would spin about the car's x axis instead of the wheel's, and a steered front
      // wheel would visibly scrub sideways.
      scratchEuler.set(rollRad, placement.steered ? -steerRad : 0, 0, 'YXZ');
      scratchRotation.setFromEuler(scratchEuler);
      scratchMatrix.compose(scratchPosition, scratchRotation, unitScale);
      wheels.setMatrixAt(index, scratchMatrix);
      index += 1;
    }
    wheels.instanceMatrix.needsUpdate = true;
  };

  setWheelPose(0, 0);

  return {
    root,
    tilt,
    body,
    glass,
    wheels,
    wheelRadiusM: WHEEL_RADIUS_M,
    setWheelPose,
  };
}
