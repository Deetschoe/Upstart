/**
 * `foldDeltas` is the runtime's reading of the delta log; these are the rules from
 * content/deltas/README.md restated as assertions.
 */

import { describe, expect, it } from 'vitest';
import type { EditDelta, LocalTransform } from '@grandfun/shared';
import { foldDeltas } from './delta-layer.js';

const IDENTITY: LocalTransform = {
  position: { x: 1, y: 0, z: 2 },
  rotation: { x: 0, y: 0, z: 0, w: 1 },
  scale: { x: 1, y: 1, z: 1 },
};

function add(featureId: string, ts: number, model = 'mdl_testprop'): EditDelta {
  return {
    deltaId: `d${String(ts)}`,
    op: 'add',
    author: 'test',
    ts,
    baseBakeRevision: 1,
    featureId: featureId as EditDelta extends { featureId: infer T } ? T : never,
    modelId: model,
    transform: IDENTITY,
  } as EditDelta;
}

describe('foldDeltas', () => {
  it('an add renders, and a later delete of it removes it entirely', () => {
    const net = foldDeltas([
      add('grandfun:t/1', 1),
      {
        deltaId: 'd2',
        op: 'delete',
        author: 'test',
        ts: 2,
        baseBakeRevision: 1,
        target: 'grandfun:t/1',
      } as EditDelta,
    ]);
    expect(net.adds.size).toBe(0);
    expect(net.hiddenBaked.size).toBe(0);
  });

  it('a delete of a baked feature hides it', () => {
    const net = foldDeltas([
      {
        deltaId: 'd1',
        op: 'delete',
        author: 'test',
        ts: 1,
        baseBakeRevision: 1,
        target: 'osm:way/123',
      } as EditDelta,
    ]);
    expect(net.hiddenBaked.has('osm:way/123' as never)).toBe(true);
  });

  it('a replace of a baked feature hides it and records the stand-in', () => {
    const net = foldDeltas([
      {
        deltaId: 'd1',
        op: 'replace',
        author: 'test',
        ts: 1,
        baseBakeRevision: 1,
        target: 'osm:way/9',
        modelId: 'mdl_facade9',
        transform: IDENTITY,
      } as EditDelta,
    ]);
    expect(net.hiddenBaked.has('osm:way/9' as never)).toBe(true);
    expect(net.replacements).toHaveLength(1);
    expect(net.replacements[0]?.modelId).toBe('mdl_facade9');
  });

  it('ops apply in (ts, deltaId) order regardless of array order', () => {
    const moved: LocalTransform = { ...IDENTITY, position: { x: 9, y: 0, z: 9 } };
    const net = foldDeltas([
      {
        deltaId: 'd2',
        op: 'move',
        author: 'test',
        ts: 2,
        baseBakeRevision: 1,
        target: 'grandfun:t/1',
        transform: moved,
      } as EditDelta,
      add('grandfun:t/1', 1),
    ]);
    expect(net.adds.get('grandfun:t/1' as never)?.transform.position.x).toBe(9);
  });
});
