import { InstancedMesh, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import type { MaterialRegistry } from '../render/materials.js';
import type { SceneBudget } from '../render/scene-budget.js';
import { createRigs } from './rigs.js';
import { airportStandIns } from './stand-ins.js';

const paint = new MeshBasicMaterial();
const materials = { get: () => paint } as unknown as MaterialRegistry;
const budget = { addInstanced: (_id: string, mesh: InstancedMesh) => mesh } as unknown as SceneBudget; // prettier-ignore

/** What makes three write another program for one of them. */
const kind = (mesh: InstancedMesh): string =>
  [
    mesh.instanceColor !== null,
    mesh.castShadow,
    mesh.receiveShadow,
    Object.keys(mesh.geometry.attributes).sort().join(),
  ].join(' ');

describe('what is drawn of the airport behind the loading screen', () => {
  it('has one of every kind of thing on the apron', () => {
    const ready = new Set(
      airportStandIns(materials).map((mesh) => (mesh instanceof InstancedMesh ? kind(mesh) : '')),
    );
    for (const mesh of createRigs(budget, materials).meshes) expect(ready).toContain(kind(mesh));
  });
});
