/**
 * Reading an Overpass `out body geom` response.
 *
 * OpenStreetMap contributes two things the bake cannot get anywhere else: the street
 * network, and **stable identity**. `osm:way/24601` is the id a human editor's delta will
 * target years from now, so the reader's first job is to preserve element ids exactly and
 * never, under any circumstance, fall back to an array position.
 *
 * Everything is returned sorted by id. Overpass's `qt` ordering is stable for a given
 * database state, but relying on a server's iteration order for byte-reproducible output
 * is a bet with no upside.
 */

import { osmFeatureId } from '@grandfun/shared';
import type { SourceFeatureId } from '@grandfun/shared';
import { SourceDataError } from '../core/errors.js';
import { decodeSourceJson } from '../core/json.js';
import type { GeoPosition } from './geojson.js';

export type OsmTags = Readonly<Record<string, string>>;

export interface OsmWay {
  readonly id: number;
  readonly featureId: SourceFeatureId;
  readonly tags: OsmTags;
  /** Node positions in order, as `[longitude, latitude]`. */
  readonly geometry: readonly GeoPosition[];
  /** True when the first and last node coincide — Overpass does not say so explicitly. */
  readonly closed: boolean;
}

export interface OsmNode {
  readonly id: number;
  readonly featureId: SourceFeatureId;
  readonly tags: OsmTags;
  readonly position: GeoPosition;
}

export interface OsmExtract {
  readonly ways: readonly OsmWay[];
  readonly nodes: readonly OsmNode[];
  /** Ways Overpass returned without geometry, e.g. clipped at the query boundary. */
  readonly waysWithoutGeometry: number;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function readTags(raw: unknown, sourceId: string, locator: string): OsmTags {
  const record = asRecord(raw);
  if (record === null) return {};
  const tags: Record<string, string> = {};
  for (const [key, value] of Object.entries(record)) {
    if (typeof value !== 'string') {
      throw new SourceDataError(sourceId, `${locator}.tags.${key}`, 'tag value is not a string');
    }
    tags[key] = value;
  }
  return tags;
}

function readPosition(
  record: Record<string, unknown>,
  sourceId: string,
  locator: string,
): GeoPosition {
  const latitude = record['lat'];
  const longitude = record['lon'];
  if (typeof latitude !== 'number' || typeof longitude !== 'number') {
    throw new SourceDataError(sourceId, locator, 'element has no numeric lat/lon');
  }
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new SourceDataError(sourceId, locator, 'element position is not finite');
  }
  return [longitude, latitude];
}

export function readOsmExtract(bytes: Uint8Array, sourceId: string): OsmExtract {
  const root = asRecord(decodeSourceJson(bytes, sourceId));
  if (root === null) {
    throw new SourceDataError(sourceId, '$', 'payload is not a JSON object');
  }
  const elements = root['elements'];
  if (!Array.isArray(elements)) {
    throw new SourceDataError(sourceId, '$.elements', 'missing or not an array');
  }

  const ways: OsmWay[] = [];
  const nodes: OsmNode[] = [];
  let waysWithoutGeometry = 0;

  for (let index = 0; index < elements.length; index += 1) {
    const locator = `$.elements[${String(index)}]`;
    const element = asRecord(elements[index]);
    if (element === null) {
      throw new SourceDataError(sourceId, locator, 'element is not an object');
    }
    const id = element['id'];
    if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) {
      throw new SourceDataError(
        sourceId,
        `${locator}.id`,
        `expected a positive integer element id, found ${JSON.stringify(id)}`,
      );
    }
    const tags = readTags(element['tags'], sourceId, locator);

    if (element['type'] === 'way') {
      const geometry = element['geometry'];
      if (!Array.isArray(geometry)) {
        // A way whose nodes all fall outside the query box comes back bare. Not an error:
        // the query asked for a box and Overpass answered honestly.
        waysWithoutGeometry += 1;
        continue;
      }
      const positions: GeoPosition[] = [];
      for (let point = 0; point < geometry.length; point += 1) {
        const node = asRecord(geometry[point]);
        if (node === null) {
          // Overpass writes `null` for a node it could not resolve inside a clipped way.
          continue;
        }
        positions.push(readPosition(node, sourceId, `${locator}.geometry[${String(point)}]`));
      }
      if (positions.length < 2) {
        waysWithoutGeometry += 1;
        continue;
      }
      const first = positions[0];
      const last = positions[positions.length - 1];
      ways.push({
        id,
        featureId: osmFeatureId('way', id),
        tags,
        geometry: positions,
        closed:
          first !== undefined && last !== undefined && first[0] === last[0] && first[1] === last[1],
      });
    } else if (element['type'] === 'node') {
      nodes.push({
        id,
        featureId: osmFeatureId('node', id),
        tags,
        position: readPosition(element, sourceId, locator),
      });
    }
    // Relations are not requested and are ignored if a future query returns them: DataSF
    // is the authoritative footprint source, so multipolygon buildings add parsing
    // complexity for geometry the bake would discard anyway.
  }

  ways.sort((a, b) => a.id - b.id);
  nodes.sort((a, b) => a.id - b.id);
  return { ways, nodes, waysWithoutGeometry };
}
