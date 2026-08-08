import { Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import type { InputEdges, MoveIntent } from '../input/keyboard.js';

import { SPRINT_SPEED_MPS, createCharacterController } from './controller.js';

const NO_EDGES: InputEdges = {
  jump: false,
  punch: false,
  consume: false,
  chat: false,
  vehicle: false,
};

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
  it('keeps a sprint alive through a hard turn, at a cost', () => {
    // The reported glitch: turning while sprinting used to stall the character. Lerping a
    // velocity vector's components makes the magnitude dip toward zero as the direction
    // flips, which drops speed through the animator's thresholds mid-stride.
    //
    // A turn is not free either — without a cost you zig-zag across the map at top speed.
    // The contract is a floor, not a constant: never below 70%, and back to full once the
    // heading has come round.
    const controller = createCharacterController(new Object3D());
    run(controller, 2, intent({ z: -1, sprint: true }));
    expect(controller.speedMps).toBeCloseTo(SPRINT_SPEED_MPS, 3);

    let lowest = Number.POSITIVE_INFINITY;
    // A full reversal, the worst case the cap has to survive.
    run(controller, 1, intent({ z: 1, sprint: true }), () => {
      lowest = Math.min(lowest, controller.speedMps);
    });

    expect(lowest).toBeGreaterThan(SPRINT_SPEED_MPS * 0.69);
    expect(controller.speedMps).toBeCloseTo(SPRINT_SPEED_MPS, 3);
  });

  it('turns fast enough to feel responsive and slow enough to see', () => {
    // Both halves are complaints that were actually made. Too slow reads as the character
    // drifting rather than responding; too fast reads as a teleport to a new facing, and a
    // 180 in particular then looks like a glitch to the right rather than a spin.
    const quarter = createCharacterController(new Object3D());
    run(quarter, 1, intent({ z: -1 }));
    const from = quarter.headingRad;
    run(quarter, 0.2, intent({ x: 1 }));
    expect(Math.abs(shortest(quarter.headingRad - from))).toBeCloseTo(Math.PI / 2, 2);

    const half = createCharacterController(new Object3D());
    run(half, 1, intent({ z: -1 }));
    const start = half.headingRad;
    // Not yet round at a fifth of a second: the turn is visible rather than instant.
    run(half, 0.2, intent({ z: 1 }));
    expect(Math.abs(shortest(half.headingRad - start))).toBeLessThan(Math.PI * 0.75);
    // Round by four tenths.
    run(half, 0.2, intent({ z: 1 }));
    expect(Math.abs(shortest(half.headingRad - start))).toBeCloseTo(Math.PI, 2);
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

  it('scales every gait by speedScale, and refuses to be scaled to a standstill', () => {
    // Being drunk slows the character rather than only slowing the clip, so that the drunk
    // pack's 0.63 m/s shuffle is not played at triple rate over a full-speed sprint.
    const controller = createCharacterController(new Object3D());
    controller.speedScale = 0.5;
    run(controller, 2, intent({ z: -1, sprint: true }));
    expect(controller.speedMps).toBeCloseTo(SPRINT_SPEED_MPS * 0.5, 3);

    // A zero scale would strand the player with no visible cause.
    controller.speedScale = 0;
    run(controller, 2, intent({ z: -1, sprint: true }));
    expect(controller.speedMps).toBeGreaterThan(0);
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
