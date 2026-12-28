import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import {
  createPhoneView,
  mayHoldPhone,
  RAISE_S,
  stepRaise,
  type PhoneSafety,
  type PhoneViewFrame,
} from './phone-view.js';

const STANDING: PhoneSafety = {
  alive: true,
  verticalMps: 0,
  grounded: true,
  flying: false,
  speedMps: 0,
  sinceHurtS: 60,
};

/** Where the head bone is: on top of the neck. */
const HEAD = new Vector3(10, 21.6, -5);
const FRAME: PhoneViewFrame = {
  deltaS: 1 / 60,
  isOut: true,
  isInstant: false,
  isSelfie: false,
  zoom: 1,
  head: HEAD,
  headingRad: 0,
  tiltRad: 0,
  reachM: 0.95,
};

/** As the follow camera does it: the whole picture again, every frame. */
function follow(camera: PerspectiveCamera): void {
  camera.position.set(10, 23, -9.5);
  camera.lookAt(HEAD);
  if (camera.fov !== 60) {
    camera.fov = 60;
    camera.updateProjectionMatrix();
  }
}

describe('when the phone can be held', () => {
  it('can standing, walking, jumping and hovering', () => {
    expect(mayHoldPhone(STANDING)).toBe(true);
    expect(mayHoldPhone({ ...STANDING, grounded: false, verticalMps: 4 })).toBe(true);
    expect(mayHoldPhone({ ...STANDING, grounded: false, flying: true, speedMps: 2 })).toBe(true);
  });

  it('cannot dead, falling, flying fast or just knocked down', () => {
    expect(mayHoldPhone({ ...STANDING, alive: false })).toBe(false);
    expect(mayHoldPhone({ ...STANDING, grounded: false, verticalMps: -9 })).toBe(false);
    expect(mayHoldPhone({ ...STANDING, grounded: false, flying: true, speedMps: 30 })).toBe(false);
    expect(mayHoldPhone({ ...STANDING, sinceHurtS: 0.2 })).toBe(false);
  });
});

describe('the way up to the eyes', () => {
  it('takes a third of a second each way, and none with reduced motion', () => {
    let raised = 0;
    let tookS = 0;
    while (raised < 1) {
      raised = stepRaise(raised, true, 1 / 60, false);
      tookS += 1 / 60;
    }
    expect(tookS).toBeCloseTo(RAISE_S, 1);
    expect(stepRaise(0, true, 1 / 60, true)).toBe(1);
    expect(stepRaise(1, false, 1 / 60, true)).toBe(0);
  });

  it('ends at the eyes, looking where they look, and leaves nothing behind', () => {
    const camera = new PerspectiveCamera(60, 1.6, 0.5, 3000);
    const view = createPhoneView(camera, () => 1);
    follow(camera);
    const before = { at: camera.position.clone(), look: camera.quaternion.clone() };
    for (let i = 0; i < 30; i += 1) {
      follow(camera);
      view.apply(FRAME);
    }
    // The eyes are over the neck and a little ahead of it, not at the bone.
    const eyes = camera.position.clone().sub(HEAD);
    expect(eyes.x).toBeCloseTo(0, 6);
    expect(eyes.y).toBeCloseTo(0.2, 6);
    expect(eyes.z).toBeCloseTo(0.1, 6);
    const ahead = camera.getWorldDirection(new Vector3());
    expect(ahead.z).toBeCloseTo(1, 3);
    expect(view.hidesBody).toBe(true);
    // Half a metre of nothing would be the dashboard.
    expect(camera.near).toBeLessThan(0.2);

    for (let i = 0; i < 30; i += 1) {
      follow(camera);
      view.apply({ ...FRAME, isOut: false });
    }
    expect(view.amount).toBe(0);
    expect(view.hidesBody).toBe(false);
    expect(camera.near).toBe(0.5);
    expect(camera.position.equals(before.at)).toBe(true);
    expect(camera.quaternion.equals(before.look)).toBe(true);
  });

  it('looks up when told to, and turns the way a heading turns', () => {
    const camera = new PerspectiveCamera(60, 1.6, 0.5, 3000);
    const view = createPhoneView(camera, () => 1);
    follow(camera);
    view.apply({ ...FRAME, isInstant: true, headingRad: Math.PI / 2, tiltRad: 0.4 });
    const ahead = camera.getWorldDirection(new Vector3());
    expect(ahead.x).toBeCloseTo(Math.cos(0.4), 3);
    expect(ahead.y).toBeCloseTo(Math.sin(0.4), 3);
  });

  it('zooms with the lens and gives the lens back', () => {
    const camera = new PerspectiveCamera(60, 1.6, 0.5, 3000);
    const view = createPhoneView(camera, () => 1);
    follow(camera);
    view.apply({ ...FRAME, isInstant: true, zoom: 3 });
    const third = (Math.atan(Math.tan(Math.PI / 6) / 3) * 360) / Math.PI;
    expect(camera.fov).toBeCloseTo(third, 3);
    follow(camera);
    view.apply({ ...FRAME, isInstant: true });
    expect(camera.fov).toBe(60);
  });
});

describe('a selfie', () => {
  it('looks back at the head from in front, body and all', () => {
    const camera = new PerspectiveCamera(60, 1.6, 0.5, 3000);
    const view = createPhoneView(camera, () => 1);
    follow(camera);
    view.apply({ ...FRAME, isInstant: true, isSelfie: true });
    expect(camera.position.z).toBeGreaterThan(HEAD.z + 0.8);
    const toHead = HEAD.clone().sub(camera.position).normalize();
    expect(camera.getWorldDirection(new Vector3()).dot(toHead)).toBeCloseTo(1, 4);
    expect(view.hidesBody).toBe(false);
  });

  it('comes closer when a wall is in the way, but not into the face', () => {
    const camera = new PerspectiveCamera(60, 1.6, 0.5, 3000);
    const view = createPhoneView(camera, () => 0.1);
    follow(camera);
    view.apply({ ...FRAME, isInstant: true, isSelfie: true });
    expect(camera.position.distanceTo(HEAD)).toBeCloseTo(0.4, 3);
    // Nearer, so the lens is wider, and only for as long.
    expect(camera.fov).toBeGreaterThan(70);
    follow(camera);
    view.apply({ ...FRAME, isInstant: true });
    expect(camera.fov).toBe(60);
  });
});
