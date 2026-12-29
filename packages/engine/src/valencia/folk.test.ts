import { MeshBasicMaterial, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';

import { buildFigure, somebody } from './folk-shapes.js';
import { createFolk } from './folk.js';

/** What a pass gets to draw, told by the hooks that three.js calls round the shadow. */
function drawn(mesh: Mesh, isShadow: boolean): number {
  const call = (hook: () => void): void => { hook.call(mesh); }; // prettier-ignore
  if (isShadow) call(mesh.onBeforeShadow as () => void);
  const { count } = mesh.geometry.drawRange;
  if (isShadow) call(mesh.onAfterShadow as () => void);
  return count;
}

describe('the people of the street', () => {
  it('draws whoever is out, and the shadows of those close by', () => {
    const folk = createFolk(new MeshBasicMaterial(), { x: 0, z: 0 });
    const figures = [1, 2, 3].map((seed) => buildFigure(somebody(seed)));
    const corners = figures.map(({ position }) => position.length / 3);
    const [far, near, away] = figures.map((figure) => folk.add(figure));
    if (!far || !near || !away) throw new Error('no room for three');
    [far.z, far.isShown] = [50, true];
    [near.z, near.isShown] = [5, true];
    folk.write(0, 0);
    expect(drawn(folk.mesh, false)).toBe((corners[0] ?? 0) + (corners[1] ?? 0));
    expect(drawn(folk.mesh, true)).toBe(corners[1]);
    // The one with a shadow comes first, wherever they lie in the mesh.
    expect(folk.mesh.geometry.getIndex()?.getX(0)).toBe(corners[0]);
    far.z = 6;
    folk.write(0, 0);
    folk.write(0, 0);
    expect(drawn(folk.mesh, true)).toBe((corners[0] ?? 0) + (corners[1] ?? 0));
    folk.remove(near);
    folk.write(0, 0);
    expect(drawn(folk.mesh, false)).toBe(corners[0]);
    expect(drawn(folk.mesh, true)).toBe(corners[0]);
    folk.dispose();
  });
});
