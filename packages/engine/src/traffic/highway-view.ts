/**
 * Draws the cars on the highway that are too far off to be driven, see `highway.ts`.
 *
 * Out to {@link SHAPE_M} they are the very shapes `fleet-view.ts` draws from sixty metres on, in
 * the same paint, so that nobody can see one being handed over. Beyond that a car is a few pixels
 * and a couple of boxes. At night most of what one sees of either is its lamps, and those are
 * drawn larger the further off they are: smaller than a pixel they would only flicker.
 */

import {
  BatchedMesh,
  Color,
  DynamicDrawUsage,
  Euler,
  InstancedMesh,
  Matrix4,
  Vector3,
  Vector4,
  type Material,
} from 'three';

import { FINISH } from '../render/car-finish.js';
import { forgetBatch } from '../render/let-go.js';
import type { SceneBudget } from '../render/scene-budget.js';
import { coatOf, tintOf } from './fleet-view.js';
import type { FlowCar, HighwayFlow } from './highway.js';
import { Shape } from './shape.js';
import type { TrafficShapes } from './vehicle-shapes.js';
import { VEHICLES, VEHICLE_KINDS, type VehicleKind } from './vehicles.js';

/** Something the size of a bus is still something to look at where a car is a dot. */
const SHAPE_M = 210;
const BIG_SHAPE_M = 420;
const BIG_M = 6;
const MOST_SHAPES = 200;
const MOST_FAR = 760;
/** One at the front and one at the back. */
const MOST_LAMPS = MOST_FAR * 2;

/** From here the lamps are drawn over the car's own, and by here at their full size. */
const LAMP_FROM_M = 80;
const LAMP_FULL_M = 160;
/** Of the distance: two pixels, more or less. */
const LAMP_SIZE = 0.0022;
/** From the shore one looks up at the deck, and its edge would cover them: they stand over it. */
const LAMP_LIFT = 0.0011;
const LAMP_LIFT_M = 1.5;
const LAMP_WIDE_M = 1.35;
const LAMP_HIGH_M = 0.16;
const LAMP_Y_M = 0.72;
const DUSK = 0.04;

const WHITE = new Color(0xffffff);
const PANE = new Color(0x2a323b);
const HEAD = new Color(2.5, 2.3, 1.9);
const TAIL = new Color(2.2, 0.16, 0.08);

export interface HighwayView {
  update(
    flow: HighwayFlow | null,
    camera: { readonly x: number; readonly y: number; readonly z: number },
    sees: (x: number, y: number, z: number, radiusM: number) => boolean,
    /** 0 by day and 1 at night. */
    night: number,
  ): void;
  dispose(): void;
}

/** A car a metre long, wide and high. */
export function farCar(): Shape {
  const shape = new Shape((colour) => (colour === PANE ? FINISH.pane : FINISH.paint));
  shape.around([0, 0.4, 0]);
  shape.box([0, 0.4, 0], [1, 0.44, 1], WHITE);
  shape.around([0, 0.7, -0.04]);
  const [front, back, roofFront, roofBack] = [0.24, -0.4, 0.08, -0.28];
  const [low, high, wide, narrow] = [0.62, 1, 0.46, 0.38];
  for (const side of [-1, 1]) {
    shape.face(
      [
        [wide * side, low, back],
        [wide * side, low, front],
        [narrow * side, high, roofFront],
        [narrow * side, high, roofBack],
      ],
      PANE,
    );
  }
  for (const [z, roof] of [
    [front, roofFront],
    [back, roofBack],
  ] as const) {
    shape.face(
      [
        [-wide, low, z],
        [wide, low, z],
        [narrow, high, roof],
        [-narrow, high, roof],
      ],
      PANE,
    );
  }
  shape.face(
    [
      [-narrow, high, roofBack],
      [narrow, high, roofBack],
      [narrow, high, roofFront],
      [-narrow, high, roofFront],
    ],
    WHITE,
  );
  return shape;
}

export function createHighwayView(
  budget: SceneBudget,
  material: Material,
  shapes: TrafficShapes,
): HighwayView {
  const from: Shape[] = [];
  const ids = {} as Record<VehicleKind, readonly [paint: number, trim: number]>;
  for (const kind of VEHICLE_KINDS) {
    const { farPaint, farTrim } = shapes.vehicles[kind];
    ids[kind] = [from.push(farPaint) - 1, from.push(farTrim) - 1];
  }
  const corners = from.reduce((sum, shape) => sum + shape.triangles * 3, 0);
  const middle = new BatchedMesh(MOST_SHAPES * 2, corners, 1, material);
  middle.name = 'highway-cars';
  middle.frustumCulled = false;
  middle.perObjectFrustumCulled = false;
  middle.sortObjects = false;
  for (const shape of from) {
    const geometry = shape.build(true);
    middle.addGeometry(geometry);
    geometry.dispose();
  }
  forgetBatch(middle);
  const matrix = new Matrix4();
  const slots = Array.from({ length: MOST_SHAPES }, () => {
    const [paint, trim] = [middle.addInstance(0), middle.addInstance(0)];
    for (const id of [paint, trim]) {
      middle.setMatrixAt(id, matrix);
      middle.setColorAt(id, WHITE);
      middle.setVisibleAt(id, false);
    }
    return { paint, trim, wearing: -1 };
  });

  const instanced = (name: string, shape: Shape, most: number): InstancedMesh => {
    const mesh = new InstancedMesh(shape.build(true), material, most);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.setColorAt(0, WHITE);
    mesh.instanceColor?.setUsage(DynamicDrawUsage);
    mesh.visible = false;
    return mesh;
  };
  const far = instanced('highway-far-cars', farCar(), MOST_FAR);
  const lamps = instanced(
    'highway-lamps',
    new Shape().around([0, 0, 0]).box([0, 0, 0], [1, 1, 1], WHITE, 1),
    MOST_LAMPS,
  );
  budget.addBatched(
    'highway-cars',
    middle,
    { triangles: 60 * 130, instances: MOST_SHAPES * 2 },
    'cars on the bridge from a hundred metres on, as the traffic draws its own there',
  );
  budget.addInstanced('highway-far-cars', far, 'cars on the bridge from the shore');
  budget.addInstanced('highway-lamps', lamps, 'their lamps, after dark');

  const turn = new Euler(0, 0, 0, 'YXZ');
  const size = new Vector3();
  const coat = new Vector4();
  const colour = new Color();
  let used = 0;
  let farCount = 0;
  let lampCount = 0;

  function drawShape(car: FlowCar): void {
    const slot = slots[used];
    if (slot === undefined) return;
    used += 1;
    if (slot.wearing !== car.id) {
      slot.wearing = car.id;
      const [paint, trim] = ids[car.kind];
      middle.setGeometryIdAt(slot.paint, paint);
      middle.setGeometryIdAt(slot.trim, trim);
      middle.setColorAt(slot.paint, coatOf(car.kind, car.look, 'paint', coat));
      middle.setColorAt(slot.trim, coatOf(car.kind, car.look, 'trim', coat));
    }
    for (const id of [slot.paint, slot.trim]) {
      middle.setMatrixAt(id, matrix);
      middle.setVisibleAt(id, true);
    }
  }

  function drawLamps(car: FlowCar, awayM: number): void {
    const { lengthM, widthM } = VEHICLES[car.kind];
    const share = Math.min(1, (awayM - LAMP_FROM_M) / (LAMP_FULL_M - LAMP_FROM_M));
    const dotM = awayM * LAMP_SIZE * share;
    const high = Math.max(LAMP_HIGH_M * share, dotM);
    const wide = Math.max(Math.min(LAMP_WIDE_M, widthM * 0.8) * share, dotM);
    const fx = Math.sin(car.headingRad);
    const fz = Math.cos(car.headingRad);
    const rise = -Math.tan(car.pitchRad);
    const lampY = car.y + LAMP_Y_M + (high - LAMP_HIGH_M * share) / 2 + Math.min(LAMP_LIFT_M, awayM * LAMP_LIFT) * share; // prettier-ignore
    for (const way of [1, -1]) {
      if (lampCount >= MOST_LAMPS) return;
      const along = (lengthM / 2) * way;
      matrix
        .makeRotationY(car.headingRad)
        .scale(size.set(wide, high, Math.max(0.06, dotM * 0.8)))
        .setPosition(car.x + fx * along, lampY + rise * along, car.z + fz * along);
      lamps.setMatrixAt(lampCount, matrix);
      lamps.setColorAt(lampCount, way > 0 ? HEAD : TAIL);
      lampCount += 1;
    }
  }

  function send(mesh: InstancedMesh, count: number): void {
    mesh.count = count;
    mesh.visible = count > 0;
    if (count === 0) return;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true;
  }

  return {
    update(flow, camera, sees, night): void {
      const before = used;
      used = 0;
      farCount = 0;
      lampCount = 0;
      flow?.each((car) => {
        if (!sees(car.x, car.y + 1, car.z, 7)) return;
        const awayM = Math.hypot(car.x - camera.x, car.y - camera.y, car.z - camera.z);
        if (night > DUSK && awayM > LAMP_FROM_M) drawLamps(car, awayM);
        if (car.real !== null) return;
        const { lengthM, widthM, heightM } = VEHICLES[car.kind];
        turn.set(car.pitchRad, car.headingRad, 0);
        matrix.makeRotationFromEuler(turn).setPosition(car.x, car.y, car.z);
        if (awayM < (lengthM > BIG_M ? BIG_SHAPE_M : SHAPE_M)) {
          drawShape(car);
        } else if (farCount < MOST_FAR) {
          far.setMatrixAt(farCount, matrix.scale(size.set(widthM, heightM, lengthM)));
          far.setColorAt(farCount, tintOf(car.kind, car.look, colour));
          farCount += 1;
        }
      });
      for (let i = used; i < before; i += 1) {
        const slot = slots[i];
        if (slot === undefined) continue;
        middle.setVisibleAt(slot.paint, false);
        middle.setVisibleAt(slot.trim, false);
      }
      middle.visible = used > 0;
      send(far, farCount);
      send(lamps, lampCount);
    },

    dispose(): void {
      for (const id of ['highway-cars', 'highway-far-cars', 'highway-lamps']) budget.remove(id);
      middle.dispose();
      far.geometry.dispose();
      far.dispose();
      lamps.geometry.dispose();
      lamps.dispose();
    },
  };
}
