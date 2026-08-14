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

  it('keeps the arm out of the street', () => {
    // Pitched hard down the spring arm would otherwise swing below the pavement and put the
    // camera inside the terrain, where it renders the inside of the world.
    clickAndGrant();
    fire(doc, 'mousemove', { movementX: 0, movementY: -10000 });
    follow.update(1, new Vector3(0, 0, 0));

    expect(camera.position.y).toBeGreaterThanOrEqual(0.4);
  });
});
