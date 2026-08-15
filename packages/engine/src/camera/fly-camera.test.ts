/**
 * The fly camera's movement is pure arithmetic once the listeners are stubbed, which is the
 * part worth testing: the axis conventions. Every bug this camera is likely to have is a
 * sign error that only shows up as "strafing drifts upward when you look down".
 */

import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFlyCamera, FLY_INTENT_STILL, type FlyCamera } from './fly-camera.js';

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

describe('createFlyCamera', () => {
  let camera: PerspectiveCamera;
  let fly: FlyCamera;
  let element: Listeners;
  let doc: Listeners;
  let requestPointerLock: ReturnType<typeof vi.fn>;
  let exitPointerLock: ReturnType<typeof vi.fn>;
  let domElement: HTMLElement;
  /** The stub's `document.pointerLockElement`, which the real one is read-only. */
  let lockElement: HTMLElement | null;

  /** Drives a listener the camera registered, or fails loudly if it registered none. */
  function fire(on: Listeners, type: string, event: unknown = {}): void {
    const handler = on.handlers.get(type);
    if (handler === undefined) {
      throw new Error(`No listener registered for "${type}".`);
    }
    handler(event);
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

    // vitest runs `environment: 'node'`, so `document` has to be supplied. Only the members
    // the camera touches are needed. `pointerLockElement` is a getter over a test-local
    // variable: the browser grants and revokes the lock, and several of these tests are
    // about what the camera does when it does.
    vi.stubGlobal('document', {
      ...doc.target,
      get pointerLockElement(): HTMLElement | null {
        return lockElement;
      },
      exitPointerLock,
    });
    camera = new PerspectiveCamera(60, 1, 0.1, 4000);
    fly = createFlyCamera({ camera, domElement });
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

  it('flies at a speed set by the world, not only by the wheel', () => {
    fly.setEnabled(true);
    fly.placeAt(new Vector3(0, 0, 0), 0, 0);

    expect(fly.setSpeed(450)).toBe(450);
    fly.update(1, { x: 0, z: 1, y: 0, boost: false });

    expect(camera.position.z).toBeCloseTo(-450, 6);
  });

  it('clamps a set speed into the range the wheel uses, and reports what took', () => {
    // The return value is how a caller puts the old notch back afterwards, so a clamped
    // request that silently reported itself would restore a speed the camera never had.
    expect(fly.setSpeed(1e9)).toBe(1200);
    expect(fly.setSpeed(-4)).toBe(0.5);
  });

  it('refuses a NaN speed instead of propagating it into every position', () => {
    // A bounds calculation over an empty model produces one of these, and a NaN position is
    // a camera that renders nothing at all and gives no clue why.
    fly.setEnabled(true);
    fly.placeAt(new Vector3(0, 0, 0), 0, 0);
    fly.setSpeed(Number.NaN);
    fly.update(1, { x: 0, z: 1, y: 0, boost: false });

    expect(camera.position.z).toBeCloseTo(-0.5, 6);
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

  // Two ways to be looking, because two jobs share this camera: a mode that holds the lock so
  // the view turns on a bare mouse, and the right button as the held shortcut for when the
  // editor has the cursor. The editor needs an absolute cursor for picking, box select and
  // gizmo handles, and a lock freezes `clientX`/`clientY` for as long as it is held — so the
  // left button is never a way in. These tests pin both routes and the traffic between them.
  describe('mouse look', () => {
    /** `PointerEvent.button`: 0 primary, 2 secondary. */
    const LEFT = { button: 0 };
    const RIGHT = { button: 2 };

    it('leaves the left button alone, so a click can select instead of locking', () => {
      fly.setEnabled(true);
      fire(element, 'pointerdown', LEFT);
      expect(requestPointerLock).not.toHaveBeenCalled();
    });

    it('takes the lock on a right-press and gives it back on release', () => {
      fly.setEnabled(true);
      fire(element, 'pointerdown', RIGHT);
      expect(requestPointerLock).toHaveBeenCalledTimes(1);

      lockElement = domElement;
      fire(doc, 'pointerlockchange');
      expect(fly.locked).toBe(true);

      fire(doc, 'pointerup', RIGHT);
      expect(exitPointerLock).toHaveBeenCalledTimes(1);
    });

    it('ignores a right-press while disabled, so the game never loses its cursor', () => {
      fire(element, 'pointerdown', RIGHT);
      expect(requestPointerLock).not.toHaveBeenCalled();
    });

    it('leaves the follow camera’s lock alone while disabled', () => {
      // On foot, a plain click gives the follow camera the lock. `pointerlockchange` is a
      // document event and the canvas is shared, so this camera hears about a grant it never
      // asked for — and once released it as fast as the browser could hand it over, because
      // no right button was down. Mouse look died the instant it was granted.
      lockElement = domElement;
      fire(doc, 'pointerlockchange');

      expect(exitPointerLock).not.toHaveBeenCalled();
      expect(lockElement).toBe(domElement);
      expect(fly.locked).toBe(false);
    });

    it('hands back a lock that arrives after the button is already up', () => {
      fly.setEnabled(true);
      fire(element, 'pointerdown', RIGHT);
      fire(doc, 'pointerup', RIGHT);

      // `requestPointerLock` resolves asynchronously: this is the grant landing late.
      lockElement = domElement;
      fire(doc, 'pointerlockchange');

      // Once, and from the late grant: the release itself had no lock to give back yet.
      // Without this the view would spin on a mouse the user has let go of, with no way out
      // but Escape.
      expect(exitPointerLock).toHaveBeenCalledTimes(1);
    });

    it('does not rotate before the lock is granted', () => {
      fly.setEnabled(true);
      fly.placeAt(new Vector3(0, 0, 0), 0, 0);
      fire(element, 'pointerdown', RIGHT);
      fire(doc, 'mousemove', { movementX: 400, movementY: 0 });

      fly.update(1, { x: 0, z: 1, y: 0, boost: false });
      expect(camera.position.z).toBeCloseTo(-12, 6);
    });

    it('releases the look when builder mode closes', () => {
      fly.setEnabled(true);
      fire(element, 'pointerdown', RIGHT);
      lockElement = domElement;
      fire(doc, 'pointerlockchange');

      fly.setEnabled(false);
      expect(exitPointerLock).toHaveBeenCalledTimes(1);
    });

    it('turns the view on a bare mouse once the mode is on', () => {
      // The reported bug, in one test: `/build` used to leave the mouse doing nothing until
      // the player guessed at the right button, which reads as a camera that cannot turn.
      fly.setEnabled(true);
      fly.setLook(true);
      expect(requestPointerLock).toHaveBeenCalledTimes(1);
      expect(fly.looking).toBe(true);

      lockElement = domElement;
      fire(doc, 'pointerlockchange');
      fire(doc, 'mousemove', { movementX: 400, movementY: 0 });

      expect(fly.yawRad).toBeCloseTo(-400 * 0.0024, 6);
      expect(exitPointerLock).not.toHaveBeenCalled();
    });

    it('reports the intent before the grant lands, so the flight keys do not stutter', () => {
      // The runtime gates `WASD` on `looking`. Waiting for `pointerlockchange` would leave the
      // camera unflyable for the frame or two the browser takes to answer.
      fly.setEnabled(true);
      fly.setLook(true);
      expect(fly.locked).toBe(false);
      expect(fly.looking).toBe(true);
    });

    it('keeps the mode when the right button is released inside it', () => {
      // The button is a second way to ask for the same lock. Letting go of it must not hand
      // back a lock the mode is the reason for.
      fly.setEnabled(true);
      fly.setLook(true);
      lockElement = domElement;
      fire(doc, 'pointerlockchange');

      fire(element, 'pointerdown', RIGHT);
      fire(doc, 'pointerup', RIGHT);

      expect(exitPointerLock).not.toHaveBeenCalled();
      expect(fly.looking).toBe(true);
    });

    it('gives the mode up when the browser drops the lock on Escape', () => {
      // The browser releases on Escape whatever this camera thinks. Reporting a look it no
      // longer has would leave the runtime flying on keys the editor now wants.
      fly.setEnabled(true);
      fly.setLook(true);
      lockElement = domElement;
      fire(doc, 'pointerlockchange');

      lockElement = null;
      fire(doc, 'pointerlockchange');

      expect(fly.looking).toBe(false);
      expect(fly.locked).toBe(false);
    });

    it('hands the cursor back on setLook(false), which is the other half of Escape', () => {
      fly.setEnabled(true);
      fly.setLook(true);
      lockElement = domElement;
      fire(doc, 'pointerlockchange');

      fly.setLook(false);
      expect(exitPointerLock).toHaveBeenCalledTimes(1);
      expect(fly.looking).toBe(false);
    });

    it('ignores setLook while disabled, so the game never loses its cursor', () => {
      fly.setLook(true);
      expect(requestPointerLock).not.toHaveBeenCalled();
      expect(fly.looking).toBe(false);
    });

    it('drops the mode when the browser refuses the lock', async () => {
      // A refusal that left the mode believing it had the mouse would fly on `WASD` with the
      // cursor still on screen — `Shift` meaning descend and add-to-selection at once, which
      // is the overlap this design exists to remove.
      const refusal = Promise.reject(new Error('refused'));
      requestPointerLock.mockReturnValueOnce(refusal);
      fly.setEnabled(true);
      fly.setLook(true);

      // Twice: the camera's own `.catch` is one microtask, and this one is queued behind it.
      await refusal.catch(() => undefined);
      await Promise.resolve();
      expect(fly.looking).toBe(false);
    });
  });
});
