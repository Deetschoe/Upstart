import { CONTRACT_VERSION } from '@grandfun/shared';

/**
 * **GrandEngine** — GrandFun's browser runtime layer, built on top of Three.js.
 *
 * GrandEngine is *not* a renderer. Three.js owns the WebGL context, the render loop
 * primitives, materials, geometry and the scene graph. GrandEngine is the layer above
 * that: tile streaming, LOD rings, the instancing and merging strategy, the city
 * imposter, the hand-rolled character and vehicle controllers, sun and weather, and the
 * debug overlay that keeps the whole thing inside its performance budget.
 *
 * Writing a custom WebGL renderer here is out of scope permanently, not "for now".
 *
 * ## Not built yet
 *
 * This package is a scaffold. Nothing in it constructs a scene, a renderer, a camera or
 * a physics step. The first thing to land — before any visible geometry — is the F3
 * debug overlay, because a budget you cannot see is a budget you cannot hold. See
 * CLAUDE.md § The first commit and docs/ARCHITECTURE.md § Deferred.
 */
export const PACKAGE_INFO = Object.freeze({
  name: '@grandfun/engine',
  role: 'GrandEngine — the browser runtime layer over Three.js',
  contractVersion: CONTRACT_VERSION,
});
