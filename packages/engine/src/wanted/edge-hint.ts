/** Where at the edge of the screen something belongs that is not on it. */

import { Vector3, type PerspectiveCamera } from 'three';

export interface EdgeHint {
  /** Pixels from the top left of the viewport. */
  readonly x: number;
  readonly y: number;
  /** Which way the arrow points: 0 right, π/2 down. */
  readonly angleRad: number;
}

/** How far in from the edges the arrow sits. More at the bottom, where the bag is. */
export const HINT_MARGIN_PX = Object.freeze({ side: 44, top: 44, bottom: 120 });

const HALF_TURN = Math.PI / 2;
const local = new Vector3();

/**
 * Where to draw the arrow, or `null` while the spot itself is on screen.
 *
 * Built from the bearing rather than from the projected point. A projection goes wild near
 * ninety degrees and flips behind the camera, so an arrow driven by it jumps across the
 * screen as you turn. This one waits at the side you should turn towards, and slides down and
 * under as the target goes further behind.
 *
 * The camera's world matrix must be current, which it is any time after a frame was drawn.
 */
export function edgeHint(
  camera: PerspectiveCamera,
  target: { readonly x: number; readonly y: number; readonly z: number },
  widthPx: number,
  heightPx: number,
): EdgeHint | null {
  if (widthPx <= 0 || heightPx <= 0) {
    return null;
  }
  local.set(target.x, target.y, target.z);
  camera.worldToLocal(local);
  const upScale = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom;
  const ahead = -local.z;
  const { side, top, bottom } = HINT_MARGIN_PX;

  if (ahead > 0) {
    const acrossNdc = local.x / (ahead * upScale * camera.aspect);
    const upNdc = local.y / (ahead * upScale);
    if (Math.abs(acrossNdc) <= 1) {
      if (Math.abs(upNdc) <= 1) {
        return null;
      }
      const x = ((acrossNdc + 1) / 2) * widthPx;
      return {
        x: Math.min(widthPx - side, Math.max(side, x)),
        y: upNdc > 0 ? top : heightPx - bottom,
        angleRad: upNdc > 0 ? -HALF_TURN : HALF_TURN,
      };
    }
  }

  const bearing = Math.atan2(local.x, ahead);
  const right = bearing >= 0;
  // 0 at the side or ahead of it, 1 directly behind.
  const behind = Math.max(0, Math.abs(bearing) - HALF_TURN) / HALF_TURN;
  const edgeX = right ? widthPx - side : side;
  const middleY = heightPx / 2;
  const bottomY = Math.max(middleY, heightPx - bottom);
  const down = Math.min(1, behind * 2);
  const under = Math.max(0, behind * 2 - 1);
  const turn = behind * HALF_TURN;
  return {
    x: edgeX + (widthPx / 2 - edgeX) * under,
    y: middleY + (bottomY - middleY) * down,
    angleRad: right ? turn : Math.PI - turn,
  };
}
