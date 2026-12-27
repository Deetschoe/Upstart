import { Box3, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { SURFACE } from './city-surface.js';
import {
  SIGN_SHEET_PX,
  TRADE,
  buildFacade,
  facadeSeed,
  layOutSigns,
  type SignCell,
} from './facade-models.js';

/** Bold capitals at the sheet's size average 30 px each in the wider face, measured in Chrome. */
const measure = (text: string): number => text.length * 31;
const STONEMILL = 'mdl_fac260359369';
const box = new Box3(new Vector3(-13.45, 0, -29.4), new Vector3(13.45, 12.1, 0));

function sheet(): Map<string, SignCell> {
  return new Map(layOutSigns(measure).map((cell) => [cell.text, cell]));
}

describe('layOutSigns', () => {
  it('fits every name on the sheet without one touching another', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const cells = layOutSigns(measure);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
    expect(cells.length).toBeGreaterThan(25);
    for (const cell of cells) {
      expect(cell.x + cell.width).toBeLessThanOrEqual(SIGN_SHEET_PX);
      expect(cell.y + cell.height).toBeLessThan(SIGN_SHEET_PX - 10);
      for (const other of cells) {
        const apart =
          cell === other ||
          cell.y !== other.y ||
          cell.x + cell.width < other.x ||
          other.x + other.width < cell.x;
        expect(apart).toBe(true);
      }
    }
  });
});

describe('buildFacade', () => {
  it('fills the box it was given and faces its shops out of the front', () => {
    const geometry = buildFacade(STONEMILL, box, sheet());
    const kinds = geometry.getAttribute('surfaceB');
    const normals = geometry.getAttribute('normal');
    const shopNormals = new Set<number>();
    for (let vertex = 0; vertex < kinds.count; vertex += 1) {
      if (kinds.getX(vertex) === SURFACE.wallShop) {
        shopNormals.add(normals.getZ(vertex));
      }
    }
    expect([...shopNormals]).toEqual([1]);
    expect(geometry.boundingBox?.min.x).toBeCloseTo(-13.45, 4);
    expect(geometry.boundingBox?.max.y).toBeCloseTo(12.1, 4);
    // Two boards of five faces, on four faces of building and a front for each of two shops.
    expect(geometry.getAttribute('position').count / 3).toBe(32);
  });

  it('gives each shop its own trade, and the wall no gap between them', () => {
    const geometry = buildFacade(STONEMILL, box, null);
    const along = geometry.getAttribute('surfaceA');
    const kinds = geometry.getAttribute('surfaceB');
    const spans = new Map<number, [number, number]>();
    for (let vertex = 0; vertex < kinds.count; vertex += 1) {
      if (kinds.getX(vertex) === SURFACE.wallShop) {
        const span = spans.get(kinds.getZ(vertex)) ?? [Infinity, -Infinity];
        const u = along.getX(vertex);
        spans.set(kinds.getZ(vertex), [Math.min(span[0], u), Math.max(span[1], u)]);
      }
    }
    expect([...spans.keys()]).toEqual([TRADE.barber, TRADE.counter]);
    expect(spans.get(TRADE.barber)?.[0]).toBe(0);
    expect(spans.get(TRADE.barber)?.[1]).toBe(spans.get(TRADE.counter)?.[0]);
    expect(spans.get(TRADE.counter)?.[1]).toBeCloseTo(26.9, 3);
  });

  it('winds every face outwards, because the back of one is not drawn', () => {
    const geometry = buildFacade(STONEMILL, box, sheet());
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const at = (vertex: number): Vector3 => new Vector3().fromBufferAttribute(position, vertex);
    for (let vertex = 0; vertex < position.count; vertex += 3) {
      const a = at(vertex);
      const wound = at(vertex + 1)
        .sub(a)
        .cross(at(vertex + 2).sub(a))
        .normalize();
      expect(wound.dot(new Vector3().fromBufferAttribute(normal, vertex))).toBeCloseTo(1, 4);
    }
  });

  it('still builds a building with no signs, or no tenants', () => {
    expect(buildFacade(STONEMILL, box, null).getAttribute('position').count / 3).toBe(12);
    const empty = buildFacade('mdl_fac260359372', box, sheet());
    expect(empty.getAttribute('position').count / 3).toBe(10);
    expect(empty.getAttribute('surfaceB').getX(0)).toBe(SURFACE.wallHome);
  });

  it('keeps the shops around the spawn open at night, each under its own colour', () => {
    const ways = ['260359369', '260359378', '260361502'];
    const colours = ways.map((way) => Math.floor(((facadeSeed(way) * 41.77) % 1) * 5));
    expect(new Set(colours).size).toBe(ways.length);
    for (const way of ways) {
      expect((facadeSeed(way) * 23) % 1).toBeGreaterThanOrEqual(0.25);
    }
  });

  it('gives the same building the same look every time', () => {
    expect(facadeSeed('260359369')).toBe(facadeSeed('260359369'));
    expect(facadeSeed('260359369')).toBeGreaterThanOrEqual(0);
    expect(facadeSeed('260359369')).toBeLessThan(1);
  });
});
