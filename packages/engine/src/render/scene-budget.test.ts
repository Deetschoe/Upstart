import {
  BatchedMesh,
  BufferAttribute,
  BufferGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Scene,
} from 'three';
import { describe, expect, it } from 'vitest';
import type { CategorisedElement } from './scene-budget.js';
import { SceneBudget, triangleCount } from './scene-budget.js';

/**
 * A non-indexed geometry of exactly `triangles` triangles: three vertices each, three
 * floats per vertex. Built by hand so the expected triangle count is a fact of the test
 * rather than a property of some Three.js primitive that could change shape.
 */
function trianglesGeometry(triangles: number): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(triangles * 9), 3));
  return geometry;
}

/** A quad: four shared vertices, six indices, therefore two triangles. */
function indexedQuadGeometry(): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(4 * 3), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return geometry;
}

/** The single declared element, or a loud failure. Keeps `noUncheckedIndexedAccess` happy. */
function only(elements: readonly CategorisedElement[]): CategorisedElement {
  const first = elements[0];
  if (elements.length !== 1 || first === undefined) {
    throw new Error(`expected exactly one element, got ${String(elements.length)}`);
  }
  return first;
}

describe('triangleCount', () => {
  it('divides raw vertices by three on non-indexed geometry', () => {
    expect(triangleCount(trianglesGeometry(1))).toBe(1);
    expect(triangleCount(trianglesGeometry(12))).toBe(12);
  });

  it('prefers the index count, so shared vertices are not counted as extra triangles', () => {
    const quad = indexedQuadGeometry();
    // Four positions would read as one triangle if the index were ignored.
    expect(quad.getAttribute('position')?.count).toBe(4);
    expect(triangleCount(quad)).toBe(2);
  });

  it('returns 0 for a geometry with no position attribute instead of throwing', () => {
    expect(triangleCount(new BufferGeometry())).toBe(0);
  });

  it('rounds a partial triangle down rather than up', () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(4 * 3), 3));
    expect(triangleCount(geometry)).toBe(1);
  });
});

describe('addMergedStatic', () => {
  it('records bucket 1 at one instance, one draw call and the real triangle count', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    const mesh = new Mesh(trianglesGeometry(9), new MeshBasicMaterial());

    const returned = budget.addMergedStatic('car-body', mesh, 'merged at build time');

    expect(returned).toBe(mesh);
    const element = only(budget.list());
    expect(element.id).toBe('car-body');
    expect(element.category).toBe('merged-static');
    expect(element.object).toBe(mesh);
    expect(element.triangles).toBe(9);
    expect(element.instances).toBe(1);
    expect(element.drawCalls).toBe(1);
    expect(element.note).toBe('merged at build time');
  });

  it('adds the mesh to the scene, so declaring is the only step needed', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    const mesh = new Mesh(trianglesGeometry(1), new MeshBasicMaterial());

    budget.addMergedStatic('kerb', mesh, 'kerbs');

    expect(scene.children).toContain(mesh);
  });
});

describe('addInstanced', () => {
  it('multiplies the per-instance triangles by the instance count, still one draw call', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    const mesh = new InstancedMesh(trianglesGeometry(4), new MeshBasicMaterial(), 25);

    const returned = budget.addInstanced('street-lamps', mesh, 'lamps');

    expect(returned).toBe(mesh);
    const element = only(budget.list());
    expect(element.category).toBe('instanced');
    expect(element.triangles).toBe(100);
    expect(element.instances).toBe(25);
    expect(element.drawCalls).toBe(1);
    expect(scene.children).toContain(mesh);
  });
});

describe('addBatched', () => {
  it('trusts the supplied cost verbatim, since a batch owns geometry it cannot measure', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    const mesh = new BatchedMesh(4, 12, 24, new MeshBasicMaterial());

    const returned = budget.addBatched(
      'buildings',
      mesh,
      { triangles: 40_000, instances: 64 },
      'editable buildings',
    );

    expect(returned).toBe(mesh);
    const element = only(budget.list());
    expect(element.category).toBe('batched');
    expect(element.triangles).toBe(40_000);
    expect(element.instances).toBe(64);
    expect(element.drawCalls).toBe(1);
    expect(scene.children).toContain(mesh);
  });
});

describe('declaration bookkeeping', () => {
  it('refuses a duplicate id rather than silently replacing the first element', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    budget.addMergedStatic('road', new Mesh(trianglesGeometry(1), new MeshBasicMaterial()), 'a');

    expect(() =>
      budget.addMergedStatic('road', new Mesh(trianglesGeometry(1), new MeshBasicMaterial()), 'b'),
    ).toThrow(/already has an element called "road"/);
    expect(budget.list()).toHaveLength(1);
  });

  it('names an anonymous object after its id so audit findings are traceable', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    const mesh = new Mesh(trianglesGeometry(1), new MeshBasicMaterial());
    expect(mesh.name).toBe('');

    budget.addMergedStatic('pavement', mesh, 'pavement');

    expect(mesh.name).toBe('pavement');
  });

  it('leaves an object that already has a name alone', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    const mesh = new Mesh(trianglesGeometry(1), new MeshBasicMaterial());
    mesh.name = 'imported-from-glb';

    budget.addMergedStatic('pavement', mesh, 'pavement');

    expect(mesh.name).toBe('imported-from-glb');
  });
});

describe('remove', () => {
  it('drops the element from the list, the totals and the scene together', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    const kept = new Mesh(trianglesGeometry(2), new MeshBasicMaterial());
    const dropped = new Mesh(trianglesGeometry(5), new MeshBasicMaterial());
    budget.addMergedStatic('kept', kept, 'kept');
    budget.addMergedStatic('dropped', dropped, 'dropped');

    budget.remove('dropped');

    expect(budget.list().map((element) => element.id)).toStrictEqual(['kept']);
    expect(budget.totals().triangles).toBe(2);
    expect(budget.totals().drawCalls).toBe(1);
    expect(scene.children).not.toContain(dropped);
    expect(scene.children).toContain(kept);
  });

  it('stops treating a removed object as declared, so re-adding it to the scene is audited', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    const mesh = new Mesh(trianglesGeometry(1), new MeshBasicMaterial());
    budget.addMergedStatic('kerb', mesh, 'kerbs');

    budget.remove('kerb');
    scene.add(mesh);

    expect(budget.audit()).toHaveLength(1);
  });

  it('ignores an unknown id', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    budget.addMergedStatic('kerb', new Mesh(trianglesGeometry(1), new MeshBasicMaterial()), 'k');

    budget.remove('never-declared');

    expect(budget.list()).toHaveLength(1);
  });
});

describe('totals', () => {
  it('aggregates across every bucket and reports each bucket separately', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    budget.addMergedStatic(
      'road',
      new Mesh(trianglesGeometry(10), new MeshBasicMaterial()),
      'road',
    );
    budget.addMergedStatic(
      'kerbs',
      new Mesh(trianglesGeometry(6), new MeshBasicMaterial()),
      'kerbs',
    );
    budget.addInstanced(
      'lamps',
      new InstancedMesh(trianglesGeometry(3), new MeshBasicMaterial(), 20),
      'lamps',
    );
    budget.addBatched(
      'buildings',
      new BatchedMesh(2, 12, 24, new MeshBasicMaterial()),
      { triangles: 500, instances: 8 },
      'buildings',
    );

    const totals = budget.totals();

    expect(totals.triangles).toBe(10 + 6 + 60 + 500);
    expect(totals.drawCalls).toBe(4);
    expect(totals.materials).toBe(4);
    expect(totals.byCategory['merged-static']).toStrictEqual({
      elements: 2,
      triangles: 16,
      instances: 2,
      drawCalls: 2,
    });
    expect(totals.byCategory.instanced).toStrictEqual({
      elements: 1,
      triangles: 60,
      instances: 20,
      drawCalls: 1,
    });
    expect(totals.byCategory.batched).toStrictEqual({
      elements: 1,
      triangles: 500,
      instances: 8,
      drawCalls: 1,
    });
  });

  it('reports zeroes for every bucket on an empty registry', () => {
    const totals = new SceneBudget(new Scene()).totals();

    expect(totals.triangles).toBe(0);
    expect(totals.drawCalls).toBe(0);
    expect(totals.materials).toBe(0);
    expect(totals.byCategory.batched).toStrictEqual({
      elements: 0,
      triangles: 0,
      instances: 0,
      drawCalls: 0,
    });
  });
});

describe('materials', () => {
  it('counts a material shared by two meshes once, because the budget is on programs', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    const shared = new MeshBasicMaterial();
    budget.addMergedStatic('road', new Mesh(trianglesGeometry(1), shared), 'road');
    budget.addMergedStatic('kerbs', new Mesh(trianglesGeometry(1), shared), 'kerbs');

    const materials = budget.materials();

    expect(materials.size).toBe(1);
    expect(materials.has(shared)).toBe(true);
    expect(budget.totals().materials).toBe(1);
  });

  it('counts every entry of a multi-material mesh, since each is its own draw', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    const front = new MeshBasicMaterial();
    const back = new MeshBasicMaterial();
    const mesh: Mesh = new Mesh(trianglesGeometry(2), [front, back]);
    budget.addMergedStatic('sign', mesh, 'double-sided sign');

    const materials = budget.materials();

    expect(materials.size).toBe(2);
    expect(materials.has(front)).toBe(true);
    expect(materials.has(back)).toBe(true);
  });
});

describe('audit', () => {
  it('finds nothing when every renderable in the scene was declared', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    budget.addMergedStatic('road', new Mesh(trianglesGeometry(1), new MeshBasicMaterial()), 'road');
    budget.addInstanced(
      'lamps',
      new InstancedMesh(trianglesGeometry(1), new MeshBasicMaterial(), 2),
      'lamps',
    );

    expect(budget.audit()).toStrictEqual([]);
  });

  it('reports a mesh added straight to the scene, with a path to find it by', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    const stray = new Mesh(trianglesGeometry(1), new MeshBasicMaterial());
    stray.name = 'screenshot-helper';
    scene.add(stray);

    const findings = budget.audit();

    expect(findings).toStrictEqual([
      { name: 'screenshot-helper', type: 'Mesh', path: 'Scene / screenshot-helper' },
    ]);
  });

  it('sees through a declared parent to an undeclared renderable child', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    const body = new Mesh(trianglesGeometry(4), new MeshBasicMaterial());
    budget.addMergedStatic('car-body', body, 'body');
    const wheel = new Mesh(trianglesGeometry(1), new MeshBasicMaterial());
    body.add(wheel);

    const findings = budget.audit();

    expect(findings).toHaveLength(1);
    expect(findings[0]).toStrictEqual({
      // Unnamed, because nothing declared it and therefore nothing named it.
      name: '(unnamed)',
      type: 'Mesh',
      path: 'Scene / car-body / Mesh',
    });
  });
});

describe('multiDrawCaveat', () => {
  it('is silent when nothing is batched, whatever the device supports', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    budget.addMergedStatic('road', new Mesh(trianglesGeometry(1), new MeshBasicMaterial()), 'road');

    expect(budget.multiDrawCaveat(false)).toBeNull();
    expect(budget.multiDrawCaveat(true)).toBeNull();
  });

  it('is silent when the extension is present, because the prediction then holds', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    budget.addBatched(
      'buildings',
      new BatchedMesh(2, 12, 24, new MeshBasicMaterial()),
      { triangles: 500, instances: 64 },
      'buildings',
    );

    expect(budget.multiDrawCaveat(true)).toBeNull();
  });

  it('names the worst-case instance count when the extension is missing', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    budget.addBatched(
      'buildings',
      new BatchedMesh(2, 12, 24, new MeshBasicMaterial()),
      { triangles: 500, instances: 64 },
      'buildings',
    );

    const caveat = budget.multiDrawCaveat(false);

    expect(caveat).not.toBeNull();
    expect(caveat ?? '').toContain('WEBGL_multi_draw');
    expect(caveat ?? '').toContain('64');
  });
});

describe('dispose', () => {
  it('empties the registry and takes every declared element out of the scene', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    budget.addMergedStatic('road', new Mesh(trianglesGeometry(3), new MeshBasicMaterial()), 'road');
    budget.addInstanced(
      'lamps',
      new InstancedMesh(trianglesGeometry(1), [new MeshBasicMaterial()], 4),
      'lamps',
    );

    budget.dispose();

    expect(budget.list()).toStrictEqual([]);
    expect(scene.children).toStrictEqual([]);
    expect(budget.totals().triangles).toBe(0);
    expect(budget.totals().materials).toBe(0);
  });

  it('leaves undeclared strays in the scene, so a dispose cannot hide one', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    budget.addMergedStatic('road', new Mesh(trianglesGeometry(1), new MeshBasicMaterial()), 'road');
    const stray = new Mesh(trianglesGeometry(1), new MeshBasicMaterial());
    scene.add(stray);

    budget.dispose();

    expect(scene.children).toStrictEqual([stray]);
  });
});
