import {
  PerspectiveCamera,
  Scene,
  Vector2,
  type Camera,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { describe, expect, it } from 'vitest';

import { CITY_UNIFORMS } from './city-shader.js';
import { createFilm } from './film.js';

/** Writes down what is drawn into what, and how wet the streets were at that moment. */
function camera(width: number, height: number) {
  const size = new Vector2(width, height);
  const drawn: { scene: Scene; into: WebGLRenderTarget | null; wet: number }[] = [];
  let target: WebGLRenderTarget | null = null;
  let resets = 0;
  const stub = {
    autoClear: true,
    info: {
      autoReset: true,
      reset: (): void => {
        resets += 1;
      },
    },
    getPixelRatio: () => 2,
    getDrawingBufferSize: (out: Vector2) => out.copy(size),
    setRenderTarget: (next: WebGLRenderTarget | null): void => {
      target = next;
    },
    render: (scene: Scene, _camera: Camera): void => {
      drawn.push({ scene, into: target, wet: CITY_UNIFORMS.wet.value });
    },
  };
  return {
    renderer: stub as unknown as WebGLRenderer,
    stub,
    size,
    drawn,
    resets: () => resets,
  };
}

describe('the film', () => {
  it('draws the world once and ends on the canvas', () => {
    const { renderer, drawn, stub, resets } = camera(1440, 900);
    const world = new Scene();
    createFilm(renderer).render(world, new PerspectiveCamera());

    expect(drawn.filter((step) => step.scene === world)).toHaveLength(1);
    expect(drawn[0]?.into?.width).toBe(1440);
    expect(drawn.at(-1)?.into).toBeNull();
    // Three levels down, two back up, and the finish: what the frame pays for the whole look.
    expect(drawn).toHaveLength(7);
    // The counters add up over the frame, and are the renderer's own again after it.
    expect(resets()).toBe(1);
    expect(stub.info.autoReset).toBe(true);
    expect(stub.autoClear).toBe(true);
  });

  it('turned off, copies the plain picture, on dry streets, and leaves the weather alone', () => {
    const { renderer, drawn, stub, resets } = camera(800, 600);
    const world = new Scene();
    const film = createFilm(renderer);
    const before = CITY_UNIFORMS.wet.value;
    CITY_UNIFORMS.wet.value = 0.7;
    film.enabled = false;
    film.render(world, new PerspectiveCamera());
    // Never the world straight onto the canvas: three links every shader again for that.
    expect(drawn).toHaveLength(2);
    expect(drawn[0]?.scene).toBe(world);
    expect(drawn[0]?.wet).toBe(0);
    expect(drawn[0]?.into?.width).toBe(800);
    expect(drawn[1]?.scene).not.toBe(world);
    expect(drawn[1]?.into).toBeNull();
    expect(resets()).toBe(1);
    expect(stub.info.autoReset).toBe(true);
    expect(CITY_UNIFORMS.wet.value).toBe(0.7);
    CITY_UNIFORMS.wet.value = before;
  });

  it('draws the world into the same target with the effects and without', () => {
    const { renderer, drawn } = camera(800, 600);
    const world = new Scene();
    const film = createFilm(renderer);
    film.render(world, new PerspectiveCamera());
    film.enabled = false;
    film.render(world, new PerspectiveCamera());
    const targets = drawn.filter((step) => step.scene === world).map((step) => step.into);
    expect(targets).toHaveLength(2);
    expect(targets[0]).not.toBeNull();
    expect(targets[1]).toBe(targets[0]);
  });

  it('draws a softer world without touching the canvas', () => {
    const { renderer, drawn, size } = camera(1440, 900);
    const film = createFilm(renderer);
    expect(film.getPixelRatio()).toBe(2);
    film.setPixelRatio(1.6);
    expect(film.getPixelRatio()).toBe(1.6);
    film.render(new Scene(), new PerspectiveCamera());
    expect([drawn[0]?.into?.width, drawn[0]?.into?.height]).toEqual([1152, 720]);
    expect(size.x).toBe(1440);
    drawn.length = 0;
    film.setPixelRatio(2);
    film.render(new Scene(), new PerspectiveCamera());
    expect(drawn[0]?.into?.width).toBe(1440);
  });

  it('follows the canvas when the window or the quality changes', () => {
    const { renderer, drawn, size } = camera(1440, 900);
    const film = createFilm(renderer);
    film.render(new Scene(), new PerspectiveCamera());
    size.set(720, 450);
    drawn.length = 0;
    film.render(new Scene(), new PerspectiveCamera());
    expect(drawn.map((step) => step.into?.width ?? 0)).toEqual([720, 180, 90, 45, 90, 180, 0]);
  });
});
