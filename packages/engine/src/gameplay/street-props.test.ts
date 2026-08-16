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
});
