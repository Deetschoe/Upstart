import { describe, expect, it } from 'vitest';
import type { LocalTransform, Quaternion } from '@grandfun/shared';
import { IDENTITY_QUATERNION, sourceFeatureId } from '@grandfun/shared';
import { createMoveCommand } from './commands.js';
import {
  DEFAULT_SCALE_STEP,
  DEFAULT_TRANSLATE_STEP_M,
  DEFAULT_YAW_STEP_DEG,
  GRID_SNAP_STEPS_M,
  createGizmoDrag,
  intersectAxisPlane,
  isGizmoAxis,
  isGizmoHandle,
  nextGridSnapStepM,
  snapScalar,
  snapYawRad,
  yawFromQuaternion,
  yawQuaternion,
  type DragRay,
} from './gizmo.js';

const ORIGIN = { x: 0, y: 0, z: 0 };

function at(x: number, y: number, z: number, rotation: Quaternion = IDENTITY_QUATERNION) {
  return { position: { x, y, z }, rotation, scale: { x: 1, y: 1, z: 1 } };
}

/** The editor camera's usual gesture: looking down, dragging on the ground. */
function rayDown(x: number, z: number, fromY = 50): DragRay {
  return { origin: { x, y: fromY, z }, direction: { x: 0, y: -1, z: 0 } };
}

const DEG = Math.PI / 180;

describe('intersectAxisPlane', () => {
  it('hits the horizontal plane through the anchor', () => {
    const point = intersectAxisPlane(rayDown(3, 9), { x: 0, y: 12, z: 0 }, 'y');
    expect(point).toEqual({ x: 3, y: 12, z: 9 });
  });

  it('returns null for a ray lying in the plane', () => {
    const flat: DragRay = { origin: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } };
    expect(intersectAxisPlane(flat, ORIGIN, 'y')).toBeNull();
  });

  it('returns null when the plane is behind the pointer', () => {
    const up: DragRay = { origin: { x: 0, y: 10, z: 0 }, direction: { x: 0, y: 1, z: 0 } };
    expect(intersectAxisPlane(up, ORIGIN, 'y')).toBeNull();
  });
});

describe('yaw', () => {
  it('round-trips through a quaternion', () => {
    for (const degrees of [0, 15, 90, 179, -45]) {
      expect(yawFromQuaternion(yawQuaternion(degrees * DEG))).toBeCloseTo(degrees * DEG, 12);
    }
  });

  it('reads yaw off a quaternion that also carries pitch', () => {
    const pitch: Quaternion = { x: Math.sin(5 * DEG), y: 0, z: 0, w: Math.cos(5 * DEG) };
    expect(yawFromQuaternion(pitch)).toBeCloseTo(0, 12);
  });
});

describe('snapScalar', () => {
  it('quantises to the step', () => {
    expect(snapScalar(4.1, 0.5)).toBeCloseTo(4, 12);
    expect(snapScalar(-4.4, 0.5)).toBeCloseTo(-4.5, 12);
  });

  it('passes the value through when there is no grid', () => {
    expect(snapScalar(4.1, 0)).toBe(4.1);
    expect(snapScalar(4.1, Number.NaN)).toBe(4.1);
  });

  it('quantises yaw in degrees', () => {
    expect(snapYawRad(18.43 * DEG, DEFAULT_YAW_STEP_DEG)).toBeCloseTo(15 * DEG, 12);
  });
});

describe('isGizmoHandle', () => {
  it('accepts both handle shapes', () => {
    expect(isGizmoHandle({ kind: 'translate-plane', normal: 'y' })).toBe(true);
    expect(isGizmoHandle({ kind: 'rotate' })).toBe(true);
  });

  it('rejects anything else, including a plane handle missing its normal', () => {
    expect(isGizmoHandle({ kind: 'translate-plane' })).toBe(false);
    expect(isGizmoHandle({ kind: 'translate-plane', normal: 'w' })).toBe(false);
    // The single-axis arrows are `TransformControls`' job now, and a handle shape this
    // file cannot service must not pass its own guard.
    expect(isGizmoHandle({ kind: 'translate', axis: 'x' })).toBe(false);
    expect(isGizmoHandle({ kind: 'scale', axis: 'x' })).toBe(false);
    expect(isGizmoHandle(null)).toBe(false);
    expect(isGizmoHandle(['rotate'])).toBe(false);
    expect(isGizmoAxis('y')).toBe(true);
    expect(isGizmoAxis(1)).toBe(false);
  });
});

describe('createGizmoDrag — ground-plane translation', () => {
  it('moves across the plane, quantised to the step', () => {
    const drag = createGizmoDrag({
      handle: { kind: 'translate-plane', normal: 'y' },
      transform: at(0, 3.25, 0),
      ray: rayDown(3.2, 0),
    });
    const moved = drag.update(rayDown(7.3, 0));
    // Grabbed 3.2 m east of the origin and released 7.3 m east: 4.1 m of travel, on the
    // half-metre grid.
    expect(moved.position.x).toBeCloseTo(4, 12);
    expect(moved.position.y).toBe(3.25);
    expect(moved.position.z).toBe(0);
    expect(moved.rotation).toEqual(IDENTITY_QUATERNION);
  });

  it('does not jump when the handle was grabbed off-centre', () => {
    const drag = createGizmoDrag({
      handle: { kind: 'translate-plane', normal: 'y' },
      transform: at(0, 0, 0),
      ray: rayDown(6, 0),
    });
    expect(drag.update(rayDown(6, 0))).toBe(drag.start);
    expect(drag.changed).toBe(false);
  });

  it('snaps the final placement, so a long drag does not drift off the grid', () => {
    const stepwise = createGizmoDrag({
      handle: { kind: 'translate-plane', normal: 'y' },
      transform: at(0, 0, 0),
      ray: rayDown(0, 0),
    });
    // 0.037 m is deliberately incommensurate with the 0.5 m grid: quantising per frame
    // would throw away the remainder 240 times over.
    for (let frame = 1; frame <= 240; frame += 1) {
      stepwise.update(rayDown(frame * 0.037, 0));
    }
    const direct = createGizmoDrag({
      handle: { kind: 'translate-plane', normal: 'y' },
      transform: at(0, 0, 0),
      ray: rayDown(0, 0),
    });
    direct.update(rayDown(240 * 0.037, 0));

    expect(stepwise.current.position.x).toBe(direct.current.position.x);
    expect(stepwise.current.position.x).toBeCloseTo(9, 12);
  });

  it('moves freely with snapping off, and re-snaps when it is turned back on mid-drag', () => {
    const drag = createGizmoDrag({
      handle: { kind: 'translate-plane', normal: 'y' },
      transform: at(0, 0, 0),
      ray: rayDown(0, 0),
      snap: { enabled: false },
    });
    expect(drag.update(rayDown(4.1, 0)).position.x).toBeCloseTo(4.1, 12);

    drag.setSnapEnabled(true);
    expect(drag.update(rayDown(4.1, 0)).position.x).toBeCloseTo(4, 12);
    expect(drag.snapEnabled).toBe(true);
  });

  it('honours a custom step', () => {
    const drag = createGizmoDrag({
      handle: { kind: 'translate-plane', normal: 'y' },
      transform: at(0, 0, 0),
      ray: rayDown(0, 0),
      snap: { translateStepM: 5 },
    });
    expect(drag.update(rayDown(0, 12.4)).position.z).toBeCloseTo(10, 12);
  });

  it('holds still while the ray lies in the plane, then latches without a jump', () => {
    const parallel: DragRay = { origin: { x: 0, y: 5, z: 0 }, direction: { x: 1, y: 0, z: 0 } };
    const drag = createGizmoDrag({
      handle: { kind: 'translate-plane', normal: 'y' },
      transform: at(0, 0, 0),
      ray: parallel,
    });
    expect(drag.update(parallel)).toBe(drag.start);

    // The first resolvable frame becomes the grab, so the object stays where it was and
    // only subsequent travel moves it.
    expect(drag.update(rayDown(4, 0))).toBe(drag.start);
    expect(drag.update(rayDown(6, 0)).position.x).toBeCloseTo(2, 12);
  });

  it('quantises both in-plane axes and leaves the plane normal alone', () => {
    const drag = createGizmoDrag({
      handle: { kind: 'translate-plane', normal: 'y' },
      transform: at(0, 3.25, 0),
      ray: rayDown(2.2, 7.7),
    });
    const moved = drag.update(rayDown(5.1, 9.9));
    expect(moved.position.x).toBeCloseTo(3, 12);
    expect(moved.position.z).toBeCloseTo(2, 12);
    // A building nudged along the block keeps the altitude the bake gave it.
    expect(moved.position.y).toBe(3.25);
  });
});

describe('createGizmoDrag — yaw', () => {
  it('turns the object by the angle the pointer swept about the pivot', () => {
    const drag = createGizmoDrag({
      handle: { kind: 'rotate' },
      transform: at(0, 0, 0),
      ray: rayDown(0, 10),
    });
    const turned = drag.update(rayDown(10, 0));
    expect(yawFromQuaternion(turned.rotation)).toBeCloseTo(90 * DEG, 9);
    expect(turned.position).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('quantises to the 15° grid', () => {
    const drag = createGizmoDrag({
      handle: { kind: 'rotate' },
      transform: at(0, 0, 0),
      ray: rayDown(0, 10),
    });
    // atan2(1, 3) is 18.43°, which is nearer 15° than 30°.
    const turned = drag.update(rayDown(1, 3));
    expect(yawFromQuaternion(turned.rotation)).toBeCloseTo(15 * DEG, 9);
  });

  it('adds yaw to the pose the drag started in rather than replacing it', () => {
    const drag = createGizmoDrag({
      handle: { kind: 'rotate' },
      transform: at(0, 0, 0, yawQuaternion(30 * DEG)),
      ray: rayDown(0, 10),
    });
    const turned = drag.update(rayDown(10, 0));
    // 30° of existing yaw plus 90° of drag, snapped to a grid 30 and 90 are both on.
    expect(yawFromQuaternion(turned.rotation)).toBeCloseTo(120 * DEG, 9);
  });

  it('keeps a tilt the bake gave the prop', () => {
    const tilted: Quaternion = { x: Math.sin(5 * DEG), y: 0, z: 0, w: Math.cos(5 * DEG) };
    const drag = createGizmoDrag({
      handle: { kind: 'rotate' },
      transform: at(0, 0, 0, tilted),
      ray: rayDown(0, 10),
    });
    const turned = drag.update(rayDown(10, 0));
    expect(yawFromQuaternion(turned.rotation)).toBeCloseTo(90 * DEG, 6);
    // A pure-yaw quaternion has x = 0; this one must not.
    expect(Math.abs(turned.rotation.x)).toBeGreaterThan(0.05);
  });

  it('ignores a pointer sitting on the pivot, where the angle is noise', () => {
    const drag = createGizmoDrag({
      handle: { kind: 'rotate' },
      transform: at(0, 0, 0),
      ray: rayDown(0, 10),
    });
    expect(drag.update(rayDown(0, 0))).toBe(drag.start);
  });

  it('rotates freely with snapping off', () => {
    const drag = createGizmoDrag({
      handle: { kind: 'rotate' },
      transform: at(0, 0, 0),
      ray: rayDown(0, 10),
      snap: { enabled: false },
    });
    expect(yawFromQuaternion(drag.update(rayDown(1, 3)).rotation)).toBeCloseTo(Math.atan2(1, 3), 9);
  });
});

describe('createGizmoDrag — the committed result', () => {
  it('reports the start pose and the end pose, and feeds createMoveCommand', () => {
    const drag = createGizmoDrag({
      handle: { kind: 'translate-plane', normal: 'y' },
      transform: at(0, 0, 0),
      ray: rayDown(0, 0),
    });
    drag.update(rayDown(4.1, 0));
    const result = drag.commit();

    expect(result.changed).toBe(true);
    expect(result.from.position.x).toBe(0);
    expect(result.to.position.x).toBeCloseTo(4, 12);

    const command = createMoveCommand({
      target: sourceFeatureId('osm', 'way/24601'),
      from: result.from,
      to: result.to,
    });
    expect(command.kind).toBe('move');
  });

  it('reports no change for a drag that ended where it started', () => {
    const drag = createGizmoDrag({
      handle: { kind: 'translate-plane', normal: 'y' },
      transform: at(0, 0, 0),
      ray: rayDown(0, 0),
    });
    // Under a half-metre grid this is a click, not a move.
    drag.update(rayDown(0.2, 0));
    const result = drag.commit();
    expect(result.changed).toBe(false);
    expect(result.to).toBe(result.from);
  });

  it('freezes what it hands out, so the captured start cannot be written through', () => {
    const start: LocalTransform = at(1, 2, 3);
    const drag = createGizmoDrag({
      handle: { kind: 'translate-plane', normal: 'y' },
      transform: start,
      ray: rayDown(1, 3),
    });
    expect(Object.isFrozen(drag.start)).toBe(true);
    expect(Object.isFrozen(drag.start.position)).toBe(true);
    expect(Object.isFrozen(drag.commit())).toBe(true);
  });

  it('defaults to the half-metre grid', () => {
    expect(DEFAULT_TRANSLATE_STEP_M).toBe(0.5);
    expect(DEFAULT_YAW_STEP_DEG).toBe(15);
  });
});

describe('the grid step toggle', () => {
  it('offers the three steps ENGINE.md asks for, finest first', () => {
    expect(GRID_SNAP_STEPS_M).toEqual([0.5, 1, 5]);
    expect(Object.isFrozen(GRID_SNAP_STEPS_M)).toBe(true);
    expect(GRID_SNAP_STEPS_M[0]).toBe(DEFAULT_TRANSLATE_STEP_M);
  });

  it('cycles and wraps, so one key is the whole control', () => {
    expect(nextGridSnapStepM(0.5)).toBe(1);
    expect(nextGridSnapStepM(1)).toBe(5);
    expect(nextGridSnapStepM(5)).toBe(0.5);
  });

  it('restarts at the finest step from anywhere off the cycle', () => {
    // Where a caller lands after running with snapping off, or after a step arrived from
    // persisted UI state that no longer matches the table.
    expect(nextGridSnapStepM(2)).toBe(0.5);
    expect(nextGridSnapStepM(Number.NaN)).toBe(0.5);
  });

  it('quantises to whichever step is in force', () => {
    expect(snapScalar(1.2, 0.5)).toBe(1);
    expect(snapScalar(1.2, 1)).toBe(1);
    expect(snapScalar(1.2, 5)).toBe(0);
    expect(snapScalar(12.4, 5)).toBe(10);
  });
});

describe('the scale step', () => {
  it('is proportional, because a scale has no metre grid to land on', () => {
    expect(DEFAULT_SCALE_STEP).toBe(0.1);
    expect(snapScalar(1.24, DEFAULT_SCALE_STEP)).toBeCloseTo(1.2, 10);
  });
});
