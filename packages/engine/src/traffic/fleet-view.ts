/**
 * Draws the traffic: every car, wheel, lamp and signal in two draw calls.
 *
 * One `BatchedMesh` holds everything solid and another everything see-through. Each car owns a
 * fixed handful of instances whose geometry is swapped as cars come and go, so driving through
 * the city allocates nothing.
 */

import { BatchedMesh, Color, Euler, Matrix4, Vector3, Vector4, type Material } from 'three';

import { wearOf, wornColour } from '../render/car-finish.js';
import { forgetBatch } from '../render/let-go.js';
import type { SceneBudget } from '../render/scene-budget.js';
import { USED_MODELS, usedModelOf } from '../vehicle/used-models.js';
import { usedShape } from '../vehicle/used-shapes.js';
import { gapToPoint, type Touch } from './contact.js';
import { JACKETS, personIn } from './driver-looks.js';
import { SEATS } from './driver-shapes.js';
import type { Car } from './driving.js';
import { STREET_SADDLE } from './handling.js';
import type { Light } from './lanes.js';
import type { Shape } from './shape.js';
import { PEDAL_POSES, type TrafficShapes, type VehicleShape } from './vehicle-shapes.js';
import { VEHICLE_KINDS, type VehicleKind } from './vehicles.js';

/** Past this a car is its simple self: no turning wheels, no seats, no words on the side. */
const NEAR_M = 62;
/** Nearer than this somebody could read a number plate. */
const READABLE_M = 26;
const FAR_M = 260;

/** Where a signal or a stop sign stands, and which way it looks. */
export interface Post {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly headingRad: number;
  readonly isSignal: boolean;
  readonly junction: number;
  readonly phase: 0 | 1;
}

export interface FleetView {
  update(
    /** Drawn first, so that when there are too many it is never one of these that goes. */
    taken: readonly Car[],
    cars: readonly Car[],
    /** The one the camera is inside, if it is inside one. */
    boarded: Car | null,
    camera: { readonly x: number; readonly y: number; readonly z: number },
    elapsedS: number,
  ): void;
  setPosts(posts: readonly Post[]): void;
  /** Turns the lamps over, for whatever `setPosts` last put up. */
  setLights(lightOf: (post: Post) => Light): void;
  readonly triangles: number;
  dispose(): void;
}

const PAINTS = Object.freeze(
  [
    0x8f969e, 0x2f3338, 0xb23a34, 0x2f5a8c, 0xd9d6cc, 0x4d6b57, 0xc58a3a, 0x6c7f94, 0x7d3f52,
    0x3f7f8c,
  ].map((hex) => new Color(hex)),
);
const VAN_PAINTS = Object.freeze([0xeceae3, 0xb9cbd6, 0xe0d3a8].map((hex) => new Color(hex)));
const CAB_PAINTS = Object.freeze([0x3d6fa3, 0xb5523c, 0x47705a].map((hex) => new Color(hex)));
const JACKET_PAINTS = Object.freeze(JACKETS.map((hex) => new Color(hex)));
const WHITE = new Color(0xffffff);
const WAYMORE_WHITE = new Color(0xf4f5f3);
const BUS_CREAM = new Color(0xe9e4d6);
const TOUR_PAINTS = Object.freeze([0xc8412f, 0x2f8f86, 0xe3a72f].map((hex) => new Color(hex)));
/** Brighter than white, so that a lamp reads as lit at noon. */
const LIT = new Color(2.6, 2.6, 2.6);
const SHADE = new Color(0x000000);
const POLICE_BLACK = new Color(0x1b1d22);
/** Turns of the bar a second. Under three flashes, which is where flashing begins to hurt. */
const BAR_HZ = 1.6;
/** A bale of hay is seen from further than the lettering of a van. */
const EXTRAS_M = 130;
/** Nearer than this to the camera, bodywork is cut open by the front of the view. */
const LENS_M = 0.25;

export function paintOf(kind: VehicleKind, look: number): Color {
  const from = (list: readonly Color[]): Color => list[look % list.length] ?? WHITE;
  if (kind === 'waymore') return WAYMORE_WHITE;
  if (kind === 'police') return POLICE_BLACK;
  if (kind === 'van') return from(VAN_PAINTS);
  if (kind === 'truck') return from(CAB_PAINTS);
  if (kind === 'bus') return BUS_CREAM;
  if (kind === 'tourbus') return from(TOUR_PAINTS);
  return from(kind === 'cyclist' ? JACKET_PAINTS : PAINTS);
}

/** Those that belong to somebody who has them washed. */
const AGELESS: ReadonlySet<VehicleKind> = new Set([
  'waymore',
  'police',
  'bus',
  'tourbus',
  'cyclist',
]);

/** The paint of one car, a little off that of the next one from the same tin. */
export function tintOf(kind: VehicleKind, look: number, into: Color): Color {
  into.copy(paintOf(kind, look));
  if (AGELESS.has(kind)) return into;
  const of = (step: number): number => ((Math.abs(look) * step) % 17) / 16 - 0.5;
  return into.offsetHSL(of(5) * 0.024, of(7) * 0.08, of(11) * 0.05);
}

const tint = new Color();

/** What a car has on its bodywork and on the rest of it, with its age: the same near and far. */
export function coatOf(
  kind: VehicleKind,
  look: number,
  part: 'paint' | 'trim',
  into: Vector4,
): Vector4 {
  const used = usedModelOf(look);
  if (used !== null) {
    // Of a bicycle the paint is the rider's jacket, and the frame is with everything else.
    const isPaint = (part === 'paint') === (kind !== 'cyclist');
    return wornColour(isPaint ? tint.set(used.paint) : WHITE, used.wear, into);
  }
  const age = AGELESS.has(kind) ? 0.08 : wearOf(look);
  return wornColour(part === 'paint' ? tintOf(kind, look, tint) : WHITE, age, into);
}

const touch: Touch = { gapM: 0, nx: 0, nz: 0 };
const around = { x: 0, z: 0, headingRad: 0, halfWidthM: 0, halfLengthM: 0 };

function isWithin(
  car: Car,
  point: { readonly x: number; readonly y: number; readonly z: number },
): boolean {
  if (point.y > car.y + car.spec.heightM + LENS_M || point.y < car.y - LENS_M) return false;
  around.x = car.x;
  around.z = car.z;
  around.headingRad = car.headingRad;
  around.halfWidthM = car.spec.widthM / 2;
  around.halfLengthM = car.spec.lengthM / 2;
  gapToPoint(around, point.x, point.z, touch);
  return touch.gapM < LENS_M;
}

/** Instances one car needs, by place. */
const PAINT = 0;
const TRIM = 1;
const SIGN = 2;
const WHEELS = 3;
const DOME = 7;
const BRAKE = 8;
const LEFT = 9;
const RIGHT = 10;
const DRIVER = 11;
/** What is written on the plates, front and rear. */
const PLATES = 12;
const PARTS = 14;

interface KindIds {
  readonly paint: number;
  readonly trim: number;
  readonly farPaint: number;
  readonly farTrim: number;
  readonly brake: number;
  readonly left: number;
  readonly right: number;
  readonly signs: readonly number[];
  readonly glass: number | null;
}

interface VacantIds {
  readonly paint: number | null;
  readonly trim: number;
  readonly farPaint: number | null;
  readonly farTrim: number;
}

interface Slot {
  readonly parts: readonly number[];
  readonly glass: number;
  readonly shade: number;
  /** The car whose colours it has on. */
  wearing: number;
}

export function createFleetView(
  budget: SceneBudget,
  solidMaterial: Material,
  glassMaterial: Material,
  shapes: TrafficShapes,
  capacity: number,
  postCapacity: number,
): FleetView {
  const solids: Shape[] = [];
  const panes: Shape[] = [shapes.patch];
  const solid = (shape: Shape): number => solids.push(shape) - 1;
  const ids = {} as Record<VehicleKind, KindIds>;
  for (const kind of VEHICLE_KINDS) {
    const from: VehicleShape = shapes.vehicles[kind];
    ids[kind] = {
      paint: solid(from.paint),
      trim: solid(from.trim),
      farPaint: solid(from.farPaint),
      farTrim: solid(from.farTrim),
      brake: solid(from.brake),
      left: solid(from.blinkers[0]),
      right: solid(from.blinkers[1]),
      signs: from.signs.map(solid),
      glass: from.glass === null ? null : panes.push(from.glass) - 1,
    };
  }
  const vacantIds: Partial<Record<VehicleKind, VacantIds>> = {};
  for (const kind of VEHICLE_KINDS) {
    const from = shapes.vacant[kind];
    if (from === undefined) continue;
    // The bodywork of a car is the same whoever is in it, and is in the batch already.
    const like = kind === 'cyclist' ? null : ids[kind];
    vacantIds[kind] = {
      paint: like?.paint ?? null,
      trim: solid(from.trim),
      farPaint: like?.farPaint ?? null,
      farTrim: like?.farTrim ?? solid(from.farTrim),
    };
  }
  const calmIds = shapes.drivers.calm.map(solid);
  const angryIds = shapes.drivers.angry.map(solid);
  const policeIds = shapes.drivers.police.map(solid);
  const riderIds = shapes.drivers.riders.map(solid);
  const cranksId = solid(shapes.cranks);
  const pedalId = solid(shapes.pedal);
  const wheelId = solid(shapes.wheel);
  const hoopId = solid(shapes.hoop);
  const legIds = shapes.legs.map(solid);
  const domeId = solid(shapes.dome);
  const cabinId = solid(shapes.cabin);
  const helmId = solid(shapes.helm);
  const postId = solid(shapes.signalPost);
  const stopId = solid(shapes.stopSign);
  const extraIds: ReadonlyMap<number, number> = new Map(
    USED_MODELS.map(({ id, look }) => [look, solid(usedShape(id))]),
  );
  const lensIds = shapes.lenses.map(solid);
  const numberIds = shapes.numbers.map(solid);

  const matrix = new Matrix4();
  const batch = (from: readonly Shape[], instances: number, material: Material): BatchedMesh => {
    const corners = from.reduce((sum, shape) => sum + shape.triangles * 3, 0);
    const mesh = new BatchedMesh(instances, corners, 1, material);
    // The batch covers the whole world, so there is nothing to gain from asking about all of it.
    mesh.frustumCulled = false;
    mesh.perObjectFrustumCulled = true;
    mesh.sortObjects = false;
    for (const shape of from) {
      const geometry = shape.build(material === solidMaterial);
      mesh.addGeometry(geometry);
      geometry.dispose();
    }
    forgetBatch(mesh);
    return mesh;
  };
  const body = batch(solids, capacity * PARTS + postCapacity * 2, solidMaterial);
  const glass = batch(panes, capacity * 2, glassMaterial);
  body.castShadow = false;
  glass.castShadow = false;
  // Glass over the shade under it, and both after everything solid.
  glass.renderOrder = 2;

  const hidden = (mesh: BatchedMesh, geometry: number): number => {
    const id = mesh.addInstance(geometry);
    mesh.setMatrixAt(id, matrix);
    mesh.setColorAt(id, WHITE);
    mesh.setVisibleAt(id, false);
    return id;
  };
  const slots: Slot[] = [];
  for (let i = 0; i < capacity; i += 1) {
    const parts = [...Array(PARTS).keys()].map(() => hidden(body, wheelId));
    const slot = { parts, shade: hidden(glass, 0), glass: hidden(glass, 0), wearing: -1 };
    for (const lamp of [BRAKE, LEFT, RIGHT]) body.setColorAt(parts[lamp] ?? 0, LIT);
    glass.setColorAt(slot.shade, SHADE);
    slots.push(slot);
  }
  const postSlots = [...Array(postCapacity).keys()].map(() => {
    const lens = hidden(body, lensIds[0] ?? 0);
    body.setColorAt(lens, LIT);
    return { post: hidden(body, postId), lens };
  });
  let posts: readonly Post[] = [];

  const triangles =
    shapes.vehicles.waymore.paint.triangles + shapes.vehicles.waymore.trim.triangles;
  budget.addBatched(
    'traffic',
    body,
    { triangles: triangles * 10, instances: capacity * PARTS + postCapacity * 2 },
    'cars, wheels, lamps, signals; whole detail within sixty metres only',
  );
  budget.addBatched(
    'traffic-glass',
    glass,
    { triangles: 600, instances: capacity * 2 },
    'car windows, and the shade under each car',
  );

  const chassis = new Matrix4();
  const shell = new Matrix4();
  const local = new Matrix4();
  const size = new Vector3();
  const coat = new Vector4();
  const turn = new Euler(0, 0, 0, 'YXZ');
  let shown = 0;

  function show(id: number, geometry: number, at: Matrix4): void {
    body.setGeometryIdAt(id, geometry);
    body.setMatrixAt(id, at);
    body.setVisibleAt(id, true);
  }

  function hide(slot: Slot, from: number, to: number): void {
    for (let part = from; part <= to; part += 1) body.setVisibleAt(slot.parts[part] ?? 0, false);
  }

  /** Round under the player's feet, which are on them. The pedals stay level. */
  function drawCranks(slot: Slot, crankRad: number): void {
    const { crank, pedalX } = STREET_SADDLE.fit;
    local.makeRotationX(crankRad).setPosition(0, crank.y, crank.z);
    show(slot.parts[WHEELS + 2] ?? 0, cranksId, matrix.multiplyMatrices(shell, local));
    for (const [part, way] of [
      [WHEELS + 3, 1],
      [DOME, -1],
    ] as const) {
      local.makeTranslation(
        (pedalX + 0.01) * way,
        crank.y - Math.sin(crankRad) * crank.longM * way,
        crank.z + Math.cos(crankRad) * crank.longM * way,
      );
      show(slot.parts[part] ?? 0, pedalId, matrix.multiplyMatrices(shell, local));
    }
  }

  function drawWheels(slot: Slot, car: Car): void {
    const { spec, kind } = car;
    const axle = spec.lengthM / 2 - spec.noseM;
    if (kind === 'motorbike') {
      for (let i = 0; i < 2; i += 1) {
        turn.set(car.spinRad, i === 0 ? car.steerRad : 0, 0);
        local
          .makeRotationFromEuler(turn)
          .setPosition(-0.045 * spec.wheelRadiusM, spec.wheelRadiusM, axle - i * spec.wheelBaseM);
        // The wheel of a car, a third as wide.
        local.scale(size.set(spec.wheelRadiusM * 0.6, spec.wheelRadiusM, spec.wheelRadiusM));
        show(slot.parts[WHEELS + i] ?? 0, wheelId, matrix.multiplyMatrices(shell, local));
      }
      hide(slot, WHEELS + 2, DOME);
      return;
    }
    if (kind === 'cyclist') {
      for (let i = 0; i < 2; i += 1) {
        turn.set(car.spinRad, i === 0 ? car.steerRad : 0, 0);
        local
          .makeRotationFromEuler(turn)
          .setPosition(0, spec.wheelRadiusM, i === 0 ? axle : axle - spec.wheelBaseM);
        local.scale(size.setScalar(spec.wheelRadiusM));
        show(slot.parts[WHEELS + i] ?? 0, hoopId, matrix.multiplyMatrices(shell, local));
      }
      if (car.isTaken) {
        drawCranks(slot, car.rearSpinRad);
        return;
      }
      const pose = Math.floor(((car.spinRad / (Math.PI * 2)) * PEDAL_POSES) % PEDAL_POSES);
      show(slot.parts[WHEELS + 2] ?? 0, legIds[Math.abs(pose)] ?? 0, shell);
      hide(slot, WHEELS + 3, DOME);
      return;
    }
    for (let i = 0; i < 4; i += 1) {
      const isFront = i < 2;
      const isLeft = i % 2 === 0;
      const steer = isFront ? car.steerRad : 0;
      const spinRad = car.isTaken && !isFront ? car.rearSpinRad : car.spinRad;
      turn.set(isLeft ? spinRad : -spinRad, steer + (isLeft ? 0 : Math.PI), 0);
      local
        .makeRotationFromEuler(turn)
        .setPosition(
          (isLeft ? 1 : -1) * (spec.widthM / 2 - 0.012),
          spec.wheelRadiusM,
          isFront ? axle : axle - spec.wheelBaseM,
        );
      local.scale(size.setScalar(spec.wheelRadiusM));
      show(slot.parts[WHEELS + i] ?? 0, wheelId, matrix.multiplyMatrices(chassis, local));
    }
  }

  function draw(slot: Slot, car: Car, isAboard: boolean, awayM: number, elapsedS: number): void {
    const { spec, kind } = car;
    const id = ids[kind];
    if (slot.wearing !== car.id) {
      slot.wearing = car.id;
      body.setColorAt(slot.parts[PAINT] ?? 0, coatOf(kind, car.look, 'paint', coat));
      coatOf(kind, car.look, 'trim', coat);
      body.setColorAt(slot.parts[TRIM] ?? 0, coat);
      if (kind === 'cyclist') coatOf('hatch', car.look, 'trim', coat);
      for (const part of [WHEELS, WHEELS + 1, WHEELS + 2, WHEELS + 3])
        body.setColorAt(slot.parts[part] ?? 0, coat);
    }
    turn.set(car.pitchRad, car.headingRad, car.bankRad);
    chassis.makeRotationFromEuler(turn).setPosition(car.x, car.y, car.z);
    turn.set(car.pitchRad + car.diveRad, car.headingRad, car.bankRad + car.rollRad);
    shell.makeRotationFromEuler(turn).setPosition(car.x, car.y, car.z);

    // The shade lies on the road however the body leans.
    local.makeScale(spec.widthM + 0.08, 1, spec.lengthM + 0.06).setPosition(0, 0.035, 0);
    glass.setMatrixAt(slot.shade, matrix.multiplyMatrices(chassis, local));
    glass.setVisibleAt(slot.shade, awayM < 130);

    if (isAboard) {
      show(slot.parts[TRIM] ?? 0, cabinId, shell);
      turn.set(-0.42, 0, car.steerRad * 5);
      local.makeRotationFromEuler(turn).setPosition(0.38, 1.02, 0.66);
      show(slot.parts[SIGN] ?? 0, helmId, matrix.multiplyMatrices(shell, local));
      body.setVisibleAt(slot.parts[PAINT] ?? 0, false);
      hide(slot, WHEELS, PARTS - 1);
      glass.setVisibleAt(slot.glass, false);
      return;
    }

    const isNear = awayM < NEAR_M;
    const outside = (car.isTaken ? vacantIds[kind] : undefined) ?? id;
    const paint = isNear ? outside.paint : outside.farPaint;
    if (paint === null) body.setVisibleAt(slot.parts[PAINT] ?? 0, false);
    else show(slot.parts[PAINT] ?? 0, paint, shell);
    show(slot.parts[TRIM] ?? 0, isNear ? outside.trim : outside.farTrim, shell);
    const extras = extraIds.get(car.look);
    const sign = extras ?? id.signs[car.look % Math.max(1, id.signs.length)];
    if ((isNear || (extras !== undefined && awayM < EXTRAS_M)) && sign !== undefined)
      show(slot.parts[SIGN] ?? 0, sign, shell);
    else body.setVisibleAt(slot.parts[SIGN] ?? 0, false);
    const { plates } = shapes.vehicles[kind];
    if (plates !== null && awayM < READABLE_M) {
      const number = numberIds[Math.abs(car.look * 7 + (car.look >> 2)) % numberIds.length] ?? 0;
      local.makeTranslation(0, plates.front[1], plates.front[0]);
      show(slot.parts[PLATES] ?? 0, number, matrix.multiplyMatrices(shell, local));
      local.makeRotationY(Math.PI).setPosition(0, plates.rear[1], plates.rear[0]);
      show(slot.parts[PLATES + 1] ?? 0, number, matrix.multiplyMatrices(shell, local));
    } else hide(slot, PLATES, PLATES + 1);
    if (isNear) drawWheels(slot, car);
    else hide(slot, WHEELS, WHEELS + 3);
    if (isNear && kind === 'waymore') {
      local.makeRotationY(elapsedS * 5.2 + car.id).setPosition(0, 1.71, -0.62);
      show(slot.parts[DOME] ?? 0, domeId, matrix.multiplyMatrices(shell, local));
    } else if (!isNear || kind !== 'cyclist' || !car.isTaken) {
      body.setVisibleAt(slot.parts[DOME] ?? 0, false);
    }

    const seat = SEATS[kind];
    if (isNear && !car.isTaken && !car.isVacant && seat !== null) {
      const people =
        kind === 'cyclist' || kind === 'motorbike'
          ? riderIds
          : kind === 'police'
            ? policeIds
            : car.isAngry
              ? angryIds
              : calmIds;
      local.makeTranslation(seat[0], seat[1], seat[2]);
      show(
        slot.parts[DRIVER] ?? 0,
        people[personIn(car, people.length)] ?? 0,
        matrix.multiplyMatrices(shell, local),
      );
    } else body.setVisibleAt(slot.parts[DRIVER] ?? 0, false);

    const isBraking = car.isTaken
      ? car.accelMps2 < -2 && car.speedMps > 0.4
      : car.loose !== null || car.accelMps2 < -0.7 || car.speedMps < 0.2;
    if (isBraking) show(slot.parts[BRAKE] ?? 0, id.brake, shell);
    else body.setVisibleAt(slot.parts[BRAKE] ?? 0, false);
    const isPolice = kind === 'police';
    // By its place in the row and not by its number: theirs run below zero.
    const beat = (elapsedS * (isPolice ? BAR_HZ : 1.5) + Math.abs(car.id) * 0.37) % 1;
    const isBlink = beat < (isPolice ? 0.5 : 0.55);
    const signal = car.isTaken || isPolice ? 0 : signalOf(car);
    const isHazard = car.hazardsS > 0;
    if (isBlink && (isHazard || signal > 0)) show(slot.parts[LEFT] ?? 0, id.left, shell);
    else body.setVisibleAt(slot.parts[LEFT] ?? 0, false);
    // Two ends of a bar take turns. Two blinkers do not.
    if (isBlink !== isPolice && (isHazard || signal < 0))
      show(slot.parts[RIGHT] ?? 0, id.right, shell);
    else body.setVisibleAt(slot.parts[RIGHT] ?? 0, false);

    if (isNear && id.glass !== null) {
      glass.setGeometryIdAt(slot.glass, id.glass);
      glass.setMatrixAt(slot.glass, shell);
      glass.setVisibleAt(slot.glass, true);
    } else glass.setVisibleAt(slot.glass, false);
  }

  return {
    triangles,

    update(taken, cars, boarded, camera, elapsedS): void {
      let used = 0;
      for (const list of [taken, cars]) {
        for (const car of list) {
          const slot = slots[used];
          if (slot === undefined) break;
          const away = Math.hypot(car.x - camera.x, car.z - camera.z);
          if (away > FAR_M) continue;
          // One that has pulled up right behind the player is all round the camera: seen from
          // the inside it is a mess of seats, and it hides them.
          if (car !== boarded && away < car.spec.lengthM && isWithin(car, camera)) continue;
          draw(slot, car, car === boarded, away, elapsedS);
          used += 1;
        }
      }
      for (let i = used; i < shown; i += 1) {
        const slot = slots[i];
        if (slot === undefined) continue;
        hide(slot, 0, PARTS - 1);
        glass.setVisibleAt(slot.glass, false);
        glass.setVisibleAt(slot.shade, false);
      }
      shown = used;
    },

    setPosts(next): void {
      posts = next;
      postSlots.forEach((slot, i) => {
        const post = posts[i];
        body.setVisibleAt(slot.post, post !== undefined);
        body.setVisibleAt(slot.lens, post?.isSignal === true);
        if (post === undefined) return;
        matrix.makeRotationY(post.headingRad).setPosition(post.x, post.y, post.z);
        body.setGeometryIdAt(slot.post, post.isSignal ? postId : stopId);
        body.setMatrixAt(slot.post, matrix);
        body.setMatrixAt(slot.lens, matrix);
      });
    },

    setLights(lightOf): void {
      postSlots.forEach((slot, i) => {
        const post = posts[i];
        if (post?.isSignal !== true) return;
        const light = lightOf(post);
        body.setGeometryIdAt(
          slot.lens,
          lensIds[light === 'red' ? 0 : light === 'amber' ? 1 : 2] ?? 0,
        );
      });
    },

    dispose(): void {
      budget.remove('traffic');
      budget.remove('traffic-glass');
      body.dispose();
      glass.dispose();
    },
  };
}

/** 1 for the left, -1 for the right, by what the car is about to do. */
export function signalOf(car: Car): -1 | 0 | 1 {
  const turn = car.path.kind === 'turn' ? car.path : car.turn;
  if (turn !== null && Math.abs(turn.bendRad) > 0.5) {
    const left = car.path.kind === 'turn' ? 0 : car.path.lengthM - car.s;
    if (left < 32) return turn.bendRad > 0 ? -1 : 1;
  }
  if (car.isChangingLane) return car.sideTarget > car.side ? -1 : 1;
  if (car.passingM > 0 && Math.abs(car.sideTarget - car.side) > 0.3) {
    return car.sideTarget > car.side ? -1 : 1;
  }
  return 0;
}
