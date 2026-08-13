/**
 * The fly camera's movement is pure arithmetic once the listeners are stubbed, which is the
 * part worth testing: the axis conventions. Every bug this camera is likely to have is a
 * sign error that only shows up as "strafing drifts upward when you look down".
 */

import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFlyCamera, FLY_INTENT_STILL, type FlyCamera } from './fly-camera.js';

function stubElement(): HTMLElement {
  return {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    requestPointerLock: vi.fn(),
  } as unknown as HTMLElement;
}

describe('createFlyCamera', () => {
  let camera: PerspectiveCamera;
  let fly: FlyCamera;

  beforeEach(() => {
    // vitest runs `environment: 'node'`, so `document` has to be supplied. Only the three
    // members the camera touches are needed.
    vi.stubGlobal('document', {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      pointerLockElement: null,
      exitPointerLock: vi.fn(),
    });
    camera = new PerspectiveCamera(60, 1, 0.1, 4000);
    fly = createFlyCamera({ camera, domElement: stubElement() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('does not move while disabled, so it cannot fight the follow camera', () => {
    fly.update(1, { x: 0, z: 1, y: 0, boost: false });
    expect(camera.position.toArray()).toEqual([0, 0, 0]);
  });

  it('flies along -z at yaw 0, matching the follow camera heading convention', () => {
    fly.setEnabled(true);
    fly.placeAt(new Vector3(0, 0, 0), 0, 0);
    fly.update(1, { x: 0, z: 1, y: 0, boost: false });

    // One second at the default 12 m/s.
    expect(camera.position.x).toBeCloseTo(0, 6);
    expect(camera.position.y).toBeCloseTo(0, 6);
    expect(camera.position.z).toBeCloseTo(-12, 6);
  });

  it('keeps strafe horizontal when pitched down — the sign error this file exists to catch', () => {
    fly.setEnabled(true);
    fly.placeAt(new Vector3(0, 100, 0), 0, -1.2);
    fly.update(1, { x: 1, z: 0, y: 0, boost: false });

    // Looking steeply down must not make "strafe right" descend. At yaw 0 the camera looks
    // along -z, so its right hand points along +x.
    expect(camera.position.y).toBeCloseTo(100, 6);
    expect(camera.position.x).toBeCloseTo(12, 6);
  });

  it('treats vertical as world up regardless of where the camera is looking', () => {
    fly.setEnabled(true);
    fly.placeAt(new Vector3(0, 50, 0), 2.3, -1.4);
    fly.update(1, { x: 0, z: 0, y: 1, boost: false });

    expect(camera.position.x).toBeCloseTo(0, 6);
    expect(camera.position.z).toBeCloseTo(0, 6);
    expect(camera.position.y).toBeCloseTo(62, 6);
  });

  it('does not let a diagonal outrun a straight line', () => {
    fly.setEnabled(true);
    fly.placeAt(new Vector3(0, 0, 0), 0, 0);
    fly.update(1, { x: 1, z: 1, y: 1, boost: false });

    expect(camera.position.length()).toBeCloseTo(12, 6);
  });

  it('multiplies speed by the boost without latching it', () => {
    fly.setEnabled(true);
    fly.placeAt(new Vector3(0, 0, 0), 0, 0);
    fly.update(1, { x: 0, z: 1, y: 0, boost: true });
    expect(camera.position.z).toBeCloseTo(-48, 6);

    fly.update(1, { x: 0, z: 1, y: 0, boost: false });
    expect(camera.position.z).toBeCloseTo(-60, 6);
  });

  it('holds still for the still intent', () => {
    fly.setEnabled(true);
    fly.placeAt(new Vector3(3, 4, 5), 1, 0.2);
    fly.update(1, FLY_INTENT_STILL);

    expect(camera.position.toArray()).toEqual([3, 4, 5]);
  });

  it('clamps pitch short of the pole where the look-at basis degenerates', () => {
    fly.setEnabled(true);
    fly.placeAt(new Vector3(0, 0, 0), 0, Math.PI);
    fly.update(1, { x: 0, z: 1, y: 0, boost: false });

    // Straight up would put the whole 12 m into +y; the clamp must keep some forward.
    expect(camera.position.y).toBeLessThan(12);
    expect(camera.position.y).toBeGreaterThan(11.9);
  });
});
