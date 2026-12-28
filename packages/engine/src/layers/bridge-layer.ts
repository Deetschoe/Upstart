/**
 * The Golden Gate Bridge. From the city it is one draw, on the way there the real one is fetched
 * and put up, and only one of the two is ever to be seen. Its road and its walk are ground from the
 * start, so nobody who comes in fast can fall through one that is still on its way.
 */

import { Mesh, type Light } from 'three';

import {
  BRIDGE_BOX,
  BRIDGE_ROAD,
  SPAN,
  bridgeSolids,
  deckY,
  floorY,
  onBridge,
  partAt,
  placeAt,
  type OnBridge,
} from '../bridge/bridge-plan.js';
import { farBridge } from '../bridge/far-bridge.js';
import type { NearBridge } from '../bridge/near-bridge.js';
import { bridgeStandIns } from '../bridge/stand-ins.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import type { RoadLine, WorldFrame, WorldHost, WorldLayer } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import type { Building, Spot, Step } from '../sights/scene.js';

/** From the nearer of the towers. */
const FETCH_M = 3200;
const SHOWN_M = 2600;
const HIDDEN_M = 2700;
const FORGOTTEN_M = 4200;
/** Of every frame, for putting it up. */
const BUILD_MS = 1.6;
const CHECK_S = 0.25;
/** Lower than this under the road, and close to it, one is under the bridge and not on it. */
const UNDER_M = 2.5;
const UNDER_REACH_M = 130;
/** Of the middle of the road. */
const SOLID_WITHIN_M = 110;
/** On the plaza, which nobody has to lay as long as the city does not get there. */
const PLAZA = Object.freeze({ x: -4860, z: -3060, isLandM: 5 });

const ROADS: readonly RoadLine[] = Object.freeze([BRIDGE_ROAD]);
const TOWERS = Object.freeze([placeAt(SPAN.south, 0), placeAt(SPAN.north, 0)]);

export function createBridgeLayer(host: WorldHost): WorldLayer {
  const { scene, budget } = host;
  const far = new Mesh(farBridge().geometry(false), host.materials.get('far-land'));
  far.name = 'bridge-far';
  far.frustumCulled = false;
  budget.addMergedStatic(far.name, far, 'the Golden Gate Bridge from the city');

  let near: NearBridge | null = null;
  let job: Building<NearBridge> | null = null;
  let isFetching = false;
  let isDisposed = false;
  let isOurHill = true;
  let isMeasuring = false;
  let checkS = 0;
  let now: Step | null = null;
  let offer: Spot | null = null;
  /** Where the player was in the last frame. */
  const last = { x: 0, z: 0, isUnder: false };
  const mine: OnBridge = { s: 0, off: 0 };

  const awayFrom = (x: number, z: number): number =>
    Math.min(...TOWERS.map(([tx, tz]) => Math.hypot(tx - x, tz - z)));

  /** Whether the city itself has land where the bridge comes ashore. */
  function isCityThere(): boolean {
    isMeasuring = true;
    try {
      return host.groundAt(PLAZA.x, PLAZA.z) > PLAZA.isLandM;
    } finally {
      isMeasuring = false;
    }
  }

  function fetchNear(): void {
    isFetching = true;
    void import('../bridge/near-bridge.js')
      .then(({ nearBridge }) => {
        isFetching = false;
        if (isDisposed) return;
        isOurHill = !isCityThere();
        job = nearBridge(host, isOurHill);
      })
      .catch((error: unknown) => {
        // The far one is still there to look at, and it is asked for again on the way.
        isFetching = false;
        console.warn('[upstart] the bridge could not be fetched:', error);
      });
  }

  function build(): void {
    if (job === null) return;
    const until = performance.now() + BUILD_MS;
    do {
      const piece = job.next();
      if (piece.done !== true) continue;
      job = null;
      near = piece.value;
      return;
    } while (performance.now() < until);
  }

  function lookRound(frame: WorldFrame): void {
    const { x, z } = frame.player;
    const away = frame.world === 'city' ? awayFrom(x, z) : Infinity;
    if (away < FETCH_M && near === null && job === null && !isFetching) fetchNear();
    if (near !== null && away > FORGOTTEN_M) {
      near.dispose();
      near = null;
    }
    const isNear = near !== null && away < (far.visible ? SHOWN_M : HIDDEN_M);
    near?.setShown(isNear);
    far.visible = !isNear && frame.world === 'city';
    if (near !== null && isOurHill && isCityThere()) {
      isOurHill = false;
      near.dropHill();
    }
  }

  const levelOf = (name: string): number => {
    const light = scene.getObjectByName(name) as Light | undefined;
    if (light === undefined) return 0;
    return (light.intensity * (light.color.r + light.color.g + light.color.b)) / (3 * Math.PI);
  };
  const boostNow = (): number =>
    Math.min(
      6,
      Math.max(
        1,
        0.95 /
          Math.max(0.05, levelOf('sky-fill') + levelOf('street-light') + levelOf('sun') * 0.35),
      ),
    );

  function rewrite(frame: WorldFrame): Step {
    const { player } = frame;
    const next: Step = {
      deltaS: frame.held ? 0 : Math.min(frame.deltaS, 0.1),
      elapsedS: frame.elapsedS,
      held: frame.held,
      x: player.x,
      y: player.y,
      z: player.z,
      headingRad: player.headingRad,
      speedMps: player.speedMps,
      onFoot: player.mode === 'onFoot' && player.alive && !player.flying,
      night: CITY_UNIFORMS.night.value > 0.5,
      boost: now?.boost ?? 1,
      skyMs: host.skyMs?.() ?? 0,
      camera: frame.camera,
    };
    now = now === null ? next : Object.assign(now, next);
    return now;
  }

  /** What of the bridge somebody meets at a place, who is not far below it. */
  function partOver(x: number, z: number): number | null {
    const at = onBridge(x, z);
    if (at === null) return null;
    const part = partAt(at);
    if (part === null) return null;
    if (last.isUnder && Math.hypot(x - last.x, z - last.z) < UNDER_REACH_M) return null;
    return floorY(at.s, part);
  }

  return {
    id: 'bridge',
    standIns: () => bridgeStandIns(host.materials),
    update(frame): void {
      const { x, y, z } = frame.player;
      last.x = x;
      last.z = z;
      const at = onBridge(x, z);
      last.isUnder = at !== null && at.s < SPAN.northEnd + 30 && y < deckY(at.s) - UNDER_M;
      const isUp =
        at !== null && !last.isUnder && partAt(at) !== null && y < deckY(at.s) + UNDER_M && frame.world === 'city'; // prettier-ignore
      if (at !== null) Object.assign(mine, at);
      const step = rewrite(frame);
      checkS -= frame.deltaS;
      if (checkS <= 0) {
        checkS = CHECK_S;
        lookRound(frame);
        step.boost = boostNow();
      }
      build();
      near?.step(step, isUp ? mine : null, Math.abs(frame.ride?.speedMps ?? 0));
      offer = near?.offer(step, isUp ? mine : null) ?? null;
    },
    prompt: () => offer?.prompt ?? null,
    interact(): boolean {
      if (offer === null) return false;
      const { run } = offer;
      offer = null;
      run();
      return true;
    },
    landAt(x, z): number | null {
      if (isMeasuring || x < BRIDGE_BOX.minX - 1000 || x > BRIDGE_BOX.maxX + 300 || z > -2850) {
        return null;
      }
      const up = partOver(x, z);
      if (up !== null) return up;
      const ground = near?.groundAt(x, z) ?? null;
      // The sea is the city's.
      return ground !== null && ground > 0 ? ground : null;
    },
    surfaceAt(x, z) {
      const at = onBridge(x, z);
      const part = at === null || partOver(x, z) === null ? null : partAt(at);
      if (part !== null) return part;
      return (near?.groundAt(x, z) ?? 0) > 0 ? 'yard' : null;
    },
    laidAt(x, z) {
      const at = onBridge(x, z);
      return at === null || partOver(x, z) === null ? null : partAt(at);
    },
    collectBlockers(x, z, radiusM, out): void {
      const at = onBridge(x, z);
      if (at === null || Math.abs(at.off) > SOLID_WITHIN_M) return;
      const add = (one: Blocker): void => {
        if (one.minX > x + radiusM || one.maxX < x - radiusM) return;
        if (one.minZ > z + radiusM || one.maxZ < z - radiusM) return;
        out.push(one);
      };
      near?.solids.forEach(add);
      if (last.isUnder && Math.hypot(x - last.x, z - last.z) < UNDER_REACH_M) return;
      bridgeSolids().forEach(add);
    },
    roads: () => ROADS,
    get inSeat(): boolean {
      return near?.inSeat ?? false;
    },
    vacate(): void {
      near?.leave();
      offer = null;
    },
    dispose(): void {
      isDisposed = true;
      job = null;
      near?.dispose();
      near = null;
      budget.remove(far.name);
      far.geometry.dispose();
    },
  };
}
