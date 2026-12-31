/** Stands the airport up when somebody is coming, and lights up only as much as they can see. */

import { InstancedMesh, Mesh, Object3D } from 'three';

import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import type { Crowd } from '../wharf/crowd.js';
import type { Blocker } from '../world/blockers.js';

import { createApron, type Apron } from './apron.js';
import { createClaimHall, type ClaimHall } from './claim.js';
import { minuteOf, SERVICES } from './flights.js';
import { boardsKey, drawBoards, drawInside } from './hall-mesh.js';
import { SHUT } from './hall-plan.js';
import { turnAt } from './movements.js';
import { peopleOf } from './passengers.js';
import { createPickups } from './pickups.js';
import { createPlanes, type Planes } from './planes.js';
import { Shape, SKIN } from './shape.js';
import { drawLeaf, drawShell } from './shell-mesh.js';
import { panel } from './signs.js';
import { DOOR_Z, FLOOR_Y, FRONT_X, LANE, type TerminalId } from './site.js';
import {
  atGate, awayFrom, BRIDGE, DOOR_HALF, headingOut, localA, localB, TERMINALS, turnOf, type Terminal,
} from './terminals.js'; // prettier-ignore
import { carAt, createTrain, GUIDE_Y, type Train } from './train.js';
import { drawYard } from './yard-mesh.js';

/** Built well before the fog gives it up. */
const BUILD_M = 3600;
/** As far as the haze lets anything through. */
const SEEN_M = 2600;
/** Somebody this close to the doors of a terminal may look in, and past this it is put away. */
const LOOK_IN_M = 75;
const PUT_AWAY_M = 110;
const GLASS_M = 500;
/** From the city side there is nothing of the work on the stands to be seen. */
const WORK_M = 700;
/** How close somebody has to be for the doors to notice, which is how it is everywhere. */
const DOOR_NEAR_M = 6;
const DOOR_MPS = 3.4;
const BUILD_MS = 4;
/** One look at the timetable a second is plenty. */
const BOARDS_S = 1;
const CARS = 3;
/** From here the kerb of Terminal 2 is watched, about the second of its three bays. */
const KERB_SEEN_M = 170;
const BAYS_B = 18;

export type BarId = 'check' | 'arch' | 'exit';
export const BARS: readonly BarId[] = Object.freeze(['check', 'arch', 'exit']);

/** What the rules say is open, and to whom. */
export interface ViewState {
  readonly terminal: TerminalId | null;
  isShut(id: BarId): boolean;
  /** The one gate whose door stands open. */
  readonly openGate: string | null;
  /** The flight the player holds a pass for. */
  readonly held: string | null;
  readonly skyMs: number;
}

export interface TerminalView {
  update(frame: WorldFrame, state: ViewState): void;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  dispose(): void;
}

interface Built {
  readonly terminal: Terminal;
  readonly shell: Mesh;
  readonly glass: Mesh;
  inside: Mesh | null;
  work: Generator<void, Shape> | null;
  people: Crowd | null;
  arriving: Building<Crowd> | null;
}

export function createTerminalView(host: WorldHost, train: Train = createTrain()): TerminalView {
  const { budget, materials, mixer } = host;
  let work: Generator<void> | null = null;
  let yard: Mesh | null = null;
  let planes: Planes | null = null;
  let apron: Apron | null = null;
  let landed: ClaimHall | null = null;
  let leaves: InstancedMesh | null = null;
  let bars: InstancedMesh | null = null;
  let doors: InstancedMesh | null = null;
  let cars: InstancedMesh | null = null;
  let boards: Mesh | null = null;
  const built: Built[] = [];
  /** The terminal whose inside is lit, doors and all. */
  let current: Built | null = null;
  let open = 0;
  let chimed = false;
  let shown = false;
  let drawn = '';
  let boardsIn = 0;
  let boardsOf = '';
  const pose = new Object3D();
  const pickups = createPickups(host, (id, shape, note) => still(id, shape, note, null));

  function still(
    id: string,
    shape: Shape,
    note: string,
    t: Terminal | null,
    material: 'buildings' | 'car-glass' = 'buildings',
  ): Mesh {
    const mesh = new Mesh(shape.geometry(), materials.get(material));
    if (t === null) mesh.position.set(shape.ox, shape.oy, shape.oz);
    else {
      mesh.position.set(t.x, FLOOR_Y, t.z);
      mesh.rotation.y = turnOf(t);
    }
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return budget.addMergedStatic(id, mesh, note);
  }

  function many(id: string, draw: (shape: Shape) => void, count: number, note: string): InstancedMesh {
    const shape = new Shape(0, 0, 0);
    draw(shape);
    const mesh = new InstancedMesh(shape.geometry(), materials.get('buildings'), count);
    mesh.frustumCulled = false;
    return budget.addInstanced(id, mesh, note);
  }

  function* build(): Generator<void> {
    const outside = new Shape(FRONT_X, FLOOR_Y, DOOR_Z);
    yield* drawYard(outside);
    yard = still('airport-yard', outside, 'runways, aprons, garage, tower and loop', null);
    yard.receiveShadow = true;
    yard.castShadow = true;
    yield;
    for (const terminal of TERMINALS) {
      const { solid, glass } = yield* drawShell(terminal);
      const shell = still(`airport-shell-${terminal.id}`, solid, terminal.name, terminal);
      shell.receiveShadow = true;
      shell.castShadow = true;
      const panes = still(`airport-glass-${terminal.id}`, glass, `${terminal.name}, glazing`, terminal, 'car-glass');
      built.push({ terminal, shell, glass: panes, inside: null, work: null, people: null, arriving: null });
      yield;
    }
    leaves = many('airport-doors', drawLeaf, 2, 'sliding doors');
    // One metre long, stretched to the width of its gap.
    bars = many('airport-bars', (bar) => {
      bar.box(0, 0.86, 0, 0.12, 0.16, 1, 0x2a8494, SKIN.sign, 0, true);
      bar.box(0, 0.45, 0, 0.06, 0.08, 1, 0xf4f1e8, SKIN.sign, 0, true);
    }, BARS.length, 'the bars at security');
    doors = many('airport-gate-doors', (door) => {
      door.box(0, 0, 0, BRIDGE.half * 2, 2.8, 0.12, 0x59656c, SKIN.sign);
      for (const side of [-0.7, 0.7]) door.box(side, 1.2, 0, 0.5, 1.1, 0.16, 0xa9c4cb, SKIN.sign, 0, true);
    }, 8, 'the doors to the planes');
    cars = many('airport-train', drawCar, CARS, 'the AirTrain');
    apron = createApron(host);
    yield;
    landed = createClaimHall(host);
    yield;
    planes = createPlanes(budget, materials, mixer);
  } // prettier-ignore

  /** Moves an instanced mesh into the plan of the terminal it is used in. */
  function lodge(mesh: InstancedMesh | null, t: Terminal): void {
    if (mesh === null) return;
    mesh.position.set(t.x, FLOOR_Y, t.z);
    mesh.rotation.y = turnOf(t);
    mesh.updateMatrix();
  }

  function drop(id: string, mesh: Mesh | null): void {
    if (mesh === null) return;
    budget.remove(id);
    mesh.geometry.dispose();
  }

  function setDoors(state: ViewState): void {
    if (current === null || leaves === null || bars === null || doors === null) return;
    const { terminal: t } = current;
    const word = `${t.id} ${open.toFixed(3)} ${BARS.map((id) => String(state.isShut(id))).join()} ${state.openGate ?? ''}`;
    if (word === drawn) return;
    drawn = word;
    for (const mesh of [leaves, bars, doors]) lodge(mesh, t);
    pose.scale.set(1, 1, 1);
    pose.rotation.set(0, 0, 0);
    for (const side of [-1, 1]) {
      pose.position.set(-0.2, 0, side * (DOOR_HALF / 2 + open * (DOOR_HALF - 0.15)));
      pose.updateMatrix();
      leaves.setMatrixAt(side < 0 ? 0 : 1, pose.matrix);
    }
    BARS.forEach((id, n) => {
      const plan = SHUT[id];
      const shut = state.isShut(id);
      // An open one folds down to nothing beside its post.
      pose.position.set((plan.a0 + plan.a1) / 2, 0, shut ? (plan.b0 + plan.b1) / 2 : plan.b0);
      pose.scale.set(1, 1, shut ? plan.b1 - plan.b0 : 0.05);
      pose.updateMatrix();
      bars?.setMatrixAt(n, pose.matrix);
    });
    pose.scale.set(1, 1, 1);
    t.gates.forEach((g, n) => {
      // The open one swings back against the outside of the wall.
      const isOpen = g.id === state.openGate;
      const [a, b] = isOpen ? atGate(g, 1.8, BRIDGE.half - 0.08) : atGate(g, 0.2, 0);
      pose.position.set(a, 0, b);
      pose.rotation.set(0, headingOut(g) + (isOpen ? Math.PI / 2 : 0), 0);
      pose.updateMatrix();
      doors?.setMatrixAt(n, pose.matrix);
    });
    doors.count = t.gates.length;
    for (const mesh of [leaves, bars, doors]) mesh.instanceMatrix.needsUpdate = true;
  } // prettier-ignore

  function setBoards(deltaS: number, state: ViewState): void {
    boardsIn -= deltaS;
    if (current?.inside == null || boardsIn > 0) return;
    boardsIn = BOARDS_S;
    const word = `${current.terminal.id} ${state.held ?? ''} ${boardsKey(current.terminal, state.skyMs, state.held)}`;
    if (word === boardsOf) return;
    boardsOf = word;
    drop('airport-boards', boards);
    boards = still(
      'airport-boards',
      drawBoards(current.terminal, state.skyMs, state.held),
      'what the boards say',
      current.terminal,
    );
  }

  /** The inside of a terminal is drawn when somebody comes to its doors, and thrown away after. */
  function lookIn(one: Built, until: number): void {
    if (one.inside !== null) return;
    one.work ??= drawInside(one.terminal);
    do {
      const step = one.work.next();
      if (step.done !== true) continue;
      one.work = null;
      one.inside = still(
        `airport-hall-${one.terminal.id}`,
        step.value,
        `inside ${one.terminal.name}`,
        one.terminal,
      );
      return;
    } while (performance.now() < until);
  }

  /** Once the inside stands, those in it. They leave with it. */
  function letIn(one: Built, until: number): void {
    if (one.inside === null || one.people !== null) return;
    one.arriving ??= peopleOf(host, one.terminal);
    do {
      const step = one.arriving.next();
      if (step.done !== true) continue;
      one.arriving = null;
      one.people = step.value;
      for (const mesh of step.value.meshes) {
        // Under a roof, where the sun throws nothing of theirs on the floor.
        mesh.castShadow = false;
        budget.addMergedStatic(mesh.name, mesh, `passengers, ${one.terminal.name}`);
      }
      return;
    } while (performance.now() < until);
  }

  function sendOut(one: Built): void {
    for (const mesh of one.people?.meshes ?? []) drop(mesh.name, mesh);
    one.people = null;
    one.arriving = null;
  }

  function moveTrain(deltaS: number): void {
    if (cars === null) return;
    train.update(deltaS);
    for (let n = 0; n < CARS; n += 1) {
      const at = carAt(train.at, n);
      pose.scale.set(1, 1, 1);
      pose.position.set(at.x, GUIDE_Y, at.z);
      pose.rotation.set(0, at.headingRad, 0);
      pose.updateMatrix();
      cars.setMatrixAt(n, pose.matrix);
    }
    cars.instanceMatrix.needsUpdate = true;
  }

  function hide(): void {
    for (const mesh of [yard, leaves, bars, doors, cars, boards, ...(planes?.meshes ?? []), ...(apron?.meshes ?? [])]) {
      if (mesh !== null) mesh.visible = false;
    }
    for (const one of built) {
      for (const mesh of [one.shell, one.glass, one.inside, ...(one.people?.meshes ?? [])]) {
        if (mesh !== null) mesh.visible = false;
      }
    }
  }

  return {
    update(frame, state) {
      const { deltaS } = frame;
      const { x, z } = frame.player;
      const inCity = frame.world === 'city';
      const far = Math.hypot(x - FRONT_X + 80, z - DOOR_Z);
      if (!inCity || far > BUILD_M) {
        if (shown) {
          shown = false;
          hide();
          planes?.update([], 0, x, z, false);
          apron?.update([], x, z, 0, false);
          landed?.hide();
          pickups.update(0, 0, x, z, false);
        }
        return;
      }
      shown = true;
      work ??= build();
      const until = performance.now() + (far < 600 ? BUILD_MS * 4 : BUILD_MS);
      if (planes === null) {
        while (performance.now() < until) if (work.next().done === true) break;
      }
      // The runways reach far enough out to be the ground under somebody at the very edge.
      if (yard !== null) yard.visible = true;
      let next: Built | null = null;
      let least = LOOK_IN_M;
      for (const one of built) {
        const gap = awayFrom(one.terminal, x, z);
        one.shell.visible = true;
        one.glass.visible = gap < GLASS_M;
        if (gap < least) [next, least] = [one, gap];
        if (gap > PUT_AWAY_M && one.inside !== null) {
          drop(`airport-hall-${one.terminal.id}`, one.inside);
          one.inside = null;
          sendOut(one);
        }
      }
      if (next !== null) current = next;
      const isNear = next !== null;
      if (next !== null) {
        lookIn(next, until);
        letIn(next, until);
      }
      for (const one of built) if (one.inside !== null) one.inside.visible = one === current && isNear;
      for (const one of built) {
        if (one === next) one.people?.step({ deltaS: frame.held ? 0 : deltaS, elapsedS: frame.elapsedS, camera: frame.camera, x, z });
        else for (const mesh of one.people?.meshes ?? []) mesh.visible = false;
      }
      setBoards(deltaS, state);
      if (boards !== null) boards.visible = isNear && current?.inside != null;
      for (const mesh of [bars, doors, leaves]) if (mesh !== null) mesh.visible = isNear;
      if (cars !== null) cars.visible = far < 900;
      const [kerbX, kerbZ] = [FRONT_X + LANE.a - x, DOOR_Z + BAYS_B - z];
      pickups.update(frame.held ? 0 : deltaS, frame.elapsedS, x, z, Math.hypot(kerbX, kerbZ) < KERB_SEEN_M);
      moveTrain(deltaS);
      if (planes !== null) {
        const minute = minuteOf(state.skyMs);
        const turns = SERVICES.map((one) => turnAt(one, minute, one.code === state.held));
        planes.update(turns, frame.elapsedS, x, z, far < SEEN_M);
        apron?.update(turns, x, z, frame.elapsedS, far < WORK_M);
        if (current !== null && isNear && current.inside !== null) landed?.update(current.terminal, minute, x, z, frame.elapsedS);
        else landed?.hide();
      }
      if (current === null || !isNear) return;
      const { terminal: t } = current;
      const wanted =
        Math.abs(localA(t, x, z)) < DOOR_NEAR_M && Math.abs(localB(t, x, z)) < DOOR_HALF * 2;
      if (wanted && !chimed) {
        chimed = true;
        if (!mixer.cue('slidingDoor')) mixer.play('carEnter', { rate: 1.7, gain: 0.12 });
      } else if (!wanted && open === 0) chimed = false;
      open = Math.min(1, Math.max(0, open + (wanted ? 1 : -1) * (DOOR_MPS / DOOR_HALF) * deltaS));
      setDoors(state);
    },
    collectBlockers(x, z, radiusM, out) {
      apron?.collectBlockers(x, z, radiusM, out);
      pickups.collectBlockers(x, z, radiusM, out);
    },
    dispose() {
      work = null;
      drop('airport-yard', yard);
      drop('airport-boards', boards);
      for (const one of built) {
        drop(`airport-shell-${one.terminal.id}`, one.shell);
        drop(`airport-glass-${one.terminal.id}`, one.glass);
        drop(`airport-hall-${one.terminal.id}`, one.inside);
        sendOut(one);
      }
      for (const [id, mesh] of [
        ['airport-doors', leaves],
        ['airport-bars', bars],
        ['airport-gate-doors', doors],
        ['airport-train', cars],
      ] as const) {
        drop(id, mesh);
        mesh?.dispose();
      }
      planes?.dispose();
      pickups.dispose();
      apron?.dispose();
      landed?.dispose();
    },
  };
} // prettier-ignore

/** One car of the train, along +z, its floor on the bridge. */
function drawCar(shape: Shape): void {
  const white = 0xf1f3f3;
  shape.box(0, 0.35, 0, 2.7, 1, 10.8, white, SKIN.plain, 0, true);
  shape.box(0, 1.35, 0, 2.66, 1.25, 10.6, 0x3b5566, SKIN.sign);
  shape.box(0, 2.6, 0, 2.7, 0.55, 10.8, white, SKIN.plain, 0, true);
  shape.box(0, 0.9, 0, 2.76, 0.18, 10.86, 0x2a8494, SKIN.sign, 0, true);
  for (const z of [-5.2, -1.8, 1.8, 5.2]) {
    for (const side of [-1.23, 1.23]) shape.box(side, 1.35, z, 0.28, 1.25, 0.35, white);
  }
  for (const z of [-3.6, 3.6]) shape.box(0, 0, z, 1.8, 0.4, 1.4, 0x23282e);
  // The inside, for whoever rides at the front window. No driver has ever stood there.
  const cream = 0xe6e2d6;
  const lit = SKIN.sign;
  shape.box(0, 0.42, 0, 2.6, 0.1, 10.5, 0x4a5560, lit);
  shape.box(0, 2.56, 0, 2.6, 0.04, 10.5, cream, lit, 0, true);
  for (const side of [-1, 1]) {
    shape.box(side * 1.3, 0.5, 0, 0.05, 0.86, 10.5, cream, lit);
    shape.box(side * 0.55, 2.5, 0, 0.16, 0.06, 8.6, 0xfff6dc, lit, 0, true);
    shape.box(side * 0.86, 2.2, -0.4, 0.04, 0.04, 8, 0xe0b93a, lit, 0, true);
    for (const z of [-3.6, 0.2, 2.6])
      shape.box(side * 0.86, 0.5, z, 0.05, 2.06, 0.05, 0xe0b93a, lit);
    for (const z of [-4.2, -3.4, -2.6, -0.8, 0, 0.8]) {
      shape.box(side * 1.02, 0.82, z, 0.46, 0.09, 0.56, 0x2a8494, lit, 0, true);
      shape.box(side * 1.23, 0.91, z, 0.07, 0.5, 0.56, 0x2a8494, lit, 0, true);
    }
  }
  for (const end of [-1, 1]) {
    shape.box(0, 0.5, end * 5.22, 2.6, 0.9, 0.1, cream, lit);
    shape.box(0, 1.4, end * 5.1, 2.6, 0.06, 0.34, 0x33383d, lit, 0, true);
  }
  // What whoever sits in front has to read, and what the last one left on the sill.
  panel(
    shape,
    ['THERE IS NO DRIVER', 'PLEASE DO NOT HELP'],
    0,
    0.98,
    5.14,
    1.5,
    0.34,
    Math.PI,
    0x14456b,
    0xffffff,
    0.05,
  );
  shape.box(0, 1.52, 5, 2.5, 0.045, 0.045, 0xe0b93a, lit, 0, true);
  shape.box(0.78, 1.46, 5.06, 0.09, 0.14, 0.09, 0xf4f1e8, lit);
  shape.box(0.78, 1.6, 5.06, 0.1, 0.02, 0.1, 0x7a4a2f, lit);
  // A bag that has been round since Tuesday.
  shape.box(-0.55, 0.5, -1.7, 0.42, 0.62, 0.26, 0xb8452f, lit);
  shape.box(-0.55, 1.12, -1.7, 0.22, 0.24, 0.04, 0x23282e, lit);
}
