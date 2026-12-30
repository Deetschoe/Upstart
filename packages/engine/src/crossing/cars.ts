/**
 * Draws the cars of the freeway in two draws: everything solid, and the glass with the shades.
 *
 * They are the cars of the streets, taken apart the same way. Close by they have wheels that turn
 * and windows, a little further off they are whole but simple, and from there on two boxes with
 * lamps, because two hundred of them are in sight from the bridge at once.
 */

import { BatchedMesh, Color, Euler, Matrix4, Vector3, type Material } from 'three';

import { createMovingBlocker, gapToPoint, placeBlocker, type MovingBlocker, type Touch } from '../traffic/contact.js'; // prettier-ignore
import { paintOf } from '../traffic/fleet-view.js';
import { Shape } from '../traffic/shape.js';
import { createTrafficShapes } from '../traffic/vehicle-shapes.js';
import { VEHICLES, type VehicleKind } from '../traffic/vehicles.js';
import type { Side } from '../freeway/us-101.js';
import type { Building } from '../sights/scene.js';
import type { Blocker } from '../world/blockers.js';
import { LAID } from './plan.js';
import { createFlow, FLOW_LONG_M, type FlowCar, type InWay, type RoadAt } from './flow.js';

const KINDS = ['sedan', 'hatch', 'pickup', 'van', 'waymore', 'truck'] as const;
type Kind = (typeof KINDS)[number];

/** Nearer than these a car has everything, is whole, has a shade under it. */
const WHOLE_M = 48;
const PLAIN_M = 190;
const SHADE_M = 130;
/** Cars that can have wheels of their own at a time. */
const WHEELED = 26;
/** On the last metres of its lane a car shrinks away rather than be gone at once. */
const FADE_M = 14;
const WHITE = new Color(0xffffff);
const LIT = new Color(2.6, 2.6, 2.6);
const SHADE = new Color(0x000000);
const DARK = new Color(0x23272c);
const HEAD = new Color(0xfff1cf);
const TAIL = new Color(0xd22a20);

/** A car no bigger than a thumbnail: a body in its own colour, dark glass, four lamps. */
export function dotOf(kind: VehicleKind): { readonly paint: Shape; readonly trim: Shape } {
  const { lengthM: l, widthM: w, heightM: h } = VEHICLES[kind];
  const isTall = h > 2;
  const body = isTall ? h * 0.82 : h * 0.48;
  const paint = new Shape().box([0, 0.3 + body / 2, 0], [w, body, l], WHITE);
  if (!isTall) paint.box([0, h - 0.05, -0.2], [w * 0.74, 0.1, l * 0.34], WHITE);
  const trim = new Shape().box([0, 0.24, 0], [w * 0.9, 0.3, l * 0.92], DARK);
  if (isTall) trim.box([0, h * 0.62, l * 0.3], [w + 0.03, h * 0.2, l * 0.41], DARK);
  else trim.box([0, h * 0.77, -0.2], [w * 0.8, h * 0.34, l * 0.52], DARK, 0, 0.8);
  for (const side of [-1, 1]) {
    const x = side * w * 0.34;
    trim.box([x, 0.66, l / 2], [w * 0.24, 0.17, 0.05], HEAD, 1);
    trim.box([x, 0.76, -l / 2], [w * 0.24, 0.17, 0.05], TAIL, 0.8);
  }
  return { paint, trim };
}

const isInCut = ({ s }: FlowCar): boolean => s > LAID.from - 1 && s < LAID.to + 1;

interface Ids {
  readonly paint: number;
  readonly trim: number;
  readonly farPaint: number;
  readonly farTrim: number;
  readonly dotPaint: number;
  readonly dotTrim: number;
  readonly brake: number;
  readonly glass: number | null;
}

export interface HitBy {
  readonly mps: number;
}

export interface FreewayCars {
  /** For the cars on the skyway. */
  readonly side: Side;
  readonly meshes: readonly [solid: BatchedMesh, glass: BatchedMesh];
  readonly cost: { readonly triangles: number; readonly instances: number };
  step(
    deltaS: number,
    eye: { readonly x: number; readonly y: number; readonly z: number },
    inWay: readonly InWay[],
    /** Whether those in the cutting can be drawn: their road is there. */
    isRoadThere: boolean,
  ): void;
  collectMovers(x: number, z: number, radiusM: number, y: number, out: Blocker[]): void;
  /** Whether one of them runs into somebody who stands there. */
  hitting(x: number, y: number, z: number, bodyM: number): HitBy | null;
}

const touch: Touch = { gapM: 0, nx: 0, nz: 0 };

export function* freewayCars(
  solidOf: Material,
  glassOf: Material,
  roadAt: RoadAt,
): Building<FreewayCars> {
  // prettier-ignore
  const shapes = createTrafficShapes();
  yield;
  const solids: Shape[] = [];
  const panes: Shape[] = [shapes.patch];
  const ids = {} as Record<Kind, Ids>;
  for (const kind of KINDS) {
    const from = shapes.vehicles[kind];
    const dot = dotOf(kind);
    const solid = (shape: Shape): number => solids.push(shape) - 1;
    ids[kind] = {
      paint: solid(from.paint),
      trim: solid(from.trim),
      farPaint: solid(from.farPaint),
      farTrim: solid(from.farTrim),
      dotPaint: solid(dot.paint),
      dotTrim: solid(dot.trim),
      brake: solid(from.brake),
      glass: from.glass === null ? null : panes.push(from.glass) - 1,
    };
  }
  const wheelId = solids.push(shapes.wheel) - 1;
  yield;

  const flow = createFlow(roadAt);
  const { cars } = flow;
  const matrix = new Matrix4();
  const batch = function* (
    from: readonly Shape[],
    instances: number,
    material: Material,
  ): Building<BatchedMesh> {
    // prettier-ignore
    const corners = from.reduce((sum, shape) => sum + shape.triangles * 3, 0);
    const mesh = new BatchedMesh(instances, corners, 1, material);
    mesh.frustumCulled = false;
    mesh.perObjectFrustumCulled = true;
    mesh.sortObjects = false;
    mesh.castShadow = false;
    for (const shape of from) {
      const geometry = shape.build(from === solids);
      mesh.addGeometry(geometry);
      geometry.dispose();
      yield;
    }
    return mesh;
  };
  const instances = cars.length * 3 + WHEELED * 4;
  const body = yield* batch(solids, instances, solidOf);
  const glass = yield* batch(panes, cars.length + WHEELED, glassOf);
  body.name = 'freeway-cars';
  glass.name = 'freeway-glass';
  glass.renderOrder = 2;
  const idle = (mesh: BatchedMesh, geometry: number, color: Color): number => {
    const id = mesh.addInstance(geometry);
    mesh.setMatrixAt(id, matrix);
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
  }));
  const wheeled = Array.from({ length: WHEELED }, () => ({
    wheels: Array.from({ length: 4 }, () => idle(body, wheelId, WHITE)),
    glass: idle(glass, 0, WHITE),
  }));
  yield;

  const chassis = new Matrix4();
  const local = new Matrix4();
  const size = new Vector3();
  const turn = new Euler(0, 0, 0, 'YXZ');
  const show = (mesh: BatchedMesh, id: number, geometry: number, at: Matrix4): void => {
    mesh.setGeometryIdAt(id, geometry);
    mesh.setMatrixAt(id, at);
    mesh.setVisibleAt(id, true);
  };
  const hide = (mesh: BatchedMesh, id: number): void => {
    mesh.setVisibleAt(id, false);
  };

  function drawWheels(car: FlowCar, wheels: readonly number[]): void {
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

  let isRoad = false;
  const isDrawn = (car: FlowCar): boolean => !car.isAway && (isRoad || !isInCut(car));
  const blockers = new Map<FlowCar, MovingBlocker>();
  const spare: MovingBlocker[] = [];
  const theirs = { x: 0, z: 0, headingRad: 0, halfWidthM: 0, halfLengthM: 0 };

  const costs = KINDS.map((kind) => shapes.vehicles[kind].paint.triangles + shapes.vehicles[kind].trim.triangles); // prettier-ignore
  return {
    side: flow.side,
    meshes: [body, glass],
    cost: { triangles: Math.max(...costs) * 20, instances },
    step(deltaS, eye, inWay, isRoadThere): void {
      isRoad = isRoadThere;
      flow.step(deltaS, inWay);
      let wheels = 0;
      cars.forEach((car, n) => {
        const slot = slots[n];
        if (slot === undefined) return;
        if (!isDrawn(car)) {
          for (const id of [slot.paint, slot.trim, slot.brake]) hide(body, id);
          hide(glass, slot.shade);
          return;
        }
        const kind = car.kind as Kind;
        const id = ids[kind];
        if (slot.look !== car.look) {
          slot.look = car.look;
          body.setColorAt(slot.paint, paintOf(kind, car.look));
        }
        const awayM = Math.hypot(car.x - eye.x, car.y - eye.y, car.z - eye.z);
        turn.set(car.pitchRad, car.headingRad, 0);
        chassis.makeRotationFromEuler(turn).setPosition(car.x, car.y, car.z);
        const left = Math.min(car.at, FLOW_LONG_M - car.at) / FADE_M;
        if (left < 1) chassis.scale(size.setScalar(Math.max(0.01, left)));
        const isWhole = awayM < WHOLE_M && wheels < WHEELED;
        const isPlain = awayM < PLAIN_M;
        show(body, slot.paint, isWhole ? id.paint : isPlain ? id.farPaint : id.dotPaint, chassis);
        show(body, slot.trim, isWhole ? id.trim : isPlain ? id.farTrim : id.dotTrim, chassis);
        if (car.accelMps2 < -0.7 && awayM < 320) show(body, slot.brake, id.brake, chassis);
        else hide(body, slot.brake);
        if (awayM < SHADE_M) {
          const spec = VEHICLES[kind];
          local.makeScale(spec.widthM + 0.08, 1, spec.lengthM + 0.06).setPosition(0, 0.035, 0);
          show(glass, slot.shade, 0, matrix.multiplyMatrices(chassis, local));
        } else hide(glass, slot.shade);
        if (!isWhole) return;
        const close = wheeled[wheels];
        wheels += 1;
        if (close === undefined) return;
        drawWheels(car, close.wheels);
        if (id.glass === null) hide(glass, close.glass);
        else show(glass, close.glass, id.glass, chassis);
      });
      for (let n = wheels; n < WHEELED; n += 1) {
        const close = wheeled[n];
        if (close === undefined) continue;
        for (const id of close.wheels) hide(body, id);
        hide(glass, close.glass);
      }
    },
    collectMovers(x, z, radiusM, y, out): void {
      for (const blocker of blockers.values()) spare.push(blocker);
      blockers.clear();
      for (const car of cars) {
        if (!isDrawn(car)) continue;
        const reach = radiusM + VEHICLES[car.kind].lengthM / 2;
        if (Math.abs(car.x - x) > reach || Math.abs(car.z - z) > reach) continue;
        // From the bridge they are below, however tall.
        if (y > car.y + VEHICLES[car.kind].heightM + 0.5) continue;
        const blocker = spare.pop() ?? createMovingBlocker();
        blockers.set(car, blocker);
        placeBlocker(blocker, { x: car.x, y: car.y, z: car.z, headingRad: car.headingRad, spec: VEHICLES[car.kind] }); // prettier-ignore
        blocker.goes ??= { x: 0, z: 0 };
        blocker.goes.x = Math.sin(car.headingRad) * car.mps;
        blocker.goes.z = Math.cos(car.headingRad) * car.mps;
        out.push(blocker);
      }
    },
    hitting(x, y, z, bodyM): HitBy | null {
      for (const car of cars) {
        if (Math.abs(car.x - x) > 7 || Math.abs(car.z - z) > 7) continue;
        const spec = VEHICLES[car.kind];
        if (!isDrawn(car) || car.mps < 2 || y > car.y + spec.heightM || y < car.y - 2) continue;
        theirs.x = car.x;
        theirs.z = car.z;
        theirs.headingRad = car.headingRad;
        theirs.halfWidthM = spec.widthM / 2;
        theirs.halfLengthM = spec.lengthM / 2;
        gapToPoint(theirs, x, z, touch);
        if (touch.gapM > bodyM) continue;
        const facing = Math.sin(car.headingRad) * touch.nx + Math.cos(car.headingRad) * touch.nz;
        if (facing > 0.4) return { mps: car.mps };
      }
      return null;
    },
  };
}
