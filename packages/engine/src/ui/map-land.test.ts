import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Profile from '../render/device-profile.js';
import { isOnCoast } from './coast.js';
import { createMapLand, type MapCanvas, type MapSource } from './map-land.js';
import { mapViewFor, windowOf } from './map-view.js';

const device = vi.hoisted(() => ({ isPhone: true }));
vi.mock('../render/device-profile.js', async (importOriginal) => {
  const real = await importOriginal<typeof Profile>();
  const phone = real.profileFor({ isTouch: true, shortSide: 393, memoryGb: undefined });
  const computer = real.profileFor({ isTouch: false, shortSide: 900, memoryGb: undefined });
  return { ...real, deviceProfile: () => (device.isPhone ? phone : computer) };
});

interface Sheet {
  width: number;
  height: number;
  /** The rows that were written into it. */
  rows: number;
}
let sheets: Sheet[] = [];
let nowMs = 0;

/** As much of a canvas as the painter asks for. Every row that is written takes a tenth of a ms. */
function sheet(): Sheet & { getContext: () => unknown } {
  const made = {
    width: 0,
    height: 0,
    rows: 0,
    getContext: () => ({
      createImageData: (wide: number) => ({ data: new Uint8ClampedArray(wide * 4) }),
      putImageData: () => {
        made.rows += 1;
        nowMs += 0.1;
      },
    }),
  };
  sheets.push(made);
  return made;
}

/** The pictures of the land that were laid on the map, in this one painting of it. */
let laid: Sheet[] = [];
/** How far down the map the finished part of each of them goes, in canvas pixels. */
let feet: number[] = [];
const ctx = {
  canvas: { width: 300, height: 600 },
  fillRect: () => undefined,
  drawImage: (from: Sheet, _left: number, top: number, _wide: number, tall: number) => {
    laid.push(from);
    feet.push(from.rows === from.height ? Infinity : top + (tall * from.rows) / from.height);
  },
};
const canvas = { ctx, wide: 300, high: 600, ratio: 1 } as unknown as MapCanvas;

const WORLD = Object.freeze({ minX: -9000, maxX: 5000, minZ: -4000, maxZ: 7000 });
const source: MapSource = {
  key: 'somewhere',
  label: 'Somewhere',
  rampM: 100,
  bounds: WORLD,
  around: null,
  followM: 0,
  heightAt: () => 10,
  surfaceAt: () => 'yard',
  isHere: null,
  boxes: null,
  gridM: 0,
};
const look = Object.freeze({ x: 0, z: 2000, spanM: 3000 });
const view = mapViewFor(windowOf(look, 0.5), 300, 600);

beforeEach(() => {
  [sheets, laid, feet, nowMs] = [[], [], [], 0];
  device.isPhone = true;
  vi.stubGlobal('document', { createElement: sheet });
  vi.useFakeTimers();
  vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const held = (): number => sheets.reduce((sum, { width, height }) => sum + width * height, 0);

describe('the land of the map', () => {
  it('is never laid on it in half', () => {
    const land = createMapLand();
    for (let frame = 0; frame < 4000; frame += 1) {
      // It is moved about for a while, and then left alone.
      land.grow(source, look, canvas, frame < 40 ? 0 : 1000, 3);
      [laid, feet] = [[], []];
      land.paint(source, look, view, canvas);
      for (const foot of feet) expect(foot).toBeGreaterThanOrEqual(canvas.high - 0.01);
    }
    expect(laid.length).toBeGreaterThanOrEqual(2);
  });

  it('is there before the whole world is, where somebody looks closely', () => {
    const close = { ...look, spanM: 2000 };
    const framesTo = (stillMs: number): number => {
      const land = createMapLand();
      laid = [];
      let frames = 0;
      for (; laid.length === 0; frames += 1) {
        land.grow(source, close, canvas, stillMs, 3);
        land.paint(source, look, view, canvas);
      }
      return frames;
    };
    // While it is moved about there is only the whole world to wait for.
    expect(framesTo(Infinity)).toBeLessThan(framesTo(0));
  });

  it('gets on in a browser that does not say what time is left', () => {
    vi.stubGlobal('requestIdleCallback', undefined);
    Reflect.deleteProperty(globalThis, 'requestIdleCallback');
    const land = createMapLand();
    land.prepare(source);
    const before = sheets[0]?.rows ?? 0;
    vi.runAllTimers();
    expect(sheets[0]?.rows).toBeGreaterThan(before);
  });

  it('gives back what only an open map needs', () => {
    const land = createMapLand();
    for (let frame = 0; frame < 4000; frame += 1) land.grow(source, look, canvas, 1000, 3);
    const open = held();
    land.prepare(source);
    expect(held()).toBe(open);
    nowMs += 2000;
    land.prepare(source);
    // The sharp picture of what was looked at, a sample to every pixel of the map.
    expect(open - held()).toBeGreaterThanOrEqual(300 * 600);
    laid = [];
    land.paint(source, look, view, canvas);
    expect(laid.length).toBeGreaterThan(0);
    for (const each of laid) expect(each.width).toBeGreaterThan(0);
  });
});

describe('the land of the map on a computer', () => {
  beforeEach(() => {
    device.isPhone = false;
  });

  it('shows the world from the first rows of it', () => {
    const land = createMapLand();
    land.grow(source, look, canvas, 1000, 3);
    land.paint(source, look, view, canvas);
    expect(laid).toHaveLength(1);
    expect(laid[0]?.rows).toBeLessThan(laid[0]?.height ?? 0);
  });

  it('keeps what it has for the next look', () => {
    const land = createMapLand();
    for (let frame = 0; frame < 4000; frame += 1) land.grow(source, look, canvas, 1000, 3);
    const open = held();
    nowMs += 2000;
    land.prepare(source);
    expect(held()).toBe(open);
  });
});

describe('the plain shape of the city', () => {
  it('has the whole south on it', () => {
    for (const [name, x, z] of [
      ['Mission', 130, 2480],
      ['Sunset', -6000, 2900],
      ['Richmond', -5800, -250],
      ['Presidio', -4500, -2300],
      ['Bernal Heights', 411, 3993],
      ['Bayview', 2650, 5300],
      ['Excelsior', -689, 6050],
      ['Ingleside', -3944, 6250],
      ['Ocean View', -4032, 7400],
      ['Visitacion Valley', 1158, 7350],
    ] as const)
      expect(isOnCoast(x, z), name).toBe(true);
  });

  it('has none in the ocean and in the Bay', () => {
    expect(isOnCoast(-8900, 2000)).toBe(false);
    expect(isOnCoast(-337, -4400)).toBe(false);
    expect(isOnCoast(3900, 1000)).toBe(false);
  });
});
