import { Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import type { InputEdges, MoveIntent } from '../input/keyboard.js';

import { SPRINT_SPEED_MPS, createCharacterController } from './controller.js';

const NO_EDGES: InputEdges = { jump: false, punch: false, consume: false, chat: false };

function intent(partial: Partial<MoveIntent> = {}): MoveIntent {
  return { x: 0, z: 0, sprint: false, edges: NO_EDGES, slot: null, ...partial };
}

/** 60 Hz. Every assertion below is in wall-clock seconds, not frames. */
const STEP_S = 1 / 60;

function run(
  controller: ReturnType<typeof createCharacterController>,
  seconds: number,
  moveIntent: MoveIntent,
  onStep?: () => void,
): void {
  for (let elapsed = 0; elapsed < seconds; elapsed += STEP_S) {
    controller.update(STEP_S, moveIntent, 0);
    onStep?.();
  }
}

describe('character controller', () => {
  it('holds speed through a hard turn at a sprint', () => {
    // The reported glitch: turning while sprinting used to stall the character. Lerping a
    // velocity vector's components makes the magnitude dip toward zero as the direction
    // flips, which drops speed through the animator's thresholds mid-stride.
    const controller = createCharacterController(new Object3D());
    run(controller, 2, intent({ z: -1, sprint: true }));
    expect(controller.speedMps).toBeCloseTo(SPRINT_SPEED_MPS, 3);

    let lowest = Number.POSITIVE_INFINITY;
    run(controller, 1, intent({ x: -1, sprint: true }), () => {
      lowest = Math.min(lowest, controller.speedMps);
    });

    // A 90 degree turn must not cost speed at all.
    expect(lowest).toBeCloseTo(SPRINT_SPEED_MPS, 3);
  });

  it('completes a 180 in under a quarter second', () => {
    // "It slowly goes to the right instead of immediately" — a turn that takes longer than
    // this reads as the character drifting rather than responding.
    const controller = createCharacterController(new Object3D());
    run(controller, 1, intent({ z: -1 }));
    const before = controller.headingRad;

    run(controller, 0.25, intent({ z: 1 }));
    expect(Math.abs(shortest(controller.headingRad - before))).toBeCloseTo(Math.PI, 2);
  });

  it('turns the short way across the heading seam', () => {
    // Heading wraps at +/-PI. Without a signed shortest-angle step, a turn that crosses the
    // seam spins the long way round — a full visible pirouette for a small input change.
    const controller = createCharacterController(new Object3D());
    run(controller, 1, intent({ x: -0.05, z: 1 }));
    const before = controller.headingRad;

    let travelled = 0;
    let previous = before;
    run(controller, 0.5, intent({ x: 0.05, z: 1 }), () => {
      travelled += Math.abs(shortest(controller.headingRad - previous));
      previous = controller.headingRad;
    });

    // The two headings are ~0.1 rad apart across the seam. Going the long way is ~6.2.
    expect(travelled).toBeLessThan(0.5);
  });

  it('reports takeoff and landing exactly once per jump', () => {
    const controller = createCharacterController(new Object3D());
    let takeoffs = 0;
    let landings = 0;
    const count = (): void => {
      if (controller.tookOff) {
        takeoffs += 1;
      }
      if (controller.landed) {
        landings += 1;
      }
    };

    // The keyboard reports `jump` as a one-frame edge, so that is how it is fed here.
    controller.update(STEP_S, intent({ edges: { ...NO_EDGES, jump: true } }), 0);
    count();
    expect(controller.grounded).toBe(false);

    // A jump edge arriving mid-air must be dropped rather than queued or re-triggered:
    // re-entering the takeoff branch every frame is what would restart the clip forever.
    run(controller, 0.3, intent({ edges: { ...NO_EDGES, jump: true } }), count);
    expect(controller.grounded).toBe(false);

    run(controller, 1, intent(), count);

    expect(takeoffs).toBe(1);
    expect(landings).toBe(1);
    expect(controller.grounded).toBe(true);
  });

  it('accepts sprint only until stamina runs out, then locks it', () => {
    const controller = createCharacterController(new Object3D());
    run(controller, 7, intent({ z: -1, sprint: true }));
    expect(controller.sprinting).toBe(false);

    // Releasing and immediately re-pressing must not restore the sprint — otherwise
    // stutter-tapping Shift buys unlimited speed for free.
    run(controller, 0.5, intent({ z: -1 }));
    run(controller, 0.2, intent({ z: -1, sprint: true }));
    expect(controller.sprinting).toBe(false);

    // It does come back, once enough has actually recovered.
    run(controller, 4, intent({ z: -1 }));
    run(controller, 0.2, intent({ z: -1, sprint: true }));
    expect(controller.sprinting).toBe(true);
  });
});

/** Wraps a difference into (-PI, PI], so tests compare turns rather than raw angles. */
function shortest(delta: number): number {
  const twoPi = Math.PI * 2;
  let wrapped = delta % twoPi;
  if (wrapped > Math.PI) {
    wrapped -= twoPi;
  } else if (wrapped < -Math.PI) {
    wrapped += twoPi;
  }
  return wrapped;
}
