import { Group, Object3D, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_LOOK, type CharacterLook } from '../character/look.js';
import { STILL_INTENT } from '../input/keyboard.js';
import { driveInputFromAxes } from '../vehicle/drive-input.js';
import {
  createVehicleState,
  DEFAULT_VEHICLE_TUNING,
  stepVehicle,
  type VehicleState,
} from '../vehicle/vehicle-math.js';
import { createPhoneInHand, pastThePhone, type PhoneBody } from './phone-in-hand.js';
import type { PhoneOut } from './world-layer.js';

const READING: PhoneOut = { view: 'phone', zoom: 1, pose: 0 };
const SELFIE: PhoneOut = { view: 'selfie', zoom: 1, pose: 2 };
const TYPED = { ...STILL_INTENT, x: 0.5, z: 1, sprint: true, jumpHeld: true };

describe('what is asked for with the phone out', () => {
  it.each(['map', 'chat', 'chatCommand'] as const)('lets %s through, and nothing else', (edge) => {
    const typed = { ...TYPED, edges: { ...STILL_INTENT.edges, [edge]: true, jump: true } };
    expect(pastThePhone(typed)).toEqual({
      ...STILL_INTENT,
      edges: { ...STILL_INTENT.edges, [edge]: true },
    });
  });

  it('is nothing for every other key', () => {
    const edges = { ...STILL_INTENT.edges, jump: true, inventory: true, phone: true };
    expect(pastThePhone({ ...TYPED, edges })).toBeNull();
  });
});

function setUp(over: Partial<PhoneBody> = {}) {
  const root = new Group();
  const head = new Object3D();
  head.name = 'Head';
  head.position.set(0, 1.6, 0);
  root.add(head);
  root.position.set(10, 0, 5);
  const now: { body: PhoneBody; look: CharacterLook } = {
    look: DEFAULT_LOOK,
    body: {
      root,
      mode: 'onFoot',
      speedMps: 0,
      isShutIn: false,
      safety: {
        alive: true,
        verticalMps: 0,
        grounded: true,
        flying: false,
        speedMps: 0,
        sinceHurtS: 60,
      },
      ...over,
    },
  };
  let yawRad = 0;
  const face = vi.fn();
  const camera = new PerspectiveCamera(60, 16 / 9);
  camera.position.set(10, 3, 9);
  const drawImage = vi.fn();
  const phone = createPhoneInHand({
    camera,
    clearance: () => 1,
    canvas: {
      width: 2560,
      height: 1440,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
    } as unknown as HTMLCanvasElement,
    follow: {
      get yawRad() {
        return yawRad;
      },
      setYaw: (yaw) => {
        yawRad = yaw;
      },
    },
    isStill: () => true,
    look: () => now.look,
    body: () => now.body,
    face,
    waypoint: { at: null, toggle: vi.fn(), clear: vi.fn() },
    streets: () => null,
    land: {} as never,
    landSource: () => null,
  });
  const onto = { width: 960, height: 640, getContext: () => ({ drawImage }) };
  return { phone, camera, face, now, drawImage, onto, yaw: () => yawRad };
}

describe('a phone in the hand', () => {
  it('leaves a stroll and nothing else on foot, and turns instead of stepping aside', () => {
    const { phone, yaw } = setUp();
    const intent = phone.intent(TYPED, READING, 0.1);
    expect(intent).toMatchObject({ sprint: false, jumpHeld: false });
    expect(intent.x).toBeCloseTo(0);
    expect(intent.z).toBeGreaterThan(0);
    expect(intent.z).toBeLessThan(1);
    expect(yaw()).toBeLessThan(0);
  });

  it('never gives a car gas, steers it, and lets it roll to a stand but not backwards', () => {
    const { phone, now } = setUp({ mode: 'driving', speedMps: 12 });
    const rolling = phone.intent(TYPED, READING, 0.1);
    expect(rolling.x).toBe(0.5);
    expect(rolling.z).toBeLessThan(0);
    expect(rolling.z).toBeGreaterThan(-0.3);
    expect(phone.intent({ ...TYPED, z: -1 }, READING, 0.1).z).toBe(-1);
    phone.host.push(0, 0, 1);
    expect(phone.intent(STILL_INTENT, READING, 0.1).z).toBe(-1);
    // The trigger was let go of.
    expect(phone.intent(STILL_INTENT, READING, 0.1).z).toBe(rolling.z);
    now.body = { ...now.body, speedMps: 0 };
    expect(phone.intent(TYPED, READING, 0.1)).toMatchObject({ x: 0.5, z: 0 });
    expect(phone.intent({ ...TYPED, z: -1 }, READING, 0.1).z).toBe(0);
  });

  it.each([0, -1])('brings a real car to a stand and leaves it there, pedal at %d', (z) => {
    const { phone, now } = setUp({ mode: 'driving', speedMps: 9 });
    let car: VehicleState = { ...createVehicleState(), speedMps: 9 };
    let slowest = car.speedMps;
    for (let frame = 0; frame < 480; frame += 1) {
      now.body = { ...now.body, speedMps: car.speedMps };
      const intent = phone.intent({ ...STILL_INTENT, z }, READING, 1 / 60);
      const input = driveInputFromAxes(intent.z, intent.x, false, car.speedMps);
      car = stepVehicle(car, input, DEFAULT_VEHICLE_TUNING, 1 / 60);
      slowest = Math.min(slowest, car.speedMps);
    }
    expect(Math.abs(car.speedMps)).toBeLessThan(0.05);
    expect(slowest).toBeGreaterThan(-0.05);
    // Far enough to be a roll, and short of the next crossroads.
    const wentM = Math.hypot(car.x, car.z);
    expect(wentM).toBeGreaterThan(z === 0 ? 8 : 1);
    expect(wentM).toBeLessThan(25);
  });

  it('leaves a passenger, and somebody posing, nothing to move', () => {
    expect(setUp({ mode: 'passenger' }).phone.intent(TYPED, READING, 0.1)).toEqual(STILL_INTENT);
    expect(setUp().phone.intent(TYPED, SELFIE, 0.1)).toEqual(STILL_INTENT);
  });

  it('looks out of the head, hides the body for it, and gives the camera back', () => {
    const { phone, camera } = setUp();
    const before = camera.position.clone();
    phone.update(0.016, READING);
    expect(camera.position.distanceTo(new Vector3(10, 1.6, 5))).toBeLessThan(0.4);
    expect(phone.hidesBody).toBe(true);
    expect(phone.pose).toBeNull();
    camera.position.copy(before);
    phone.update(0.016, null);
    expect(phone.hidesBody).toBe(false);
    expect(camera.position.distanceTo(before)).toBeLessThan(1e-6);
  });

  it('turns round for a selfie, with the body in the picture', () => {
    const { phone, camera, face } = setUp();
    phone.update(0.016, SELFIE);
    expect(phone.hidesBody).toBe(false);
    expect(phone.pose).toBe(2);
    expect(face).toHaveBeenCalled();
    const looking = camera.getWorldDirection(new Vector3());
    const toHead = new Vector3(10, 1.6, 5).sub(camera.position).normalize();
    expect(looking.dot(toHead)).toBeGreaterThan(0.8);
  });

  it('is held by the hand of whoever they are dressed as now', () => {
    const { phone, now } = setUp();
    expect(phone.host.hand).toEqual({ skin: DEFAULT_LOOK.skin, sleeve: null });
    now.look = { ...now.look, skin: '#633c27', top: 'hoodie', topColour: '#4b5260' };
    expect(phone.host.hand).toEqual({ skin: '#633c27', sleeve: '#4b5260' });
    now.look = { ...now.look, top: 'tee' };
    expect(phone.host.hand).toEqual({ skin: '#633c27', sleeve: null });
    // A vest has no arms: what shows is the shirt under it, which is never the vest's colour.
    now.look = { ...now.look, top: 'vest', topColour: '#3b4668' };
    expect(phone.host.hand.sleeve).toMatch(/^#[0-9a-f]{6}$/);
    expect(phone.host.hand.sleeve).not.toBe('#3b4668');
  });

  it('knows which way they look, clockwise from north', () => {
    const { phone, camera } = setUp();
    camera.lookAt(camera.position.x + 10, camera.position.y, camera.position.z);
    expect(phone.host.headingRad).toBeCloseTo(Math.PI / 2);
    camera.lookAt(camera.position.x, camera.position.y, camera.position.z - 10);
    expect(phone.host.headingRad).toBeCloseTo(0);
  });

  it('puts the phone away for a fall or a blow', () => {
    const { phone, now } = setUp();
    expect(phone.host.mayBeOut).toBe(true);
    const { safety } = now.body;
    now.body = { ...now.body, safety: { ...safety, grounded: false, verticalMps: -30 } };
    expect(phone.host.mayBeOut).toBe(false);
    now.body = { ...now.body, safety: { ...safety, sinceHurtS: 0.1 } };
    expect(phone.host.mayBeOut).toBe(false);
  });

  it('copies one picture out of one frame, in the pixels it was drawn in', () => {
    const { phone, onto, drawImage } = setUp();
    const onTaken = vi.fn();
    phone.afterDraw();
    expect(drawImage).not.toHaveBeenCalled();
    phone.host.take({
      left: 100,
      top: 50,
      width: 600,
      height: 400,
      onto: onto as unknown as HTMLCanvasElement,
      onTaken,
    });
    phone.afterDraw();
    phone.afterDraw();
    expect(drawImage).toHaveBeenCalledOnce();
    expect(drawImage.mock.calls[0]?.slice(1)).toEqual([200, 100, 1200, 800, 0, 0, 960, 640]);
    expect(onTaken).toHaveBeenCalledOnce();
  });
});
