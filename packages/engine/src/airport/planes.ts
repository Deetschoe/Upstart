/**
 * The planes themselves: one drawing in the colours of each airline, set down wherever the
 * timetable has it, at a gate, behind a tug, on a taxiway or over the bay.
 */

import { InstancedMesh, Object3D, type Mesh } from 'three';

import type { Mixer, Sound } from '../audio/mixer.js';
import type { MaterialRegistry } from '../render/materials.js';
import type { SceneBudget } from '../render/scene-budget.js';

import { AIRLINES, SERVICES, type Airline, type AirlineId } from './flights.js';
import { AIRPORT_Y } from './land.js';
import { planeNow, type OnTheWay, type Turn } from './movements.js';
import { Shape, SKIN } from './shape.js';
import { writeOn } from './signs.js';
import { APRON_LIFT } from './site.js';

/** From the middle of a plane forward to its front door, where the bridge ends. */
const DOOR_FORWARD_M = 10.2;
const HEAR_M = 1500;

/** Nose towards +z, wheels on the ground at the origin. About 800 triangles. */
export function drawPlane(shape: Shape, by: Airline): void {
  const white = 0xf3f4f5;
  const main = by.main;
  const rings: readonly (readonly [number, number, number])[] = [
    [17, 0.15, 3], [16, 1, 3.1], [14.2, 1.7, 3.3], [11.5, 2, 3.5], [-8, 2, 3.5], [-13, 1.3, 4], [-17, 0.35, 4.6],
  ]; // prettier-ignore
  const sides = 12;
  const at = (
    ring: readonly [number, number, number],
    n: number,
  ): readonly [number, number, number] => {
    const angle = (n / sides) * Math.PI * 2;
    return [Math.sin(angle) * ring[1], ring[2] + Math.cos(angle) * ring[1], ring[0]];
  };
  for (let n = 0; n + 1 < rings.length; n += 1) {
    const front = rings[n];
    const back = rings[n + 1];
    if (front === undefined || back === undefined) continue;
    for (let k = 0; k < sides; k += 1) {
      const belly = k >= 4 && k < 8;
      shape.quad(
        at(front, k),
        at(front, k + 1),
        at(back, k + 1),
        at(back, k),
        belly ? 0xb9c4c8 : white,
      );
    }
  }
  // Windscreen and the row of windows nobody is behind.
  for (const side of [-1, 1]) {
    shape.box(side * 0.62, 4.02, 14.6, 1, 0.5, 0.9, 0x23343c);
    for (let z = -10; z < 11; z += 1.5)
      shape.box(side * 1.97, 3.7, z, 0.1, 0.42, 0.5, 0x86c3cc, SKIN.sign);
    const wing: readonly (readonly [number, number, number])[] = [[1.6, 2.6, 4.4], [15.5, 3.9, -5.6], [15.5, 3.9, -7.4], [1.6, 2.6, -2.6]]; // prettier-ignore
    const tail: readonly (readonly [number, number, number])[] = [[0.4, 4.6, -12.6], [6, 5, -16], [6, 5, -17.2], [0.4, 4.6, -16]]; // prettier-ignore
    for (const [plate, thick] of [
      [wing, 0.35],
      [tail, 0.2],
    ] as const) {
      const [p, q, r, s] = plate.map(([x, y, z]) => [x * side, y, z] as const);
      if (p === undefined || q === undefined || r === undefined || s === undefined) continue;
      const down = (v: readonly [number, number, number]): readonly [number, number, number] => [
        v[0],
        v[1] - thick,
        v[2],
      ];
      const lid = (a: typeof p, b: typeof p, c: typeof p, d: typeof p, hex: number): void => {
        if (side > 0) shape.quad(a, b, c, d, hex);
        else shape.quad(d, c, b, a, hex);
      };
      lid(p, q, r, s, 0xd8dee0);
      lid(down(s), down(r), down(q), down(p), 0x9aa6ab);
      lid(down(p), down(q), q, p, 0xe9edee);
      lid(down(r), down(s), s, r, 0xb9c4c8);
      lid(down(q), down(r), r, q, main);
    }
    // Engines, hung ahead of the wing.
    for (let k = 0; k < 8; k += 1) {
      const from = (k / 8) * Math.PI * 2;
      const to = ((k + 1) / 8) * Math.PI * 2;
      const x = side * 5.6;
      const ring = (angle: number, z: number, r: number): readonly [number, number, number] => [
        x + Math.sin(angle) * r,
        1.9 + Math.cos(angle) * r,
        z,
      ];
      shape.quad(
        ring(from, 3.6, 0.95),
        ring(to, 3.6, 0.95),
        ring(to, 0.2, 0.7),
        ring(from, 0.2, 0.7),
        main,
      );
      shape.tri([x, 1.9, 3.3], ring(to, 3.6, 0.95), ring(from, 3.6, 0.95), 0x23282e);
      shape.tri([x, 1.9, 0], ring(from, 0.2, 0.7), ring(to, 0.2, 0.7), 0x23282e);
    }
    shape.box(side * 2.6, 0, -1.4, 0.5, 1.1, 1.1, 0x23282e);
    shape.box(side * 2.6, 1, -1.4, 0.25, 1.6, 0.25, 0x9aa3a8);
    writeOn(
      shape,
      by.name.split(' ')[0]?.toUpperCase() ?? '',
      side * 2.04,
      4.15,
      6,
      0.95,
      side * (Math.PI / 2),
      0x1f4f63,
      SKIN.sign,
    );
  }
  shape.box(0, 0, 12.6, 0.4, 0.9, 0.9, 0x23282e);
  shape.box(0, 0.8, 12.6, 0.2, 1.4, 0.2, 0x9aa3a8);
  // The fin, and the cloud on it.
  const fin = (x: number): readonly (readonly [number, number, number])[] => [[x, 5, -11.4], [x, 10.6, -16], [x, 10.6, -18], [x, 4.8, -16.8]]; // prettier-ignore
  const [a, b, c, d] = fin(0.16);
  const [e, f, g, h] = fin(-0.16);
  if (a && b && c && d && e && f && g && h) {
    shape.quad(a, d, c, b, main);
    shape.quad(e, f, g, h, main);
    shape.quad(a, b, f, e, white);
    shape.quad(c, d, h, g, white);
    shape.quad(b, c, g, f, white);
  }
  // Every line has the same shape on its fin in its own colour, big enough to tell from the hall.
  for (const side of [-1, 1]) {
    shape.box(side * 0.2, 8.1, -15.2, 0.08, 1.5, 1.5, by.accent, SKIN.sign, 0, true);
    shape.box(side * 0.2, 6.9, -14.2, 0.08, 0.9, 1.7, by.accent, SKIN.sign, 0, true);
    shape.box(side * 1.98, 3.15, 1.5, 0.09, 0.16, 24, by.accent);
  }
  // The front door on the left, open, with the light on inside.
  shape.box(1.72, 2.62, DOOR_FORWARD_M, 0.5, 1.95, 1.05, 0xffe9bf, SKIN.sign, 0, true);
}

/** Hands every corner on to another shape, turned and moved. */
export class Placed extends Shape {
  private readonly c: number;
  private readonly s: number;

  constructor(
    private readonly on: Shape,
    private readonly x: number,
    private readonly y: number,
    private readonly z: number,
    heading: number,
  ) {
    super(0, 0, 0);
    this.c = Math.cos(heading);
    this.s = Math.sin(heading);
  }

  override corner(x: number, y: number, z: number, hex: number, skin: number): void {
    this.on.corner(
      this.x + x * this.c + z * this.s,
      this.y + y,
      this.z - x * this.s + z * this.c,
      hex,
      skin,
    );
  }
}

const LIGHT_RED = 0xff4a3c;
/** On for a tenth of a second in every one and a half. */
const FLASH_S = 1.4;

export interface Planes {
  readonly meshes: readonly Mesh[];
  /** They only fly while somebody is near enough to see or hear it. */
  update(turns: readonly Turn[], elapsedS: number, x: number, z: number, isSeen: boolean): void;
  dispose(): void;
}

export function createPlanes(
  budget: SceneBudget,
  materials: MaterialRegistry,
  mixer: Mixer,
): Planes {
  const fleets = new Map<AirlineId, InstancedMesh>();
  const add = (id: string, shape: Shape, count: number, note: string): InstancedMesh => {
    const mesh = new InstancedMesh(shape.geometry(), materials.get('buildings'), count);
    mesh.name = id;
    // They leave any fixed bounds.
    mesh.frustumCulled = false;
    return budget.addInstanced(id, mesh, note);
  };
  for (const by of Object.values(AIRLINES)) {
    const count = SERVICES.filter((one) => one.airline === by).length;
    const shape = new Shape(0, 0, 0);
    drawPlane(shape, by);
    const mesh = add(`airport-planes-${by.id}`, shape, count, `the planes of ${by.name}`);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    fleets.set(by.id, mesh);
  }
  // Whoever has engines running shows it, on the back and under the belly.
  const lamps = new Shape(0, 0, 0);
  lamps.box(0, 5.5, -1, 0.3, 0.26, 0.3, LIGHT_RED, SKIN.sign, 0, true);
  lamps.box(0, 1.3, -1, 0.3, 0.26, 0.3, LIGHT_RED, SKIN.sign, 0, true);
  for (const side of [-1, 1]) {
    lamps.box(
      side * 15.6,
      3.7,
      -6,
      0.3,
      0.2,
      0.5,
      side > 0 ? LIGHT_RED : 0x3ce07a,
      SKIN.sign,
      0,
      true,
    );
  }
  const beacons = add(
    'airport-plane-lights',
    lamps,
    SERVICES.length,
    'the lights on moving planes',
  );
  const meshes = Object.freeze([...fleets.values(), beacons]);
  const pose = new Object3D();
  pose.rotation.order = 'YXZ';
  let sound: Sound | null = null;

  function hush(): void {
    sound?.stop();
    sound = null;
  }

  function put(mesh: InstancedMesh, at: OnTheWay): void {
    pose.position.set(at.x, AIRPORT_Y + APRON_LIFT + (at.loud > 0.2 ? 0.08 : 0) + at.up, at.z);
    pose.rotation.set(-at.pitchRad, at.headingRad, 0);
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count, pose.matrix);
    mesh.count += 1;
  }

  return {
    meshes,
    update(turns, elapsedS, x, z, isSeen) {
      for (const mesh of meshes) mesh.visible = isSeen;
      if (!isSeen) {
        hush();
        return;
      }
      for (const mesh of meshes) mesh.count = 0;
      let loudest = 0;
      let effort = 0;
      turns.forEach((turn, n) => {
        const at = planeNow(turn);
        const mesh = fleets.get(turn.service.airline.id);
        if (at === null || mesh === undefined) return;
        put(mesh, at);
        if (turn.stage === 'stand') return;
        if ((elapsedS + n * 0.31) % FLASH_S < FLASH_S / 2) put(beacons, at);
        const away = Math.hypot(at.x - x, at.z - z, at.up);
        const loud = Math.max(0, 1 - away / HEAR_M) ** 2 * at.loud * 0.5;
        if (loud > loudest) [loudest, effort] = [loud, at.loud];
      });
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
      if (loudest > 0.004) {
        sound ??= mixer.cueLoop('planeRumble', { strength: 0 });
        sound?.setGain(Math.min(1, loudest * 2));
        sound?.setRate(0.5 + effort * 0.4);
      } else hush();
    },
    dispose() {
      hush();
      for (const mesh of [...fleets.values(), beacons]) {
        budget.remove(mesh.name);
        mesh.dispose();
        mesh.geometry.dispose();
      }
    },
  };
}
