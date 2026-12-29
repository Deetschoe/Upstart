/**
 * Everything the trash field draws, in two draw calls.
 *
 * Carts, lids, tied bags and flying scraps are instances in one {@link BatchedMesh} with one
 * lit material; pickups and the rings under them are instances in a second, unlit one,
 * because a pickup has to catch the eye at midnight as well as at noon. It replaces one
 * `Mesh` per bag and per pickup and four materials.
 *
 * The logic in `trash.ts` owns *what* is true (which cart, how many hits left). This file
 * owns only motion: the rock, the lid, the fall, the scraps, the shrinking away. Nothing here is read
 * back by a rule, so a dropped frame can change how a hit looks and never what it did.
 *
 * Updates allocate nothing. Vectors and matrices are scratch objects, scraps come from a
 * fixed pool, and a cart that has come to rest is skipped until something touches it.
 */

import {
  BatchedMesh,
  Color,
  Group,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  Vector4,
  type BufferGeometry,
} from 'three';

import { createRng } from '../core/rng.js';
import type { ItemKind } from './inventory.js';
import {
  CART_BASE_HALF_DEPTH_M,
  CART_BASE_HALF_WIDTH_M,
  CART_DAMAGE_STAGES,
  CART_HINGE,
  CART_KINDS,
  cartBodyGeometry,
  cartLidGeometry,
  cartMarkGeometry,
  cartTapeGeometry,
  pickupGeometry,
  pickupRingGeometry,
  scrapGeometries,
  tiedBagGeometry,
  type CartKind,
} from './trash-geometry.js';

/** Longest step the springs are integrated over. A hitch slows a rock down, never explodes it. */
const MAX_STEP_S = 1 / 30;

const ROCK_STIFFNESS = 85;
const ROCK_DAMPING = 5.5;
const ROCK_KICK_RAD_S = 3.1;
/** Lean left behind by each hit, so a beaten cart looks beaten from any distance. */
const LEAN_PER_STAGE_RAD = 0.055;

const LID_GRAVITY_RAD_S2 = 26;
const LID_KICK_RAD_S = 8;
const LID_BOUNCE = 0.32;
const LID_MAX_RAD = 1.9;
/** A battered cart no longer closes: the lid rides on what is inside. */
const LID_AJAR_PER_STAGE_RAD = 0.09;

const FALL_KICK_RAD_S = 2.6;
const FALL_GRAVITY_RAD_S2 = 15;
const FALL_BOUNCE = 0.24;
/** The wall is tapered, so lying on it is a little short of a right angle. */
const FALLEN_RAD = 1.45;

/** How long the tipped-over cart stays before it shrinks away. */
export const HUSK_LINGER_S = 14;
const HUSK_FADE_S = 1.6;
const HUSK_LIMIT = 6;
const APPEAR_S = 0.45;
const FLASH_S = 0.12;

const GRAVITY_M_S2 = 9.8;
const SCRAP_POOL = 60;
const SCRAPS_PER_BURST = 14;
const SCRAPS_PER_HIT = 3;
const SCRAP_LIFE_S = 7;
const SCRAP_FADE_S = 1;

const PICKUP_SPIN_RAD_S = 1.6;
const PICKUP_BOB_M = 0.09;
const PICKUP_BOB_RAD_S = 2.4;
const PICKUP_POP_S = 0.4;
/** Clear of the kerb's own thickness, or the ring z-fights with the pavement. */
const RING_LIFT_M = 0.03;

/** How much the ground rises for each metre east and south. */
export interface GroundSlope {
  readonly x: number;
  readonly z: number;
}

const RING_COLOUR: Readonly<Record<ItemKind, number>> = Object.freeze({
  food: 0xffb347,
  drink: 0xff6a5e,
  building: 0x6ab7ff,
  laptop: 0xd5dbe4,
  coffee: 0xc98d5e,
  boardingPass: 0x7fd0e8,
  sushi: 0xff9a6a,
});

/** From the middle of a cart to the middle of the bag beside it. */
const BAG_GAP_M = 0.62;

const HIDDEN = new Matrix4().makeScale(0, 0, 0);
const RIGHT = new Vector3(1, 0, 0);

const matrix = new Matrix4();
const cartMatrix = new Matrix4();
const localMatrix = new Matrix4();
const position = new Vector3();
const pivot = new Vector3();
const scale = new Vector3();
const axis = new Vector3();
const rotation = new Quaternion();
const UP = new Vector3(0, 1, 0);
const along = new Vector3();
const spin = new Quaternion();
const tint = new Vector4();
const colour = new Color();

/** One cart on screen. Handles are opaque to the field; only this module writes them. */
export interface CartVisual {
  readonly kind: CartKind;
  readonly x: number;
  readonly z: number;
}

interface Cart extends CartVisual {
  x: number;
  z: number;
  groundY: number;
  yaw: number;
  readonly bodyId: number;
  readonly lidId: number;
  /** The reflective tape and sticker: the parts of a cart that live in the unlit batch. */
  readonly tapeId: number;
  readonly markId: number;
  readonly bagId: number | null;
  /** Which side the tied bag leans on, `1` or `-1`. */
  readonly bagSide: number;
  stage: number;
  /** Signed tilt along the last hit, and its speed. */
  rock: number;
  rockSpeed: number;
  rockX: number;
  rockZ: number;
  leanX: number;
  leanZ: number;
  lid: number;
  lidSpeed: number;
  bagSquash: number;
  bagSquashSpeed: number;
  flashS: number;
  /** Seconds since it appeared, until it is fully opaque. */
  ageS: number;
  /** Set when it burst: it topples, lies there and shrinks away. */
  fallenForS: number | null;
  fall: number;
  fallSpeed: number;
  fallX: number;
  fallZ: number;
  fallLimit: number;
  landed: boolean;
  damage: number;
  local: boolean;
  readonly lidAt: Vector3;
  readonly lidVelocity: Vector3;
  lidTurn: number;
  lidTurnSpeed: number;
  lidYaw: number;
  lidFlying: boolean;
  resting: boolean;
}

/** Where a burst cart came down, and what was known about the punch that did it. */
export interface CartLanding {
  readonly kind: CartKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly directionX: number;
  readonly directionZ: number;
  readonly damage: number;
  readonly local: boolean;
}

export interface PickupVisual {
  readonly bodyId: number;
  readonly ringId: number;
  readonly kind: ItemKind;
  ageS: number;
}

interface Scrap {
  readonly id: number;
  readonly at: Vector3;
  readonly velocity: Vector3;
  readonly axis: Vector3;
  turn: number;
  turnSpeed: number;
  floorY: number;
  restY: number;
  leftS: number;
  resting: boolean;
}

export interface TrashVisuals {
  readonly group: Group;
  addCart(
    x: number,
    z: number,
    groundY: number,
    kind: CartKind,
    yaw: number,
    stage: number,
  ): CartVisual;
  /** Moves a cart. `fadeIn` shows it arriving, for a move further than a change of height. */
  moveCart(
    cart: CartVisual,
    x: number,
    z: number,
    groundY: number,
    yaw: number,
    fadeIn: boolean,
  ): void;
  /** Knocks a cart along `(directionX, directionZ)`, which must be a unit vector. */
  hit(cart: CartVisual, directionX: number, directionZ: number): void;
  setStage(cart: CartVisual, stage: number): void;
  /**
   * Topples a cart for good and lets go of it. It lies there, shrinks away and frees itself.
   *
   * @param heightAt Used once, to fall along a slope and not into a wall. `null` is flat.
   * @param damage Passed through to {@link onLanded}, as is `local`.
   */
  burst(
    cart: CartVisual,
    directionX: number,
    directionZ: number,
    heightAt: ((x: number, z: number) => number) | null,
    damage: number,
    local: boolean,
  ): void;
  /** Takes a cart away with no reaction. */
  removeCart(cart: CartVisual): void;
  /** Throws `count` scraps up from a point, mostly along the given direction. */
  scatter(
    x: number,
    y: number,
    z: number,
    floorY: number,
    dirX: number,
    dirZ: number,
    count: number,
  ): void;
  addPickup(kind: ItemKind): PickupVisual;
  removePickup(pickup: PickupVisual): void;
  /** Poses a pickup for this frame. Returns the height it was drawn at. */
  posePickup(
    pickup: PickupVisual,
    x: number,
    baseY: number,
    z: number,
    phase: number,
    deltaS: number,
    elapsedS: number,
    groundY: number,
    slope: GroundSlope,
  ): number;
  update(deltaS: number): void;
  /** Fires once per burst cart, on the frame it slams onto its side. */
  onLanded: ((landed: CartLanding) => void) | null;
  /** Fallen carts still on screen. For tests and the debug overlay. */
  readonly husks: number;
  /** Clears carts, husks and scraps. Pickups are the field's to remove. */
  clear(): void;
  dispose(): void;
}

function batchOf(
  name: string,
  geometries: readonly BufferGeometry[],
  capacity: number,
  material: MeshLambertMaterial | MeshBasicMaterial,
): { readonly mesh: BatchedMesh; readonly ids: readonly number[] } {
  let vertices = 0;
  for (const geometry of geometries) {
    vertices += geometry.getAttribute('position').count;
  }
  const mesh = new BatchedMesh(capacity, vertices, 0, material);
  mesh.name = name;
  // The batch culls each instance itself; its own bounds are never recomputed as carts move.
  mesh.frustumCulled = false;
  mesh.sortObjects = false;
  const ids = geometries.map((geometry) => mesh.addGeometry(geometry));
  for (const geometry of geometries) {
    geometry.dispose();
  }
  return { mesh, ids };
}

export function createTrashVisuals(): TrashVisuals {
  const group = new Group();
  group.name = 'trash';

  // Carts and scraps come and go by growing and shrinking. The materials stay opaque: a faded
  // alpha would need sorting, and a stippled one is a cloud of black specks near the camera.
  const litMaterial = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  litMaterial.name = 'trash';
  const glowMaterial = new MeshBasicMaterial({ vertexColors: true });
  glowMaterial.name = 'trash-pickups';

  const bodies: BufferGeometry[] = [];
  for (const kind of CART_KINDS) {
    for (let stage = 0; stage < CART_DAMAGE_STAGES; stage += 1) {
      bodies.push(cartBodyGeometry(kind, stage, false));
    }
    bodies.push(cartBodyGeometry(kind, CART_DAMAGE_STAGES - 1, true));
  }
  const lids = CART_KINDS.map((kind) => cartLidGeometry(kind));
  const scrapShapes = scrapGeometries();
  const lit = batchOf(
    'trash-carts',
    [...bodies, ...lids, tiedBagGeometry(), ...scrapShapes],
    128,
    litMaterial,
  );
  lit.mesh.castShadow = true;

  const itemKinds: readonly ItemKind[] = [
    'food',
    'drink',
    'building',
    'laptop',
    'coffee',
    'boardingPass',
    'sushi',
  ];
  const glow = batchOf(
    'trash-pickups',
    [
      ...itemKinds.map((kind) => pickupGeometry(kind)),
      pickupRingGeometry(),
      ...CART_KINDS.map((kind) => cartTapeGeometry(kind)),
      ...CART_KINDS.flatMap((kind) =>
        Array.from({ length: CART_DAMAGE_STAGES }, (_, stage) => cartMarkGeometry(kind, stage)),
      ),
    ],
    64,
    glowMaterial,
  );
  group.add(lit.mesh, glow.mesh);

  const variants = CART_DAMAGE_STAGES + 1;
  const geometryId = (index: number): number => lit.ids[index] ?? 0;
  const bodyGeometryId = (kind: CartKind, stage: number, empty: boolean): number =>
    geometryId(
      CART_KINDS.indexOf(kind) * variants +
        (empty ? CART_DAMAGE_STAGES : Math.min(stage, CART_DAMAGE_STAGES - 1)),
    );
  const lidGeometryId = (kind: CartKind): number =>
    geometryId(bodies.length + CART_KINDS.indexOf(kind));
  const bagGeometryId = geometryId(bodies.length + lids.length);

  const markGeometryId = (kind: CartKind, stage: number): number =>
    glow.ids[
      itemKinds.length +
        1 +
        CART_KINDS.length +
        CART_KINDS.indexOf(kind) * CART_DAMAGE_STAGES +
        Math.min(stage, CART_DAMAGE_STAGES - 1)
    ] ?? 0;

  // Its own stream: the field's injected rng decides drops and hit counts, and a scrap's
  // flight must not shift which item the next cart holds.
  const rng = createRng(0x7ba5);

  const carts: Cart[] = [];
  const husks: Cart[] = [];
  const scraps: Scrap[] = [];
  let nextScrap = 0;

  const acquire = (mesh: BatchedMesh, id: number): number => {
    if (mesh.instanceCount >= mesh.maxInstanceCount) {
      // `/trash` can be typed for as long as somebody finds it funny.
      mesh.setInstanceCount(mesh.maxInstanceCount * 2);
    }
    const instance = mesh.addInstance(id);
    mesh.setMatrixAt(instance, HIDDEN);
    mesh.setColorAt(instance, tint.set(1, 1, 1, 1));
    return instance;
  };

  for (let index = 0; index < SCRAP_POOL; index += 1) {
    const shape = bodies.length + lids.length + 1 + (index % scrapShapes.length);
    const id = acquire(lit.mesh, geometryId(shape));
    lit.mesh.setVisibleAt(id, false);
    scraps.push({
      id,
      at: new Vector3(),
      velocity: new Vector3(),
      axis: new Vector3(1, 0, 0),
      turn: 0,
      turnSpeed: 0,
      floorY: 0,
      restY: 0.03,
      leftS: 0,
      resting: true,
    });
  }

  const freeCart = (cart: Cart): void => {
    lit.mesh.deleteInstance(cart.bodyId);
    lit.mesh.deleteInstance(cart.lidId);
    glow.mesh.deleteInstance(cart.tapeId);
    glow.mesh.deleteInstance(cart.markId);
    if (cart.bagId !== null) {
      lit.mesh.deleteInstance(cart.bagId);
    }
  };

  /** Every handle the field holds was made here, so it is found by identity, not by a cast. */
  const own = (visual: CartVisual): Cart | null => {
    for (const cart of carts) {
      if (cart === visual) {
        return cart;
      }
    }
    return null;
  };

  /** 0 to 1: grows as a cart arrives, shrinks as a fallen one goes. Never quite 0. */
  const sizeOf = (cart: Cart): number => {
    const left =
      cart.fallenForS === null ? 1 : (HUSK_LINGER_S + HUSK_FADE_S - cart.fallenForS) / HUSK_FADE_S;
    const size = Math.max(0.001, Math.min(1, cart.ageS / APPEAR_S, left));
    return size * (2 - size);
  };

  /**
   * Tips `cartMatrix` over the edge of its base that faces the tilt, so a rocking cart
   * pivots on its rim and wheels and never sinks through the pavement.
   */
  const tipOver = (cart: Cart, directionX: number, directionZ: number, angle: number): void => {
    const size = sizeOf(cart);
    const sin = Math.sin(cart.yaw);
    const cos = Math.cos(cart.yaw);
    const side = angle >= 0 ? 1 : -1;
    const acrossness = Math.abs(directionX * cos - directionZ * sin);
    const alongness = Math.abs(directionX * sin + directionZ * cos);
    const reach =
      side * size * (acrossness * CART_BASE_HALF_WIDTH_M + alongness * CART_BASE_HALF_DEPTH_M);
    pivot.set(directionX * reach, 0, directionZ * reach);
    rotation.setFromAxisAngle(axis.set(directionZ, 0, -directionX), angle);
    position.copy(pivot).negate().applyQuaternion(rotation).add(pivot);
    position.x += cart.x;
    position.y += cart.groundY;
    position.z += cart.z;
    rotation.multiply(spin.setFromAxisAngle(UP, cart.yaw));
    cartMatrix.compose(position, rotation, scale.setScalar(size));
  };

  const pose = (cart: Cart): void => {
    const size = sizeOf(cart);
    if (cart.fallenForS === null) {
      const tiltX = cart.rockX * cart.rock + cart.leanX;
      const tiltZ = cart.rockZ * cart.rock + cart.leanZ;
      const angle = Math.hypot(tiltX, tiltZ);
      if (angle > 1e-5) {
        tipOver(cart, tiltX / angle, tiltZ / angle, angle);
      } else {
        tipOver(cart, 0, 1, 0);
      }
    } else {
      tipOver(cart, cart.fallX, cart.fallZ, cart.fall);
    }
    lit.mesh.setMatrixAt(cart.bodyId, cartMatrix);
    glow.mesh.setMatrixAt(cart.markId, cartMatrix);

    if (cart.fallenForS === null) {
      rotation.setFromAxisAngle(RIGHT, -cart.lid);
      localMatrix.compose(
        position.set(0, CART_HINGE.y, CART_HINGE.z),
        rotation,
        scale.setScalar(1),
      );
      lit.mesh.setMatrixAt(cart.lidId, matrix.multiplyMatrices(cartMatrix, localMatrix));
    } else {
      rotation
        .setFromAxisAngle(UP, cart.lidYaw)
        .multiply(spin.setFromAxisAngle(RIGHT, cart.lidTurn));
      lit.mesh.setMatrixAt(cart.lidId, matrix.compose(cart.lidAt, rotation, scale.setScalar(size)));
    }
    glow.mesh.setMatrixAt(cart.tapeId, matrix);

    if (cart.bagId !== null) {
      const spread = size * (1 + cart.bagSquash * 0.5);
      const out = BAG_GAP_M * cart.bagSide;
      position.set(
        cart.x + Math.cos(cart.yaw) * out,
        cart.groundY,
        cart.z - Math.sin(cart.yaw) * out,
      );
      rotation.setFromAxisAngle(UP, cart.yaw * 2.3);
      scale.set(spread, size * (1 - cart.bagSquash), spread);
      lit.mesh.setMatrixAt(cart.bagId, matrix.compose(position, rotation, scale));
    }
  };

  const paint = (cart: Cart): void => {
    const level = 1 + 0.9 * Math.max(0, cart.flashS / FLASH_S);
    tint.set(level, level, level, 1);
    lit.mesh.setColorAt(cart.bodyId, tint);
    lit.mesh.setColorAt(cart.lidId, tint);
    glow.mesh.setColorAt(cart.tapeId, tint);
    glow.mesh.setColorAt(cart.markId, tint);
    if (cart.bagId !== null) {
      lit.mesh.setColorAt(cart.bagId, tint);
    }
  };

  const stepStanding = (cart: Cart, deltaS: number): void => {
    cart.rockSpeed += (-ROCK_STIFFNESS * cart.rock - ROCK_DAMPING * cart.rockSpeed) * deltaS;
    cart.rock += cart.rockSpeed * deltaS;

    const ajar = cart.stage * LID_AJAR_PER_STAGE_RAD;
    cart.lidSpeed -= LID_GRAVITY_RAD_S2 * deltaS;
    cart.lid += cart.lidSpeed * deltaS;
    if (cart.lid <= ajar) {
      cart.lid = ajar;
      cart.lidSpeed = cart.lidSpeed < -1.2 ? -cart.lidSpeed * LID_BOUNCE : 0;
    } else if (cart.lid > LID_MAX_RAD) {
      cart.lid = LID_MAX_RAD;
      cart.lidSpeed = Math.min(0, cart.lidSpeed);
    }

    cart.bagSquashSpeed += (-160 * cart.bagSquash - 9 * cart.bagSquashSpeed) * deltaS;
    cart.bagSquash += cart.bagSquashSpeed * deltaS;

    cart.resting =
      cart.ageS >= APPEAR_S &&
      cart.flashS <= 0 &&
      Math.abs(cart.rock) < 0.002 &&
      Math.abs(cart.rockSpeed) < 0.02 &&
      Math.abs(cart.bagSquash) < 0.002 &&
      Math.abs(cart.bagSquashSpeed) < 0.02 &&
      cart.lid <= ajar &&
      cart.lidSpeed === 0;
  };

  const stepFallen = (cart: Cart, deltaS: number): void => {
    if (cart.fall < cart.fallLimit || cart.fallSpeed !== 0) {
      cart.fallSpeed += FALL_GRAVITY_RAD_S2 * Math.max(0.25, Math.sin(cart.fall)) * deltaS;
      cart.fall += cart.fallSpeed * deltaS;
      if (cart.fall >= cart.fallLimit) {
        cart.fall = cart.fallLimit;
        cart.fallSpeed = cart.fallSpeed > 0.9 ? -cart.fallSpeed * FALL_BOUNCE : 0;
        if (!cart.landed) {
          cart.landed = true;
          visuals.onLanded?.({
            kind: cart.kind,
            x: cart.x + cart.fallX * 0.6,
            y: cart.groundY,
            z: cart.z + cart.fallZ * 0.6,
            directionX: cart.fallX,
            directionZ: cart.fallZ,
            damage: cart.damage,
            local: cart.local,
          });
        }
      }
    }
    if (cart.lidFlying) {
      cart.lidVelocity.y -= GRAVITY_M_S2 * deltaS;
      cart.lidAt.addScaledVector(cart.lidVelocity, deltaS);
      cart.lidTurn += cart.lidTurnSpeed * deltaS;
      const floor = cart.groundY + 0.04;
      if (cart.lidAt.y <= floor && cart.lidVelocity.y < 0) {
        cart.lidAt.y = floor;
        cart.lidFlying = false;
        // The turn rate was chosen to arrive flat; this removes the last fraction of a degree.
        cart.lidTurn = 0;
      }
    }
  };

  const throwScrap = (
    x: number,
    y: number,
    z: number,
    floorY: number,
    dirX: number,
    dirZ: number,
  ): void => {
    const scrap = scraps[nextScrap];
    nextScrap = (nextScrap + 1) % scraps.length;
    if (scrap === undefined) {
      return;
    }
    const angle = rng.range(0, Math.PI * 2);
    const speed = rng.range(0.4, 1.9);
    scrap.at.set(x + Math.sin(angle) * 0.14, y, z + Math.cos(angle) * 0.14);
    scrap.velocity.set(
      Math.sin(angle) * speed + dirX * rng.range(0.4, 2),
      rng.range(1.8, 4.4),
      Math.cos(angle) * speed + dirZ * rng.range(0.4, 2),
    );
    scrap.axis.set(rng.range(-1, 1), rng.range(-1, 1), rng.range(0.1, 1)).normalize();
    scrap.turn = rng.range(0, 6);
    scrap.turnSpeed = rng.range(-14, 14);
    scrap.floorY = floorY;
    scrap.leftS = SCRAP_LIFE_S * rng.range(0.75, 1);
    scrap.resting = false;
    lit.mesh.setVisibleAt(scrap.id, true);
    lit.mesh.setColorAt(scrap.id, tint.set(1, 1, 1, 1));
  };

  const poseScrap = (scrap: Scrap): void => {
    rotation.setFromAxisAngle(scrap.axis, scrap.turn);
    // Slightly over life size, because at the follow camera's distance a real can is a pixel.
    const size = 1.35 * Math.min(1, scrap.leftS / SCRAP_FADE_S);
    lit.mesh.setMatrixAt(scrap.id, matrix.compose(scrap.at, rotation, scale.setScalar(size)));
  };

  const stepScrap = (scrap: Scrap, deltaS: number): void => {
    scrap.leftS -= deltaS;
    if (scrap.leftS <= 0) {
      lit.mesh.setVisibleAt(scrap.id, false);
      return;
    }
    if (scrap.resting) {
      if (scrap.leftS < SCRAP_FADE_S) {
        poseScrap(scrap);
      }
      return;
    }
    const step = Math.min(deltaS, MAX_STEP_S);
    scrap.velocity.y -= GRAVITY_M_S2 * step;
    scrap.at.addScaledVector(scrap.velocity, step);
    scrap.turn += scrap.turnSpeed * step;
    const floor = scrap.floorY + scrap.restY;
    if (scrap.at.y <= floor && scrap.velocity.y < 0) {
      scrap.at.y = floor;
      if (scrap.velocity.y > -1.4) {
        scrap.resting = true;
      } else {
        scrap.velocity.y *= -0.34;
        scrap.velocity.x *= 0.5;
        scrap.velocity.z *= 0.5;
        scrap.turnSpeed *= 0.4;
      }
    }
    poseScrap(scrap);
  };

  const visuals: TrashVisuals = {
    group,
    onLanded: null,

    get husks(): number {
      return husks.length;
    },

    addCart(x, z, groundY, kind, yaw, stage): CartVisual {
      // About one cart in three has a bag beside it, chosen from the spot so that every tab
      // in a shared room sees the same one.
      const seed = createRng(Math.round(x * 100) * 31 + Math.round(z * 100));
      const hasBag = seed.chance(0.36);
      const side = seed.chance(0.5) ? 1 : -1;
      const cart: Cart = {
        kind,
        x,
        z,
        groundY,
        yaw,
        bodyId: acquire(lit.mesh, bodyGeometryId(kind, stage, false)),
        lidId: acquire(lit.mesh, lidGeometryId(kind)),
        tapeId: acquire(glow.mesh, glow.ids[itemKinds.length + 1 + CART_KINDS.indexOf(kind)] ?? 0),
        markId: acquire(glow.mesh, markGeometryId(kind, stage)),
        bagId: hasBag ? acquire(lit.mesh, bagGeometryId) : null,
        bagSide: side,
        stage,
        rock: 0,
        rockSpeed: 0,
        rockX: 0,
        rockZ: 1,
        leanX: 0,
        leanZ: 0,
        lid: stage * LID_AJAR_PER_STAGE_RAD,
        lidSpeed: 0,
        bagSquash: 0,
        bagSquashSpeed: 0,
        flashS: 0,
        ageS: 0,
        fallenForS: null,
        fall: 0,
        fallSpeed: 0,
        fallX: 0,
        fallZ: 1,
        fallLimit: FALLEN_RAD,
        landed: false,
        damage: 0,
        local: false,
        lidAt: new Vector3(),
        lidVelocity: new Vector3(),
        lidTurn: 0,
        lidTurnSpeed: 0,
        lidYaw: 0,
        lidFlying: false,
        resting: false,
      };
      // A cart that arrives already beaten leans the way its position says, so that every
      // late joiner sees the same lean.
      const lean = seed.range(0, Math.PI * 2);
      cart.leanX = Math.sin(lean) * stage * LEAN_PER_STAGE_RAD;
      cart.leanZ = Math.cos(lean) * stage * LEAN_PER_STAGE_RAD;
      carts.push(cart);
      pose(cart);
      paint(cart);
      return cart;
    },

    moveCart(visual, x, z, groundY, yaw, fadeIn): void {
      const cart = own(visual);
      if (cart === null) {
        return;
      }
      cart.x = x;
      cart.z = z;
      cart.groundY = groundY;
      cart.yaw = yaw;
      if (fadeIn) {
        cart.ageS = 0;
      }
      cart.resting = false;
      pose(cart);
      paint(cart);
    },

    hit(visual, directionX, directionZ): void {
      const cart = own(visual);
      if (cart === null) {
        return;
      }
      // Whatever rock is left over is dropped, not redirected: a combo's second punch would
      // otherwise fight the first one's swing and the cart would barely move.
      cart.rock = 0;
      cart.rockX = directionX;
      cart.rockZ = directionZ;
      cart.rockSpeed = ROCK_KICK_RAD_S * (1 + 0.12 * cart.stage);
      cart.lidSpeed = LID_KICK_RAD_S;
      cart.bagSquashSpeed = 2.4;
      cart.flashS = FLASH_S;
      cart.resting = false;
      visuals.scatter(
        cart.x,
        cart.groundY + 1,
        cart.z,
        cart.groundY,
        directionX,
        directionZ,
        SCRAPS_PER_HIT,
      );
    },

    setStage(visual, stage): void {
      const cart = own(visual);
      if (cart === null) {
        return;
      }
      const capped = Math.min(CART_DAMAGE_STAGES - 1, stage);
      if (capped === cart.stage) {
        return;
      }
      cart.leanX += cart.rockX * LEAN_PER_STAGE_RAD * (capped - cart.stage);
      cart.leanZ += cart.rockZ * LEAN_PER_STAGE_RAD * (capped - cart.stage);
      cart.stage = capped;
      cart.resting = false;
      lit.mesh.setGeometryIdAt(cart.bodyId, bodyGeometryId(cart.kind, capped, false));
      glow.mesh.setGeometryIdAt(cart.markId, markGeometryId(cart.kind, capped));
    },

    burst(visual, directionX, directionZ, heightAt, damage, local): void {
      const cart = own(visual);
      if (cart === null) {
        return;
      }
      carts.splice(carts.indexOf(cart), 1);
      husks.push(cart);
      if (husks.length > HUSK_LIMIT) {
        const oldest = husks.shift();
        if (oldest !== undefined) {
          freeCart(oldest);
        }
      }

      // A box comes to rest on a side, never on a corner: snap to the side nearest the blow.
      const sin = Math.sin(cart.yaw);
      const cos = Math.cos(cart.yaw);
      const across = directionX * cos - directionZ * sin;
      const along = directionX * sin + directionZ * cos;
      const sideways = Math.abs(across) > Math.abs(along);
      const sign = (sideways ? across : along) < 0 ? -1 : 1;
      cart.fallX = (sideways ? cos : sin) * sign;
      cart.fallZ = (sideways ? -sin : cos) * sign;
      let rise = 0;
      if (heightAt !== null) {
        rise = heightAt(cart.x + cart.fallX, cart.z + cart.fallZ) - cart.groundY;
        if (Math.abs(rise) > 0.5) {
          // A wall, or a drop. It falls back the way the punch came from instead.
          cart.fallX = -cart.fallX;
          cart.fallZ = -cart.fallZ;
          rise = heightAt(cart.x + cart.fallX, cart.z + cart.fallZ) - cart.groundY;
        }
      }
      cart.fallLimit = FALLEN_RAD - Math.atan(Math.min(0.5, Math.max(-0.5, rise)));
      cart.fall = 0;
      cart.fallSpeed = FALL_KICK_RAD_S;
      cart.damage = damage;
      cart.local = local;
      cart.fallenForS = 0;
      cart.flashS = FLASH_S;
      cart.resting = false;
      lit.mesh.setGeometryIdAt(cart.bodyId, bodyGeometryId(cart.kind, cart.stage, true));
      glow.mesh.setGeometryIdAt(cart.markId, markGeometryId(cart.kind, CART_DAMAGE_STAGES - 1));

      cart.lidFlying = true;
      cart.lidAt.set(cart.x, cart.groundY + CART_HINGE.y, cart.z);
      cart.lidVelocity.set(
        directionX * 1.5 + directionZ * 0.7,
        4.6,
        directionZ * 1.5 - directionX * 0.7,
      );
      cart.lidYaw = Math.atan2(directionX, directionZ);
      cart.lidTurn = 0;
      // Two whole turns in exactly the time the throw takes, so it lands flat.
      const up = cart.lidVelocity.y;
      const flightS =
        (up + Math.sqrt(up * up + 2 * GRAVITY_M_S2 * (CART_HINGE.y - 0.04))) / GRAVITY_M_S2;
      cart.lidTurnSpeed = (Math.PI * 4) / flightS;

      visuals.scatter(
        cart.x,
        cart.groundY + 0.9,
        cart.z,
        cart.groundY,
        directionX,
        directionZ,
        SCRAPS_PER_BURST,
      );
    },

    removeCart(visual): void {
      const cart = own(visual);
      if (cart !== null) {
        carts.splice(carts.indexOf(cart), 1);
        freeCart(cart);
      }
    },

    scatter(x, y, z, floorY, dirX, dirZ, count): void {
      for (let index = 0; index < count; index += 1) {
        throwScrap(x, y, z, floorY, dirX, dirZ);
      }
    },

    addPickup(kind): PickupVisual {
      const bodyId = acquire(glow.mesh, glow.ids[itemKinds.indexOf(kind)] ?? 0);
      const ringId = acquire(glow.mesh, glow.ids[itemKinds.length] ?? 0);
      return { bodyId, ringId, kind, ageS: 0 };
    },

    removePickup(pickup): void {
      glow.mesh.deleteInstance(pickup.bodyId);
      glow.mesh.deleteInstance(pickup.ringId);
    },

    posePickup(pickup, x, baseY, z, phase, deltaS, elapsedS, groundY, slope): number {
      pickup.ageS += deltaS;
      const t = Math.min(1, pickup.ageS / PICKUP_POP_S);
      // Out of the cart with a hop: overshoots its float height and settles onto it.
      const hop = Math.sin(t * Math.PI) * 0.5;
      const size = 0.35 + 0.65 * t;
      const bob = Math.sin(elapsedS * PICKUP_BOB_RAD_S + phase);
      const y = baseY + bob * PICKUP_BOB_M + hop;
      position.set(x, y, z);
      rotation.setFromAxisAngle(UP, phase + elapsedS * PICKUP_SPIN_RAD_S);
      if (pickup.kind !== 'building') {
        // Tipped so its length shows from the follow camera, which looks down on it.
        rotation.multiply(spin.setFromAxisAngle(RIGHT, pickup.kind === 'food' ? 0.75 : 0.3));
      }
      glow.mesh.setMatrixAt(
        pickup.bodyId,
        matrix.compose(position, rotation, scale.setScalar(size * 1.15)),
      );

      const pulse = 0.5 + 0.5 * bob;
      position.set(x, groundY + RING_LIFT_M, z);
      // Along the hill, or half of it would be in the pavement.
      along.set(-slope.x, 1, -slope.z).normalize();
      rotation.setFromUnitVectors(UP, along);
      matrix.compose(position, rotation, scale.setScalar(t * (0.92 + 0.16 * pulse)));
      glow.mesh.setMatrixAt(pickup.ringId, matrix);
      colour.setHex(RING_COLOUR[pickup.kind], SRGBColorSpace).multiplyScalar(0.7 + 0.3 * pulse);
      glow.mesh.setColorAt(pickup.ringId, colour);
      return y;
    },

    update(deltaS): void {
      const step = Math.min(deltaS, MAX_STEP_S);
      for (const cart of carts) {
        if (cart.resting) {
          continue;
        }
        cart.ageS += deltaS;
        cart.flashS -= deltaS;
        stepStanding(cart, step);
        pose(cart);
        paint(cart);
      }
      for (let index = husks.length - 1; index >= 0; index -= 1) {
        const cart = husks[index];
        if (cart === undefined || cart.fallenForS === null) {
          continue;
        }
        cart.fallenForS += deltaS;
        cart.ageS += deltaS;
        cart.flashS -= deltaS;
        if (cart.fallenForS >= HUSK_LINGER_S + HUSK_FADE_S) {
          husks.splice(index, 1);
          freeCart(cart);
          continue;
        }
        const moving = cart.fall < cart.fallLimit || cart.fallSpeed !== 0 || cart.lidFlying;
        if (moving) {
          stepFallen(cart, step);
        }
        if (moving || cart.fallenForS > HUSK_LINGER_S || cart.ageS < APPEAR_S * 2) {
          pose(cart);
          paint(cart);
        }
      }
      for (const scrap of scraps) {
        if (scrap.leftS > 0) {
          stepScrap(scrap, deltaS);
        }
      }
    },

    clear(): void {
      for (const cart of carts) {
        freeCart(cart);
      }
      for (const cart of husks) {
        freeCart(cart);
      }
      carts.length = 0;
      husks.length = 0;
      for (const scrap of scraps) {
        scrap.leftS = 0;
        lit.mesh.setVisibleAt(scrap.id, false);
      }
    },

    dispose(): void {
      group.removeFromParent();
      group.clear();
      lit.mesh.dispose();
      glow.mesh.dispose();
      litMaterial.dispose();
      glowMaterial.dispose();
      carts.length = 0;
      husks.length = 0;
      scraps.length = 0;
    },
  };
  return visuals;
}
