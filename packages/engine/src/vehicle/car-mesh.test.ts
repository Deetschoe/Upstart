import { Color, Scene, type BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';

import { PALETTE, createMaterialRegistry } from '../render/materials.js';
import { SceneBudget } from '../render/scene-budget.js';

import { createCarMesh } from './car-mesh.js';

function build(): ReturnType<typeof createCarMesh> {
  return createCarMesh(new SceneBudget(new Scene()), createMaterialRegistry());
}

/**
 * Every distinct vertex colour in a geometry, rounded and stringified.
 *
 * The values in the buffer are **linear**, not sRGB: `new Color(0x2a3038)` converts on
 * construction under Three.js colour management. So the expectation is built by running the
 * palette entry through the same constructor rather than by formatting the hex back out —
 * comparing against `#2a3038` would fail on a correct buffer.
 */
function colours(attribute: BufferAttribute): Set<string> {
  const found = new Set<string>();
  for (let vertex = 0; vertex < attribute.count; vertex += 1) {
    found.add(key(attribute.getX(vertex), attribute.getY(vertex), attribute.getZ(vertex)));
  }
  return found;
}

function key(r: number, g: number, b: number): string {
  return [r, g, b].map((channel) => channel.toFixed(4)).join(',');
}

function paletteKey(value: number): string {
  const colour = new Color(value);
  return key(colour.r, colour.g, colour.b);
}

function attribute(mesh: { geometry: { getAttribute(name: string): unknown } }): BufferAttribute {
  return mesh.geometry.getAttribute('color') as BufferAttribute;
}

describe('car mesh', () => {
  it('routes every glass-coloured face out of the shell and none of the bodywork', () => {
    // The split is done by comparing colours as the faces are emitted, which is compact but
    // easy to break by painting a new panel with the glass colour. Asserting on the vertex
    // buffers catches that at its actual consequence: a body panel you can see through.
    //
    // The shell carries three colours — paint, cabin, trim — and the glazing exactly one. A
    // cabin liner that leaked into the glass buffer would be a transparent interior, which
    // is the same bug as an opaque window and just as invisible in the source.
    const car = build();

    expect(colours(attribute(car.glass))).toEqual(new Set([paletteKey(PALETTE.carGlass)]));
    expect(colours(attribute(car.body))).toEqual(
      new Set([
        paletteKey(PALETTE.carBody),
        paletteKey(PALETTE.carCabin),
        paletteKey(PALETTE.carTrim),
      ]),
    );
  });

  it('loses no triangles in the split', () => {
    // 304 as two meshes: 21 solids at 12 triangles each, plus the steering wheel's 52. A
    // face routed to neither buffer would simply vanish, which is a hole rather than an
    // error, and nothing else in the build would say so.
    const car = build();
    const shell = attribute(car.body).count;
    const glazing = attribute(car.glass).count;

    expect(glazing).toBeGreaterThan(0);
    expect((shell + glazing) / 3).toBe(21 * 12 + 52);
  });

  it('hangs the glazing off the same node as the shell', () => {
    // The lean is applied to one node. If the glazing is not under it, the lamp lenses —
    // which live in the glass buffer, because faces are routed there by colour — stay level
    // while the shell rolls, and the lights visibly slide out of the car in every corner.
    const car = build();

    expect(car.body.parent).toBe(car.tilt);
    expect(car.glass.parent).toBe(car.tilt);
    expect(car.tilt.parent).toBe(car.root);
    // The wheels stay on the road: they are on `root`, not on the sprung mass.
    expect(car.wheels.parent).toBe(car.root);
  });

  it('keeps the interior behind the glass at every height', () => {
    // The cabin liner and the steering wheel are the only dark things that sit inside the
    // glazed volume, and the glazing leans in as it rises — 0.12 m of tumblehome per side,
    // 0.28 m of windscreen rake. Interior geometry with vertical walls would be inside the
    // glass at the belt line and *outside* it at the roof, printing a black band across the
    // top of the doors. Nothing else in the build would object: it is a well-formed solid
    // in a legal buffer, just visible from the wrong side of the car.
    //
    // The envelope is restated here on purpose rather than imported. A test that reads the
    // same constants as the code it checks agrees with it by construction.
    const surface = (y: number): { halfWidthM: number; frontZ: number; rearZ: number } => {
      const t = (y - 0.7) / (1.4 - 0.7);
      return { halfWidthM: 0.84 - 0.12 * t, frontZ: 0.62 - 0.28 * t, rearZ: -0.75 + 0.13 * t };
    };

    const car = build();
    const positions = car.body.geometry.getAttribute('position') as BufferAttribute;
    const colour = attribute(car.body);
    const interior = new Set([paletteKey(PALETTE.carCabin), paletteKey(PALETTE.carTrim)]);
    let checked = 0;

    for (let vertex = 0; vertex < positions.count; vertex += 1) {
      const y = positions.getY(vertex);
      // Below the belt line the interior is enclosed by opaque bodywork — the tub, the
      // skirt — where being wide is not a bug and the lower rim of the wheel legitimately
      // disappears behind the dashboard.
      if (y < 0.7) {
        continue;
      }
      if (!interior.has(key(colour.getX(vertex), colour.getY(vertex), colour.getZ(vertex)))) {
        continue;
      }
      const limit = surface(y);
      const where = `vertex ${String(vertex)} at y ${y.toFixed(3)}`;

      expect(y, where).toBeLessThanOrEqual(1.4);
      expect(Math.abs(positions.getX(vertex)), where).toBeLessThanOrEqual(limit.halfWidthM);
      expect(positions.getZ(vertex), where).toBeLessThanOrEqual(limit.frontZ);
      expect(positions.getZ(vertex), where).toBeGreaterThanOrEqual(limit.rearZ);
      checked += 1;
    }

    // Guards the guard: a liner that stopped being emitted would pass every assertion above
    // by having nothing to assert on.
    expect(checked).toBeGreaterThan(0);
  });

  it('draws the glazing transparent and keeps it out of the shadow map', () => {
    // A transparent caster prints a solid shadow: the depth pass has no notion of alpha, so
    // the glass would stamp a black cabin onto the road under a car that already casts one.
    const car = build();
    const material = Array.isArray(car.glass.material) ? car.glass.material[0] : car.glass.material;

    expect(material?.transparent).toBe(true);
    expect(material?.opacity).toBeLessThan(1);
    // Off, so the glass never occludes the character sitting behind it. Depth *testing*
    // stays on, which is what still hides the far window behind him.
    expect(material?.depthWrite).toBe(false);
    expect(car.glass.castShadow).toBe(false);
    expect(car.body.castShadow).toBe(true);
  });
});
