/**
 * Draws the cars of `./flow.ts` in two draws, everything solid and the glass with the shades. They
 * are the cars of the streets, simpler with every hundred metres, because hundreds are in sight at
 * once from a hill.
 */

import { BatchedMesh, Color, Euler, Matrix4, Vector3, type Material } from 'three';

import { dotOf } from '../crossing/cars.js';
import { createMovingBlocker, gapToPoint, placeBlocker, type MovingBlocker, type Touch } from '../traffic/contact.js'; // prettier-ignore
import { paintOf } from '../traffic/fleet-view.js';
import { Shape } from '../traffic/shape.js';
import { createTrafficShapes } from '../traffic/vehicle-shapes.js';
import { VEHICLES, type VehicleKind } from '../traffic/vehicles.js';
import type { Blocker } from '../world/blockers.js';
import type { FlowCar } from './flow.js';

/** What is needed of a car to draw it and to run into it. */
export type DrawnCar = Pick<
  FlowCar,
  | 'kind'
  | 'look'
  | 'x'
  | 'y'
  | 'z'
  | 'headingRad'
  | 'pitchRad'
  | 'spinRad'
  | 'mps'
  | 'accelMps2'
  | 'isAway'
> & {
  /** A parked one is looked at less: as if it were so many times as far away. */
  readonly plainer?: number;
};

const KINDS = ['sedan', 'hatch', 'pickup', 'van', 'waymore', 'truck'] as const;
type Kind = (typeof KINDS)[number];

/** Nearer than these a car has everything, is whole, is a box with a dark one on it, is there. */
const WHOLE_M = 42;
const PLAIN_M = 110;
const DOT_M = 300;
const SEEN_M = 760;
const SHADE_M = 110;
const BRAKE_M = 280;
/** Cars that can have wheels of their own at a time. */
const WHEELED = 22;
const WHITE = new Color(0xffffff);
const LIT = new Color(2.6, 2.6, 2.6);
const SHADE = new Color(0x000000);
const HEAD = new Color(0xfff1cf);
const TAIL = new Color(0xd22a20);

/** So far away a car is one box, and at night the lamps on it. */
function speckOf(kind: VehicleKind): { readonly paint: Shape; readonly lamps: Shape } {
  const { lengthM: l, widthM: w, heightM: h } = VEHICLES[kind];
  const isTall = h > 2;
  const paint = new Shape().box([0, h * (isTall ? 0.55 : 0.42), 0], [w, h * (isTall ? 0.85 : 0.62), l * 0.96], WHITE); // prettier-ignore
  const lamps = new Shape()
    .box([0, 0.7, l / 2], [w * 0.8, 0.22, 0.05], HEAD, 1)
    .box([0, 0.8, -l / 2], [w * 0.8, 0.2, 0.05], TAIL, 0.8);
  return { paint, lamps };
}

interface Ids {
  readonly paint: number;
  readonly trim: number;
  readonly farPaint: number;
  readonly farTrim: number;
  readonly dotPaint: number;
  readonly dotTrim: number;
  readonly speck: number;
  readonly lamps: number;
  readonly brake: number;
  readonly glass: number | null;
}

export interface DeckCars {
  readonly meshes: readonly [solid: BatchedMesh, glass: BatchedMesh];
  readonly cost: { readonly triangles: number; readonly instances: number };
  draw(eye: { readonly x: number; readonly y: number; readonly z: number }, isNight: boolean): void;
  collectMovers(x: number, z: number, radiusM: number, y: number, out: Blocker[]): void;
  /** How fast one of them runs into somebody who stands there, or `null`. */
  hitting(x: number, y: number, z: number, bodyM: number): number | null;
}

const touch: Touch = { gapM: 0, nx: 0, nz: 0 };
const matrix = new Matrix4();
const chassis = new Matrix4();
const local = new Matrix4();
const size = new Vector3();
const turn = new Euler(0, 0, 0, 'YXZ');

function* batch(
  shapes: readonly Shape[],
  isSolid: boolean,
  instances: number,
  material: Material,
): Generator<void, BatchedMesh, void> {
  const corners = shapes.reduce((sum, shape) => sum + shape.triangles * 3, 0);
  const mesh = new BatchedMesh(instances, corners, 1, material);
  mesh.frustumCulled = false;
  mesh.perObjectFrustumCulled = true;
  mesh.sortObjects = false;
  mesh.castShadow = false;
  for (const shape of shapes) {
    const geometry = shape.build(isSolid);
    mesh.addGeometry(geometry);
    geometry.dispose();
    yield;
  }
  return mesh;
}

export function* deckCars(
  solidOf: Material,
  glassOf: Material,
  cars: readonly DrawnCar[],
): Generator<void, DeckCars, void> {
  const shapes = createTrafficShapes();
  yield;
  const solids: Shape[] = [];
  const panes: Shape[] = [shapes.patch];
  const ids = {} as Record<Kind, Ids>;
  const solid = (shape: Shape): number => solids.push(shape) - 1;
  for (const kind of KINDS) {
    const from = shapes.vehicles[kind];
    const dot = dotOf(kind);
    const speck = speckOf(kind);
    ids[kind] = {
      paint: solid(from.paint),
      trim: solid(from.trim),
      farPaint: solid(from.farPaint),
      farTrim: solid(from.farTrim),
      dotPaint: solid(dot.paint),
      dotTrim: solid(dot.trim),
      speck: solid(speck.paint),
      lamps: solid(speck.lamps),
      brake: solid(from.brake),
      glass: from.glass === null ? null : panes.push(from.glass) - 1,
    };
  }
  const wheelId = solid(shapes.wheel);
  yield;
  const instances = cars.length * 3 + WHEELED * 4;
  const body = yield* batch(solids, true, instances, solidOf);
  const glass = yield* batch(panes, false, cars.length + WHEELED, glassOf);
  body.name = 'freeway-cars-near';
  glass.name = 'freeway-glass-near';
  glass.renderOrder = 2;
  const idle = (mesh: BatchedMesh, geometry: number, color: Color): number => {
    const id = mesh.addInstance(geometry);
    mesh.setMatrixAt(id, matrix.identity());
    mesh.setColorAt(id, color);
    mesh.setVisibleAt(id, false);
    return id;
  };
  const slots = cars.map(() => ({
    paint: idle(body, wheelId, WHITE),
    trim: idle(body, wheelId, WHITE),
    brake: idle(body, wheelId, LIT),
    shade: idle(glass, 0, SHADE),
    look: -1,
    isShown: false,
  }));
  const wheeled = Array.from({ length: WHEELED }, () => ({
    wheels: Array.from({ length: 4 }, () => idle(body, wheelId, WHITE)),
    glass: idle(glass, 0, WHITE),
  }));
  yield;

  const show = (mesh: BatchedMesh, id: number, geometry: number, at: Matrix4): void => {
    mesh.setGeometryIdAt(id, geometry);
    mesh.setMatrixAt(id, at);
    mesh.setVisibleAt(id, true);
  };

  function drawWheels(car: DrawnCar, wheels: readonly number[]): void {
    const spec = VEHICLES[car.kind];
    const axle = spec.lengthM / 2 - spec.noseM;
    wheels.forEach((id, i) => {
      const isLeft = i % 2 === 0;
      turn.set(isLeft ? car.spinRad : -car.spinRad, isLeft ? 0 : Math.PI, 0);
      local
        .makeRotationFromEuler(turn)
        .setPosition(
          (isLeft ? 1 : -1) * (spec.widthM / 2 - 0.012),
          spec.wheelRadiusM,
          i < 2 ? axle : axle - spec.wheelBaseM,
        )
        .scale(size.setScalar(spec.wheelRadiusM));
      show(body, id, wheelId, matrix.multiplyMatrices(chassis, local));
    });
  }

  const blockers: MovingBlocker[] = [];
  const theirs = { x: 0, z: 0, headingRad: 0, halfWidthM: 0, halfLengthM: 0 };
  const isLevel = (car: DrawnCar, y: number): boolean =>
    y < car.y + VEHICLES[car.kind].heightM + 0.4 && y > car.y - 2.2;
  const costs = KINDS.map((kind) => shapes.vehicles[kind].paint.triangles + shapes.vehicles[kind].trim.triangles); // prettier-ignore

  return {
    meshes: [body, glass],
    cost: { triangles: Math.max(...costs) * 20, instances },
    draw(eye, isNight): void {
      let wheels = 0;
      cars.forEach((car, n) => {
        const slot = slots[n];
        if (slot === undefined) return;
        const awayM = Math.hypot(car.x - eye.x, car.y - eye.y, car.z - eye.z);
        if (car.isAway || awayM > SEEN_M) {
          if (!slot.isShown) return;
          slot.isShown = false;
          for (const id of [slot.paint, slot.trim, slot.brake]) body.setVisibleAt(id, false);
          glass.setVisibleAt(slot.shade, false);
          return;
        }
        slot.isShown = true;
        const seenM = awayM * (car.plainer ?? 1);
        const kind = car.kind as Kind;
        const id = ids[kind];
        if (slot.look !== car.look) {
          slot.look = car.look;
          body.setColorAt(slot.paint, paintOf(kind, car.look));
        }
        turn.set(car.pitchRad, car.headingRad, 0);
        chassis.makeRotationFromEuler(turn).setPosition(car.x, car.y, car.z);
        const isWhole = seenM < WHOLE_M && wheels < WHEELED;
        const paint = isWhole ? id.paint : seenM < PLAIN_M ? id.farPaint : seenM < DOT_M ? id.dotPaint : id.speck; // prettier-ignore
        show(body, slot.paint, paint, chassis);
        const trim = isWhole ? id.trim : seenM < PLAIN_M ? id.farTrim : seenM < DOT_M ? id.dotTrim : id.lamps; // prettier-ignore
        if (seenM < DOT_M || isNight) show(body, slot.trim, trim, chassis);
        else body.setVisibleAt(slot.trim, false);
        if (car.accelMps2 < -0.7 && awayM < BRAKE_M) show(body, slot.brake, id.brake, chassis);
        else body.setVisibleAt(slot.brake, false);
        if (awayM < SHADE_M) {
          const spec = VEHICLES[kind];
          local.makeScale(spec.widthM + 0.08, 1, spec.lengthM + 0.06).setPosition(0, 0.045, 0);
          show(glass, slot.shade, 0, matrix.multiplyMatrices(chassis, local));
        } else glass.setVisibleAt(slot.shade, false);
        if (!isWhole) return;
        const close = wheeled[wheels];
        wheels += 1;
        if (close === undefined) return;
        drawWheels(car, close.wheels);
        if (id.glass === null) glass.setVisibleAt(close.glass, false);
        else show(glass, close.glass, id.glass, chassis);
      });
      for (let n = wheels; n < WHEELED; n += 1) {
        const close = wheeled[n];
        if (close === undefined) continue;
        for (const id of close.wheels) body.setVisibleAt(id, false);
        glass.setVisibleAt(close.glass, false);
      }
    },
    collectMovers(x, z, radiusM, y, out): void {
      let used = 0;
      for (const car of cars) {
        if (car.isAway || !isLevel(car, y)) continue;
        const reach = radiusM + VEHICLES[car.kind].lengthM / 2;
        if (Math.abs(car.x - x) > reach || Math.abs(car.z - z) > reach) continue;
        const blocker = blockers[used] ?? createMovingBlocker();
        blockers[used] = blocker;
        used += 1;
        placeBlocker(blocker, { x: car.x, y: car.y, z: car.z, headingRad: car.headingRad, spec: VEHICLES[car.kind] }); // prettier-ignore
        blocker.goes ??= { x: 0, z: 0 };
        blocker.goes.x = Math.sin(car.headingRad) * car.mps;
        blocker.goes.z = Math.cos(car.headingRad) * car.mps;
        out.push(blocker);
      }
    },
    hitting(x, y, z, bodyM): number | null {
      for (const car of cars) {
        if (car.isAway || Math.abs(car.x - x) > 7 || Math.abs(car.z - z) > 7) continue;
        if (car.mps < 2 || !isLevel(car, y)) continue;
        const spec = VEHICLES[car.kind];
        theirs.x = car.x;
        theirs.z = car.z;
        theirs.headingRad = car.headingRad;
        theirs.halfWidthM = spec.widthM / 2;
        theirs.halfLengthM = spec.lengthM / 2;
        gapToPoint(theirs, x, z, touch);
        if (touch.gapM > bodyM) continue;
        const facing = Math.sin(car.headingRad) * touch.nx + Math.cos(car.headingRad) * touch.nz;
        if (facing > 0.4) return car.mps;
      }
      return null;
    },
  };
}
