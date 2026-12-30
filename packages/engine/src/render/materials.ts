/**
 * The material registry — twenty shaders, and a hard stop at twenty-one.
 *
 * Each unique material is a shader program, and each program is a pipeline state change
 * the driver has to honour. ENGINE.md budgets 20 for the whole game, which sounds
 * generous until a well-meaning change adds "just one more" per prop type.
 *
 * Materials are therefore obtained by key, never constructed at a call site. Ask for
 * `'prop'` twice and you get the same object twice, so the two meshes sort together and
 * cost one program. Ask for a twenty-first distinct key and construction throws — loudly,
 * at startup, where it is cheap to notice.
 *
 * Everything the sun shines on is `MeshLambertMaterial` with vertex colours. That is the GTA III
 * decision from ENGINE.md restated as code: no PBR, no metalness/roughness, no normal
 * maps, no environment maps. Colour lives in the vertex buffer, which costs no texture
 * memory, no sampler and no atlas lookup, and it is what lets a whole tile of buildings
 * merge into one geometry.
 *
 * Three of them are extended rather than replaced: `terrain`, `buildings` and `props` run
 * `./city-shader.js`, which draws windows, lane lines and foliage tint inside the same Lambert
 * material. It adds no material, no texture and no draw call. `car-body` and `car-glass` get their
 * lacquer, chrome, rubber and dust the same way from `./car-finish.js`.
 *
 * **Exactly two materials are transparent**, `car-glass` and `clouds`, and adding a third
 * needs an argument this good. Transparency leaves the opaque pass and gets sorted
 * per-object back-to-front, which is both slower and wrong whenever two transparent objects
 * interpenetrate. Each of these earns it, and each dodges the sorting problem a different
 * way: an opaque windscreen means the player cannot see the character he is driving, and the
 * glazing is one small object per car; an opaque cloud is a solid with a hard edge rather
 * than vapour, and the whole cloud layer is a single instanced object with nothing to sort
 * against.
 */

import {
  BackSide,
  Color,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PointsMaterial,
  type Material,
} from 'three';

import { farFogMaterial, farMaterial } from '../bay/far-shader.js';

import { withCarFinish, withCarGlass } from './car-finish.js';
import { withCarLamps, withCityDetail, withFoliage, withStreetLight } from './city-shader.js';
import { withCoast } from './coast-shader.js';
import { installEdgeFog } from './edge-fog.js';
import { withMirror } from './mirror-shader.js';
import { withPaintedSky, withPaperClouds } from './sky-paint.js';

/** ENGINE.md's budget. Exported so the overlay and the report quote the same number. */
export const MAX_UNIQUE_MATERIALS = 20;

/**
 * The Phase 0 palette.
 *
 * Fog colour and sky are matched to a clear San Francisco afternoon rather than to
 * anything neutral, because the fog *is* the LOD system and it has to look deliberate.
 */
export const PALETTE = Object.freeze({
  sky: 0xc6e6dd,
  fog: 0xc6e6dd,
  asphalt: 0x3b3f47,
  sidewalk: 0x968c8c,
  grass: 0x6f7d5a,
  facadeWarm: 0xc9b8a4,
  facadeCool: 0xa8b0bb,
  facadePale: 0xd8d2c6,
  roof: 0x5a5750,
  lampPost: 0x4a4f57,
  lampHead: 0xf2e4c4,
  carBody: 0xb8443c,
  carGlass: 0x2a3038,
  /**
   * The cabin, and the skirt that closes the car's underside.
   *
   * Near-black rather than black. Pure `0x000000` receives no light at all under
   * `MeshLambertMaterial`, so the interior would read as a hole cut in the car rather than as
   * a space with a driver in it; at `0x14161a` the ambient term still separates the floor
   * from the far wall.
   */
  carCabin: 0x14161a,
  /** Interior trim — the steering wheel. Light enough to read against `carCabin`. */
  carTrim: 0x4a505c,
  tyre: 0x22242a,
  /** Unpainted exterior plastic: valances, grille, shut lines. Not `tyre`, not `carCabin`. */
  carPlastic: 0x2e3036,
  carHeadLamp: 0xf2ecd8,
  carTailLamp: 0xa3221d,
  carRim: 0xc3c7cc,
  carPlate: 0xe9e6da,
  carSeat: 0x6b5544,
  landmark: 0x8d7f96,
});

/** Keys are closed: adding one is a deliberate edit here, not an accident elsewhere. */
export const MATERIAL_KEYS = Object.freeze([
  'terrain',
  'buildings',
  'props',
  // Plain paint, out of the vertices. The wheels of the cars are in it too: `vehicle/car-mesh.ts`.
  'landmarks',
  'car-body',
  'car-glass',
  // Smoke off a spinning tyre and the rubber it leaves: `vehicle/tyre-smoke.ts`.
  'tyre-smoke',
  'sky-dome',
  'sun-disc',
  'stars',
  'clouds',
  // The textured exceptions to the vertex-colour rule, budgeted deliberately: every
  // delta-placed street prop shares ONE 1K atlas ('props-atlas'), and the replaced
  // building facades share one sheet of shop signs (`stream/facade-models.ts`).
  // Their maps are assigned by `stream/content-models.ts` once each atlas downloads;
  // until then they render their base colour — an unpainted prop, not an error.
  'props-atlas',
  'facades',
  // Everybody on the pavement, over one sheet of faces and prints.
  'people',
  // Every room you can walk into: the café, the shops, the terminal. One sheet between them.
  'interiors',
  // The name, menu and pictures of whichever cafés are near. See `places/cafe-art.ts`.
  'cafe-signs',
  // What is painted, laid or leaded in the one famous place the player is at. See `sights/picture.ts`.
  'sights',
  // Still water with the world upside down in it. See `render/mirror-shader.ts`.
  'mirror',
  // Everything round the city: hills, water, bridges, fog. See `bay/far-land.ts`.
  'far-land',
  'far-fog',
] as const);

export type MaterialKey = (typeof MATERIAL_KEYS)[number];

export interface MaterialRegistry {
  /** Returns the shared material for `key`, constructing it on first use. */
  get(key: MaterialKey): Material;
  /** How many distinct materials have been realised. The budget is 20. */
  readonly size: number;
  keys(): readonly MaterialKey[];
  dispose(): void;
}

/**
 * `flatShading` is on for everything.
 *
 * It is the look — faceted, readable, no smooth normals pretending a 12-triangle box is
 * curved — and it also means the geometry never has to carry averaged vertex normals,
 * which keeps merged buffers smaller.
 */
function build(key: MaterialKey): Material {
  switch (key) {
    case 'terrain':
    case 'buildings':
      // One patch for both: a distant tile merges its buildings into the terrain buffer.
      return withCityDetail(new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    case 'props':
      return withFoliage(new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    case 'landmarks':
      // Plain for all that bring three numbers a corner. The coast brings four.
      return withCoast(new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    case 'car-body':
      return withCarFinish(
        withCarLamps(new MeshLambertMaterial({ vertexColors: true, flatShading: true })),
      );
    case 'car-glass':
      // The one transparent material in the game, and it earns its place: you have to be
      // able to see the driver. `depthWrite` is off so the glazing never occludes what is
      // behind it — including the character in the seat, who is opaque and therefore drawn
      // first. Depth *testing* stays on, so the far window is still correctly hidden behind
      // him while the near one blends over him.
      return withCarGlass(
        new MeshLambertMaterial({
          color: new Color(PALETTE.carGlass),
          flatShading: true,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        }),
      );
    case 'tyre-smoke':
      // Blended, with its own alpha at every corner. Lit, so that it is not white at night.
      return new MeshLambertMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });

    // The sky's four. All of them are unlit — `MeshBasicMaterial`, not Lambert — because the
    // sky is not a thing the sun shines *on*; its colour is computed from where the sun is and
    // written into the vertex buffer. Lighting it as well would double-count the sun and go
    // grey at dusk. None of them is transparent, which is deliberate: `car-glass` is still the
    // only transparent material in the game, and the sun's glow is a gradient painted into the
    // dome's vertices rather than an additive quad blended over it. `sky-paint.ts` then lays its
    // bands and paper edges over the dome and the clouds, in the same draws.
    case 'sky-dome':
      // `BackSide` because the camera is inside the dome. Depth is off entirely rather than
      // just depth-write: paired with a very negative `renderOrder` this makes the dome a
      // background pass — it draws first, fills every pixel, and everything else lands on top
      // regardless of the far plane. A dome sized to fit inside the frustum instead would have
      // to be re-sized whenever the camera's far plane moved, and `/sf` moves it.
      return withPaintedSky(
        new MeshBasicMaterial({
          vertexColors: true,
          side: BackSide,
          fog: false,
          depthWrite: false,
          depthTest: false,
        }),
      );
    case 'sun-disc':
      // Drawn between the dome and the world on the same no-depth rule. The disc is opaque and
      // small; its halo is the dome's business.
      return new MeshBasicMaterial({
        vertexColors: true,
        fog: false,
        depthWrite: false,
        depthTest: false,
      });
    case 'stars':
      // `sizeAttenuation: false` keeps a star a fixed pixel size, which is what a star is —
      // attenuated points would grow as the god camera zooms out to 4 km. They fade at dawn by
      // lerping toward the sky colour rather than by going transparent, so the material stays
      // opaque and the star field never needs sorting.
      return new PointsMaterial({
        vertexColors: true,
        sizeAttenuation: false,
        fog: false,
        depthWrite: false,
        depthTest: false,
      });
    case 'clouds':
      // Unlit like the rest of the sky: a cloud lit as a solid is a grey rock on its shaded side,
      // so `clouds.ts` paints a soft gradient and the time of day into the vertices instead. Fog
      // is off because they sit above it, and a cloud dissolved into fog is just haze.
      //
      // And the second transparent material in the game, though only just: a cloud is a piece of cut
      // paper with a lit side and a shaded one, and a trace of sky through it keeps it behind the
      // city. `depthWrite` is off, so the lumps of one puff blend over each other in any order; that
      // is safe because the paint goes by where a pixel stands in the puff and not by which lump it
      // is on, so what shows through is the same colour. The layer is one `InstancedMesh`, drawn
      // after the opaque world, so there is nothing to sort between either.
      return withPaperClouds(
        new MeshBasicMaterial({
          vertexColors: true,
          fog: false,
          transparent: true,
          opacity: 0.96,
          depthWrite: false,
        }),
      );

    case 'people':
    case 'interiors':
    case 'cafe-signs':
    case 'sights':
      return new MeshLambertMaterial({ vertexColors: true, flatShading: true });

    case 'mirror':
      return withMirror(new MeshBasicMaterial({ vertexColors: true }));
    case 'far-land':
      return farMaterial();
    case 'far-fog':
      return farFogMaterial();

    case 'props-atlas':
      // Colour comes from the atlas texture, not the vertex buffer; flat shading keeps
      // these sorting and lighting like everything else around them.
      return withStreetLight(new MeshLambertMaterial({ flatShading: true }));

    case 'facades':
      // Drawn by the same shader as the baked walls, so the street is one kind of building.
      // The map holds lettering only; everything but a sign points at its white strip.
      return withCityDetail(new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  }
}

export function createMaterialRegistry(): MaterialRegistry {
  installEdgeFog();
  const materials = new Map<MaterialKey, Material>();

  return {
    get(key: MaterialKey): Material {
      const existing = materials.get(key);
      if (existing !== undefined) {
        return existing;
      }
      if (materials.size >= MAX_UNIQUE_MATERIALS) {
        throw new Error(
          `Material budget exceeded: "${key}" would be number ` +
            `${String(materials.size + 1)} of ${String(MAX_UNIQUE_MATERIALS)}. ` +
            `Reuse an existing key or merge two of them — do not raise the budget.`,
        );
      }
      const created = build(key);
      created.name = key;
      materials.set(key, created);
      return created;
    },

    get size(): number {
      return materials.size;
    },

    keys(): readonly MaterialKey[] {
      return [...materials.keys()];
    },

    dispose(): void {
      for (const material of materials.values()) {
        material.dispose();
      }
      materials.clear();
    },
  };
}
