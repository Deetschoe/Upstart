/**
 * The follow camera shares one canvas and one global pointer lock with the builder's fly
 * camera, and that sharing is the whole subject of this file.
 *
 * Its arithmetic — a damped spring arm — is exercised by simply running `update`. What is
 * worth pinning is who owns the mouse, because getting it wrong does not produce a wrong
 * number: it produces a camera that will not turn at all, which is indistinguishable from
 * a dead mouse.
 */

import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFollowCamera, type FollowCamera } from './follow-camera.js';

/** Records what was registered, so a test fires the handler the camera actually installed. */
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

describe('createFollowCamera', () => {
  let camera: PerspectiveCamera;
  let follow: FollowCamera;
  let element: Listeners;
  let doc: Listeners;
  let requestPointerLock: ReturnType<typeof vi.fn>;
  let exitPointerLock: ReturnType<typeof vi.fn>;
  let domElement: HTMLElement;
  let lockElement: HTMLElement | null;

  function fire(on: Listeners, type: string, event: unknown = {}): void {
    const handler = on.handlers.get(type);
    if (handler === undefined) {
      throw new Error(`No listener registered for "${type}".`);
    }
    handler(event);
  }

  /** Click, then let the grant land — `requestPointerLock` resolves asynchronously. */
  function clickAndGrant(): void {
    fire(element, 'click');
    if (requestPointerLock.mock.calls.length > 0) {
      lockElement = domElement;
      fire(doc, 'pointerlockchange');
    }
  }

  beforeEach(() => {
    element = recorder();
    doc = recorder();
    lockElement = null;
    requestPointerLock = vi.fn();
    exitPointerLock = vi.fn(() => {
      lockElement = null;
    });
    domElement = { ...element.target, requestPointerLock } as unknown as HTMLElement;

    // vitest runs `environment: 'node'`, so `document` is supplied with only the members the
    // camera touches. `pointerLockElement` is a getter over a test-local variable because
    // the browser, not the camera, decides when the lock is held.
    vi.stubGlobal('document', {
      ...doc.target,
      get pointerLockElement(): HTMLElement | null {
        return lockElement;
      },
      exitPointerLock,
    });
    camera = new PerspectiveCamera(60, 1, 0.1, 4000);
    follow = createFollowCamera({ camera, domElement });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('takes the lock on a click and keeps it', () => {
    clickAndGrant();

    expect(requestPointerLock).toHaveBeenCalledTimes(1);
    expect(follow.locked).toBe(true);
    // Nobody hands it back. A lock released as fast as it is granted is a camera that will
    // not turn, which is exactly how this reads to a player: "the mouse does nothing".
    expect(exitPointerLock).not.toHaveBeenCalled();
  });

  it('turns with the mouse only once the lock is granted', () => {
    fire(doc, 'mousemove', { movementX: 400, movementY: 0 });
    expect(follow.yawRad).toBe(0);

    clickAndGrant();
    fire(doc, 'mousemove', { movementX: 400, movementY: 0 });
    expect(follow.yawRad).toBeLessThan(0);
  });

  it('does not ask for a second lock while it already holds one', () => {
    clickAndGrant();
    fire(element, 'click');

    expect(requestPointerLock).toHaveBeenCalledTimes(1);
  });

  describe('while the map has the mouse', () => {
    it('is turned by nothing, and looks the same way when it closes', () => {
      clickAndGrant();
      follow.setYaw(1.25);
      follow.setHeld(true);
      expect(exitPointerLock).toHaveBeenCalled();
      fire(doc, 'mousemove', { movementX: 300, movementY: 120 });
      follow.look(0.4, 0.2);
      follow.easeYaw(-2, 0.5);
      expect(follow.yawRad).toBe(1.25);
      follow.setHeld(false);
      expect(follow.yawRad).toBe(1.25);
      follow.look(0.4, 0);
      expect(follow.yawRad).not.toBe(1.25);
    });

    // The way the camera used to turn: the browser grants a lock some time after it was asked.
    it('gives back a lock that arrives after the map has opened', () => {
      fire(element, 'click');
      follow.setHeld(true);
      exitPointerLock.mockClear();
      lockElement = domElement;
      fire(doc, 'pointerlockchange');
      expect(exitPointerLock).toHaveBeenCalledTimes(1);
    });

    it('asks for none', () => {
      follow.setHeld(true);
      follow.requestLock();
      fire(element, 'click');
      expect(requestPointerLock).not.toHaveBeenCalled();
    });
  });

  it('asks a phone for no lock, which it would never give, and turns without one', () => {
    follow.dispose();
    follow = createFollowCamera({ camera, domElement, isByTouch: () => true });
    follow.requestLock();
    fire(element, 'click');
    expect(requestPointerLock).not.toHaveBeenCalled();
    const before = follow.yawRad;
    follow.look(0.4, 0);
    expect(follow.yawRad).not.toBe(before);
  });

  it('comes in front of a wall behind the player', () => {
    const target = new Vector3(0, 0, 0);
    const closeness = (clear: number): number => {
      const eye = new PerspectiveCamera();
      const view = createFollowCamera({ camera: eye, domElement, clearance: () => clear });
      view.update(1 / 60, target);
      const distance = eye.position.distanceTo(target);
      view.dispose();
      return distance;
    };
    expect(closeness(0.4)).toBeLessThan(closeness(1));
  });

  describe('while the builder owns the viewport', () => {
    it('gives the lock back when disabled', () => {
      clickAndGrant();
      follow.setEnabled(false);

      expect(exitPointerLock).toHaveBeenCalledTimes(1);
      expect(follow.locked).toBe(false);
    });

    it('does not grab the pointer on a click that was meant to select', () => {
      follow.setEnabled(false);
      fire(element, 'click');

      // The editor picks with `pointerdown` on this same canvas and does not stop
      // propagation, so every selection click reaches this handler too. Locking here would
      // hide the cursor the builder is aiming with and turn picking coordinates into
      // movement deltas.
      expect(requestPointerLock).not.toHaveBeenCalled();
    });

    it('ignores mouse movement even if a lock is somehow still held', () => {
      clickAndGrant();
      const before = follow.yawRad;
      follow.setEnabled(false);
      fire(doc, 'mousemove', { movementX: 400, movementY: 0 });

      expect(follow.yawRad).toBe(before);
    });

    it('takes the viewport back when the builder closes', () => {
      follow.setEnabled(false);
      follow.setEnabled(true);
      clickAndGrant();

      expect(follow.locked).toBe(true);
    });
  });

  describe('drunk sway', () => {
    /**
     * Where a camera at this position, aimed at this focus, points with no sway at all.
     *
     * `baseFovDeg` is captured per test rather than read off `camera`, which by then may
     * already be carrying the sway this is the control for.
     */
    let baseFovDeg = 0;

    beforeEach(() => {
      baseFovDeg = camera.fov;
    });

    function plainLookAt(target: Vector3): PerspectiveCamera {
      const bare = new PerspectiveCamera(baseFovDeg, 1, 0.1, 100);
      bare.position.copy(camera.position);
      bare.lookAt(target.x, target.y + 1.55, target.z);
      return bare;
    }

    it('aims exactly like a bare lookAt while sober, at any angle', () => {
      // The regression this exists for. Roll used to be *assigned* to `camera.rotation.z`
      // after `lookAt`, and in Three's default XYZ Euler order that component is not roll —
      // it is part of the aim whenever yaw and pitch are both non-zero. So a sober camera
      // sat visibly tilted, by an amount that changed as the player looked around.
      clickAndGrant();
      fire(doc, 'mousemove', { movementX: 300, movementY: 120 });
      const target = new Vector3(4, 0, -7);
      follow.update(1, target);

      const bare = plainLookAt(target);
      expect(camera.quaternion.angleTo(bare.quaternion)).toBeLessThan(1e-6);
      expect(camera.fov).toBe(bare.fov);
    });

    it('tips the horizon by exactly the roll it was given, and nothing else', () => {
      clickAndGrant();
      fire(doc, 'mousemove', { movementX: 300, movementY: 120 });
      const target = new Vector3(4, 0, -7);
      follow.update(1, target);
      const sober = camera.position.clone();

      follow.setSway({ rollRad: 0.05, fovDeg: 1.5 });
      follow.update(1, target);

      // The arm does not move: the sway is on the lens and the view axis only, so the shot is
      // still framed where the mouse framed it.
      expect(camera.position.distanceTo(sober)).toBeLessThan(1e-6);
      expect(camera.quaternion.angleTo(plainLookAt(target).quaternion)).toBeCloseTo(0.05, 6);
      expect(camera.fov).toBeCloseTo(plainLookAt(target).fov + 1.5, 6);
    });

    it('does not accumulate roll frame over frame', () => {
      const target = new Vector3(0, 0, 0);
      follow.setSway({ rollRad: 0.05, fovDeg: 0 });
      follow.update(1, target);
      const once = camera.quaternion.clone();
      for (let i = 0; i < 30; i += 1) {
        follow.update(1 / 60, target);
      }

      expect(camera.quaternion.angleTo(once)).toBeLessThan(1e-6);
    });

    it('hands the lens back when the builder takes the viewport', () => {
      const fov = camera.fov;
      follow.setSway({ rollRad: 0.05, fovDeg: 3 });
      follow.update(1, new Vector3(0, 0, 0));
      follow.setEnabled(false);

      expect(camera.fov).toBe(fov);
    });
  });

  it('keeps the arm out of the street', () => {
    // Pitched hard down the spring arm would otherwise swing below the pavement and put the
    // camera inside the terrain, where it renders the inside of the world.
    clickAndGrant();
    fire(doc, 'mousemove', { movementX: 0, movementY: -10000 });
    follow.update(1, new Vector3(0, 0, 0));

    expect(camera.position.y).toBeGreaterThanOrEqual(0.4);
  });

  describe('looking back', () => {
    const target = new Vector3(4, 10, -7);
    const facing = (): Vector3 => camera.getWorldDirection(new Vector3());
    const planarDot = (a: Vector3, b: Vector3): number =>
      (a.x * b.x + a.z * b.z) / (Math.hypot(a.x, a.z) * Math.hypot(b.x, b.z));

    beforeEach(() => {
      follow.setYaw(0.7);
      follow.snap();
      follow.update(1 / 60, target);
    });

    it('faces the other way on the first frame and back again on the first frame', () => {
      const position = camera.position.clone();
      const quaternion = camera.quaternion.clone();
      const ahead = facing();

      follow.setLookBack({ rideHeadingRad: null, hasRoof: false });
      follow.update(1 / 60, target);
      expect(planarDot(ahead, facing())).toBeCloseTo(-1, 5);
      expect(follow.yawRad).toBeCloseTo(0.7);

      follow.setLookBack(null);
      follow.update(1 / 60, target);
      expect(camera.position.distanceTo(position)).toBeLessThan(1e-9);
      expect(camera.quaternion.angleTo(quaternion)).toBeLessThan(1e-6);
    });

    it('is not turned by the mouse, the stick or the drift back behind the car', () => {
      clickAndGrant();
      follow.setLookBack({ rideHeadingRad: null, hasRoof: false });
      fire(doc, 'mousemove', { movementX: 400, movementY: 90 });
      follow.look(1, 1);
      follow.easeYaw(3, 1);
      expect(follow.yawRad).toBeCloseTo(0.7);
    });

    it('stays behind a vehicle round a corner, and gives back the same view of it', () => {
      // Behind a vehicle is `heading + PI`, so this one has the camera 0.7 off that.
      const start = Math.PI;
      const turned = start + 1.2;
      follow.setLookBack({ rideHeadingRad: start, hasRoof: true });
      follow.setLookBack({ rideHeadingRad: turned, hasRoof: true });
      follow.update(1 / 60, target);
      const forward = new Vector3(Math.sin(turned), 0, Math.cos(turned));
      expect(planarDot(facing(), forward)).toBeCloseTo(-1, 5);
      follow.setLookBack(null);
      expect(follow.yawRad).toBeCloseTo(0.7 + 1.2);
    });

    it.each([
      [true, 'over the roof of a car'],
      [false, 'close to a rider'],
    ])('comes in at once at a wall, and still looks back: %s, %s', (hasRoof) => {
      let clear = 1;
      const walled = createFollowCamera({ camera, domElement, clearance: () => clear });
      walled.update(1 / 60, target);
      walled.setLookBack({ rideHeadingRad: 0, hasRoof });
      walled.update(1 / 60, target);
      const free = camera.position.distanceTo(target);
      clear = 0.1;
      walled.update(1 / 60, target);
      expect(camera.position.distanceTo(target)).toBeLessThan(free);
      expect(planarDot(facing(), new Vector3(0, 0, -1))).toBeCloseTo(1, 5);
      if (hasRoof) {
        expect(camera.position.y - target.y).toBeGreaterThan(2);
        expect(Math.hypot(camera.position.x - target.x, camera.position.z - target.z)).toBeLessThan(
          0.01,
        );
      }
      walled.dispose();
    });
  });
});
