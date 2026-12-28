/** The box on a courier's back. One draw call, and gone with the last delivery. */

import { BoxGeometry, BufferAttribute, Color, Mesh } from 'three';

import type { MaterialRegistry } from '../render/materials.js';
import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';

const ID = 'career-parcel';
const CARDBOARD = 0xb98a55;
const TAPE = 0xe0c896;
/** Off the ground and behind the spine of somebody standing up. */
const UP_M = 1.22;
const BEHIND_M = 0.32;
/** A box half empty is a smaller box. */
const SMALLEST = 0.7;

export interface CourierParcel {
  /** `share` is how much of the round is still in it, `0`-`1`. */
  update(frame: WorldFrame, share: number, isIndoors: boolean): void;
  dispose(): void;
}

function buildParcel(materials: MaterialRegistry): Mesh<BoxGeometry> {
  const geometry = new BoxGeometry(0.46, 0.42, 0.3);
  const count = geometry.getAttribute('position').count;
  const colours = new Float32Array(count * 3);
  const colour = new Color();
  for (let i = 0; i < count; i += 1) {
    // Four corners to a side, in the order +x, -x, +y, -y, +z, -z. The lid is the taped one.
    colour.setHex(Math.floor(i / 4) === 2 ? TAPE : CARDBOARD).toArray(colours, i * 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  return new Mesh(geometry, materials.get('landmarks'));
}

/**
 * See `WorldLayer.standIns`. The landmarks are one batch, and a mesh of its own on the same
 * material is another shader: without this the first round began with a wait for it.
 */
export function parcelStandIn(materials: MaterialRegistry): Mesh {
  return buildParcel(materials);
}

export function createCourierParcel(host: WorldHost): CourierParcel {
  const mesh = buildParcel(host.materials);
  mesh.visible = false;
  host.budget.addMergedStatic(ID, mesh, 'what a courier carries');

  return {
    update({ player, ride, held, detached }, share, isIndoors): void {
      // On the back seat in a car, where nobody would see it.
      const isInCar = player.mode !== 'onFoot' && ride?.kind !== 'bike';
      mesh.visible = share > 0 && player.alive && !isInCar && !isIndoors && !detached;
      if (!mesh.visible || held) return;
      const at = ride?.kind === 'bike' ? ride : player;
      mesh.position.set(
        at.x - Math.sin(at.headingRad) * BEHIND_M,
        at.y + UP_M,
        at.z - Math.cos(at.headingRad) * BEHIND_M,
      );
      mesh.rotation.y = at.headingRad;
      mesh.scale.setScalar(SMALLEST + (1 - SMALLEST) * share);
    },
    dispose(): void {
      host.budget.remove(ID);
      mesh.geometry.dispose();
    },
  };
}
