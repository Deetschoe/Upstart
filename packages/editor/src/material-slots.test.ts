import {
  BoxGeometry,
  DataTexture,
  Group,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  Texture,
} from 'three';
import type { Material } from 'three';
import { describe, expect, it } from 'vitest';
import type { MaterialSlot, ResolvedMaterialSlot } from './material-slots.js';
import {
  applyMapToMaterial,
  applyOpacityToMaterial,
  assignSlotMaterial,
  clampOpacity,
  diffMaterialSlots,
  enumerateMaterialSlots,
  materialMapKey,
  materialOpacityKey,
  materialSlotId,
  materialSlotsEqual,
  parseMaterialPropertyKey,
  parseMaterialSlotId,
  rememberAuthoredBlendState,
  resolveMaterialSlot,
  syncMeshShadowForTransparency,
  textureSizePx,
} from './material-slots.js';

const geometry = new BoxGeometry(1, 1, 1);

function mesh(name: string, material: Material | Material[]): Mesh {
  const created = new Mesh(geometry, material);
  created.name = name;
  return created;
}

function lambert(name: string): MeshLambertMaterial {
  const material = new MeshLambertMaterial();
  material.name = name;
  return material;
}

function texture(width = 2, height = 2): DataTexture {
  return new DataTexture(new Uint8Array(width * height * 4), width, height);
}

/** Throws rather than returning null, so a failed lookup fails the test it is inside. */
function slotOf(root: Object3D, id: string): ResolvedMaterialSlot {
  const slot = resolveMaterialSlot(root, id);
  if (slot === null) {
    throw new Error(`slot "${id}" did not resolve`);
  }
  return slot;
}

describe('enumerateMaterialSlots', () => {
  it('produces one slot per mesh per material index', () => {
    const root = new Group();
    root.name = 'Car';
    root.add(mesh('Body', lambert('paint')));
    root.add(mesh('Glass', [lambert('windscreen'), lambert('side')]));

    const slots = enumerateMaterialSlots(root);

    expect(slots.map((slot) => slot.id)).toEqual(['Body#0', 'Glass#0', 'Glass#1']);
    expect(slots.map((slot) => slot.materialName)).toEqual(['paint', 'windscreen', 'side']);
  });

  it('keeps a slot id stable when a sibling is inserted before it', () => {
    const root = new Group();
    const body = mesh('Body', lambert('paint'));
    root.add(body);
    const before = enumerateMaterialSlots(root);

    // The exact regression the id format exists to prevent: an extra node arrives from a
    // re-export and every id derived from traversal position shifts by one.
    const bumper = mesh('Bumper', lambert('chrome'));
    root.add(bumper);
    root.children = [bumper, body];
    const after = enumerateMaterialSlots(root);

    expect(before[0]?.id).toBe('Body#0');
    expect(after.map((slot) => slot.id)).toEqual(['Bumper#0', 'Body#0']);
  });

  it('nests the path through named parents', () => {
    const root = new Group();
    const wheels = new Group();
    wheels.name = 'Wheels';
    wheels.add(mesh('FL', lambert('tyre')));
    root.add(wheels);

    expect(enumerateMaterialSlots(root)[0]?.id).toBe('Wheels/FL#0');
  });

  it('escapes separators out of object names so nesting cannot be forged', () => {
    // A real subtree two levels deep, against a flat one whose mesh is *named* with a
    // slash. Without escaping both would produce `Wheels/FL#0` and an edit to one would
    // land on the other.
    const nested = new Group();
    const wheels = new Group();
    wheels.name = 'Wheels';
    wheels.add(mesh('FL', lambert('a')));
    nested.add(wheels);

    const flat = new Group();
    flat.add(mesh('Wheels/FL', lambert('b')));

    const nestedId = enumerateMaterialSlots(nested)[0]?.id;
    const flatId = enumerateMaterialSlots(flat)[0]?.id;

    expect(nestedId).toBe('Wheels/FL#0');
    expect(flatId).toBe('Wheels%2FFL#0');
    expect(nestedId).not.toBe(flatId);
  });

  it('falls back to a type-and-child-index segment for unnamed nodes', () => {
    const root = new Group();
    root.add(new Object3D());
    root.add(mesh('', lambert('anon')));

    expect(enumerateMaterialSlots(root)[0]?.id).toBe('Mesh[1]#0');
  });

  it('disambiguates siblings that share a name', () => {
    const root = new Group();
    root.add(mesh('Panel', lambert('a')));
    root.add(mesh('Panel', lambert('b')));

    expect(enumerateMaterialSlots(root).map((slot) => slot.id)).toEqual(['Panel#0', 'Panel~2#0']);
  });

  it('reports colour, opacity, transparency and the base-colour map', () => {
    const material = lambert('facade');
    material.color.setHex(0x123456);
    material.opacity = 0.5;
    material.transparent = true;
    const map = texture(4, 8);
    map.name = 'brick.png';
    material.map = map;

    const root = new Group();
    root.add(mesh('Wall', material));
    const slot = enumerateMaterialSlots(root)[0];

    expect(slot?.colorHex).toBe('#123456');
    expect(slot?.opacity).toBe(0.5);
    expect(slot?.transparent).toBe(true);
    expect(slot?.map).toEqual({
      name: 'brick.png',
      uuid: map.uuid,
      widthPx: 4,
      heightPx: 8,
    });
  });

  it('reports no map for a material that has none', () => {
    const root = new Group();
    root.add(mesh('Wall', lambert('plain')));
    expect(enumerateMaterialSlots(root)[0]?.map).toBeNull();
  });

  it('treats the selection root itself as a slot when it is the mesh', () => {
    const root = mesh('Lamp', lambert('post'));
    expect(enumerateMaterialSlots(root)[0]?.id).toBe('Lamp#0');
  });
});

describe('slot ids', () => {
  it('round-trips through parse', () => {
    expect(parseMaterialSlotId(materialSlotId('Wheels/FL', 3))).toEqual({
      path: 'Wheels/FL',
      materialIndex: 3,
    });
  });

  it('rejects anything that is not a slot id', () => {
    for (const bad of ['', 'Body', '#0', 'Body#', 'Body#x', 'Body#-1']) {
      expect(parseMaterialSlotId(bad)).toBeNull();
    }
  });

  it('parses the index after the last separator, since names may contain escaped ones', () => {
    expect(parseMaterialSlotId('a%23b#2')?.materialIndex).toBe(2);
  });
});

describe('setProperty keys', () => {
  it('round-trip through parseMaterialPropertyKey', () => {
    expect(parseMaterialPropertyKey(materialOpacityKey('Body#0'))).toEqual({
      kind: 'opacity',
      slotId: 'Body#0',
    });
    expect(parseMaterialPropertyKey(materialMapKey('Wheels/FL#1'))).toEqual({
      kind: 'map',
      slotId: 'Wheels/FL#1',
    });
  });

  it('ignores keys belonging to other features of the inspector', () => {
    expect(parseMaterialPropertyKey('script')).toBeNull();
    expect(parseMaterialPropertyKey('material.opacity:')).toBeNull();
  });
});

describe('resolveMaterialSlot', () => {
  it('finds the live material behind an id', () => {
    const paint = lambert('paint');
    const root = new Group();
    root.add(mesh('Body', paint));

    const resolved = resolveMaterialSlot(root, 'Body#0');

    expect(resolved?.material).toBe(paint);
    expect(resolved?.materialIndex).toBe(0);
  });

  it('resolves the right index of a multi-material mesh', () => {
    const side = lambert('side');
    const root = new Group();
    root.add(mesh('Glass', [lambert('windscreen'), side]));

    expect(resolveMaterialSlot(root, 'Glass#1')?.material).toBe(side);
  });

  it('returns null for an id that names nothing, rather than throwing', () => {
    const root = new Group();
    root.add(mesh('Body', lambert('paint')));

    expect(resolveMaterialSlot(root, 'Missing#0')).toBeNull();
    expect(resolveMaterialSlot(root, 'Body#9')).toBeNull();
    expect(resolveMaterialSlot(root, 'nonsense')).toBeNull();
  });

  it('finds every id enumerateMaterialSlots hands out, on a tree built to break them apart', () => {
    // Everything that makes a path non-obvious at once: duplicate sibling names, a name
    // carrying the separators, an unnamed group, a multi-material mesh and a duplicate
    // nested under a differently-named parent. An id that enumerates but does not resolve
    // is an edit the inspector shows and the scene ignores.
    const root = new Group();
    const anonymous = new Group();
    const left = new Group();
    left.name = 'Wheels';
    const right = new Group();
    right.name = 'Wheels';

    left.add(mesh('Tyre', lambert('rubber')));
    right.add(mesh('Tyre', [lambert('rubber'), lambert('rim')]));
    anonymous.add(left, right);
    root.add(anonymous);
    root.add(mesh('Body/Front#1', lambert('paint')));
    root.add(mesh('', lambert('trim')));

    const slots = enumerateMaterialSlots(root);
    expect(slots).toHaveLength(5);

    for (const slot of slots) {
      const resolved = resolveMaterialSlot(root, slot.id);
      expect(resolved?.material.name).toBe(slot.materialName);
      expect(resolved?.materialIndex).toBe(slot.materialIndex);
    }

    // The two `Wheels/Tyre` paths must be distinct ids, or one edit would drive both.
    expect(new Set(slots.map((slot) => slot.id)).size).toBe(slots.length);
  });
});

describe('assignSlotMaterial', () => {
  it('replaces a single material', () => {
    const root = new Group();
    const target = mesh('Body', lambert('paint'));
    root.add(target);
    const replacement = lambert('editor');

    expect(assignSlotMaterial(slotOf(root, 'Body#0'), replacement)).toBe(true);
    expect(target.material).toBe(replacement);
  });

  it('replaces one entry of a material array and leaves the others alone', () => {
    const windscreen = lambert('windscreen');
    const root = new Group();
    const target = mesh('Glass', [windscreen, lambert('side')]);
    root.add(target);
    const replacement = lambert('editor');

    assignSlotMaterial(slotOf(root, 'Glass#1'), replacement);

    expect(Array.isArray(target.material)).toBe(true);
    expect(target.material).toEqual([windscreen, replacement]);
  });

  it('reports no change when the slot already holds that material', () => {
    const paint = lambert('paint');
    const root = new Group();
    root.add(mesh('Body', paint));

    expect(assignSlotMaterial(slotOf(root, 'Body#0'), paint)).toBe(false);
  });
});

describe('applyOpacityToMaterial', () => {
  it('sets transparent when opacity drops, because opacity alone does nothing', () => {
    const material = lambert('facade');
    const version = material.version;

    const result = applyOpacityToMaterial(material, 0.5);

    expect(result).toEqual({ changed: true, recompiled: true });
    expect(material.opacity).toBe(0.5);
    expect(material.transparent).toBe(true);
    expect(material.version).toBeGreaterThan(version);
  });

  it('does not recompile again while the slider stays below 1', () => {
    const material = lambert('facade');
    applyOpacityToMaterial(material, 0.5);
    const version = material.version;

    // A drag is hundreds of these. Not one of them may set `needsUpdate`.
    for (let step = 200; step > 20; step -= 1) {
      const result = applyOpacityToMaterial(material, step / 255);
      expect(result.recompiled).toBe(false);
    }

    expect(material.version).toBe(version);
  });

  it('restores an opaque material when opacity returns to 1', () => {
    const material = lambert('facade');
    applyOpacityToMaterial(material, 0.4);

    const result = applyOpacityToMaterial(material, 1);

    expect(result).toEqual({ changed: true, recompiled: true });
    expect(material.transparent).toBe(false);
  });

  it('leaves an authored-transparent material transparent at opacity 1', () => {
    // The car glazing: born transparent with depthWrite off. Dragging its slider to the
    // top and back must not turn the windscreen into a wall.
    const glass = lambert('car-glass');
    glass.transparent = true;
    glass.depthWrite = false;
    glass.opacity = 0.45;

    applyOpacityToMaterial(glass, 0.2);
    applyOpacityToMaterial(glass, 1);

    expect(glass.transparent).toBe(true);
    expect(glass.depthWrite).toBe(false);
    expect(glass.opacity).toBe(1);
  });

  it('treats an opacity within one 8-bit step of 1 as opaque', () => {
    const material = lambert('facade');
    applyOpacityToMaterial(material, 1 - 1 / 512);
    expect(material.transparent).toBe(false);
  });

  it('reports no change when nothing moved', () => {
    const material = lambert('facade');
    applyOpacityToMaterial(material, 0.5);
    expect(applyOpacityToMaterial(material, 0.5)).toEqual({ changed: false, recompiled: false });
  });

  it('clamps out-of-range and non-finite values', () => {
    expect(clampOpacity(-3)).toBe(0);
    expect(clampOpacity(4)).toBe(1);
    expect(clampOpacity(Number.NaN)).toBe(1);
  });

  it('turns depthWrite off with transparency, the car-glass recipe', () => {
    const material = lambert('facade');
    expect(material.depthWrite).toBe(true);

    applyOpacityToMaterial(material, 0.5);

    expect(material.transparent).toBe(true);
    // Without this a model's own far faces punch holes in its near ones: the transparent
    // queue sorts per object, so a depth-writing mesh occludes itself.
    expect(material.depthWrite).toBe(false);
  });

  it('restores authored depthWrite when opacity returns to 1', () => {
    const material = lambert('facade');
    applyOpacityToMaterial(material, 0.5);

    applyOpacityToMaterial(material, 1);

    expect(material.transparent).toBe(false);
    expect(material.depthWrite).toBe(true);
  });

  it('does not recompile for the depthWrite half — it is render state, not a define', () => {
    const material = lambert('facade');
    material.depthWrite = true;
    material.transparent = true;
    rememberAuthoredBlendState(material);
    const version = material.version;

    const result = applyOpacityToMaterial(material, 0.5);

    expect(result).toEqual({ changed: true, recompiled: false });
    expect(material.depthWrite).toBe(false);
    expect(material.version).toBe(version);
  });
});

describe('syncMeshShadowForTransparency', () => {
  it('stops a blended mesh casting a shadow — the shadow map never samples alpha', () => {
    const material = lambert('glazing');
    const pane = mesh('Window', material);
    pane.castShadow = true;

    applyOpacityToMaterial(material, 0.1);

    expect(syncMeshShadowForTransparency(pane)).toBe(true);
    expect(pane.castShadow).toBe(false);
  });

  it('restores the authored caster when the mesh goes opaque again', () => {
    const material = lambert('glazing');
    const pane = mesh('Window', material);
    pane.castShadow = true;

    applyOpacityToMaterial(material, 0.1);
    syncMeshShadowForTransparency(pane);
    applyOpacityToMaterial(material, 1);

    expect(syncMeshShadowForTransparency(pane)).toBe(true);
    expect(pane.castShadow).toBe(true);
  });

  it('does not promote a mesh that never cast a shadow into one', () => {
    // Tile meshes ship with castShadow off against the one-caster budget. Returning a slot
    // to full opacity must not hand the scene a shadow caster it never had.
    const material = lambert('facade');
    const wall = mesh('Wall', material);
    wall.castShadow = false;

    applyOpacityToMaterial(material, 0.3);
    syncMeshShadowForTransparency(wall);
    applyOpacityToMaterial(material, 1);
    syncMeshShadowForTransparency(wall);

    expect(wall.castShadow).toBe(false);
  });

  it('keeps the shadow off while any one slot of a multi-material mesh is blended', () => {
    const opaque = lambert('frame');
    const glazing = lambert('glazing');
    const window = mesh('Window', [opaque, glazing]);
    window.castShadow = true;

    applyOpacityToMaterial(glazing, 0.2);
    syncMeshShadowForTransparency(window);
    expect(window.castShadow).toBe(false);

    // The frame going opaque changes nothing: the glazing is still blended.
    applyOpacityToMaterial(opaque, 1);
    syncMeshShadowForTransparency(window);
    expect(window.castShadow).toBe(false);

    applyOpacityToMaterial(glazing, 1);
    syncMeshShadowForTransparency(window);
    expect(window.castShadow).toBe(true);
  });

  it('ignores an object that is not a mesh', () => {
    expect(syncMeshShadowForTransparency(new Group())).toBe(false);
  });
});

describe('applyMapToMaterial', () => {
  it('recompiles when a map appears, because USE_MAP is a define', () => {
    const material = lambert('facade');
    const version = material.version;

    expect(applyMapToMaterial(material, texture())).toEqual({ changed: true, recompiled: true });
    expect(material.version).toBeGreaterThan(version);
  });

  it('does not recompile when one texture replaces another', () => {
    const material = lambert('facade');
    applyMapToMaterial(material, texture());
    const version = material.version;

    const next = texture();
    expect(applyMapToMaterial(material, next)).toEqual({ changed: true, recompiled: false });
    expect(material.map).toBe(next);
    expect(material.version).toBe(version);
  });

  it('recompiles when the map is cleared', () => {
    const material = lambert('facade');
    applyMapToMaterial(material, texture());

    expect(applyMapToMaterial(material, null)).toEqual({ changed: true, recompiled: true });
    expect(material.map).toBeNull();
  });

  it('does nothing to a material with no colour-map channel', () => {
    // `Material` itself has no `map`. Assigning one would add a property Three.js never
    // reads and convince the inspector the edit had taken.
    const bare = new MeshLambertMaterial();
    Reflect.deleteProperty(bare, 'map');

    expect(applyMapToMaterial(bare, null)).toEqual({ changed: false, recompiled: false });
  });
});

describe('textureSizePx', () => {
  it('reads dimensions off a data-backed image', () => {
    expect(textureSizePx(texture(16, 32))).toEqual({ width: 16, height: 32 });
  });

  it('returns null when the image carries no usable dimensions', () => {
    // A `Texture` that has never been given an image. The registry rejects these rather
    // than let a texture of unknown size past the 1K ceiling.
    expect(textureSizePx(new Texture())).toBeNull();
  });
});

describe('diffMaterialSlots', () => {
  function slotsOf(opacity: number): readonly MaterialSlot[] {
    const material = lambert('facade');
    material.opacity = opacity;
    const root = new Group();
    root.add(mesh('Wall', material));
    return enumerateMaterialSlots(root);
  }

  it('reports a slot whose opacity moved', () => {
    expect(diffMaterialSlots(slotsOf(1), slotsOf(0.5))).toEqual(['Wall#0']);
  });

  it('reports nothing when both enumerations agree', () => {
    expect(diffMaterialSlots(slotsOf(1), slotsOf(1))).toEqual([]);
  });

  it('reports slots that appeared and slots that vanished', () => {
    const before = new Group();
    before.add(mesh('Wall', lambert('a')));
    const after = new Group();
    after.add(mesh('Roof', lambert('b')));

    expect(
      diffMaterialSlots(enumerateMaterialSlots(before), enumerateMaterialSlots(after)),
    ).toEqual(['Roof#0', 'Wall#0']);
  });

  it('compares maps by identity, not by name', () => {
    const root = new Group();
    const material = lambert('facade');
    root.add(mesh('Wall', material));
    material.map = texture();
    const before = enumerateMaterialSlots(root)[0];
    material.map = texture();
    const after = enumerateMaterialSlots(root)[0];

    if (before === undefined || after === undefined) {
      throw new Error('expected one slot');
    }
    expect(materialSlotsEqual(before, after)).toBe(false);
  });
});
