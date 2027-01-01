/**
 * The overhead camera is pure arithmetic once its listeners are stubbed, and the arithmetic is
 * where its bugs live: a sign error here does not crash, it makes `D` pan west, or makes a
 * right-drag turn the world the wrong way — the kind of thing that reads as "the camera is
 * broken" without ever throwing.
 *
 * The other half of these tests is the reason this camera exists at all: it must never touch
 * pointer lock. That is asserted directly, because a lock reintroduced here would silently
 * bring back the bug the whole rewrite was for — editor picks landing at a frozen coordinate.
 */

import { PerspectiveCamera } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createGodCamera, GOD_INTENT_STILL, type GodCamera } from './god-camera.js';

/**
 * Records what was registered, so a test can fire the handler the camera actually installed
 * rather than a name it hopes matches. A typo in an event name is otherwise a silent pass.
 */
interface Listeners {
  readonly handlers: Map<string, (event: unknown) => void>;
  readonly target: { addEventListener: unknown; removeEventListener: unknown };
}

function recorder(): Listeners {
  const handlers = new Map<string, (event: unknown) => void>();
  return {
    handlers,
    target: {
      addEventListener: (type: string, handler: (event: unknown) => void): void => {
        handlers.set(type, handler);
      },
      removeEventListener: (type: string): void => {
        handlers.delete(type);
      },
    },
  };
}

/** Half a millimetre. Trig and a damped height do not land on exact decimals. */
const EPSILON = 5e-4;

describe('createGodCamera', () => {
  let camera: PerspectiveCamera;
  let god: GodCamera;
  let element: Listeners;
  let domElement: HTMLElement;
  let requestPointerLock: ReturnType<typeof vi.fn>;
  let setPointerCapture: ReturnType<typeof vi.fn>;
  let captured: Set<number>;

  function fire(type: string, event: unknown = {}): void {
    const handler = element.handlers.get(type);
    if (handler === undefined) {
      throw new Error(`No listener registered for "${type}".`);
    }
    handler(event);
  }

  beforeEach(() => {
    element = recorder();
    captured = new Set<number>();
    setPointerCapture = vi.fn((id: number) => {
      captured.add(id);
    });
    // `requestPointerLock` is present precisely so the tests can prove it is never called.
    requestPointerLock = vi.fn();
    domElement = {
      ...element.target,
      requestPointerLock,
      setPointerCapture,
      hasPointerCapture: (id: number): boolean => captured.has(id),
      releasePointerCapture: (id: number): void => {
        captured.delete(id);
      },
    } as unknown as HTMLElement;

    // vitest runs `environment: 'node'`, so `document` has to be supplied even though this
    // camera never reaches for it — an accidental reach should fail loudly, not read undefined.
    vi.stubGlobal('document', {});
    camera = new PerspectiveCamera(60, 1, 0.1, 4000);
    god = createGodCamera({ camera, domElement });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('never asks for pointer lock, which is the whole point of it', () => {
    god.setEnabled(true);
    god.update(1, { x: 1, z: 1 });
    fire('pointerdown', { button: 2, pointerId: 1, clientX: 0, clientY: 0 });
    fire('pointermove', { pointerId: 1, clientX: 90, clientY: 0 });
    fire('wheel', { deltaY: -100, preventDefault: (): void => {} });
    expect(requestPointerLock).not.toHaveBeenCalled();
    expect(element.handlers.has('pointerlockchange')).toBe(false);
  });

  it('does not move while disabled, so it cannot fight the follow camera', () => {
    const before = camera.position.toArray();
    god.update(1, { x: 1, z: 1 });
    expect(camera.position.toArray()).toEqual(before);
  });

  it('looks down at its focus from above', () => {
    god.setEnabled(true);
    god.focusOn(100, 5, -200);

    // Yaw 0 puts the camera at +z from the focus, the same convention as the follow camera.
    expect(camera.position.x).toBeCloseTo(100, 3);
    expect(camera.position.z).toBeGreaterThan(-200);
    // Above the focus, which is what makes it a god view rather than a shoulder.
    expect(camera.position.y).toBeGreaterThan(5);
  });

  it('pans away from the camera on +z, at yaw 0 that is -z in the world', () => {
    god.setEnabled(true);
    god.focusOn(0, 0, 0);
    god.update(1, { x: 0, z: 1 });
    expect(god.focus.z).toBeLessThan(0);
    expect(Math.abs(god.focus.x)).toBeLessThan(EPSILON);
  });

  it('strafes right on +x, at yaw 0 that is +x in the world', () => {
    god.setEnabled(true);
    god.focusOn(0, 0, 0);
    god.update(1, { x: 1, z: 0 });
    expect(god.focus.x).toBeGreaterThan(0);
    expect(Math.abs(god.focus.z)).toBeLessThan(EPSILON);
  });

  it('does not let a diagonal outrun a straight line', () => {
    god.setEnabled(true);
    god.focusOn(0, 0, 0);
    god.update(1, { x: 0, z: 1 });
    const straight = Math.hypot(god.focus.x, god.focus.z);

    god.focusOn(0, 0, 0);
    god.update(1, { x: 1, z: 1 });
    expect(Math.hypot(god.focus.x, god.focus.z)).toBeCloseTo(straight, 3);
  });

  it('pans faster the further out it is zoomed, which is why there is no speed key', () => {
    god.setEnabled(true);
    god.setDistance(50);
    god.focusOn(0, 0, 0);
    god.update(1, { x: 0, z: 1 });
    const near = Math.abs(god.focus.z);

    god.setDistance(2000);
    god.focusOn(0, 0, 0);
    god.update(1, { x: 0, z: 1 });
    expect(Math.abs(god.focus.z)).toBeGreaterThan(near * 10);
  });

  it('holds a floor on pan speed so the closest zoom is not stuck', () => {
    god.setEnabled(true);
    god.setDistance(6);
    god.focusOn(0, 0, 0);
    god.update(1, { x: 0, z: 1 });
    // 6 m × 0.8 would be 4.8 m/s; the floor is 5.
    expect(Math.abs(god.focus.z)).toBeGreaterThanOrEqual(5);
  });

  it('turns round its spot when asked, and not while somebody else has the view', () => {
    god.focusOn(0, 0, 0);
    const before = camera.position.toArray();
    god.turn(0.5, 0);
    expect(camera.position.toArray()).toEqual(before);

    god.setEnabled(true);
    const far = camera.position.length();
    const { x } = camera.position;
    god.turn(0.5, 0);
    expect(Math.abs(camera.position.x - x)).toBeGreaterThan(1);
    expect(camera.position.length()).toBeCloseTo(far, 3);
  });

  it('clamps the zoom range at both ends', () => {
    expect(god.setDistance(1)).toBe(6);
    expect(god.setDistance(999_999)).toBe(4000);
  });

  it('zooms multiplicatively on the wheel, so a notch feels the same at every distance', () => {
    god.setEnabled(true);
    god.setDistance(100);
    const preventDefault = vi.fn();
    fire('wheel', { deltaY: -100, preventDefault });
    const closer = god.distanceM;
    expect(closer).toBeLessThan(100);
    expect(preventDefault).toHaveBeenCalled();

    god.setDistance(1000);
    fire('wheel', { deltaY: -100, preventDefault });
    // Same fraction, ten times the distance: the step scales rather than the ratio.
    expect(god.distanceM / 1000).toBeCloseTo(closer / 100, 6);
  });

  it('leaves the page scrollable while disabled', () => {
    const preventDefault = vi.fn();
    fire('wheel', { deltaY: -100, preventDefault });
    expect(preventDefault).not.toHaveBeenCalled();
    expect(god.distanceM).toBe(70);
  });

  it('still orbits when the browser refuses the pointer capture', () => {
    // Chromium throws `InvalidStateError` from `setPointerCapture` for as long as anything
    // holds a pointer lock, and builder mode could be entered still holding one. The throw
    // landed two lines after `orbitPointer` was set, so the camera believed a drag was live
    // while every `pointermove` turned nothing — a right-drag that did exactly nothing.
    god.setEnabled(true);
    setPointerCapture.mockImplementation(() => {
      throw new Error('InvalidStateError');
    });

    fire('pointerdown', { button: 2, pointerId: 4, clientX: 0, clientY: 0 });
    expect(god.orbiting).toBe(true);

    fire('pointermove', { pointerId: 4, clientX: 100, clientY: 0 });
    expect(god.yawRad).toBeCloseTo(-0.58, 6);

    // And the gesture still ends, though there is no capture left to hand back.
    fire('pointerup', { pointerId: 4 });
    expect(god.orbiting).toBe(false);
  });

  it('orbits on a right-drag and ignores the left button, which belongs to the editor', () => {
    god.setEnabled(true);
    fire('pointerdown', { button: 0, pointerId: 7, clientX: 0, clientY: 0 });
    expect(god.orbiting).toBe(false);

    fire('pointerdown', { button: 2, pointerId: 7, clientX: 0, clientY: 0 });
    expect(god.orbiting).toBe(true);
    expect(setPointerCapture).toHaveBeenCalledWith(7);

    fire('pointermove', { pointerId: 7, clientX: 100, clientY: 0 });
    expect(god.yawRad).toBeCloseTo(-0.58, 6);

    fire('pointerup', { pointerId: 7 });
    expect(god.orbiting).toBe(false);
    // A move after the release is somebody else's pointer, and must not turn the view.
    fire('pointermove', { pointerId: 7, clientX: 400, clientY: 0 });
    expect(god.yawRad).toBeCloseTo(-0.58, 6);
  });

  it('clamps tilt short of straight down, where the look-at basis degenerates', () => {
    god.setEnabled(true);
    fire('pointerdown', { button: 2, pointerId: 1, clientX: 0, clientY: 0 });
    fire('pointermove', { pointerId: 1, clientX: 0, clientY: 10_000 });
    expect(god.tiltRad).toBeLessThan(Math.PI / 2);
    expect(god.tiltRad).toBeGreaterThan(Math.PI / 2 - 0.05);

    fire('pointermove', { pointerId: 1, clientX: 0, clientY: -20_000 });
    expect(god.tiltRad).toBeGreaterThan(0);
  });

  it('drops an orbit in flight when builder mode closes', () => {
    god.setEnabled(true);
    fire('pointerdown', { button: 2, pointerId: 3, clientX: 0, clientY: 0 });
    god.setEnabled(false);
    expect(god.orbiting).toBe(false);
  });

  it('takes the entry heading so the view lifts off the character rather than cutting', () => {
    god.setEnabled(true);
    god.focusOn(10, 0, 20, 1.25);
    expect(god.yawRad).toBe(1.25);
    // And keeps it when a later focus does not name one.
    god.focusOn(30, 0, 40);
    expect(god.yawRad).toBe(1.25);
  });

  it('follows the ground under the focus without snapping to it', () => {
    // A cliff half a metre east: one frame of panning is enough to step off it.
    const ground = (x: number): number => (x > 0.5 ? 100 : 0);
    const tracking = createGodCamera({ camera, domElement, groundHeightAt: ground });
    tracking.setEnabled(true);
    tracking.focusOn(0, 0, 0);

    // One 16 ms frame onto the step: damped, so a fraction of the way rather than all of it.
    tracking.update(1 / 60, { x: 1, z: 0 });
    expect(tracking.focus.y).toBeGreaterThan(0);
    expect(tracking.focus.y).toBeLessThan(50);

    for (let frame = 0; frame < 120; frame += 1) {
      tracking.update(1 / 60, GOD_INTENT_STILL);
    }
    expect(tracking.focus.y).toBeCloseTo(100, 1);
    tracking.dispose();
  });

  it('holds its height where the world has no terrain sampler', () => {
    god.setEnabled(true);
    god.focusOn(0, 12, 0);
    god.update(1, { x: 1, z: 0 });
    expect(god.focus.y).toBe(12);
  });

  it('hands out a copy of the focus, so a caller cannot teleport the camera', () => {
    god.setEnabled(true);
    god.focusOn(1, 2, 3);
    god.focus.set(999, 999, 999);
    expect(god.focus.toArray()).toEqual([1, 2, 3]);
  });

  it('removes every listener it added', () => {
    god.dispose();
    expect(element.handlers.size).toBe(0);
  });
});
