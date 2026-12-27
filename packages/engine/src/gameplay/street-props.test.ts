/**
 * The bike-jack and can-punch rules, against a stub delta layer.
 */

import { describe, expect, it } from 'vitest';
import type { SourceFeatureId } from '@grandfun/shared';
import type { PlacedFeature } from '../stream/delta-layer.js';
import {
  createStreetProps,
  LOCKED_BIKE_MODEL_ID,
  TRASH_CAN_MODEL_ID,
  type StreetPropsSource,
} from './street-props.js';

function feature(featureId: string, modelId: string, x: number, z: number): PlacedFeature {
  return {
    featureId: featureId as SourceFeatureId,
    modelId: modelId as PlacedFeature['modelId'],
    tileId: 'sf_m001_p006' as PlacedFeature['tileId'],
    x,
    y: 0,
    z,
    yawRad: 0,
  };
}

function stubSource(features: PlacedFeature[]): StreetPropsSource & { hidden: string[] } {
  const hidden: string[] = [];
  return {
    version: 1,
    hidden,
    features: () => features,
    setFeatureVisible(featureId, visible) {
      if (!visible) {
        hidden.push(featureId);
      }
      return true;
    },
  };
}

describe('street props', () => {
  it('two punches break a lock, hide the instance and hand over the bike', () => {
    const source = stubSource([feature('grandfun:s/1', LOCKED_BIKE_MODEL_ID, 0, 1)]);
    const props = createStreetProps(source);
    // Facing +z (heading 0), bike 1 m ahead: inside reach and arc.
    const first = props.punch(0, 0, 0, 1);
    expect(first.hit).toBe(true);
    expect(first.jacked).toBeNull();
    const second = props.punch(0, 0, 0, 2);
    expect(second.jacked).toEqual({ x: 0, z: 1, yawRad: 0 });
    expect(source.hidden).toContain('grandfun:s/1');
    expect(props.locksBroken).toBe(1);
  });

  it('a punched can yields at most once per cooldown', () => {
    const source = stubSource([feature('grandfun:s/2', TRASH_CAN_MODEL_ID, 0, 1)]);
    const props = createStreetProps(source);
    const first = props.punch(0, 0, 0, 1);
    expect(first.hit).toBe(true);
    // Whatever the first roll gave, the immediate second punch gives nothing.
    const second = props.punch(0, 0, 0, 2);
    expect(second.hit).toBe(true);
    expect(second.dropped).toBeNull();
  });

  it('reaches a lock from further than a can, and stops offering a bike that is gone', () => {
    const source = stubSource([
      feature('grandfun:s/8', LOCKED_BIKE_MODEL_ID, 0, 2.4),
      feature('grandfun:s/9', TRASH_CAN_MODEL_ID, 0, -2.4),
    ]);
    const props = createStreetProps(source);
    expect(props.punch(0, 0, Math.PI, 1).hit).toBe(false);
    expect(props.punchable()).toHaveLength(2);
    props.punch(0, 0, 0, 1);
    expect(props.punch(0, 0, 0, 2).jacked).not.toBeNull();
    expect(props.punchable()).toEqual([{ x: 0, z: -2.4 }]);
  });

  it('a prop behind the player is not hit', () => {
    const source = stubSource([feature('grandfun:s/3', TRASH_CAN_MODEL_ID, 0, -1)]);
    const props = createStreetProps(source);
    expect(props.punch(0, 0, 0, 1).hit).toBe(false);
  });

  it('a jacked bike stays hidden across a delta-layer rebuild', () => {
    const bikeFeature = feature('grandfun:s/4', LOCKED_BIKE_MODEL_ID, 0, 1);
    const hidden: string[] = [];
    let version = 1;
    const source: StreetPropsSource = {
      get version() {
        return version;
      },
      features: () => [bikeFeature],
      setFeatureVisible(featureId, visible) {
        if (!visible) {
          hidden.push(featureId);
        }
        return true;
      },
    };
    const props = createStreetProps(source);
    props.punch(0, 0, 0, 1);
    props.punch(0, 0, 0, 2);
    expect(hidden).toHaveLength(1);
    // Tile reload: the delta layer re-applies and bumps its version.
    version = 2;
    expect(props.nearestLockedBike(0, 0, 5)).toBeNull();
    expect(hidden).toHaveLength(2);
  });

  it('keeps a can empty and a lock half broken when another tile arrives', () => {
    let version = 1;
    const features = [
      feature('grandfun:s/5', TRASH_CAN_MODEL_ID, 0, 1),
      feature('grandfun:s/6', LOCKED_BIKE_MODEL_ID, 10, 1),
    ];
    const props = createStreetProps({
      get version() {
        return version;
      },
      features: () => features,
      setFeatureVisible: () => true,
    });
    props.punch(0, 0, 0, 1);
    expect(props.punch(10, 0, 0, 1).struck?.hitsLeft).toBe(1);

    version = 2;
    expect(props.punch(0, 0, 0, 2).struck?.empty).toBe(true);
    expect(props.punch(10, 0, 0, 2).jacked).not.toBeNull();
  });

  it('does not rebuild for ever once hiding a jacked bike has moved the version', () => {
    let version = 1;
    let reads = 0;
    const bike = feature('grandfun:s/7', LOCKED_BIKE_MODEL_ID, 0, 1);
    const props = createStreetProps({
      get version() {
        return version;
      },
      features: () => {
        reads += 1;
        return [bike];
      },
      setFeatureVisible: () => {
        version += 1;
        return true;
      },
    });
    props.punch(0, 0, 0, 1);
    props.punch(0, 0, 0, 2);
    props.nearestLockedBike(0, 0, 5);
    const settled = reads;
    props.nearestLockedBike(0, 0, 5);
    props.nearestLockedBike(0, 0, 5);
    expect(reads).toBe(settled);
  });

  it('says what was struck and which way, even when the can is empty', () => {
    const props = createStreetProps(
      stubSource([feature('grandfun:s/8', TRASH_CAN_MODEL_ID, 1, 0)]),
    );
    const first = props.punch(0, 0, Math.PI / 2, 1).struck;
    expect(first).toMatchObject({ kind: 'can', x: 1, z: 0, directionX: 1, empty: false });
    expect(props.punch(0, 0, Math.PI / 2, 2).struck?.empty).toBe(true);
    expect(props.punch(0, 0, -Math.PI / 2, 3).struck).toBeNull();
  });

  it('rocks a struck can away from the fist and puts it back exactly upright', () => {
    const angles: number[] = [];
    const props = createStreetProps({
      ...stubSource([feature('grandfun:s/9', TRASH_CAN_MODEL_ID, 0, 1)]),
      tiltFeature: (_id, _x, directionZ, angleRad) => {
        expect(directionZ).toBe(1);
        angles.push(angleRad);
        return true;
      },
    });
    props.punch(0, 0, 0, 1);
    for (let frame = 0; frame < 120; frame += 1) {
      props.update(1 / 60);
    }
    expect(Math.max(...angles)).toBeGreaterThan(0.05);
    expect(angles.at(-1)).toBe(0);
    const calls = angles.length;
    props.update(1 / 60);
    expect(angles).toHaveLength(calls);
  });
});
