import { describe, expect, it } from 'vitest';
import type { RouteSegment } from './route.js';
import {
  BENCHMARK_ROUTE,
  BENCHMARK_ROUTE_DURATION_S,
  routeAxesAt,
  routeSegmentAt,
} from './route.js';

/** The elapsed time at which each segment begins, derived from the route itself. */
function startTimes(route: readonly RouteSegment[]): readonly number[] {
  const starts: number[] = [];
  let cursorS = 0;
  for (const entry of route) {
    starts.push(cursorS);
    cursorS += entry.durationS;
  }
  return starts;
}

/** The route's own segment boundaries paired with the segment each one opens. */
function segmentStarts(
  route: readonly RouteSegment[],
): readonly { readonly startS: number; readonly entry: RouteSegment }[] {
  const starts = startTimes(route);
  return route.map((entry, index) => ({ startS: starts[index] ?? 0, entry }));
}

/** A short custom route whose segments are distinguishable from the shipped ones. */
const CUSTOM_ROUTE: readonly RouteSegment[] = Object.freeze([
  Object.freeze({
    durationS: 2,
    forwardAxis: 0.25,
    steerAxis: -0.75,
    handbrake: true,
    label: 'custom first',
  }),
  Object.freeze({
    durationS: 3,
    forwardAxis: -0.5,
    steerAxis: 0.5,
    handbrake: false,
    label: 'custom second',
  }),
]);

describe('BENCHMARK_ROUTE shape', () => {
  it('is a non-empty list of positively-timed segments', () => {
    expect(BENCHMARK_ROUTE.length).toBeGreaterThan(0);
    for (const entry of BENCHMARK_ROUTE) {
      expect(entry.durationS).toBeGreaterThan(0);
    }
  });

  it('labels every segment, uniquely, so a slow frame names a suspect', () => {
    const labels = BENCHMARK_ROUTE.map((entry) => entry.label);
    for (const label of labels) {
      expect(label.length).toBeGreaterThan(0);
      expect(label.trim()).toBe(label);
    }
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('keeps every axis inside the [-1, 1] range the vehicle input contract allows', () => {
    for (const entry of BENCHMARK_ROUTE) {
      expect(entry.forwardAxis).toBeGreaterThanOrEqual(-1);
      expect(entry.forwardAxis).toBeLessThanOrEqual(1);
      expect(entry.steerAxis).toBeGreaterThanOrEqual(-1);
      expect(entry.steerAxis).toBeLessThanOrEqual(1);
      expect(typeof entry.handbrake).toBe('boolean');
    }
  });
});

describe('BENCHMARK_ROUTE_DURATION_S', () => {
  it('is the exact sum of the segment durations', () => {
    const sum = BENCHMARK_ROUTE.reduce((total, entry) => total + entry.durationS, 0);
    expect(BENCHMARK_ROUTE_DURATION_S).toBe(sum);
  });

  it('is exactly 30 s, with no floating-point drift to apologise for', () => {
    expect(BENCHMARK_ROUTE_DURATION_S).toBe(30);
  });
});

describe('routeSegmentAt clamping', () => {
  it('sits on the start line at elapsedS 0', () => {
    expect(routeSegmentAt(0)).toBe(BENCHMARK_ROUTE[0]);
  });

  it('clamps rather than wraps for the negative warm-up window', () => {
    for (const elapsedS of [-0.0001, -1, -7.5, -30, -31.25, -1000]) {
      expect(routeSegmentAt(elapsedS)).toBe(BENCHMARK_ROUTE[0]);
    }
  });
});

describe('routeSegmentAt ordering', () => {
  it('returns each segment when sampled at that segment’s own midpoint', () => {
    for (const { startS, entry } of segmentStarts(BENCHMARK_ROUTE)) {
      expect(routeSegmentAt(startS + entry.durationS / 2)).toBe(entry);
    }
  });

  it('walks the segments in route order as elapsed time advances', () => {
    const visited = segmentStarts(BENCHMARK_ROUTE).map(({ startS, entry }) =>
      routeSegmentAt(startS + entry.durationS / 2),
    );
    expect(visited).toEqual([...BENCHMARK_ROUTE]);
  });

  it('treats a boundary as the start of the new segment, not the end of the old one', () => {
    for (const { startS, entry } of segmentStarts(BENCHMARK_ROUTE)) {
      expect(routeSegmentAt(startS)).toBe(entry);
    }
  });

  it('still reports the previous segment a hair before each boundary', () => {
    const starts = segmentStarts(BENCHMARK_ROUTE);
    for (let index = 1; index < starts.length; index += 1) {
      const boundary = starts[index]?.startS ?? 0;
      expect(routeSegmentAt(boundary - 1e-6)).toBe(BENCHMARK_ROUTE[index - 1]);
    }
  });
});

describe('routeSegmentAt looping', () => {
  it('repeats itself one lap later', () => {
    for (const elapsedS of [0, 0.25, 3, 6, 7.5, 14, 21.5, 25, 29.75]) {
      expect(routeSegmentAt(elapsedS + BENCHMARK_ROUTE_DURATION_S)).toBe(routeSegmentAt(elapsedS));
    }
  });

  it('is still repeating three laps in', () => {
    for (const elapsedS of [1, 9.5, 17, 26.25]) {
      expect(routeSegmentAt(elapsedS + 3 * BENCHMARK_ROUTE_DURATION_S)).toBe(
        routeSegmentAt(elapsedS),
      );
    }
  });

  it('closes the lap exactly at the total duration', () => {
    expect(routeSegmentAt(BENCHMARK_ROUTE_DURATION_S)).toBe(BENCHMARK_ROUTE[0]);
    expect(routeSegmentAt(2 * BENCHMARK_ROUTE_DURATION_S)).toBe(BENCHMARK_ROUTE[0]);
  });
});

describe('routeAxesAt', () => {
  it('reports exactly the active segment’s axes', () => {
    const samples = [0, 0.5, 6, 11.25, 15.5, 18, 19.25, 24, 29.5, 30, 45.75];
    for (const elapsedS of samples) {
      const active = routeSegmentAt(elapsedS);
      expect(routeAxesAt(elapsedS)).toEqual({
        forwardAxis: active.forwardAxis,
        steerAxis: active.steerAxis,
        handbrake: active.handbrake,
      });
    }
  });

  it('agrees with routeSegmentAt on a custom route too', () => {
    const active = routeSegmentAt(2.5, CUSTOM_ROUTE);
    expect(routeAxesAt(2.5, CUSTOM_ROUTE)).toEqual({
      forwardAxis: active.forwardAxis,
      steerAxis: active.steerAxis,
      handbrake: active.handbrake,
    });
  });
});

describe('custom routes', () => {
  it('honours the supplied route instead of the shipped one', () => {
    expect(routeSegmentAt(0, CUSTOM_ROUTE)).toBe(CUSTOM_ROUTE[0]);
    expect(routeSegmentAt(1.9, CUSTOM_ROUTE)).toBe(CUSTOM_ROUTE[0]);
    expect(routeSegmentAt(2, CUSTOM_ROUTE)).toBe(CUSTOM_ROUTE[1]);
    expect(routeSegmentAt(4.9, CUSTOM_ROUTE)).toBe(CUSTOM_ROUTE[1]);
  });

  it('loops on the custom route’s own total, not the shipped 30 s', () => {
    expect(routeSegmentAt(5, CUSTOM_ROUTE)).toBe(CUSTOM_ROUTE[0]);
    expect(routeSegmentAt(7, CUSTOM_ROUTE)).toBe(CUSTOM_ROUTE[1]);
    expect(routeAxesAt(7, CUSTOM_ROUTE).steerAxis).toBe(0.5);
  });

  it('throws a named error for an empty route rather than indexing garbage', () => {
    expect(() => routeSegmentAt(1, [])).toThrow(/empty/);
  });
});

describe('the route exercises what it claims', () => {
  it('launches, brakes and steers both ways', () => {
    expect(BENCHMARK_ROUTE.some((entry) => entry.forwardAxis > 0.9)).toBe(true);
    expect(BENCHMARK_ROUTE.some((entry) => entry.forwardAxis < 0)).toBe(true);
    expect(BENCHMARK_ROUTE.some((entry) => entry.steerAxis > 0.5)).toBe(true);
    expect(BENCHMARK_ROUTE.some((entry) => entry.steerAxis < -0.5)).toBe(true);
  });
});
