import { describe, expect, it } from 'vitest';
import {
  AMBIENT_FRACTION,
  AO_GROUND_FACTOR,
  AO_HEIGHT_M,
  FACADE_PALETTE,
  GROUND_COLOUR,
  ROADWAY_COLOUR,
  ROAD_MARKING_COLOUR,
  ROOF_COLOUR,
  SIDEWALK_COLOUR,
  SUN_DIRECTION,
  facadeColourFor,
  shadeColour,
  shadeFor,
} from './palette.js';
import { fnv1a32 } from '../core/num.js';
import type { Rgb } from './palette.js';

const ALL: readonly Rgb[] = [
  ...FACADE_PALETTE,
  ROOF_COLOUR,
  ROADWAY_COLOUR,
  SIDEWALK_COLOUR,
  ROAD_MARKING_COLOUR,
  GROUND_COLOUR,
];

describe('the palette', () => {
  it('is entirely made of byte channels', () => {
    // These go straight into a `COLOR_0` accessor as UNSIGNED_BYTE. A 256 would wrap to 0.
    for (const colour of ALL) {
      for (const channel of [colour.r, colour.g, colour.b]) {
        expect(Number.isInteger(channel)).toBe(true);
        expect(channel).toBeGreaterThanOrEqual(0);
        expect(channel).toBeLessThanOrEqual(255);
      }
    }
  });

  it('has eight distinct facades', () => {
    // Fewer reads as repetition from the air; more stops reading as a neighbourhood.
    expect(FACADE_PALETTE).toHaveLength(8);
    expect(new Set(FACADE_PALETTE.map((c) => `${c.r},${c.g},${c.b}`)).size).toBe(8);
  });

  it('keeps the road out of true black', () => {
    // Black roads read as holes under distance fog, which is the only LOD this project has.
    expect(Math.min(ROADWAY_COLOUR.r, ROADWAY_COLOUR.g, ROADWAY_COLOUR.b)).toBeGreaterThan(32);
  });
});

describe('facadeColourFor', () => {
  it('depends on the stable feature id and nothing else', () => {
    // The whole point: the building on the corner of 16th and Valencia is the same colour
    // after upstream reorders its rows, after its neighbour is demolished, and after the
    // bake is re-run on another machine.
    expect(facadeColourFor('osm:way/24601')).toEqual(facadeColourFor('osm:way/24601'));
    expect(facadeColourFor('osm:way/24601')).toBe(
      FACADE_PALETTE[fnv1a32('osm:way/24601') % FACADE_PALETTE.length],
    );
  });

  it('spreads a realistic set of ids across every entry', () => {
    // A hash that piles a neighbourhood onto two colours would look like a bug in the bake,
    // so this checks the distribution rather than only the mapping.
    const counts = new Map<string, number>();
    for (let index = 1; index <= 400; index += 1) {
      const colour = facadeColourFor(`datasf-lidar:${100_000 + index * 37}`);
      const key = `${colour.r},${colour.g},${colour.b}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    expect(counts.size).toBe(8);
    for (const count of counts.values()) expect(count).toBeGreaterThan(400 / 8 / 3);
  });

  it('never returns undefined, whatever the id', () => {
    for (const id of ['', 'osm:way/0', '💥', 'x'.repeat(500)]) {
      const colour = facadeColourFor(id);
      expect(FACADE_PALETTE).toContain(colour);
    }
  });
});

describe('SUN_DIRECTION', () => {
  it('is a unit vector pointing west-south-west and up', () => {
    expect(Math.hypot(SUN_DIRECTION.x, SUN_DIRECTION.y, SUN_DIRECTION.z)).toBeCloseTo(1, 12);
    // Azimuth 235° is WSW: −x is West, +z is South in this frame.
    expect(SUN_DIRECTION.x).toBeLessThan(0);
    expect(SUN_DIRECTION.z).toBeGreaterThan(0);
    // Elevation 42°, so mid-afternoon rather than noon — long enough shadows to read the
    // corners of a flat-shaded box.
    expect(SUN_DIRECTION.y).toBeCloseTo(Math.sin((42 * Math.PI) / 180), 12);
    expect(Math.abs(SUN_DIRECTION.x)).toBeGreaterThan(Math.abs(SUN_DIRECTION.z));
  });

  it('lights the west-facing frontages the player drives up', () => {
    // The reason for that azimuth: Valencia runs north–south, so its west-facing facades are
    // the ones a car going up it sees, and they must not be the dark side.
    const west = shadeFor(-1, 0, 0);
    const east = shadeFor(1, 0, 0);
    expect(west).toBeGreaterThan(east);
    expect(east).toBe(AMBIENT_FRACTION);
  });
});

describe('shadeFor', () => {
  it('runs from full ambient to full light and no further', () => {
    expect(shadeFor(-SUN_DIRECTION.x, -SUN_DIRECTION.y, -SUN_DIRECTION.z)).toBe(AMBIENT_FRACTION);
    expect(shadeFor(SUN_DIRECTION.x, SUN_DIRECTION.y, SUN_DIRECTION.z)).toBeCloseTo(1, 12);
    for (const normal of [
      [0, 1, 0],
      [1, 0, 0],
      [0, 0, -1],
      [0.577, 0.577, 0.577],
    ] as const) {
      const shade = shadeFor(normal[0], normal[1], normal[2]);
      expect(shade).toBeGreaterThanOrEqual(AMBIENT_FRACTION);
      expect(shade).toBeLessThanOrEqual(1);
    }
  });

  it('keeps most of the light ambient, because the engine lights the scene again', () => {
    // Anything baked here is applied on top of a real `MeshLambertMaterial` and a real
    // directional light, so a low ambient would double-darken every north face to mud.
    expect(AMBIENT_FRACTION).toBeGreaterThan(0.5);
    expect(AMBIENT_FRACTION).toBeLessThan(0.8);
  });
});

describe('shadeColour', () => {
  it('rounds to a byte and clamps at both ends', () => {
    expect(shadeColour({ r: 100, g: 100, b: 100 }, 0.5)).toEqual({ r: 50, g: 50, b: 50 });
    expect(shadeColour({ r: 101, g: 100, b: 99 }, 0.5)).toEqual({ r: 51, g: 50, b: 50 });
    expect(shadeColour({ r: 200, g: 200, b: 200 }, 4)).toEqual({ r: 255, g: 255, b: 255 });
    expect(shadeColour({ r: 200, g: 200, b: 200 }, -1)).toEqual({ r: 0, g: 0, b: 0 });
  });

  it('darkens the contact band without erasing it', () => {
    expect(AO_GROUND_FACTOR).toBeGreaterThan(0.5);
    expect(AO_GROUND_FACTOR).toBeLessThan(1);
    expect(AO_HEIGHT_M).toBeGreaterThan(0);
    const lit = shadeColour(GROUND_COLOUR, 1);
    const shaded = shadeColour(GROUND_COLOUR, AO_GROUND_FACTOR);
    expect(shaded.r).toBeLessThan(lit.r);
    expect(shaded.r).toBeGreaterThan(0);
  });
});
