import { MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import type { WorldHost } from '../runtime/world-layer.js';
import { createPuppets, type Body } from './puppets.js';

const host = { materials: { get: () => new MeshBasicMaterial() } } as unknown as WorldHost;
/** A boat of one part with somebody of one part in it. */
const body: Body = {
  joints: [
    [0, 0, 0],
    [0, 1, 0],
  ],
  build(b, mark) {
    b.box(0, 0, 0, 2, 0.4, 4, { hex: 0xffffff });
    mark();
    b.box(0, 0, 0, 0.4, 1, 0.4, { hex: 0x884422 });
    mark();
  },
};

describe('a puppet that somebody stands in for', () => {
  const puppets = createPuppets(host, 'test', [body, body]);
  const drawn = (): number => {
    for (const i of [0, 1]) puppets.pose(i);
    puppets.send();
    return puppets.mesh.geometry.drawRange.count;
  };

  it('leaves the boat where it is and takes only its rider away', () => {
    const all = drawn();
    puppets.without(0, 1, 1, true);
    expect(drawn()).toBe(all * 0.75);
    puppets.without(0, 1, 1, false);
    expect(drawn()).toBe(all);
  });
});
