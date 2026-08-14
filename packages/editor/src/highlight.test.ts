import { describe, expect, it } from 'vitest';
import { sourceFeatureId, tileIdFromCoord } from '@grandfun/shared';
import { Color, Object3D } from 'three';
import { SELECTION_TINT, createSelectionHighlight } from './highlight.js';
import type { PickSource } from './picking.js';
import type { SelectionEntry } from './selection.js';

const TILE = tileIdFromCoord({ x: 0, z: 0 });
const A = sourceFeatureId('osm', 'way/1');
const B = sourceFeatureId('osm', 'way/2');

/**
 * Stands in for `BatchedMesh`/`InstancedMesh`: the highlight matches the colour API
 * structurally, so a fake that has the two methods is exactly as valid a target as the
 * real class — and does not need a WebGL context to write to.
 */
class TintableMesh extends Object3D {
  readonly colors = new Map<number, Color>();
  readonly writes: number[] = [];
  instanceColor: { needsUpdate: boolean } | null = { needsUpdate: false };

  setColorAt(index: number, color: Color): void {
    this.colors.set(index, color.clone());
    this.writes.push(index);
  }

  getColorAt(index: number, target: Color): Color {
    const stored = this.colors.get(index);
    // Three answers white for an instance that has never been written.
    return stored === undefined ? target.setRGB(1, 1, 1) : target.copy(stored);
  }
}

function entry(
  featureId: SelectionEntry['featureId'],
  object: Object3D,
  index: number,
  source: PickSource = 'batch',
): SelectionEntry {
  return { featureId, tileId: TILE, object, source, index };
}

describe('the selection highlight', () => {
  it('multiplies the instance colour rather than allocating a material', () => {
    const mesh = new TintableMesh();
    const highlight = createSelectionHighlight();

    highlight.set([entry(A, mesh, 4)]);

    expect(highlight.count).toBe(1);
    const painted = mesh.colors.get(4);
    expect(painted?.r).toBeCloseTo(SELECTION_TINT.r, 6);
    expect(painted?.g).toBeCloseTo(SELECTION_TINT.g, 6);
    expect(painted?.b).toBeCloseTo(SELECTION_TINT.b, 6);
  });

  it('restores the colour the mesh already had, not white', () => {
    const mesh = new TintableMesh();
    mesh.colors.set(0, new Color().setRGB(0.25, 0.5, 0.75));
    const highlight = createSelectionHighlight();

    highlight.set([entry(A, mesh, 0)]);
    highlight.clear();

    const restored = mesh.colors.get(0);
    expect(restored?.r).toBeCloseTo(0.25, 6);
    expect(restored?.g).toBeCloseTo(0.5, 6);
    expect(restored?.b).toBeCloseTo(0.75, 6);
    expect(highlight.count).toBe(0);
  });

  it('leaves a deselected instance exactly as it found it', () => {
    const mesh = new TintableMesh();
    const highlight = createSelectionHighlight();

    highlight.set([entry(A, mesh, 0), entry(B, mesh, 1)]);
    highlight.set([entry(A, mesh, 0)]);

    expect(highlight.count).toBe(1);
    expect(mesh.colors.get(1)?.getHex()).toBe(0xffffff);
    expect(mesh.colors.get(0)?.r).toBeCloseTo(SELECTION_TINT.r, 6);
  });

  it('does not repaint an instance that is still selected', () => {
    const mesh = new TintableMesh();
    const highlight = createSelectionHighlight();

    highlight.set([entry(A, mesh, 2)]);
    const afterFirst = mesh.writes.length;
    highlight.set([entry(A, mesh, 2)]);

    // Repainting would multiply the tint into the already-tinted colour and store that as
    // the value to restore, so a second click would leave the building permanently bright.
    expect(mesh.writes.length).toBe(afterFirst);
  });

  it('untints the old mesh when a tile reloads under the selection', () => {
    const old = new TintableMesh();
    const reloaded = new TintableMesh();
    const highlight = createSelectionHighlight();

    highlight.set([entry(A, old, 3)]);
    highlight.set([entry(A, reloaded, 9)]);

    expect(old.colors.get(3)?.getHex()).toBe(0xffffff);
    expect(reloaded.colors.get(9)?.r).toBeCloseTo(SELECTION_TINT.r, 6);
    expect(highlight.count).toBe(1);
  });

  it('flags a merged-bucket hit as un-highlightable instead of tinting the tile', () => {
    const merged = new TintableMesh();
    const highlight = createSelectionHighlight();

    highlight.set([entry(A, merged, -1, 'object')]);

    expect(highlight.count).toBe(0);
    expect(highlight.unsupported).toBe(1);
    expect(merged.writes).toEqual([]);
  });

  it('counts an object with no per-instance colour API as unsupported', () => {
    const plain = new Object3D();
    const highlight = createSelectionHighlight();

    highlight.set([entry(A, plain, 0, 'instance')]);

    expect(highlight.count).toBe(0);
    expect(highlight.unsupported).toBe(1);
  });

  it('marks the instance colour attribute for upload', () => {
    const mesh = new TintableMesh();
    const highlight = createSelectionHighlight();

    highlight.set([entry(A, mesh, 0)]);

    // `InstancedMesh.setColorAt` allocates the attribute but leaves needsUpdate alone, so
    // the tint would not reach the GPU until something else dirtied it.
    expect(mesh.instanceColor?.needsUpdate).toBe(true);
  });

  it('survives a mesh that has no instance colour attribute at all', () => {
    const mesh = new TintableMesh();
    mesh.instanceColor = null;
    const highlight = createSelectionHighlight();

    expect(() => {
      highlight.set([entry(A, mesh, 0)]);
      highlight.clear();
    }).not.toThrow();
  });

  it('honours a caller-supplied tint', () => {
    const mesh = new TintableMesh();
    const highlight = createSelectionHighlight({ tint: { r: 1, g: 3, b: 1 } });

    highlight.set([entry(A, mesh, 0)]);

    expect(mesh.colors.get(0)?.g).toBeCloseTo(3, 6);
  });

  it('resets the unsupported count on every set', () => {
    const mesh = new TintableMesh();
    const highlight = createSelectionHighlight();

    highlight.set([entry(A, mesh, 0, 'object')]);
    expect(highlight.unsupported).toBe(1);
    highlight.set([entry(B, mesh, 1)]);
    expect(highlight.unsupported).toBe(0);
  });
});
