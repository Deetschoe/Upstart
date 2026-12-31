import type { FriendRide, PlayerId, SharedCar, WheelPose } from '@upstart/shared';
import { Euler, Group, Quaternion, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { createMaterialRegistry } from '../render/materials.js';
import { SceneBudget } from '../render/scene-budget.js';
import { DRIVER_SEAT_OFFSET } from '../vehicle/vehicle.js';

import { createFriendRides, type FriendRides } from './friend-rides.js';

const ADA = 3 as PlayerId;
const VAN: FriendRide = { kind: 'van', paint: 7 };
const OWN: FriendRide = { kind: 'car', paint: 0 };
const STEP_S = 1 / 60;

function harness(wallAtZ = Infinity): { readonly rides: FriendRides; readonly scene: Scene } {
  const scene = new Scene();
  const rides = createFriendRides({
    scene,
    budget: new SceneBudget(scene),
    materials: createMaterialRegistry(),
    ground: { heightAt: () => 0, isClear: () => (_from, to) => to.z < wallAtZ },
  });
  return { rides, scene };
}

/** Forward along a heading, one frame after another. */
function drive(rides: FriendRides, speedMps: number, headingRad: number, frames: number): void {
  const facing = new Quaternion().setFromEuler(new Euler(0, headingRad, 0, 'YXZ'));
  for (let frame = 0; frame < frames; frame += 1) {
    const alongM = speedMps * STEP_S * frame;
    rides.follow(
      ADA,
      { x: Math.sin(headingRad) * alongM, y: 1, z: Math.cos(headingRad) * alongM },
      facing,
      STEP_S,
    );
  }
}

describe('createFriendRides', () => {
  it('puts nothing on the street before anybody has been seen in it', () => {
    const { rides } = harness();
    rides.setRide(ADA, VAN);
    expect(rides.drawn).toHaveLength(0);
    drive(rides, 0, 0, 1);
    expect(rides.drawn).toHaveLength(1);
    expect(rides.drawn[0]).toMatchObject({ kind: 'van', look: 7, isTaken: true });
    expect(rides.drawn[0]?.id).toBeLessThan(0);
  });

  it('puts the vehicle where the seat says it is, up a hill and round a corner', () => {
    const { rides } = harness();
    rides.setRide(ADA, OWN);
    const facing = new Quaternion().setFromEuler(new Euler(-0.2, 2.1, 0.05, 'YXZ'));
    const { x, y, z } = DRIVER_SEAT_OFFSET;
    const seat = new Vector3(x, y, z).applyQuaternion(facing).add(new Vector3(120, 30, -40));
    rides.follow(ADA, seat, facing, STEP_S);
    const [car] = rides.solid;
    expect(car?.x).toBeCloseTo(120, 6);
    expect(car?.y).toBeCloseTo(30, 6);
    expect(car?.z).toBeCloseTo(-40, 6);
    expect(car?.headingRad).toBeCloseTo(2.1, 6);
    expect(car?.pitchRad).toBeCloseTo(-0.2, 6);
  });

  it('knows how fast it goes, and that a teleport is not driving', () => {
    const { rides } = harness();
    rides.setRide(ADA, VAN);
    drive(rides, 12, 0.7, 120);
    const [van] = rides.solid;
    expect(van?.speedMps).toBeCloseTo(12, 1);
    rides.follow(ADA, { x: 900, y: 1, z: 900 }, new Quaternion(), STEP_S);
    expect(rides.solid[0]?.speedMps).toBe(0);
  });

  it('leaves it at the kerb when they get out, until they get into something else', () => {
    const { rides } = harness();
    rides.setRide(ADA, VAN);
    drive(rides, 0, 0, 1);
    rides.setRide(ADA, null);
    rides.release(ADA);
    expect(rides.solid).toHaveLength(1);
    rides.setRide(ADA, { kind: 'cyclist', paint: 1 });
    expect(rides.solid).toHaveLength(0);
    drive(rides, 0, 0, 1);
    expect(rides.drawn[0]?.kind).toBe('cyclist');
  });

  it('uses the same mesh again for the next car of the player’s own model', () => {
    const { rides, scene } = harness();
    for (let round = 0; round < 4; round += 1) {
      rides.setRide(ADA, OWN);
      drive(rides, 0, 0, 1);
      rides.update({ x: 0, y: 0, z: 0 });
      expect(scene.children.filter(({ visible }) => visible)).toHaveLength(1);
      expect(rides.drawn).toHaveLength(0);
      expect(rides.solid).toHaveLength(1);
      rides.forget(ADA);
      expect(rides.solid).toHaveLength(0);
    }
    expect(scene.children).toHaveLength(1);
    expect(scene.children.some(({ visible }) => visible)).toBe(false);
  });
});

describe('a car friends share', () => {
  const BO = 5 as PlayerId;
  const at = (z: number, speedMps: number): WheelPose => ({
    x: 0,
    y: 1,
    z,
    headingRad: 0,
    speedMps,
  });
  const car = (seats: SharedCar['seats'], pose: WheelPose | null, id = 9): SharedCar => ({
    id,
    ride: VAN,
    keeper: seats.find((who) => who !== null) ?? ADA,
    seats,
    at: pose,
  });
  const idle = new Quaternion();

  /** Ada at the wheel, straight on, with the messages early and late. */
  function driveOn(rides: FriendRides, speedMps: number, frames: number, noiseM = 0): number[] {
    const steps: number[] = [];
    for (let frame = 1; frame <= frames; frame += 1) {
      const before = rides.bodyOf(9)?.frame.position.z ?? 0;
      const z = speedMps * STEP_S * frame + (frame % 7 < 3 ? noiseM : -noiseM);
      rides.follow(ADA, { x: 0, y: 1, z }, idle, STEP_S, { x: 0, y: 0, z: speedMps });
      rides.roll(STEP_S);
      steps.push((rides.bodyOf(9)?.frame.position.z ?? 0) - before);
    }
    return steps;
  }

  it('is one car with everybody in their own seat of it', () => {
    const { rides } = harness();
    rides.setRide(ADA, VAN);
    rides.setCars([car([ADA, BO, null, null], at(0, 0))], null);
    // What Ada's presence says as well is the same van, and not a second one.
    rides.setRide(ADA, VAN);
    driveOn(rides, 10, 60);
    expect(rides.solid).toHaveLength(1);
    const ada = rides.placeOf(ADA)?.position.clone();
    const bo = rides.placeOf(BO)?.position.clone();
    expect(ada?.x).toBeCloseTo(0, 5);
    expect(bo?.x).toBeCloseTo(-0.76, 5);
    expect(bo?.z).toBeCloseTo(ada?.z ?? NaN, 5);
  });

  it('runs smoothly over messages that do not', () => {
    const { rides } = harness();
    rides.setCars([car([ADA, BO, null, null], null)], null);
    const steps = driveOn(rides, 20, 240, 0.15).slice(60);
    // Thirty centimetres to and fro in the stream, and a couple in the car.
    for (const step of steps) expect(Math.abs(step - 20 * STEP_S)).toBeLessThan(0.04);
  });

  it('rolls out from where it was let go of, for everybody to the same place', () => {
    const [near, slow, late] = [harness(), harness(), harness()].map(({ rides }) => rides) as [
      FriendRides,
      FriendRides,
      FriendRides,
    ];
    const left = car([null, BO, null, null], at(20, 14));
    for (const rides of [near, slow]) {
      rides.setCars([car([ADA, BO, null, null], null)], null);
      driveOn(rides, 14, 86);
      rides.setCars([left], null);
    }
    for (let i = 0; i < 300; i += 1) near.roll(STEP_S);
    for (let i = 0; i < 100; i += 1) slow.roll(STEP_S * 3);
    late.setCars([left], null);
    late.roll(STEP_S);
    const endZ = near.bodyOf(9)?.frame.position.z ?? NaN;
    expect(endZ).toBeGreaterThan(30);
    expect(slow.bodyOf(9)?.frame.position.z).toBeCloseTo(endZ, 1);
    expect(late.bodyOf(9)?.frame.position.z).toBeCloseTo(endZ, 1);
  });

  it('stops at a wall', () => {
    const { rides } = harness(22);
    rides.setCars([car([null, BO, null, null], at(20, 14))], null);
    rides.roll(STEP_S);
    expect(rides.bodyOf(9)?.frame.position.z).toBeLessThan(22);
  });

  it('is where the player has it while they drive it, and goes on from there without them', () => {
    const { rides } = harness();
    const frame = new Group();
    frame.position.set(0, 0, 50);
    rides.setCars([car([BO, ADA, null, null], null)], { id: 9, frame });
    expect(rides.solid).toHaveLength(0);
    expect(rides.placeOf(ADA)?.position.x).toBeCloseTo(-0.38, 5);
    rides.setCars([car([null, ADA, null, null], at(50, 0))], null);
    expect(rides.solid).toHaveLength(1);
    expect(rides.bodyOf(9)?.frame.position.z).toBeCloseTo(50, 5);
  });

  it('is not in its own way once the player takes the wheel of it', () => {
    const { rides } = harness();
    rides.setCars([car([null, BO, null, null], at(0, 0))], null);
    rides.roll(STEP_S);
    expect(rides.solid).toHaveLength(1);
    const { frame } = rides.bodyOf(9) ?? {};
    if (frame === undefined) throw new Error('nothing to drive');
    const driven = [car([BO, null, null, null], at(0, 0))];
    rides.setCars(driven, { id: 9, frame });
    expect(rides.solid).toHaveLength(0);
    expect(rides.drawn).toHaveLength(1);
    rides.setCars([car([null, BO, null, null], at(0, 0))], null);
    expect(rides.solid).toHaveLength(1);
  });

  it('goes with the last who had it', () => {
    const { rides } = harness();
    rides.setCars([car([null, null, null, null], at(0, 0))], null);
    rides.roll(STEP_S);
    expect(rides.solid).toHaveLength(1);
    rides.setCars([], null);
    expect(rides.solid).toHaveLength(0);
    expect(rides.placeOf(ADA)).toBeNull();
  });
});
