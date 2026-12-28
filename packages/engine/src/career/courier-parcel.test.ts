import { MeshBasicMaterial, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';

import type { MaterialRegistry } from '../render/materials.js';
import { oneOfEach } from '../render/warm-up.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { createCourierParcel, parcelStandIn } from './courier-parcel.js';

describe('the box on a courier’s back', () => {
  it('is drawn with the same shader as the one behind the loading screen', () => {
    const paint = new MeshBasicMaterial();
    const materials = { get: () => paint } as unknown as MaterialRegistry;
    const added: Mesh[] = [];
    const host = {
      materials,
      budget: {
        addMergedStatic: (_id: string, mesh: Mesh) => added.push(mesh),
        remove: () => undefined,
      },
    } as unknown as WorldHost;
    const parcel = createCourierParcel(host);
    const standIn = parcelStandIn(materials);
    const [real] = added;
    if (real === undefined) throw new Error('no parcel');

    // Not another kind of thing: the warm-up picks one of the two and leaves the other.
    standIn.add(real);
    expect([...oneOfEach(standIn)]).toEqual([standIn]);
    expect(standIn.geometry).not.toBe(real.geometry);
    parcel.dispose();
  });
});
