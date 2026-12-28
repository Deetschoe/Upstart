/**
 * A hand on the map: a mouse, a trackpad or fingers, told apart into drags, zooms and presses.
 *
 * All in CSS pixels from the top left of the map.
 */

/** Farther than this and it was a drag, not a press that slipped. */
const DRAG_PX = 5;
/** Twice in this time on the same spot is a double press. */
const TWICE_MS = 350;
/** The same spot, for a hand that is not quite still. */
export const SAME_SPOT_PX = 14;

/** What a wheel says for one notch, in the two units that are not pixels. */
const LINE_PX = 16;
const PAGE_PX = 400;
/** One push of a wheel is never more than this much closer, whatever the mouse says. */
const WHEEL_MAX_PX = 160;
const WHEEL_RATE = 0.0032;
/** A pinch on a trackpad comes as a wheel with small numbers. */
const PINCH_RATE = 0.011;

export interface MapHandOptions {
  /** Everything on the map, buttons and all. */
  readonly root: HTMLElement;
  /** The land, which is what is dragged and pressed. */
  readonly land: HTMLElement;
  readonly onDrag: (dx: number, dy: number) => void;
  /** `isDirect` for fingers on glass, where the map has to stay under them. */
  readonly onZoom: (factor: number, x: number, y: number, isDirect: boolean) => void;
  readonly onPoint: (at: { readonly x: number; readonly y: number } | null) => void;
  readonly onPress: (x: number, y: number, isSecond: boolean) => void;
}

export interface MapHand {
  readonly isDragging: boolean;
  /** Lets go of whatever is held. */
  drop(): void;
}

interface Finger {
  x: number;
  y: number;
}

/** How much closer one message from a wheel means. */
export function wheelFactor(event: Pick<WheelEvent, 'deltaY' | 'deltaMode' | 'ctrlKey'>): number {
  const unit = event.deltaMode === 1 ? LINE_PX : event.deltaMode === 2 ? PAGE_PX : 1;
  const far = Math.max(-WHEEL_MAX_PX, Math.min(WHEEL_MAX_PX, event.deltaY * unit));
  return Math.exp(-far * (event.ctrlKey ? PINCH_RATE : WHEEL_RATE));
}

/** How near the edge of the map a resting pointer moves it, in CSS pixels. */
const EDGE_BAND_PX = 46;

/**
 * Which way a pointer at the edge pushes the map, up to one each way: right and down.
 *
 * Gently at first and faster towards the very edge, so that whoever only meant to press something
 * near it hardly moves anything.
 */
export function edgePush(
  { x, y }: { readonly x: number; readonly y: number },
  wide: number,
  high: number,
): { readonly x: number; readonly z: number } {
  const push = (at: number, size: number): number => {
    const inwards = Math.min(at, size - at);
    if (inwards >= EDGE_BAND_PX) return 0;
    const much = (1 - Math.max(0, inwards) / EDGE_BAND_PX) ** 2;
    return at < size / 2 ? -much : much;
  };
  return { x: push(x, wide), z: push(y, high) };
}

export function createMapHand(options: MapHandOptions): MapHand {
  const { root, land, onDrag, onZoom, onPoint, onPress } = options;
  const fingers = new Map<number, Finger>();
  let from: Finger | null = null;
  let isDragging = false;
  /** A second finger was down: lifting the first is the end of a pinch and not a press. */
  let wasPinch = false;
  let last: { readonly x: number; readonly y: number; readonly ms: number } | null = null;

  function at(event: MouseEvent): Finger {
    const box = root.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  function pair(): { x: number; y: number; apart: number } | null {
    const [a, b] = [...fingers.values()];
    if (a === undefined || b === undefined) return null;
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, apart: Math.hypot(a.x - b.x, a.y - b.y) };
  }

  land.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const finger = at(event);
    fingers.set(event.pointerId, finger);
    land.setPointerCapture(event.pointerId);
    if (fingers.size > 1) wasPinch = true;
    else [from, isDragging, wasPinch] = [{ ...finger }, false, false];
  });

  land.addEventListener('pointermove', (event) => {
    const finger = fingers.get(event.pointerId);
    const now = at(event);
    if (finger === undefined) {
      onPoint(now);
      return;
    }
    const before = pair();
    const was = { ...finger };
    Object.assign(finger, now);
    const after = pair();
    if (before !== null && after !== null) {
      onDrag(after.x - before.x, after.y - before.y);
      if (before.apart > 0 && after.apart > 0) {
        onZoom(after.apart / before.apart, after.x, after.y, true);
      }
      return;
    }
    if (from !== null && !isDragging) {
      if (Math.hypot(now.x - from.x, now.y - from.y) <= DRAG_PX) return;
      isDragging = true;
      onPoint(null);
      // From where it was picked up, or the map would lag the hand by the slack for ever.
      onDrag(now.x - from.x, now.y - from.y);
      return;
    }
    if (isDragging) onDrag(now.x - was.x, now.y - was.y);
  });

  function lift(event: PointerEvent, isPress: boolean): void {
    if (!fingers.delete(event.pointerId) || fingers.size > 0) return;
    const wasDrag = isDragging || wasPinch;
    isDragging = false;
    from = null;
    if (wasDrag || !isPress) return;
    const { x, y } = at(event);
    const ms = performance.now();
    const isSecond =
      last !== null &&
      ms - last.ms < TWICE_MS &&
      Math.hypot(x - last.x, y - last.y) <= SAME_SPOT_PX;
    // A third is the start of something new.
    last = isSecond ? null : { x, y, ms };
    onPress(x, y, isSecond);
  }
  land.addEventListener('pointerup', (event) => {
    lift(event, true);
  });
  land.addEventListener('pointercancel', (event) => {
    lift(event, false);
  });
  land.addEventListener('pointerleave', () => {
    if (fingers.size === 0) onPoint(null);
  });

  root.addEventListener(
    'wheel',
    (event) => {
      event.stopPropagation();
      // A long list on a card scrolls itself.
      if (event.target instanceof Element && event.target.closest('.upm-list,.upm-found') !== null)
        return;
      event.preventDefault();
      if (event.deltaY === 0) return;
      const { x, y } = at(event);
      onZoom(wheelFactor(event), x, y, false);
    },
    { passive: false },
  );
  // The game listens on the window for a fist and on its own canvas for the camera.
  for (const type of ['mousedown', 'contextmenu', 'click', 'dblclick'] as const) {
    root.addEventListener(type, (event) => {
      event.stopPropagation();
      // A press with the mouse is no reason to take the keys away from the walking.
      if (type === 'click') return;
      if (event.target instanceof HTMLInputElement) return;
      event.preventDefault();
    });
  }

  return {
    get isDragging(): boolean {
      return isDragging;
    },
    drop(): void {
      fingers.clear();
      from = null;
      last = null;
      isDragging = false;
    },
  };
}
