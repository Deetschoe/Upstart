/**
 * The three-bucket rule, enforced rather than documented.
 *
 * ENGINE.md: *"every new visual element must declare which of these three buckets it
 * lives in before it is implemented. 'I'll optimize it later' is how you get 3,000 draw
 * calls."* The buckets are merged static geometry, `InstancedMesh` and `BatchedMesh`.
 * There is no fourth.
 *
 * A rule that lives only in prose is a rule an agent will breach at 2am and nobody will
 * notice until the frame budget is gone. So the registry below is the only supported way
 * to put something in the Phase 0 scene, and {@link SceneBudget.audit} walks the finished
 * scene graph looking for anything that got added behind its back. An undeclared mesh is
 * a build error, not a code-review note.
 *
 * The registry also owns the *predicted* cost of the scene — triangles and draw calls
 * derived from the geometry itself. That prediction is deliberately independent of
 * `renderer.info`, which reports what the GPU was actually asked to do. When the two
 * disagree, something is culling, or something is drawing twice, and the disagreement is
 * the interesting signal.
 */

// Every Three.js name here is used only in a type position: `isRenderable` brands
// objects by their `isMesh`-style flags rather than with `instanceof`, so a mesh that
// crossed a module boundary — or arrived from a loader bundling its own copy of three —
// is still recognised. That makes the whole import type-only.
import type {
  BatchedMesh,
  BufferGeometry,
  InstancedMesh,
  Line,
  Material,
  Mesh,
  Object3D,
  Points,
  Scene,
  Sprite,
} from 'three';

export const GEOMETRY_CATEGORIES = Object.freeze([
  'merged-static',
  'instanced',
  'batched',
] as const);

export type GeometryCategory = (typeof GEOMETRY_CATEGORIES)[number];

/**
 * Triangles a geometry contributes for a single draw.
 *
 * Indexed geometry reports its index count; non-indexed reports raw vertices. Getting
 * this wrong in the optimistic direction is how a triangle budget silently doubles.
 */
export function triangleCount(geometry: BufferGeometry): number {
  const index = geometry.getIndex();
  if (index !== null) {
    return Math.floor(index.count / 3);
  }
  const position = geometry.getAttribute('position');
  if (position === undefined) {
    return 0;
  }
  return Math.floor(position.count / 3);
}

/** One declared element of the scene, with the cost it is expected to carry. */
export interface CategorisedElement {
  readonly id: string;
  readonly category: GeometryCategory;
  readonly object: Object3D;
  /** Worst-case triangles submitted per frame, every instance visible. */
  readonly triangles: number;
  /** Instances represented. 1 for a merged static mesh. */
  readonly instances: number;
  /**
   * Draw calls this element is expected to cost.
   *
   * `BatchedMesh` collapses to one call only where `WEBGL_multi_draw` is available; where
   * it is not, Three.js falls back to one call per visible instance. The registry records
   * the optimistic figure and {@link SceneBudget.multiDrawCaveat} explains when to
   * distrust it.
   */
  readonly drawCalls: number;
  /** Human-readable note carried into the benchmark report. */
  readonly note: string;
}

export interface CategoryTotals {
  readonly elements: number;
  readonly triangles: number;
  readonly instances: number;
  readonly drawCalls: number;
}

export interface SceneBudgetTotals {
  readonly triangles: number;
  readonly drawCalls: number;
  readonly materials: number;
  readonly byCategory: Readonly<Record<GeometryCategory, CategoryTotals>>;
}

/** Anything found in the scene graph that draws but was never declared. */
export interface SceneAuditFinding {
  readonly name: string;
  readonly type: string;
  readonly path: string;
}

function isRenderable(object: Object3D): boolean {
  // Lights, groups, cameras and helpers-that-are-groups cost no draw call. Everything
  // below submits geometry and therefore has to belong to a bucket.
  return (
    (object as Partial<Mesh>).isMesh === true ||
    (object as Partial<InstancedMesh>).isInstancedMesh === true ||
    (object as Partial<BatchedMesh>).isBatchedMesh === true ||
    (object as Partial<Line>).isLine === true ||
    (object as Partial<Points>).isPoints === true ||
    (object as Partial<Sprite>).isSprite === true
  );
}

function objectPath(object: Object3D): string {
  const segments: string[] = [];
  let cursor: Object3D | null = object;
  while (cursor !== null) {
    segments.unshift(cursor.name.length > 0 ? cursor.name : cursor.type);
    cursor = cursor.parent;
  }
  return segments.join(' / ');
}

function emptyTotals(): CategoryTotals {
  return { elements: 0, triangles: 0, instances: 0, drawCalls: 0 };
}

export class SceneBudget {
  private readonly scene: Scene;
  private readonly elements = new Map<string, CategorisedElement>();
  private readonly declared = new Set<Object3D>();

  constructor(scene: Scene) {
    this.scene = scene;
  }

  /**
   * Bucket 1 — geometry merged offline or at build time into a single `BufferGeometry`.
   *
   * "Static" describes the topology, not the world transform: the car body is merged
   * static geometry that happens to move, because merging is what fixes its draw-call
   * cost. What makes it bucket 1 is that its vertices never change.
   */
  addMergedStatic(id: string, mesh: Mesh, note: string): Mesh {
    this.declare({
      id,
      category: 'merged-static',
      object: mesh,
      triangles: triangleCount(mesh.geometry),
      instances: 1,
      drawCalls: 1,
      note,
    });
    return mesh;
  }

  /** Bucket 2 — one geometry, many transforms, one draw call regardless of count. */
  addInstanced(id: string, mesh: InstancedMesh, note: string): InstancedMesh {
    this.declare({
      id,
      category: 'instanced',
      object: mesh,
      triangles: triangleCount(mesh.geometry) * mesh.count,
      instances: mesh.count,
      drawCalls: 1,
      note,
    });
    return mesh;
  }

  /**
   * Bucket 3 — many geometries in one buffer, each individually visible, culled or
   * transformed. The bucket the editor needs, because a building you can click is a
   * building the renderer has to be able to address on its own.
   */
  addBatched(
    id: string,
    mesh: BatchedMesh,
    cost: { readonly triangles: number; readonly instances: number },
    note: string,
  ): BatchedMesh {
    this.declare({
      id,
      category: 'batched',
      object: mesh,
      triangles: cost.triangles,
      instances: cost.instances,
      drawCalls: 1,
      note,
    });
    return mesh;
  }

  private declare(element: CategorisedElement): void {
    if (this.elements.has(element.id)) {
      throw new Error(`SceneBudget already has an element called "${element.id}".`);
    }
    element.object.name = element.object.name.length > 0 ? element.object.name : element.id;
    this.elements.set(element.id, element);
    this.declared.add(element.object);
    this.scene.add(element.object);
  }

  remove(id: string): void {
    const element = this.elements.get(id);
    if (element === undefined) {
      return;
    }
    this.scene.remove(element.object);
    this.declared.delete(element.object);
    this.elements.delete(id);
  }

  list(): readonly CategorisedElement[] {
    return [...this.elements.values()];
  }

  /** Unique materials across every declared element. The budget is 20. */
  materials(): ReadonlySet<Material> {
    const found = new Set<Material>();
    for (const element of this.elements.values()) {
      const material = (element.object as Partial<Mesh>).material;
      if (material === undefined) {
        continue;
      }
      if (Array.isArray(material)) {
        for (const entry of material) {
          found.add(entry);
        }
      } else {
        found.add(material);
      }
    }
    return found;
  }

  totals(): SceneBudgetTotals {
    const byCategory: Record<GeometryCategory, CategoryTotals> = {
      'merged-static': emptyTotals(),
      instanced: emptyTotals(),
      batched: emptyTotals(),
    };

    let triangles = 0;
    let drawCalls = 0;

    for (const element of this.elements.values()) {
      const current = byCategory[element.category];
      byCategory[element.category] = {
        elements: current.elements + 1,
        triangles: current.triangles + element.triangles,
        instances: current.instances + element.instances,
        drawCalls: current.drawCalls + element.drawCalls,
      };
      triangles += element.triangles;
      drawCalls += element.drawCalls;
    }

    return {
      triangles,
      drawCalls,
      materials: this.materials().size,
      byCategory,
    };
  }

  /**
   * Walks the live scene graph for renderable objects that were never declared.
   *
   * This is the actual enforcement. Anything that reaches the scene by another route —
   * a `GridHelper` someone added for a screenshot, a `Mesh` parented to a loaded GLB —
   * shows up here with a path, and the caller decides whether that is fatal.
   */
  audit(): readonly SceneAuditFinding[] {
    const findings: SceneAuditFinding[] = [];
    this.scene.traverse((object) => {
      if (!isRenderable(object) || this.declared.has(object)) {
        return;
      }
      // A declared object's own children ride along inside its single draw call only if
      // they are not themselves renderable, so descendants are checked independently.
      findings.push({
        name: object.name.length > 0 ? object.name : '(unnamed)',
        type: object.type,
        path: objectPath(object),
      });
    });
    return findings;
  }

  /**
   * True when `BatchedMesh` cannot collapse to a single draw call on this device, which
   * makes every batched element's predicted `drawCalls` an underestimate.
   */
  multiDrawCaveat(hasMultiDraw: boolean): string | null {
    const batched = this.totals().byCategory.batched;
    if (batched.elements === 0 || hasMultiDraw) {
      return null;
    }
    return (
      `WEBGL_multi_draw is unavailable, so ${String(batched.elements)} BatchedMesh ` +
      `element(s) fall back to one draw call per visible instance ` +
      `(up to ${String(batched.instances)} calls, not ${String(batched.drawCalls)}).`
    );
  }

  /** Releases every geometry and material the registry owns. */
  dispose(): void {
    for (const element of this.elements.values()) {
      this.scene.remove(element.object);
      const mesh = element.object as Partial<Mesh> & Partial<BatchedMesh>;
      mesh.geometry?.dispose();
      const material = mesh.material;
      if (Array.isArray(material)) {
        for (const entry of material) {
          entry.dispose();
        }
      } else {
        material?.dispose();
      }
    }
    this.elements.clear();
    this.declared.clear();
  }
}
