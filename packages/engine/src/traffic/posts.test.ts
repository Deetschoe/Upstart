import { describe, expect, it } from 'vitest';

import { LANES } from './lanes-on-disk.js';
import { createLaneGraph } from './lanes.js';
import { createPosts, type Posts } from './posts.js';
import { decodeStreets } from './streets.js';

const X = 550;
const Z = -2600;

describe('signal posts', () => {
  const graph = createLaneGraph(decodeStreets(LANES));
  const put = (
    isRoad: (x: number, z: number) => boolean,
    isClear: (x: number, z: number) => boolean = () => true,
  ): Posts => {
    const posts = createPosts(graph, isClear, isRoad);
    for (let i = 0; i < 40; i += 1) posts.update(1, X, Z);
    return posts;
  };

  it('stand off the road, further out or further back if they have to', () => {
    // A strip of tar wider than the map says, everywhere but for a pavement now and then.
    const isRoad = (x: number, z: number): boolean => Math.floor((x + z) / 4) % 3 !== 0;
    const { list } = put(isRoad);
    expect(list.length).toBeGreaterThan(5);
    for (const post of list) expect(isRoad(post.x, post.z)).toBe(false);
  });

  it('are left out where there is only tar', () => {
    expect(put(() => true).list).toHaveLength(0);
  });
});
