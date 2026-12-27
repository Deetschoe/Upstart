/**
 * The plot each address stands on, and whether anybody lives there.
 *
 * The register gives an address one point, which can as well be in the street or next door. With
 * the outline of its plot the placing tool can tell the building of an address from the one
 * beside it, and the number of homes tells an office from a flat somebody registered.
 *
 * `companies fetch` asks the city's open data for every address that is new in the curated list.
 * What comes back is small, and in metres, so it is committed and no build needs the network.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { SourceDataError } from '../core/errors.js';
import { decodeJson, decodeSourceJson, encodeJson } from '../core/json.js';
import { writeFileEnsured } from '../core/paths.js';
import { addressKey } from './address.js';
import { toLocal, type LocalPoint } from './place.js';
import type { AddressPoint, RegistrationIndex } from './registrations.js';
import type { Curated } from './shortlist.js';
import { COMPANIES_DIR, download } from './sources.js';
import { locate } from './street.js';

/** Addresses, parcels and land use. The first two are under the PDDL, the third under CC0. */
const ADDRESSES_URL = 'https://data.sf.gov/resource/3mea-di5p.json';
const PARCELS_URL = 'https://data.sf.gov/resource/acdm-wktn.json';
const LAND_USE_URL = 'https://data.sf.gov/resource/c5ge-t6pj.json';

export const PLOTS_PATH = join(COMPANIES_DIR, 'plots.json');
/** The register can be this far out and still mean the same street. */
const AROUND_M = 350;
/** An address point can be on the pavement, a step outside its plot. */
const STEP_DEG = 0.00006;
const AT_ONCE = 6;

/** Metres on the drawn city, `[x, z]`. */
export type Ring = readonly (readonly [number, number])[];

export interface Plot {
  /** The address, as `addressKey` spells it. */
  readonly key: string;
  /** Where the city itself puts the address. `null` when it does not know it. */
  readonly at: LocalPoint | null;
  readonly homes: number;
  /** Square feet, because that is what the city counts in. */
  readonly officeSqft: number;
  /** Outlines. Empty when the city has no plot for the address. */
  readonly rings: readonly Ring[];
}

const round = (value: number): number => Math.round(value * 10) / 10;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null;

const numberFrom = (value: unknown): number => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

/** The city writes "03RD ST" where everybody else writes "3rd Street". */
export const cityAddressKey = (address: string): string | null =>
  addressKey(address.replace(/\b0(?=\d(?:st|nd|rd|th)\b)/i, ''));

/** The outer edge of every part of a GeoJSON multi-polygon. */
export function ringsOf(shape: unknown): readonly Ring[] {
  if (!isRecord(shape) || !Array.isArray(shape['coordinates'])) return [];
  return (shape['coordinates'] as readonly unknown[]).flatMap((part) => {
    const outer: unknown = Array.isArray(part) ? part[0] : null;
    if (!Array.isArray(outer)) return [];
    return [
      (outer as readonly (readonly [number, number])[]).map(([east, north]) => {
        const { x, z } = toLocal(east, north);
        return [round(x), round(z)] as const;
      }),
    ];
  });
}

async function rowsFrom(
  url: string,
  query: Readonly<Record<string, string>>,
): Promise<readonly Readonly<Record<string, unknown>>[]> {
  const { bytes } = await download(`${url}?${new URLSearchParams(query).toString()}`);
  const rows = decodeSourceJson(bytes, 'plots');
  if (!Array.isArray(rows)) throw new SourceDataError('plots', '$', 'expected a list');
  return (rows as readonly unknown[]).filter(isRecord);
}

async function readPlot(key: string, near: AddressPoint): Promise<Plot> {
  const listed = await rowsFrom(ADDRESSES_URL, {
    $select: 'address,longitude,latitude',
    $where:
      `within_circle(point,${String(near.northDeg)},${String(near.eastDeg)},${String(AROUND_M)})` +
      ` and address_number='${key.slice(0, key.indexOf(' '))}'`,
    $order: 'eas_address_id',
  });
  const row = listed.find(({ address }) => cityAddressKey(String(address)) === key);
  const east = row === undefined ? near.eastDeg : numberFrom(row['longitude']);
  const north = row === undefined ? near.northDeg : numberFrom(row['latitude']);
  const spot = toLocal(east, north);
  const at = row === undefined ? null : { x: round(spot.x), z: round(spot.z) };
  const step = (dx: number, dy: number): string =>
    `${String(east + dx * STEP_DEG)} ${String(north + dy * STEP_DEG)}`;
  const point = `POINT(${String(east)} ${String(north)})`;
  const square = `POLYGON((${[step(-1, -1), step(1, -1), step(1, 1), step(-1, 1), step(-1, -1)].join(', ')}))`;
  for (const where of [point, square]) {
    const parcels = await rowsFrom(PARCELS_URL, {
      $select: 'mapblklot,shape',
      $where: `intersects(shape,'${where}') and active=true`,
      $order: 'blklot',
    });
    // Every flat of a condominium is a row of its own, all with the outline of the whole plot.
    const outlines = new Map(parcels.map((each) => [each['mapblklot'], each['shape']]));
    if (outlines.size === 0) continue;
    const uses = await rowsFrom(LAND_USE_URL, {
      $select: 'resunits,resunits_s,mips',
      $where: `intersects(the_geom,'${where}')`,
    });
    const sum = (field: string): number =>
      uses.reduce((total, each) => total + numberFrom(each[field]), 0);
    return {
      key,
      at,
      homes: sum('resunits') + sum('resunits_s'),
      officeSqft: Math.round(sum('mips')),
      rings: [...outlines.values()].flatMap(ringsOf),
    };
  }
  return { key, at, homes: 0, officeSqft: 0, rings: [] };
}

interface PlotFile {
  /** `YYYY-MM-DD`: when the last of them was looked up. */
  readonly retrieved: string;
  readonly plots: readonly Plot[];
}

function readPlotFile(): PlotFile {
  if (!existsSync(PLOTS_PATH)) return { retrieved: '', plots: [] };
  return decodeJson(readFileSync(PLOTS_PATH), PLOTS_PATH) as PlotFile;
}

export function readPlots(): ReadonlyMap<string, Plot> {
  return new Map(readPlotFile().plots.map((plot) => [plot.key, plot]));
}

/**
 * Looks up the addresses of the list that are not written down yet, or all of them again, and
 * forgets those that have left the list. Answers with how many it looked up.
 */
export async function fetchPlots(
  curated: Curated,
  register: RegistrationIndex,
  again: boolean,
): Promise<number> {
  const file = readPlotFile();
  const known = new Map(again ? [] : file.plots.map((plot) => [plot.key, plot]));
  const lookFrom = new Map(
    curated.buildings.map((each) => [addressKey(each.address), addressKey(each.lookFrom ?? '')]),
  );
  const wanted = new Set(curated.companies.map(({ address }) => addressKey(address) ?? ''));
  const waiting = [...wanted].filter((key) => !known.has(key));
  const found = waiting.length;
  const plots = [...known.values()].filter(({ key }) => wanted.has(key));
  const work = async (): Promise<void> => {
    for (let key = waiting.shift(); key !== undefined; key = waiting.shift()) {
      const near = locate(register, lookFrom.get(key) ?? key);
      plots.push(
        near === null
          ? { key, at: null, homes: 0, officeSqft: 0, rings: [] }
          : await readPlot(key, near),
      );
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  plots.sort((a, b) => (a.key < b.key ? -1 : 1));
  const retrieved = found === 0 ? file.retrieved : new Date().toISOString().slice(0, 10);
  writeFileEnsured(PLOTS_PATH, encodeJson({ retrieved, plots }));
  return found;
}
