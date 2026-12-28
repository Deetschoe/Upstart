/**
 * "Over there": a column of light and a ring on the ground. Which way that is while neither is on
 * screen, the compass says: see `world/waypoint.ts`.
 *
 * One mesh, one draw call, about three hundred triangles. The column is taller than anything
 * built in the Mission, so it shows above the roofs from the next street, and it is
 * depth-tested, so what shows is really behind them.
 *
 * It brings its own material, and a transparent one, which `render/materials.ts` asks for a
 * reason for. A solid sixty-metre pole reads as a building; light has to be seen through. It
 * dodges the sorting problem by being a single object that writes no depth, and it is unlit
 * and outside the fog because its whole job is to be visible from where the fog would hide it.
 */

import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  type PerspectiveCamera,
} from 'three';
import type { SceneBudget } from '../render/scene-budget.js';

export interface Beacon {
  /** Shows the marker standing on `groundY`, or hides it. */
  update(
    at: { readonly x: number; readonly z: number } | null,
    groundY: number,
    camera: PerspectiveCamera,
  ): void;
  dispose(): void;
}

export const BEACON_ID = 'story-beacon';
export const BEACON_HEIGHT_M = 70;
const COLUMN_RADIUS_M = 0.7;
const RING_RADIUS_M = 3.2;
const RING_HEIGHT_M = 1.1;
/** The ring starts below ground, so a sloping street cuts it rather than floating it. */
const RING_SINK_M = 0.5;
const SEGMENTS = 24;
/** Amber: nothing in the city, the sky at noon or the sky at night is this colour. */
const COLOUR = [1, 0.55, 0.08] as const;

/** Far off, the column is widened so it stays a few pixels across instead of flickering out. */
const FULL_SIZE_M = 70;
const MAX_WIDEN = 5;

/**
 * Close up the marker has done its job and only hides what it pointed at, so it dims as the
 * camera comes in. It keeps a trace, because the ring still shows where to stand.
 */
const DIM_FROM_M = 18;
const DIM_TO_M = 8;
const DIM_OPACITY = 0.22;

/** How strongly the marker is drawn with the camera `awayM` from it. */
export function beaconOpacity(awayM: number): number {
  const across = Math.min(1, Math.max(0, (awayM - DIM_TO_M) / (DIM_FROM_M - DIM_TO_M)));
  return DIM_OPACITY + (1 - DIM_OPACITY) * across;
}

function buildGeometry(colour: readonly [number, number, number]): BufferGeometry {
  const positions: number[] = [];
  const colours: number[] = [];
  const indices: number[] = [];

  /** An open tube, fading from one opacity at the bottom to another at the top. */
  function tube(radius: number, bottom: number, top: number, from: number, to: number): void {
    const first = positions.length / 3;
    for (let index = 0; index <= SEGMENTS; index += 1) {
      const angle = (index / SEGMENTS) * Math.PI * 2;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      positions.push(x, bottom, z, x, top, z);
      colours.push(...colour, from, ...colour, to);
      if (index < SEGMENTS) {
        const at = first + index * 2;
        indices.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
      }
    }
  }

  tube(COLUMN_RADIUS_M, -RING_SINK_M, BEACON_HEIGHT_M * 0.6, 0.5, 0.38);
  tube(COLUMN_RADIUS_M, BEACON_HEIGHT_M * 0.6, BEACON_HEIGHT_M, 0.38, 0);
  tube(RING_RADIUS_M, -RING_SINK_M, RING_HEIGHT_M, 0.85, 0);

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 4));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

export interface BeaconLook {
  readonly id: string;
  readonly colour: readonly [number, number, number];
}

export function createBeacon(
  budget: SceneBudget,
  { id, colour }: BeaconLook = { id: BEACON_ID, colour: COLOUR },
): Beacon {
  const material = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    fog: false,
    side: DoubleSide,
    // Back faces and front faces in one go. It is one colour all over, so their order cannot be
    // seen, and in two goes three writes the material out again, twice a frame.
    forceSinglePass: true,
  });
  const geometry = buildGeometry(colour);
  const mesh = new Mesh(geometry, material);
  mesh.visible = false;
  budget.addMergedStatic(id, mesh, 'a marker: light column and ground ring, one mesh');

  return {
    update(at, groundY, camera) {
      mesh.visible = at !== null;
      if (at === null) {
        return;
      }
      mesh.position.set(at.x, groundY, at.z);
      const away = Math.hypot(at.x - camera.position.x, at.z - camera.position.z);
      const widen = Math.min(MAX_WIDEN, Math.max(1, away / FULL_SIZE_M));
      mesh.scale.set(widen, 1, widen);
      material.opacity = beaconOpacity(away);
    },
    dispose() {
      budget.remove(id);
      geometry.dispose();
      material.dispose();
    },
  };
}
