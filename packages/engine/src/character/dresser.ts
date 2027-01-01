/**
 * Dressing a loaded character in a {@link CharacterLook}.
 *
 * The GLB is kept for what it is good at — a skeleton and the clips that move it — and its own
 * mesh is hidden behind two that are built here: skin, hair and everything else coloured by
 * vertex, and the top, which has a texture because the player puts pictures on it.
 */

import {
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Quaternion,
  SkinnedMesh,
  Sphere,
  SRGBColorSpace,
  Vector3,
  type Object3D,
} from 'three';

import { buildEyewear, buildExtra, buildHat } from './accessories-mesh.js';
import { readBodyRig, type BodyRig } from './body-rig.js';
import { printAreaAt, type PrintSpot } from './clothes-layout.js';
import {
  buildArms,
  buildBottom,
  buildTop,
  createTrunk,
  type GarmentColours,
} from './clothes-mesh.js';
import { createClothingPainter, shirtUnderVest, trimColour } from './clothing-texture.js';
import { CROWD_FACE_SCALE, type CrowdPaint } from './crowd-paint.js';
import { createExpressionPlayer, type Expression } from './expression.js';
import { createFacePainter } from './face-texture.js';
import { buildFacialHair, buildHair, createHairShape } from './hair-mesh.js';
import { buildHead, createHeadShape } from './head-mesh.js';
import type { CharacterLook, PictureSource } from './look.js';
import { createMeshBuilder, slide, type MeshBuilder } from './mesh-builder.js';

export type { Expression } from './expression.js';

export interface DressedCharacter {
  /** The mesh to raycast for a click on the clothes. */
  readonly clothes: Object3D;
  /** Cheap to call on every slider event: only what changed is rebuilt. */
  apply(look: CharacterLook): void;
  /**
   * The same in steps of a few milliseconds, for somebody nobody can see yet: one of a crowd is
   * 10 ms of work. It has to be run to its end before anything else is asked of the character.
   */
  applying(look: CharacterLook): Generator<void, void>;
  /** Repaint the pictures, for when one has just finished decoding. */
  refreshPrints(): void;
  /** With a duration it plays over the standing expression; without one it becomes it. */
  setExpression(expression: Expression, durationS?: number): void;
  /**
   * After the animator's own update, because it adds to the pose the clip just wrote. The
   * turn, in radians, is for somebody whose real head is being followed by a camera.
   */
  update(deltaS: number, turnYaw?: number, turnPitch?: number): void;
  /** For dissolving somebody who has left. 1 is solid, and costs nothing. */
  setOpacity(opacity: number): void;
  /** What part of the clothes a raycast hit is, or `null` for anything that is not clothes. */
  printAt(hit: {
    readonly object: Object3D;
    readonly uv?: { readonly x: number; readonly y: number } | undefined;
  }): PrintSpot | null;
  /** What is on the graphics card for this character, for the budget overlay and the tests. */
  readonly triangles: number;
  dispose(): void;
}

export interface DressOptions {
  /**
   * One of a crowd: about half the triangles, one draw call, a quarter of the face texture,
   * and no pictures. For everybody who is not the player.
   */
  readonly crowd?: boolean;
  /**
   * Where the crowd keeps its faces. With one, this character adds no material and no texture
   * to the frame. Without one, or when it is full, it gets its own.
   */
  readonly paint?: CrowdPaint;
}

/** Everything a clip can reach, from the hips. Exact bounds would be stale by the next frame. */
const BOUNDS = new Sphere(new Vector3(0, 0.95, 0), 1.7);

/** What the shapes depend on. Anything missing here only needs paint. */
const SHAPE_KEYS = Object.freeze([
  'build',
  'headSize',
  'jaw',
  'nose',
  'eyeSize',
  'eyeSpacing',
  'eyeShape',
  'hair',
  'hairColour',
  'facialHair',
  'top',
  'bottom',
  'bottomColour',
  'shoeColour',
  'hat',
  'hatColour',
  'eyewear',
  'extra',
] as const satisfies readonly (keyof CharacterLook)[]);
const CLOTHES_SHAPE_KEYS = Object.freeze(['build', 'top'] as const);
const CLOTHES_PAINT_KEYS = Object.freeze(['top', 'topColour', 'prints'] as const);

function differs(
  a: CharacterLook | null,
  b: CharacterLook,
  keys: readonly (keyof CharacterLook)[],
): boolean {
  return a === null || keys.some((key) => a[key] !== b[key]);
}

function garmentColours(look: CharacterLook): GarmentColours {
  const shoe = new Color(look.shoeColour);
  return {
    top: new Color(look.topColour),
    sleeve: new Color(shirtUnderVest(look.topColour)),
    trim: new Color(trimColour(look)),
    bottom: new Color(look.bottomColour),
    shoe,
    // White rubber, except under a white shoe, where it would disappear.
    sole: new Color(0.3 * shoe.r + 0.6 * shoe.g + 0.1 * shoe.b > 0.55 ? 0xb9a58c : 0xf0ebe0),
  };
}

function* buildingBody(
  builder: MeshBuilder,
  rig: BodyRig,
  look: CharacterLook,
  crowd: boolean,
): Generator<void, void> {
  const colours = garmentColours(look);
  const head = createHeadShape(rig, look);
  const hair = createHairShape(look);
  const trunk = createTrunk(rig, look);
  yield;
  buildHead(builder, rig, look, head, crowd);
  yield;
  buildHair(builder, rig, look, head, hair, crowd);
  buildFacialHair(builder, look, head, crowd);
  buildHat(builder, look, head, hair, crowd);
  buildEyewear(builder, look, head, crowd);
  yield;
  buildArms(builder, rig, look, trunk, crowd);
  yield;
  buildBottom(builder, rig, look, trunk, colours, crowd);
  buildExtra(builder, rig, look, trunk, crowd);
  yield;
  if (crowd) buildTop(builder, rig, look, trunk, colours);
}

function canvasTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  // The shirt is seen from above and at an angle for the whole game, which is exactly where
  // plain mipmaps smear a slogan into a stripe.
  texture.anisotropy = 8;
  return texture;
}

/** A character from another pack, or a test's stick figure: it keeps the mesh it came with. */
function undressed(character: { readonly root: Object3D }): DressedCharacter {
  return {
    clothes: character.root,
    triangles: 0,
    apply: () => undefined,
    applying: function* () {
      yield* [];
    },
    refreshPrints: () => undefined,
    setExpression: () => undefined,
    update: () => undefined,
    setOpacity: () => undefined,
    printAt: () => null,
    dispose: () => undefined,
  };
}

export function dressCharacter(
  character: { readonly root: Object3D },
  look: CharacterLook,
  pictures: PictureSource,
  options: DressOptions = {},
): DressedCharacter {
  const { root } = character;
  const rig = readBodyRig(root);
  if (rig === null) return undressed(character);
  const crowd = options.crowd ?? false;

  const replaced: { readonly mesh: Mesh; readonly layers: number }[] = [];
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    replaced.push({ mesh: node, layers: node.layers.mask });
    // Out of every layer as well: a raycast does not care about `visible`, and a click would
    // land on the bald figure underneath.
    node.visible = false;
    node.layers.disableAll();
  });

  const shared = crowd ? options.paint : undefined;
  const cell = shared?.claim() ?? null;
  const face = createFacePainter(crowd ? CROWD_FACE_SCALE : 1);
  const faceMap = face === null || cell !== null ? null : canvasTexture(face.canvas);
  const ownMaterial =
    cell !== null
      ? null
      : new MeshLambertMaterial({
          name: 'character-body',
          vertexColors: true,
          map: faceMap,
          // Sleeves, brims and hair are open at the ends, and are looked into.
          side: DoubleSide,
        });
  const cloth = crowd ? null : createClothingPainter();
  const clothMap = cloth === null ? null : canvasTexture(cloth.canvas);
  const clothMaterial = crowd
    ? null
    : new MeshLambertMaterial({ name: 'character-top', map: clothMap, side: DoubleSide });

  const wear = (name: string, material: MeshLambertMaterial | undefined): SkinnedMesh => {
    const mesh = new SkinnedMesh(new BufferGeometry(), material);
    mesh.name = name;
    // One realtime caster is the budget, and it is the player.
    mesh.castShadow = !crowd;
    mesh.receiveShadow = false;
    // Both are set by hand because three works them out by posing every vertex.
    mesh.boundingSphere = BOUNDS.clone();
    mesh.geometry.boundingSphere = BOUNDS.clone();
    mesh.bind(rig.skeleton, new Matrix4());
    root.add(mesh);
    return mesh;
  };
  const body = wear('character-body', ownMaterial ?? shared?.material);
  const top = clothMaterial === null ? null : wear('character-top', clothMaterial);

  /** Only what is this character's alone, and so may be changed for it. */
  const materials = [ownMaterial, clothMaterial].filter((material) => material !== null);

  let worn: CharacterLook | null = null;
  const triangles = { body: 0, top: 0 };
  const expressions = createExpressionPlayer();

  const paintFace = (): void => {
    if (face === null || worn === null) return;
    face.paint(worn, expressions.face(worn));
    cell?.show(face.canvas);
    if (faceMap !== null) faceMap.needsUpdate = true;
  };
  const paintCloth = (): void => {
    if (cloth === null || clothMap === null || worn === null) return;
    cloth.paint(worn, pictures);
    clothMap.needsUpdate = true;
  };

  const applying = function* (next: CharacterLook): Generator<void, void> {
    const before = worn;
    if (before === next) return;
    // A crowd wears its top in the same mesh, so its colour is shape there, and a shaved
    // head is part scalp, so skin colour is shape when there is one.
    const shaved = next.hair === 'buzz' || next.hair === 'mohawk';
    if (
      differs(before, next, SHAPE_KEYS) ||
      (crowd && before?.topColour !== next.topColour) ||
      (shaved && before?.skin !== next.skin)
    ) {
      const builder = createMeshBuilder();
      yield* buildingBody(builder, rig, next, crowd);
      yield;
      builder.write(body.geometry);
      cell?.fit(body.geometry);
      triangles.body = builder.triangles;
      yield;
    }
    worn = next;
    if (top !== null && differs(before, next, CLOTHES_SHAPE_KEYS)) {
      const builder = createMeshBuilder();
      buildTop(builder, rig, next, createTrunk(rig, next), null);
      builder.write(top.geometry);
      triangles.top = builder.triangles;
    }
    if (differs(before, next, CLOTHES_PAINT_KEYS)) paintCloth();
    face?.prepare(next);
    paintFace();
    root.scale.setScalar(slide(next.height, 0.92, 1, 1.08));
  };
  const apply = (next: CharacterLook): void => {
    const work = applying(next);
    while (work.next().done !== true);
  };
  apply(look);

  // The clips own the head. This only leans on it, and has to know which pose was theirs:
  // the mixer skips bones whose value has not changed, so last frame's lean may still be there.
  const { head } = rig;
  const posed = new Quaternion();
  const leaned = new Quaternion(NaN, 0, 0, 0);
  const lean = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const right = new Vector3(1, 0, 0);
  const nod = new Quaternion();

  return {
    clothes: top ?? body,
    get triangles(): number {
      return triangles.body + triangles.top;
    },
    apply,
    applying,
    refreshPrints: paintCloth,
    setExpression(expression, durationS) {
      expressions.set(expression, durationS);
    },
    update(deltaS, turnYaw = 0, turnPitch = 0) {
      if (expressions.update(deltaS)) paintFace();
      if (head.quaternion.equals(leaned)) head.quaternion.copy(posed);
      else posed.copy(head.quaternion);
      const yaw = expressions.yaw + turnYaw;
      const pitch = expressions.pitch + turnPitch;
      if (yaw !== 0 || pitch !== 0) {
        lean.setFromAxisAngle(up, yaw).multiply(nod.setFromAxisAngle(right, pitch));
        head.quaternion.multiply(lean);
      }
      leaned.copy(head.quaternion);
    },
    setOpacity(opacity) {
      cell?.fade(body, opacity);
      for (const material of materials) {
        material.opacity = opacity;
        const transparent = opacity < 1;
        if (material.transparent === transparent) continue;
        material.transparent = transparent;
        // Two passes for a two-sided surface would show the back of the head through the face.
        material.forceSinglePass = true;
        // Opaque is compiled in, so a change of mind is a different shader.
        material.needsUpdate = true;
      }
    },
    printAt: (hit) =>
      top === null || hit.object !== top || hit.uv === undefined ? null : printAreaAt(hit.uv),
    dispose() {
      for (const mesh of [body, top]) {
        if (mesh === null) continue;
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
      ownMaterial?.dispose();
      cell?.release();
      clothMaterial?.dispose();
      faceMap?.dispose();
      clothMap?.dispose();
      face?.dispose();
      cloth?.dispose();
      for (const { mesh, layers } of replaced) {
        mesh.visible = true;
        mesh.layers.mask = layers;
      }
      root.scale.setScalar(1);
    },
  };
}
