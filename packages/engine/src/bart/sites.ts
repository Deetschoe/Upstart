/** Which stations are standing: put up a little every frame before they are needed, and forgotten. */

import type { WorldHost } from '../runtime/world-layer.js';
import { createPeople, type People } from './people.js';
import { raiseSite, type Site } from './site.js';
import { STATIONS } from './stations.js';

const PASSING_MS = 1.6;
const WAITING_MS = 9;

export interface Sites {
  get(station: number): Site | null;
  /** Whoever waits and walks in it, once somebody has asked for them. */
  people(station: number): People | null;
  readonly all: ReadonlyMap<number, Site>;
  /** The first is put up first, and the first few get people. Those not named are taken down. */
  want(stations: readonly number[], withPeople: readonly number[]): void;
  work(isWaiting: boolean): void;
  dispose(): void;
}

export function createSites(host: WorldHost): Sites {
  const all = new Map<number, Site>();
  const folk = new Map<number, People>();
  let wanted: readonly number[] = [];
  let peopled: readonly number[] = [];
  let job: Generator<undefined, void> | null = null;

  function* raise(station: number): Generator<undefined, void> {
    const plan = STATIONS[station];
    if (plan !== undefined) all.set(station, yield* raiseSite(host, plan));
  }
  function* fill(station: number, site: Site): Generator<undefined, void> {
    folk.set(station, yield* createPeople(host, site.plan, site.group));
  }
  function next(): Generator<undefined, void> | null {
    for (const station of wanted) {
      const site = all.get(station);
      if (site === undefined) return raise(station);
      if (peopled.includes(station) && !folk.has(station)) return fill(station, site);
    }
    return null;
  }
  function empty(station: number): void {
    folk.get(station)?.dispose();
    folk.delete(station);
  }

  return {
    all,
    get: (station) => all.get(station) ?? null,
    people: (station) => folk.get(station) ?? null,
    want(stations, withPeople): void {
      wanted = stations;
      peopled = withPeople;
      // One at a time, and not while another is being put up: it might be the same one.
      if (job !== null) return;
      for (const station of folk.keys()) {
        if (withPeople.includes(station)) continue;
        empty(station);
        return;
      }
      for (const [station, site] of all) {
        if (stations.includes(station)) continue;
        empty(station);
        site.dispose();
        all.delete(station);
        return;
      }
    },
    work(isWaiting): void {
      const until = performance.now() + (isWaiting ? WAITING_MS : PASSING_MS);
      do {
        job ??= next();
        if (job === null) return;
        if (job.next().done === true) job = null;
      } while (performance.now() < until);
    },
    dispose(): void {
      job = null;
      for (const station of [...folk.keys()]) empty(station);
      for (const site of all.values()) site.dispose();
      all.clear();
    },
  };
}
