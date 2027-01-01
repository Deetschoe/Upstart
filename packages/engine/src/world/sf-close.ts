/**
 * The squares of the model as they look from close by, on a phone: fetched as the player comes near.
 *
 * The whole city is 26 MB, and a phone on a mobile line took half a minute to start with it. So
 * `scripts/sf-phone-city.mjs` cuts it up: the first download has every square as it looks from afar,
 * and this fetches the rest. Until a square has come its simple copy stands in, which is what the
 * phone shows of it from `farCopyM` on. What has come stays: it is kept packed when it is far off
 * (`sf-packed.ts`), and somebody who drives back must not wait for it twice.
 *
 * A computer has all of them from the start and nothing here runs.
 */
import { Mesh, type Material, type Object3D } from 'three';

import type { NearSquares } from '../outer/city.js';
import { deviceProfile } from '../render/device-profile.js';
import { SF_CHUNK_M } from './sf-chunks.js';
import type { CitySquare } from './sf-facing.js';
import { PHONE_FOLDER } from './sf-files.js';
import {
  FAR_SLACK,
  awayOf,
  forgetSquare,
  isFarthest,
  levelOf,
  restyle,
  unpackCity,
} from './sf-squares.js';

/** Fetched this far before it is wanted: ten seconds and more at any speed a car has. */
const AHEAD_M = 400;
/** Behind the loading screen only what the player will stand beside. The rest comes while they look. */
export const BESIDE_M = 160;
/** A download that failed is not asked for again sooner than this. */
const AGAIN_MS = 5000;
/** How long the loading screen waits for the first ones. The simple copies are a city too. */
const FIRST_WAIT_MS = 5000;
const LOOK_MS = 100;

export interface CloseSquares {
  readonly near: NearSquares;
  /** Fetches what is wanted here and hangs up one of those that have come. Once a frame. */
  step(x: number, z: number, isHeld?: boolean): void;
  /** Whether everything round here is as it will stay, or is not going to come soon. Asks for it. */
  isReady(x: number, z: number, roundM?: number): boolean;
  /** Waits for what stands round a place, and not for long. */
  arrive(x: number, z: number): Promise<void>;
  dispose(): void;
}

interface Place {
  readonly file: string;
  readonly square: CitySquare;
  state: 'missing' | 'underway' | 'here';
  failedMs: number;
}

type Get = (file: string, signal: AbortSignal) => Promise<Response>;

const ask: Get = (file, signal) => fetch(PHONE_FOLDER + file, { cache: 'no-cache', signal });

/** From the edge of a square. */
function awayM({ square: { position } }: Place, x: number, z: number): number {
  const half = SF_CHUNK_M / 2;
  return Math.hypot(
    Math.max(Math.abs(position.x - x) - half, 0),
    Math.max(Math.abs(position.z - z) - half, 0),
  );
}

/**
 * @param squares The city's, as they stand in the scene.
 * @returns Null when every one of them is complete.
 */
export function openCloseSquares(
  squares: readonly CitySquare[],
  materials: Material[],
  get: Get = ask,
): CloseSquares | null {
  const places: Place[] = squares
    .filter(({ levels }) => levels.every(({ object }) => isFarthest(object)))
    .map((square) => ({
      file: `${square.name.replace(/^sf-/, '')}.bin`,
      square,
      state: 'missing',
      failedMs: -Infinity,
    }));
  if (places.length === 0) return null;

  const { farCopyM, downloads } = deviceProfile();
  const wantedM = (farCopyM ?? 0) + AHEAD_M;
  const near = { meshes: new Set<Mesh>(), version: 0 };
  const closing = new AbortController();
  /** What has come and waits for its frame. */
  const landed: (() => void)[] = [];
  let underway = 0;
  let lookedMs = -Infinity;

  function hang(place: Place, file: Object3D): void {
    const { square } = place;
    for (const mesh of file.children.flatMap(({ children }) => children)) {
      if (!(mesh instanceof Mesh) || levelOf(mesh.name) !== 0) continue;
      restyle(mesh, materials);
      square.addLevel(mesh, awayOf(mesh.name), FAR_SLACK);
      mesh.updateMatrixWorld(true);
      // Which of the two is drawn is found out before the next picture. Both would flicker.
      mesh.visible = false;
      square.settle([mesh], mesh);
      forgetSquare(mesh);
      near.meshes.add(mesh);
      near.version += 1;
    }
    place.state = 'here';
  }

  async function run(place: Place): Promise<void> {
    place.state = 'underway';
    underway += 1;
    try {
      const response = await get(place.file, closing.signal);
      if (!response.ok) throw new Error(`${place.file}: ${String(response.status)}`);
      const file = await unpackCity(await response.arrayBuffer(), deviceProfile().forgets);
      if (!closing.signal.aborted) landed.push(() => hang(place, file));
    } catch (error) {
      place.state = 'missing';
      if (closing.signal.aborted) return;
      place.failedMs = performance.now();
      console.warn('[upstart] a square of the city did not come:', error);
    } finally {
      underway -= 1;
    }
  }

  const mayAsk = ({ state, failedMs }: Place): boolean =>
    state === 'missing' && performance.now() - failedMs >= AGAIN_MS;

  function look(x: number, z: number, isHeld: boolean): void {
    lookedMs = performance.now();
    const wanted = places
      .filter(
        (place) =>
          mayAsk(place) &&
          Math.hypot(place.square.position.x - x, place.square.position.z - z) < wantedM &&
          (!isHeld || awayM(place, x, z) <= BESIDE_M),
      )
      .sort((one, other) => awayM(one, x, z) - awayM(other, x, z));
    for (const place of wanted.slice(0, Math.max(0, downloads - underway))) void run(place);
  }

  function isReady(x: number, z: number, roundM = BESIDE_M): boolean {
    let isHere = true;
    for (const place of places) {
      if (place.state === 'here' || awayM(place, x, z) > roundM) continue;
      if (place.state === 'missing') {
        if (!mayAsk(place)) continue;
        void run(place);
      }
      isHere = false;
    }
    return isHere;
  }

  return {
    near,
    step(x, z, isHeld = false): void {
      landed.shift()?.();
      if (performance.now() - lookedMs > LOOK_MS) look(x, z, isHeld);
    },
    isReady,
    async arrive(x, z): Promise<void> {
      const sinceMs = performance.now();
      while (!isReady(x, z) && performance.now() - sinceMs < FIRST_WAIT_MS) {
        await new Promise((resolve) => setTimeout(resolve, 20));
        while (landed.length > 0) landed.shift()?.();
        if (closing.signal.aborted) return;
      }
    },
    dispose(): void {
      closing.abort();
      landed.length = 0;
      near.meshes.clear();
      near.version += 1;
    },
  };
}
