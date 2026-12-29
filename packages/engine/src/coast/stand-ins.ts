/** One of each way the coast is drawn that nothing else here is, for behind the loading screen. */

import { Mesh, type BufferGeometry } from 'three';

import { PlaceBuilder } from '../places/place-builder.js';
import type { MaterialRegistry } from '../render/materials.js';
import { bridgeStandIns } from '../bridge/stand-ins.js';

function crumb(): BufferGeometry {
  const b = new PlaceBuilder();
  b.triangle([0, 0, 0], [0.1, 0, 0], [0, 0.1, 0], { hex: 0x808080 });
  return b.build();
}

/** The same paint and the same smoke as the bridge, water that mirrors, and people who throw a shadow. */
export function coastStandIns(materials: MaterialRegistry): readonly Mesh[] {
  const water = new Mesh(crumb(), materials.get('mirror'));
  water.receiveShadow = true;
  const person = new Mesh(crumb(), materials.get('sights'));
  person.castShadow = true;
  person.receiveShadow = true;
  return [...bridgeStandIns(materials), water, person];
}
