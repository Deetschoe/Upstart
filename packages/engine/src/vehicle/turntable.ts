/**
 * Pictures of the vehicles in the adverts, from every side: the same bodies as in the street,
 * drawn on a sheet of the phone by hand, so the game's own renderer has nothing to do with it.
 */

import { Color, Vector4, type BufferGeometry } from 'three';

import { coatOf } from '../traffic/fleet-view.js';
import { STREET_SADDLE } from '../traffic/handling.js';
import type { Shape } from '../traffic/shape.js';
import type { TrafficShapes } from '../traffic/vehicle-shapes.js';
import { VEHICLES } from '../traffic/vehicles.js';
import type { UsedModel } from './used-models.js';
import { usedShape } from './used-shapes.js';

/** For each triangle: three corners, where it faces, and its colour. */
const EACH = 15;
/** How far the eye is, in lengths of the vehicle. Nearer makes noses. */
const EYE_LENGTHS = 2.7;
const LIFT_RAD = 0.24;
/** What is seen through the windows, which here is nothing. */
const PANE: Rgb = [0.035, 0.055, 0.07];
/** Lamps are as bright as they are, wherever the light comes from. */
const LAMP_LIT = 1.15;

type Rgb = readonly [number, number, number];
type Place = (x: number, y: number, z: number) => Rgb;

export interface Turntable {
  /** Seen from here, `0` from in front of it. Clears what was there. */
  draw(canvas: HTMLCanvasElement, turnRad: number): void;
}

function readShape(shape: Shape, tint: Rgb | 'pane', place: Place, into: number[]): void {
  const geometry: BufferGeometry = shape.build();
  const at = geometry.getAttribute('position');
  const colour = geometry.getAttribute('color');
  const lamp = geometry.getAttribute('lamp');
  const [ox, oy, oz] = place(0, 0, 0);
  for (let i = 0; i + 2 < at.count; i += 3) {
    let [nx, ny, nz] = [0, 0, 0];
    const normals = geometry.getAttribute('normal');
    for (let k = 0; k < 3; k += 1) {
      into.push(...place(at.getX(i + k), at.getY(i + k), at.getZ(i + k)));
      const [ax, ay, az] = place(normals.getX(i + k), normals.getY(i + k), normals.getZ(i + k));
      nx += ax - ox;
      ny += ay - oy;
      nz += az - oz;
    }
    const long = Math.hypot(nx, ny, nz) || 1;
    const isLit = lamp.getX(i) !== 0;
    const by: Rgb = tint === 'pane' ? PANE : tint;
    const own: Rgb = tint === 'pane' ? [1, 1, 1] : [colour.getX(i), colour.getY(i), colour.getZ(i)];
    into.push(isLit ? 0 : nx / long, isLit ? 0 : ny / long, isLit ? 0 : nz / long);
    into.push(own[0] * by[0], own[1] * by[1], own[2] * by[2]);
  }
}

const here: Place = (x, y, z) => [x, y, z];

function trianglesOf(model: UsedModel, shapes: TrafficShapes): Float32Array {
  const { kind, look } = model;
  const spec = VEHICLES[kind];
  const body = shapes.vehicles[kind];
  const empty = shapes.vacant[kind];
  const list: number[] = [];
  const coat = new Vector4();
  const tintOf = (part: 'paint' | 'trim'): Rgb => {
    const { x, y, z, w } = coatOf(kind, look, part, coat);
    // Dust, which the renderer gives them with a shader.
    const grey = (1 - w) * 0.28;
    return [
      x * (1 - grey) + 0.2 * grey,
      y * (1 - grey) + 0.18 * grey,
      z * (1 - grey) + 0.15 * grey,
    ];
  };
  const paint = empty === undefined ? body.paint : empty.paint;
  if (paint !== null) readShape(paint, tintOf('paint'), here, list);
  readShape(empty?.trim ?? body.trim, tintOf('trim'), here, list);
  const extras = usedShape(model.id);
  if (extras.triangles > 0) readShape(extras, [1, 1, 1], here, list);
  if (body.glass !== null) readShape(body.glass, 'pane', here, list);

  const r = spec.wheelRadiusM;
  const front = spec.lengthM / 2 - spec.noseM;
  const axles = [front, front - spec.wheelBaseM];
  if (kind === 'cyclist') {
    const frame = tintOf('trim');
    for (const z of axles) {
      readShape(shapes.hoop, [1, 1, 1], (x, y, dz) => [x * r, y * r + r, dz * r + z], list);
    }
    const { crank, pedalX } = STREET_SADDLE.fit;
    readShape(shapes.cranks, frame, (x, y, z) => [x, y + crank.y, z + crank.z], list);
    for (const way of [1, -1]) {
      const [px, pz] = [(pedalX + 0.01) * way, crank.z + crank.longM * way];
      readShape(shapes.pedal, [1, 1, 1], (x, y, z) => [x + px, y + crank.y, z + pz], list);
    }
  } else {
    for (const z of axles) {
      for (const side of [1, -1]) {
        const off = side * (spec.widthM / 2 - 0.012);
        const wheel: Place = (x, y, dz) => [x * r * side + off, y * r + r, dz * r * side + z];
        readShape(shapes.wheel, [1, 1, 1], wheel, list);
      }
    }
  }
  return Float32Array.from(list);
}

/** Linear light to what a canvas is painted in. */
const SRGB = Uint8ClampedArray.from({ length: 1024 }, (_, i) =>
  Math.round(new Color().setRGB(i / 1023, 0, 0).convertLinearToSRGB().r * 255),
);
const toByte = (light: number): number => SRGB[Math.min(1023, Math.floor(light * 1023))] ?? 0;

export function createTurntable(model: UsedModel, shapes: TrafficShapes): Turntable {
  const triangles = trianglesOf(model, shapes);
  const { lengthM, heightM } = VEHICLES[model.kind];
  const count = triangles.length / EACH;
  let tall = heightM;
  let wide = 0;
  for (let i = 0; i < count; i += 1) {
    for (let k = 0; k < 9; k += 3) {
      const x = triangles[i * EACH + k] ?? 0;
      const y = triangles[i * EACH + k + 1] ?? 0;
      const z = triangles[i * EACH + k + 2] ?? 0;
      tall = Math.max(tall, y);
      wide = Math.max(wide, Math.hypot(x, z));
    }
  }
  const eyeM = Math.max(lengthM, 2.4) * EYE_LENGTHS;
  let depth = new Float32Array(0);

  return {
    draw(canvas, turnRad): void {
      const { width, height } = canvas;
      const context = canvas.getContext('2d');
      if (context === null || width === 0 || height === 0) return;
      context.clearRect(0, 0, width, height);
      const [sinT, cosT, sinL, cosL] = [
        Math.sin(turnRad),
        Math.cos(turnRad),
        Math.sin(LIFT_RAD),
        Math.cos(LIFT_RAD),
      ];
      const scale = Math.min((width * 0.47) / wide, (height * 0.82) / (tall + wide * sinL * 0.8));
      const middleY = tall * 0.44;
      const [midX, midY] = [width / 2, height * 0.52];

      // Its shade on the floor, the same from everywhere.
      const groundY = midY + middleY * cosL * scale;
      context.save();
      context.translate(midX, groundY);
      context.scale(1, 0.3);
      const shade = context.createRadialGradient(0, 0, wide * scale * 0.2, 0, 0, wide * scale);
      shade.addColorStop(0, 'rgba(20,23,31,.38)');
      shade.addColorStop(1, 'rgba(20,23,31,0)');
      context.fillStyle = shade;
      context.fillRect(-width, -height * 2, width * 2, height * 4);
      context.restore();

      const image = context.getImageData(0, 0, width, height);
      const pixels = image.data;
      if (depth.length !== width * height) depth = new Float32Array(width * height);
      depth.fill(0);

      const px = [0, 0, 0];
      const py = [0, 0, 0];
      const pw = [0, 0, 0];
      for (let i = 0; i < count; i += 1) {
        const from = i * EACH;
        for (let k = 0; k < 3; k += 1) {
          const x = triangles[from + k * 3] ?? 0;
          const y = (triangles[from + k * 3 + 1] ?? 0) - middleY;
          const z = triangles[from + k * 3 + 2] ?? 0;
          // Before the camera, which turns round it: right, up and towards.
          const right = x * cosT - z * sinT;
          const near = x * sinT + z * cosT;
          const up = y * cosL - near * sinL;
          const towards = near * cosL + y * sinL;
          const w = eyeM / (eyeM - towards);
          px[k] = midX + right * scale * w;
          py[k] = midY - up * scale * w;
          pw[k] = w;
        }
        const [ax = 0, bx = 0, cx = 0] = px;
        const [ay = 0, by = 0, cy = 0] = py;
        const [aw = 0, bw = 0, cw = 0] = pw;
        const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        if (Math.abs(area) < 1e-6) continue;

        const nx = triangles[from + 9] ?? 0;
        const ny = triangles[from + 10] ?? 0;
        const nz = triangles[from + 11] ?? 0;
        let light = LAMP_LIT;
        if (nx !== 0 || ny !== 0 || nz !== 0) {
          // The sun is over the shoulder of whoever looks, and the sky is everywhere.
          const facing = nx * sinT + nz * cosT;
          const side = nx * cosT - nz * sinT;
          light = 0.5 + ny * 0.24 + Math.max(0, facing * 0.52 + ny * 0.5 - side * 0.38) * 0.72;
        }
        const red = toByte(light * (triangles[from + 12] ?? 0));
        const green = toByte(light * (triangles[from + 13] ?? 0));
        const blue = toByte(light * (triangles[from + 14] ?? 0));

        const left = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
        const last = Math.min(width - 1, Math.ceil(Math.max(ax, bx, cx)));
        const top = Math.max(0, Math.floor(Math.min(ay, by, cy)));
        const bottom = Math.min(height - 1, Math.ceil(Math.max(ay, by, cy)));
        for (let y = top; y <= bottom; y += 1) {
          for (let x = left; x <= last; x += 1) {
            const [sx, sy] = [x + 0.5, y + 0.5];
            const u = ((bx - sx) * (cy - sy) - (by - sy) * (cx - sx)) / area;
            const v = ((cx - sx) * (ay - sy) - (cy - sy) * (ax - sx)) / area;
            const t = 1 - u - v;
            if (u < 0 || v < 0 || t < 0) continue;
            const w = u * aw + v * bw + t * cw;
            const at = y * width + x;
            if (w <= (depth[at] ?? 0)) continue;
            depth[at] = w;
            pixels[at * 4] = red;
            pixels[at * 4 + 1] = green;
            pixels[at * 4 + 2] = blue;
            pixels[at * 4 + 3] = 255;
          }
        }
      }
      context.putImageData(image, 0, 0);
    },
  };
}
