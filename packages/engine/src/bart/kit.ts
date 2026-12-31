/**
 * What moves in a station: the trains and their doors, the steps of the escalators, the leaves of
 * the gates and the letters on the boards. There is one of each, hung into whichever station the
 * player is in, because the plan is the same for all of them.
 */

import { InstancedMesh, Matrix4, Mesh, type BufferGeometry } from 'three';

import { PlaceBuilder, type Built } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { BOARD_LINES, boardTexts } from './boards.js';
import { callAt, doorsAt, offsetAt, type Way } from './line.js';
import { createLetters } from './look.js';
import { GATE, GATES_Z, laneX, PLATFORM_Y, shaftFloor, shaftX, shaftZ, STAIR, TRACK_X, type Shaft } from './plan.js'; // prettier-ignore
import { withPicture, type Site } from './site.js';
import { raiseTunnels } from './station-mesh.js';
import { buildTrain } from './train-mesh.js';
import { CAR_Z, DOOR_M, DOORS_Z, SIDE_M, trackOf, TRAIN_M, type Track } from './train-plan.js';

const TREAD_M = 0.4;
const RISE_M = TREAD_M * STAIR.slope;
const MOST_STEPS = 260;
const LEAF_M = GATE.pitch / 2 - GATE.half;
const LANES = GATE.lanes * 2;
const AMBER = 0xffb02e;

export const WAYS: readonly Way[] = Object.freeze(['south', 'north']);

export interface TrainNow {
  readonly way: Way;
  readonly track: Track;
  run: number;
  /** Seconds since it stopped here, below nought before that. */
  sinceS: number;
  /** Metres along its way from where it stops, or `null` where none is to be seen. */
  offset: number | null;
  /** 0 shut, 1 open. */
  doors: number;
}

export interface Kit {
  readonly trains: Readonly<Record<Way, TrainNow>>;
  attach(site: Site | null): void;
  /** Where the trains are, before anybody asks. */
  look(site: Site, nowS: number): void;
  /** Draws it. `isDeep` where more than the stairs from the street can be seen. */
  step(site: Site, nowS: number, isDeep: boolean, open: (lane: number) => number): void;
  /** Only tunnel and one train, at an offset, between two stations. */
  between(way: Way, offset: number, isTunnel: boolean): void;
  light(boost: number): void;
  dispose(): void;
}

function treadShape(): Built {
  const b = new PlaceBuilder();
  const [w, d] = [(STAIR.belt.to - STAIR.belt.from) / 2 - 0.02, TREAD_M];
  b.shining(() => {
    for (let n = 0; n < 5; n += 1) {
      const [x0, x1] = [-w + (n * 2 * w) / 5, -w + ((n + 1) * 2 * w) / 5];
      const hex = n % 2 === 0 ? 0x4b5055 : 0x5d6368;
      b.quad([x0, 0, d], [x1, 0, d], [x1, 0, 0], [x0, 0, 0], { hex });
    }
    b.quad([-w, 0.002, d], [w, 0.002, d], [w, 0.002, d - 0.035], [-w, 0.002, d - 0.035], { hex: 0xe5bb2f }); // prettier-ignore
    b.quad([-w, -RISE_M, d], [w, -RISE_M, d], [w, 0, d], [-w, 0, d], { hex: 0x33373b });
  });
  return b.finish();
}

/** Half of what is across a lane, in the orange of the old ones: from its cabinet to the middle. */
function leafShape(): Built {
  const b = new PlaceBuilder();
  b.shining(() => {
    const [w, t] = [LEAF_M - 0.02, 0.025];
    const [a, c, e, g] = [
      [0, 0.2],
      [w, 0.42],
      [w, GATE.leaf - 0.06],
      [0, GATE.leaf],
    ] as const;
    const hex = 0xe56a1f;
    b.quad([a[0], a[1], t], [c[0], c[1], t], [e[0], e[1], t], [g[0], g[1], t], { hex });
    b.quad([c[0], c[1], -t], [a[0], a[1], -t], [g[0], g[1], -t], [e[0], e[1], -t], { hex });
    b.quad([w, c[1], t], [w, c[1], -t], [w, e[1], -t], [w, e[1], t], { hex: 0x2a2c2f });
    b.quad([g[0], g[1], t], [e[0], e[1], t], [e[0], e[1], -t], [g[0], g[1], -t], { hex: 0xb44d10 });
  });
  return b.finish();
}

export function* createKit(host: WorldHost): Generator<undefined, Kit> {
  const { materials, budget } = host;
  const plain = materials.get('interiors');
  const tunnels = raiseTunnels();
  yield;
  const train = yield* buildTrain();
  const tread = treadShape();
  const leaf = leafShape();
  const letters = createLetters(BOARD_LINES);
  yield;
  let home: Site | null = null;
  const all: Mesh[] = [];
  const add = <T extends Mesh>(name: string, mesh: T): T => {
    mesh.name = `bart-${name}`;
    mesh.visible = false;
    mesh.renderOrder = 1;
    all.push(mesh);
    return mesh;
  };
  const once = (name: string, geometry: BufferGeometry, note: string): Mesh => {
    const mesh = add(name, new Mesh(geometry, plain));
    budget.addMergedStatic(mesh.name, mesh, note);
    return mesh;
  };
  const many = (name: string, built: Built, most: number, note: string): InstancedMesh => {
    const mesh = add(name, new InstancedMesh(built.body, plain, most));
    // They are all over the station, and it is only drawn for somebody who is in it.
    mesh.frustumCulled = false;
    budget.addInstanced(mesh.name, mesh, note);
    mesh.count = 0;
    return mesh;
  };
  const tube = once('tunnels', tunnels.body, 'the tunnels at both ends of a platform');
  const cars: Record<Way, Mesh> = {
    south: once('train-south', train.body.body, 'the train to the airport'),
    north: once('train-north', train.body.body, 'the train to the bay'),
  };
  const doors = many('train-doors', train.leaf, 48, 'the doors of both trains');
  const steps = many('escalators', tread, MOST_STEPS, 'moving steps');
  const gates = many('gate-leaves', leaf, LANES * 2, 'the leaves of the gates');
  const words = add('boards', new Mesh(letters.geometry, materials.get('sights')));
  budget.addMergedStatic(words.name, words, 'the letters on the arrival boards');
  withPicture(words, () => {
    if (home === null) throw new Error('BART: a board without a station');
    return home.picture;
  });

  // Declared to the scene, but hung into a station when there is one.
  for (const mesh of all) mesh.removeFromParent();

  const trainOf = (way: Way): TrainNow => ({
    way, track: trackOf(way), run: 0, sinceS: -99, offset: null, doors: 0,
  }); // prettier-ignore
  const trains: Record<Way, TrainNow> = { south: trainOf('south'), north: trainOf('north') };
  const matrix = new Matrix4();
  let litBy = Number.NaN;

  /** A turn about the upright, stretched along its own `x`. */
  const set = (mesh: InstancedMesh, n: number, x: number, y: number, z: number, sin: number, cos: number, wide = 1): void => {
    matrix.set(cos * wide, 0, sin, x, 0, 1, 0, y, -sin * wide, 0, cos, z, 0, 0, 0, 1);
    mesh.setMatrixAt(n, matrix);
  }; // prettier-ignore

  function placeTrain(now: TrainNow, from: number): number {
    const mesh = cars[now.way];
    mesh.visible = now.offset !== null;
    if (now.offset === null) return from;
    const { track, offset } = now;
    mesh.position.set(track * TRACK_X, PLATFORM_Y, -track * offset);
    mesh.rotation.y = track > 0 ? Math.PI : 0;
    let n = from;
    const slide = DOOR_M / 4 + (now.doors * DOOR_M) / 2;
    for (const car of CAR_Z) {
      for (const at of DOORS_Z) {
        for (const half of [-1, 1]) {
          const [x, z] = [SIDE_M + 0.03, car + at + half * slide];
          set(doors, n, track * TRACK_X - track * x, PLATFORM_Y, -track * (z + offset), 0, -track);
          n += 1;
        }
      }
    }
    return n;
  }

  function placeSteps(at: Shaft, nowS: number, from: number): number {
    const moved = (nowS * STAIR.mps) % TREAD_M;
    const count = Math.floor(at.run / TREAD_M) + 1;
    let n = from;
    for (const side of [1, -1] as const) {
      const u = (side * (STAIR.belt.from + STAIR.belt.to)) / 2;
      for (let k = 0; k < count && n < MOST_STEPS; k += 1) {
        const s = k * TREAD_M + (side > 0 ? moved : TREAD_M - moved) - 0.2;
        const y = shaftFloor(at, s + TREAD_M / 2) + 0.012;
        set(steps, n, shaftX(at, s, u), y, shaftZ(at, s, u), at.sin, at.cos);
        n += 1;
      }
    }
    return n;
  }

  const shown: number[] = Array.from({ length: LANES }, () => -1);
  function placeGates(open: (lane: number) => number): void {
    let isNew = false;
    for (let lane = 0; lane < LANES; lane += 1) {
      const by = open(lane);
      if (Math.abs(by - (shown[lane] ?? -1)) < 0.004) continue;
      shown[lane] = by;
      isNew = true;
      const z = lane < GATE.lanes ? -GATES_Z : GATES_Z;
      const x = laneX(lane % GATE.lanes);
      const wide = 1 - by * 0.9;
      set(gates, lane * 2, x - LEAF_M, 0, z, 0, 1, wide);
      set(gates, lane * 2 + 1, x + LEAF_M, 0, z, 0, -1, wide);
    }
    gates.count = LANES * 2;
    if (isNew) gates.instanceMatrix.needsUpdate = true;
  }

  return {
    trains,
    attach(site): void {
      if (site === home) return;
      home = site;
      for (const mesh of all) {
        mesh.removeFromParent();
        mesh.visible = false;
        site?.group.add(mesh);
      }
    },
    look(site, nowS): void {
      for (const way of WAYS) {
        const now = trains[way];
        const { run, sinceS } = callAt(site.station.index, way, nowS);
        now.run = run;
        now.sinceS = sinceS;
        now.offset = offsetAt(sinceS);
        now.doors = doorsAt(sinceS);
      }
    },
    step(site, nowS, isDeep, open): void {
      let n = 0;
      for (const at of [...site.plan.shafts, site.plan.well]) n = placeSteps(at, nowS, n);
      steps.count = n;
      steps.instanceMatrix.needsUpdate = true;
      steps.visible = true;
      tube.visible = gates.visible = doors.visible = words.visible = isDeep;
      if (!isDeep) {
        cars.south.visible = cars.north.visible = false;
        return;
      }
      placeGates(open);
      doors.count = placeTrain(trains.north, placeTrain(trains.south, 0));
      doors.instanceMatrix.needsUpdate = true;
      boardTexts(site.station.index, nowS).forEach((text, line) => letters.set(line, text));
    },
    between(way, offset, isTunnel): void {
      for (const mesh of all) mesh.visible = false;
      tube.visible = isTunnel;
      const now = trains[way];
      now.offset = offset;
      now.doors = 0;
      doors.count = placeTrain(now, 0);
      doors.instanceMatrix.needsUpdate = true;
      doors.visible = true;
    },
    light(boost): void {
      if (Math.abs(boost - litBy) <= 0.03 * boost) return;
      litBy = boost;
      for (const built of [tunnels, train.body, train.leaf, tread, leaf]) built.light(boost);
      letters.shine([AMBER], boost * 1.5);
    },
    dispose(): void {
      for (const mesh of all) {
        mesh.removeFromParent();
        budget.remove(mesh.name);
        mesh.geometry.dispose();
        if (mesh instanceof InstancedMesh) mesh.dispose();
      }
    },
  };
}

/** How far a train reaches along the station's `z`, for whoever stands at the edge. */
export const trainSpan = ({ track, offset }: TrainNow): readonly [number, number] => {
  const middle = -track * (offset ?? 9999);
  return [middle - TRAIN_M, middle + TRAIN_M];
};
