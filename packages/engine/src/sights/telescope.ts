/** A coin telescope from the inside: a coin drops, a round picture opens, and it is all much nearer. */

import type { PerspectiveCamera } from 'three';

import type { WorldHost } from '../runtime/world-layer.js';
import type { Step } from './scene.js';
import { playSound, sound } from './sounds.js';

const NARROW = 13;

const coin = (): Float32Array =>
  sound('telescope-coin', 0.5, () => (t) => {
    const ring = (from: number, pitch: number, dies: number): number =>
      t < from ? 0 : Math.sin((t - from) * 2 * Math.PI * pitch) * Math.exp(-(t - from) * dies);
    return ring(0, 3100, 40) * 0.35 + ring(0.09, 2300, 45) * 0.3 + ring(0.24, 240, 34) * 0.55;
  });

export interface Telescope {
  readonly isOn: boolean;
  /** `narrow` is how much of the world is in it, in degrees. */
  start(x: number, y: number, z: number, headingRad: number, downM: number, narrow?: number): void;
  step(now: Readonly<Step>): void;
  stop(): void;
}

/** Holds the camera at the eyepiece. He turns it as he turns his head, only a third as fast. */
export function createTelescope(host: Pick<WorldHost, 'mixer' | 'container'>): Telescope {
  let ring: HTMLElement | null = null;
  let camera: PerspectiveCamera | null = null;
  let fovBefore = 0;
  let from = { x: 0, y: 0, z: 0, headingRad: 0, downM: 0, narrow: NARROW };
  let turned = 0;
  let last: number | null = null;
  let atS = 0;
  const stop = (): void => {
    ring?.remove();
    ring = null;
    if (camera !== null) {
      camera.fov = fovBefore;
      camera.updateProjectionMatrix();
    }
    camera = null;
  };
  return {
    get isOn() {
      return ring !== null;
    },
    start(x, y, z, headingRad, downM, narrow = NARROW): void {
      if (ring !== null) return;
      from = { x, y, z, headingRad, downM, narrow };
      turned = 0;
      last = null;
      atS = 0;
      playSound(host.mixer, coin(), 0.5);
      ring = document.createElement('div');
      ring.style.cssText =
        'position:absolute;inset:0;z-index:4;pointer-events:none;opacity:0;transition:opacity .25s;' +
        'background:radial-gradient(circle at 50% 50%,transparent 0 43vmin,rgba(8,10,12,.55) 44.5vmin,#07090b 46.5vmin)';
      host.container.append(ring);
      const shown = ring;
      requestAnimationFrame(() => {
        shown.style.opacity = '1';
      });
    },
    step(now): void {
      if (ring === null) return;
      if (camera === null) {
        camera = now.camera;
        fovBefore = camera.fov;
      }
      atS += now.deltaS;
      // The runtime has just turned the camera behind the player: what it turned by is taken over.
      const { x: qx, y: qy, z: qz, w: qw } = camera.quaternion;
      const aimX = -2 * (qx * qz + qw * qy);
      const aimZ = -(1 - 2 * (qx * qx + qy * qy));
      const aim = Math.atan2(aimX, aimZ);
      if (last !== null) {
        const by = Math.atan2(Math.sin(aim - last), Math.cos(aim - last));
        turned = Math.min(0.95, Math.max(-0.95, turned + by * 0.34));
      }
      last = aim;
      const heading = from.headingRad + turned;
      const sway = Math.sin(atS * 0.9) * 0.0009;
      camera.position.set(from.x, from.y, from.z);
      camera.lookAt(
        from.x + Math.sin(heading) * 100,
        from.y - from.downM + sway * 100,
        from.z + Math.cos(heading) * 100,
      );
      const eased = 1 - Math.max(0, 1 - atS / 0.7) ** 3;
      camera.fov = fovBefore + (from.narrow - fovBefore) * eased;
      camera.updateProjectionMatrix();
    },
    stop,
  };
}
