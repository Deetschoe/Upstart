import { PerspectiveCamera } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CompassStripFrame } from '../hud/compass-strip.js';
import type { SceneBudget } from '../render/scene-budget.js';
import type { MapPin } from '../ui/map-pins.js';
import { createWaypoint, type SentTo, type WaypointCue, type WaypointFrame } from './waypoint.js';

/** What the strip was last told, and what was stamped on it. */
const seen = vi.hoisted(() => ({
  frame: null as CompassStripFrame | null,
  stamps: [] as string[],
  beam: null as { readonly x: number } | null,
}));

vi.mock('../hud/compass-strip.js', () => ({
  createCompassStrip: () => ({
    update: (frame: CompassStripFrame) => {
      seen.frame = frame;
    },
    arrive: ({ name }: { readonly name: string }) => {
      seen.stamps.push(name);
    },
    dispose: () => undefined,
  }),
}));
vi.mock('../hud/target-marker.js', () => ({
  createTargetMarker: () => ({ update: () => undefined, dispose: () => undefined }),
}));
vi.mock('./way-trail.js', () => ({
  createWayTrail: () => ({ update: () => undefined, dispose: () => undefined }),
}));
vi.mock('./beacon.js', () => ({
  createBeacon: () => ({
    update: (at: { readonly x: number } | null) => {
      seen.beam = at;
    },
    dispose: () => undefined,
  }),
}));

const camera = new PerspectiveCamera();
const PARK: MapPin = { id: 'park', name: 'Alamo Square', kind: 'park', x: 200, z: 0 };
const JOB: SentTo = { name: 'Hyperloom', x: 10, z: 0 };
const ASKED: SentTo = { name: 'Night Shift', x: -300, z: 0, isAsked: true };

const frame = (over: Partial<WaypointFrame> = {}): WaypointFrame => ({
  deltaS: 1 / 60,
  pins: [PARK],
  x: 0,
  z: 0,
  headingRad: 0,
  speedMps: 0,
  byCar: false,
  isFlying: false,
  groundY: () => 0,
  streetY: () => 0,
  camera,
  story: null,
  otherwise: null,
  marks: [],
  quiet: false,
  isCovered: false,
  ...over,
});

const cues: WaypointCue[] = [];
const create = (): ReturnType<typeof createWaypoint> =>
  createWaypoint({
    budget: {} as SceneBudget,
    container: {} as HTMLElement,
    streets: () => null,
    onCue: (cue) => cues.push(cue),
  });

beforeEach(() => {
  seen.frame = null;
  seen.beam = null;
  seen.stamps.length = 0;
  cues.length = 0;
});

describe('who says where the compass points', () => {
  it('is the player before the story and the career, whose places wait', () => {
    const waypoint = create();
    const story = { name: 'the light', x: 90, z: 0 };
    waypoint.update(frame({ story, otherwise: JOB }));
    expect(seen.frame?.target?.name).toBe('the light');
    // The story lights its own place.
    expect(seen.beam).toBeNull();
    waypoint.toggle(PARK);
    waypoint.update(frame({ story, otherwise: JOB }));
    expect(seen.frame?.target?.name).toBe('Alamo Square');
    expect(seen.beam?.x).toBe(200);
    waypoint.toggle(PARK);
    waypoint.update(frame({ otherwise: JOB }));
    expect(seen.frame?.target?.name).toBe('Hyperloom');
  });

  it('is whichever the player asked for last, on the map or on the phone', () => {
    const waypoint = create();
    waypoint.toggle(PARK);
    waypoint.update(frame({ otherwise: JOB }));
    expect(waypoint.at).toBe(PARK);
    waypoint.update(frame({ otherwise: ASKED }));
    expect(waypoint.at).toBeNull();
    expect(seen.frame?.target?.name).toBe('Night Shift');
    waypoint.toggle(PARK);
    waypoint.update(frame({ otherwise: ASKED }));
    waypoint.update(frame({ otherwise: ASKED }));
    expect(seen.frame?.target?.name).toBe('Alamo Square');
  });
});

describe('being there', () => {
  it('stamps the player’s own place, with its sound, and is done with it', () => {
    const waypoint = create();
    waypoint.toggle(PARK);
    waypoint.update(frame({ x: 100 }));
    expect(seen.stamps).toEqual([]);
    waypoint.update(frame({ x: 198 }));
    expect(seen.stamps).toEqual(['Alamo Square']);
    expect(cues).toContain('arrived');
    expect(waypoint.at).toBeNull();
  });

  it('stamps a step the career ticks off once, and only for somebody who is there', () => {
    const waypoint = create();
    waypoint.update(frame({ otherwise: JOB }));
    waypoint.update(frame());
    waypoint.update(frame());
    expect(seen.stamps).toEqual(['Hyperloom']);
    expect(cues).toEqual(['arrived']);
    waypoint.update(frame({ otherwise: JOB, x: 200 }));
    waypoint.update(frame({ x: 200 }));
    expect(seen.stamps).toHaveLength(1);
  });

  it('does not say so for a change of mind at the door', () => {
    const waypoint = create();
    waypoint.update(frame({ otherwise: JOB }));
    waypoint.toggle(PARK);
    waypoint.update(frame({ otherwise: JOB }));
    waypoint.toggle(PARK);
    waypoint.update(frame({ otherwise: JOB }));
    waypoint.update(frame({ otherwise: ASKED }));
    waypoint.update(frame({ otherwise: JOB, story: { name: 'the light', x: 90, z: 0 } }));
    expect(seen.stamps).toEqual([]);
    expect(cues).not.toContain('arrived');
  });

  it('knows one step of the story from the next, though both are called the light', () => {
    const waypoint = create();
    const step = (x: number): void => {
      waypoint.update(frame({ story: { name: 'the light', x, z: 0 } }));
    };
    step(5);
    const first = seen.frame?.target?.id;
    // Somebody who walks about while they are being followed.
    step(6);
    expect(seen.frame?.target?.id).toBe(first);
    expect(seen.stamps).toEqual([]);
    step(120);
    expect(seen.frame?.target?.id).not.toBe(first);
    expect(seen.stamps).toEqual(['the light']);
    // The story has its own sound for it.
    expect(cues).not.toContain('arrived');
  });
});
