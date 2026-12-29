import { MeshBasicMaterial } from 'three';
import { afterEach, describe, expect, it } from 'vitest';

import type { WorldHost } from '../runtime/world-layer.js';
import { pictureLook } from '../ui/picture-look.js';
import { paint, parkBuilder, putUp } from './parts.js';

const host = { materials: { get: () => new MeshBasicMaterial() } } as unknown as WorldHost;
const GREY = paint(0x808080);

/** A ceiling, a floor and a lit ceiling, and the colour of the first corner of each. */
function room(): { colours(): number[][]; light(boost: number): void } {
  const b = parkBuilder();
  const under = (): void => { b.quad([0, 2, 0], [1, 2, 0], [1, 2, 1], [0, 2, 1], GREY); }; // prettier-ignore
  under();
  b.quad([0, 0, 1], [1, 0, 1], [1, 0, 0], [0, 0, 0], GREY);
  b.shining(under);
  const { mesh, light } = putUp(host, 'room', b.finish(), { x: 0, y: 0, z: 0 });
  const colour = mesh.geometry.getAttribute('color');
  return {
    light,
    colours: () => [0, 6, 12].map((i) => [colour.getX(i), colour.getY(i), colour.getZ(i)]),
  };
}

describe('the ceilings of the park', () => {
  afterEach(() => {
    pictureLook().setName('print');
  });

  it('are painted for the printed look alone, and get it back', () => {
    const { colours } = room();
    const printed = colours();
    const [ceiling, floor, lit] = printed as [number[], number[], number[]];
    expect(ceiling[1]).toBeGreaterThan(floor[1]! * 2);
    expect(lit[1]).toBeCloseTo(ceiling[1]!);
    pictureLook().setName('real');
    for (const one of colours()) one.forEach((c, i) => { expect(c).toBeCloseTo(floor[i]!, 5); }); // prettier-ignore
    pictureLook().setName('print');
    colours().forEach((one, k) => { one.forEach((c, i) => { expect(c).toBeCloseTo(printed[k]![i]!, 5); }); }); // prettier-ignore
  });

  it('are lit in the evening in either look', () => {
    pictureLook().setName('real');
    const { colours, light } = room();
    const [ceiling, , lit] = colours() as [number[], number[], number[]];
    light(2);
    const [stillCeiling, , brighter] = colours() as [number[], number[], number[]];
    expect(stillCeiling[1]).toBeCloseTo(ceiling[1]!, 5);
    expect(brighter[1]).toBeCloseTo(lit[1]! * 2, 5);
  });
});
