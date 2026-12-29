/**
 * Golden Gate Park. Its land, roads, lakes and trees are the outer city's; what people know it by
 * is fetched and put up here when somebody comes near, and is gone again when they have left.
 */

import { BufferAttribute, BufferGeometry, Mesh, type Light } from 'three';

import type { NearPark } from '../park/near-park.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import type { WorldFrame, WorldHost, WorldLayer } from '../runtime/world-layer.js';
import type { Building, Spot, Step } from '../sights/scene.js';

const FETCH_M = 700;
const FORGOTTEN_M = 1400;
const BUILD_MS = 1.4;
const CHECK_S = 0.25;
/** From the Panhandle to the beach. */
const BOX = Object.freeze({ minX: -8070, maxX: -2990, minZ: 470, maxZ: 1645 });

const awayFrom = (x: number, z: number): number =>
  Math.hypot(Math.max(BOX.minX - x, 0, x - BOX.maxX), Math.max(BOX.minZ - z, 0, z - BOX.maxZ));

export function createParkLayer(host: WorldHost): WorldLayer {
  const { scene } = host;
  let near: NearPark | null = null;
  let job: Building<NearPark> | null = null;
  let isFetching = false;
  let isDisposed = false;
  let checkS = 0;
  let now: Step | null = null;
  let offer: Spot | null = null;
  /** The floor he is on, for what has more than one of them. */
  let lastY = 0;

  function moveTo(x: number, z: number, headingRad: number, y: number): void {
    // The floor is asked for by the place alone, so what he stands on has to be known first.
    lastY = y;
    host.movePlayer({ x, z, headingRad }, y);
  }

  function fetchNear(): void {
    isFetching = true;
    void import('../park/near-park.js')
      .then(({ nearPark }) => {
        isFetching = false;
        if (!isDisposed) job = nearPark(host, moveTo);
      })
      .catch((error: unknown) => {
        // The meadows and the woods are there without it, and it is asked for again.
        isFetching = false;
        console.warn('[upstart] the park could not be fetched:', error);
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
    const away = frame.world === 'city' ? awayFrom(frame.player.x, frame.player.z) : Infinity;
    if (away < FETCH_M && near === null && job === null && !isFetching) fetchNear();
    if (near !== null && away > FORGOTTEN_M) {
      near.dispose();
      near = null;
    }
  }

  const levelOf = (name: string): number => {
    const light = scene.getObjectByName(name) as Light | undefined;
    if (light === undefined) return 0;
    return (light.intensity * (light.color.r + light.color.g + light.color.b)) / (3 * Math.PI);
  };
  const boostNow = (): number => {
    const light = levelOf('sky-fill') + levelOf('street-light') + levelOf('sun') * 0.35;
    return Math.min(6, Math.max(1, 0.95 / Math.max(0.05, light)));
  };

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
      steerX: 0,
      steerZ: 0,
    };
    now = now === null ? next : Object.assign(now, next);
    return now;
  }

  return {
    id: 'park',
    standIns: () =>
      [true, false].map((receiveShadow) => {
        const chip = new BufferGeometry();
        const three = (...of: number[]): BufferAttribute =>
          new BufferAttribute(new Float32Array(of), 3);
        chip.setAttribute('position', three(0, 0, 0, 0.1, 0, 0, 0, 0.1, 0));
        chip.setAttribute('normal', three(0, 1, 0, 0, 1, 0, 0, 1, 0));
        chip.setAttribute('color', three(1, 1, 1, 1, 1, 1, 1, 1, 1));
        const mesh = new Mesh(chip, host.materials.get('interiors'));
        mesh.receiveShadow = receiveShadow;
        return mesh;
      }),
    update(frame): void {
      lastY = frame.player.y;
      checkS -= frame.deltaS;
      if (checkS <= 0) {
        checkS = CHECK_S;
        lookRound(frame);
        if (now !== null && near !== null) now.boost = boostNow();
      }
      build();
      if (near === null) {
        offer = null;
        return;
      }
      const step = rewrite(frame);
      near.step(step);
      offer = near.offer(step);
    },
    prompt: () => offer?.prompt ?? null,
    interact(): boolean {
      if (offer === null) return false;
      const { run } = offer;
      offer = null;
      run();
      return true;
    },
    landAt: (x, z) => (near === null || awayFrom(x, z) > 0 ? null : near.landAt(x, z, lastY)),
    surfaceAt: (x, z) => (near === null || awayFrom(x, z) > 0 ? null : near.surfaceAt(x, z, lastY)),
    collectBlockers(x, z, radiusM, out): void {
      if (awayFrom(x, z) < 20) near?.collectBlockers(x, z, lastY, radiusM, out);
    },
    collectMovers(x, z, radiusM, out): void {
      if (awayFrom(x, z) < 20) near?.collectMovers(x, z, radiusM, out);
    },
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
    },
  };
}
