/** Stands the airport up when somebody is coming, and lights up only as much as they can see. */

import { InstancedMesh, Mesh, Object3D } from 'three';

import type { Mixer } from '../audio/mixer.js';
import type { MaterialRegistry } from '../render/materials.js';
import type { SceneBudget } from '../render/scene-budget.js';

import { DOOR_HALF, SHUT, worldX, worldZ } from './hall-plan.js';
import { drawGlass, drawInside, drawLeaf, drawShell, newHallShape } from './hall-mesh.js';
import { createPlanes, type Planes } from './planes.js';
import { Shape, SKIN } from './shape.js';
import { DOOR_Z, FLOOR_Y, FRONT_X } from './site.js';
import { drawYard } from './yard-mesh.js';

/** Built well before the fog gives it up. */
const BUILD_M = 3600;
/** As far as the haze lets anything through. */
const SEEN_M = 2300;
const INSIDE_M = 230;
const GLASS_M = 700;
/** How close somebody has to be for the doors to notice, which is how it is everywhere. */
const DOOR_NEAR_M = 6;
const DOOR_MPS = 3.4;
const BUILD_MS = 4;

export type GateId = 'check' | 'arch' | 'exit';
const GATES: readonly GateId[] = Object.freeze(['check', 'arch', 'exit']);

export interface TerminalView {
  update(deltaS: number, inCity: boolean, x: number, z: number): void;
  /** Shut gates have a bar across them. */
  setGate(id: GateId, shut: boolean): void;
  dispose(): void;
}

export function createTerminalView(
  budget: SceneBudget,
  materials: MaterialRegistry,
  mixer: Mixer,
): TerminalView {
  let work: Generator<void> | null = null;
  let yard: Mesh | null = null;
  let inside: Mesh | null = null;
  let glass: Mesh | null = null;
  let leaves: InstancedMesh | null = null;
  let bars: InstancedMesh | null = null;
  let planes: Planes | null = null;
  let open = 0;
  let drawnOpen = -1;
  let chimed = false;
  let shown = false;
  const shut: Record<GateId, boolean> = { check: true, arch: true, exit: true };
  let gatesMoved = true;
  const pose = new Object3D();

  function still(
    id: string,
    shape: Shape,
    note: string,
    material: 'buildings' | 'car-glass' = 'buildings',
  ): Mesh {
    const mesh = new Mesh(shape.geometry(), materials.get(material));
    mesh.position.set(shape.ox, shape.oy, shape.oz);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return budget.addMergedStatic(id, mesh, note);
  }

  function* build(): Generator<void> {
    const outside = newHallShape();
    yield* drawYard(outside);
    yield* drawShell(outside);
    yard = still('airport-yard', outside, 'the terminal from outside, garage, tower and tarmac');
    yard.receiveShadow = true;
    yard.castShadow = true;
    yield;
    const hall = newHallShape();
    yield* drawInside(hall);
    inside = still('airport-hall', hall, 'inside the terminal');
    yield;
    const panes = newHallShape();
    drawGlass(panes);
    glass = still('airport-glass', panes, 'terminal glazing', 'car-glass');
    const leaf = new Shape(0, 0, 0);
    drawLeaf(leaf);
    leaves = new InstancedMesh(leaf.geometry(), materials.get('buildings'), 2);
    leaves.position.set(FRONT_X, FLOOR_Y, DOOR_Z);
    budget.addInstanced('airport-doors', leaves, 'sliding doors');
    yield;
    const bar = new Shape(0, 0, 0);
    // One metre long, stretched to the width of its gap.
    bar.box(0, 0.86, 0, 0.12, 0.16, 1, 0xd8402f, SKIN.sign, 0, true);
    bar.box(0, 0.45, 0, 0.06, 0.08, 1, 0xf4f1e8, SKIN.sign, 0, true);
    bars = new InstancedMesh(bar.geometry(), materials.get('buildings'), GATES.length);
    bars.frustumCulled = false;
    budget.addInstanced('airport-gates', bars, 'the bars at security');
    planes = createPlanes(budget, materials, mixer);
  }

  function setBars(): void {
    if (bars === null) return;
    GATES.forEach((id, n) => {
      const plan = SHUT[id];
      const long = plan.b1 - plan.b0;
      pose.rotation.set(0, 0, 0);
      pose.position.set(worldX((plan.a0 + plan.a1) / 2), FLOOR_Y, worldZ((plan.b0 + plan.b1) / 2));
      // An open one folds down to nothing beside its post.
      pose.scale.set(1, 1, shut[id] ? long : 0.05);
      if (!shut[id]) pose.position.z = worldZ(plan.b0);
      pose.updateMatrix();
      bars?.setMatrixAt(n, pose.matrix);
    });
    pose.scale.set(1, 1, 1);
    bars.instanceMatrix.needsUpdate = true;
    gatesMoved = false;
  }

  function hide(): void {
    for (const mesh of [yard, inside, glass, leaves, bars, planes?.mesh ?? null]) {
      if (mesh !== null) mesh.visible = false;
    }
  }

  return {
    setGate(id, wanted) {
      if (shut[id] === wanted) return;
      shut[id] = wanted;
      gatesMoved = true;
    },
    update(deltaS, inCity, x, z) {
      const away = Math.hypot(x - (FRONT_X + 40), z - DOOR_Z);
      if (!inCity || away > BUILD_M) {
        if (shown) {
          shown = false;
          hide();
          planes?.update(deltaS, x, z, false);
        }
        return;
      }
      shown = true;
      if (work === null) work = build();
      if (planes === null) {
        const until = performance.now() + (away < 600 ? BUILD_MS * 4 : BUILD_MS);
        while (performance.now() < until) if (work.next().done === true) break;
      }
      // The runways reach far enough out to be the ground under somebody at the very edge.
      if (yard !== null) yard.visible = true;
      const near = away < INSIDE_M;
      if (inside !== null) inside.visible = near;
      if (bars !== null) bars.visible = near;
      if (glass !== null) glass.visible = away < GLASS_M;
      if (planes !== null) {
        planes.mesh.visible = away < SEEN_M;
        planes.update(deltaS, x, z, away < 1900);
      }
      if (gatesMoved) setBars();
      if (leaves === null) return;
      leaves.visible = away < GLASS_M;
      const wanted = Math.abs(x - FRONT_X) < DOOR_NEAR_M && Math.abs(z - DOOR_Z) < 5;
      if (wanted && !chimed) {
        chimed = true;
        if (!mixer.cue('slidingDoor')) mixer.play('carEnter', { rate: 1.7, gain: 0.12 });
      } else if (!wanted && open === 0) chimed = false;
      open = Math.min(1, Math.max(0, open + (wanted ? 1 : -1) * (DOOR_MPS / DOOR_HALF) * deltaS));
      if (open === drawnOpen) return;
      drawnOpen = open;
      for (const side of [-1, 1]) {
        pose.rotation.set(0, 0, 0);
        pose.position.set(-0.2, 0, side * (DOOR_HALF / 2 + open * (DOOR_HALF - 0.15)));
        pose.updateMatrix();
        leaves.setMatrixAt(side < 0 ? 0 : 1, pose.matrix);
      }
      leaves.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      work = null;
      for (const [id, mesh] of [
        ['airport-yard', yard],
        ['airport-hall', inside],
        ['airport-glass', glass],
        ['airport-doors', leaves],
        ['airport-gates', bars],
      ] as const) {
        if (mesh === null) continue;
        budget.remove(id);
        mesh.geometry.dispose();
      }
      leaves?.dispose();
      bars?.dispose();
      planes?.dispose();
    },
  };
}
