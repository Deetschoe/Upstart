/**
 * The renderer and camera, created once and owned here.
 *
 * Two things in this file exist purely so a benchmark number means something.
 *
 * The first is {@link RendererOptions.fixedSize}. ENGINE.md states the frame budget *at
 * 1440x900*; a run taken in a maximised window on a 6K display is measuring a different
 * pixel count and is not comparable to one taken in a small window. So the benchmark
 * locks the canvas to the stated resolution and letterboxes it, and `resize()` stops
 * tracking the container entirely.
 *
 * The second is {@link ManagedRenderer.rendererName} together with
 * {@link ManagedRenderer.hasMultiDraw}. A frame time measured on a software rasteriser
 * (SwiftShader, llvmpipe) or on a machine without `WEBGL_multi_draw` describes a
 * different machine than the one in the budget table, and the report has to be able to
 * say so rather than quietly publishing the number.
 */

import { PerspectiveCamera, Vector2, WebGLRenderer } from 'three';

/**
 * Above 2x the fill cost is real — it is quadratic in the ratio — and the visible gain on
 * flat-shaded, untextured geometry is close to nothing. Retina caps here.
 */
const DEFAULT_PIXEL_RATIO_CAP = 2;

/** Roughly a 35 mm lens. Wide enough to drive by, narrow enough that facades stay square. */
const FIELD_OF_VIEW_DEG = 60;

/**
 * 0.25 m near / 2500 m far. The near plane is set by the follow camera clipping into the
 * car; the far plane is set by the fog, which is fully opaque well before 2500 m at the
 * default density, so nothing is ever seen to pop against it.
 */
const NEAR_PLANE_M = 0.25;
const FAR_PLANE_M = 2500;

export interface RendererOptions {
  /** Element the canvas is appended to. */
  readonly container: HTMLElement;
  /** Upper bound on `devicePixelRatio`. Defaults to 2. */
  readonly pixelRatioCap?: number;
  /**
   * Lock the canvas to an exact CSS size and centre it in the container. Pass `null` (or
   * omit) for a canvas that fills the container and follows it on resize.
   */
  readonly fixedSize?: { readonly widthCss: number; readonly heightCss: number } | null;
}

export interface RendererResolution {
  readonly cssWidth: number;
  readonly cssHeight: number;
  /** Actual pixels rasterised. This, not the CSS size, is what the GPU is paying for. */
  readonly drawingBufferWidth: number;
  readonly drawingBufferHeight: number;
  readonly pixelRatio: number;
}

export interface ManagedRenderer {
  readonly renderer: WebGLRenderer;
  readonly camera: PerspectiveCamera;
  resolution(): RendererResolution;
  /**
   * Whether the context reports `WEBGL_multi_draw`.
   *
   * `BatchedMesh` collapses to a single draw call only where this is available; without
   * it Three.js falls back to one call per visible instance, so the same scene can cost
   * ten times the draw calls on the same code. Any draw-call figure is meaningless
   * without this flag next to it.
   */
  readonly hasMultiDraw: boolean;
  /** GPU string for the report header. `'unknown'` when the driver will not say. */
  readonly rendererName: string;
  resize(): void;
  dispose(): void;
}

/**
 * Prefers the unmasked driver string.
 *
 * The masked `RENDERER` parameter is frequently the useless literal `"WebKit WebGL"`,
 * which cannot distinguish an M1 GPU from a software fallback — exactly the distinction
 * the benchmark provenance turns on.
 */
function readRendererName(gl: WebGLRenderingContextBase): string {
  const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
  if (debugInfo !== null) {
    // `getParameter` is untyped by the DOM lib; narrow rather than assert.
    const unmasked: unknown = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
    if (typeof unmasked === 'string' && unmasked.length > 0) {
      return unmasked;
    }
  }
  const masked: unknown = gl.getParameter(gl.RENDERER);
  if (typeof masked === 'string' && masked.length > 0) {
    return masked;
  }
  return 'unknown';
}

export function createManagedRenderer(options: RendererOptions): ManagedRenderer {
  const { container } = options;
  const pixelRatioCap = options.pixelRatioCap ?? DEFAULT_PIXEL_RATIO_CAP;
  const fixedSize = options.fixedSize ?? null;

  // `stencil: false` because nothing in Phase 0 uses the stencil buffer, and asking for
  // one costs depth-buffer bandwidth on tilers for a feature we never bind.
  const renderer = new WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    stencil: false,
  });

  const gl: WebGLRenderingContextBase = renderer.getContext();
  const hasMultiDraw = (gl.getSupportedExtensions() ?? []).includes('WEBGL_multi_draw');
  const rendererName = readRendererName(gl);

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, pixelRatioCap));

  const canvas = renderer.domElement;
  if (fixedSize !== null) {
    // Absolute + `inset: 0` + `margin: auto` centres a fixed-size box on both axes, which
    // is the letterbox: the canvas stays 1440x900 and the container shows through around
    // it rather than the canvas stretching to fill.
    canvas.style.position = 'absolute';
    canvas.style.inset = '0';
    canvas.style.margin = 'auto';
    // An absolutely positioned child needs a positioned ancestor or it escapes to the
    // viewport. Only supply one if the container has not already established a context.
    if (window.getComputedStyle(container).position === 'static') {
      container.style.position = 'relative';
    }
  } else {
    canvas.style.display = 'block';
  }
  container.append(canvas);

  const camera = new PerspectiveCamera(FIELD_OF_VIEW_DEG, 1, NEAR_PLANE_M, FAR_PLANE_M);

  /** One scratch vector, reused. `resolution()` is polled every frame by the overlay. */
  const sizeScratch = new Vector2();

  function applySize(cssWidth: number, cssHeight: number): void {
    renderer.setSize(cssWidth, cssHeight);
    camera.aspect = cssWidth / cssHeight;
    camera.updateProjectionMatrix();
  }

  function resize(): void {
    if (fixedSize !== null) {
      // Deliberately ignores the container. Re-asserting the locked size is idempotent
      // and cheap, and it survives a stylesheet or a devtools resize trying to reflow us.
      applySize(fixedSize.widthCss, fixedSize.heightCss);
      return;
    }
    const { clientWidth, clientHeight } = container;
    // A hidden or not-yet-laid-out container reports 0, which would make `aspect` NaN and
    // ask the driver for a 0x0 drawing buffer. Keep the last good size instead.
    if (clientWidth <= 0 || clientHeight <= 0) {
      return;
    }
    applySize(clientWidth, clientHeight);
  }

  resize();

  return {
    renderer,
    camera,
    hasMultiDraw,
    rendererName,

    resolution(): RendererResolution {
      renderer.getSize(sizeScratch);
      return {
        cssWidth: sizeScratch.x,
        cssHeight: sizeScratch.y,
        drawingBufferWidth: gl.drawingBufferWidth,
        drawingBufferHeight: gl.drawingBufferHeight,
        pixelRatio: renderer.getPixelRatio(),
      };
    },

    resize,

    dispose(): void {
      renderer.dispose();
      // A page that creates and drops several runtimes will hit the browser's WebGL
      // context limit and silently lose the oldest one; releasing explicitly avoids it.
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
