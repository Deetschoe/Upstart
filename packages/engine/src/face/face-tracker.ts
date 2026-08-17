/**
 * The webcam half of face tracking: a stream, a landmarker, and a cadence.
 *
 * Everything here is gated behind the consent panel — `createFaceTracker` is called from
 * a click handler and never on load, both because that is the honest design and because
 * browsers require a user gesture for `getUserMedia`. The MediaPipe JavaScript is a
 * dynamic import so a player who never opts in never downloads it, and the model + WASM
 * are fetched from `/face/`, outside the bundle, only from here.
 *
 * ## Privacy, by construction
 *
 * The video element lives in this module and is never attached to the document. The 52
 * raw coefficients exist only inside {@link detect}; what leaves this module is the
 * eight-channel {@link ExpressionValues} and the timing stats. See `face/index.ts` for
 * the module boundary that keeps it that way, and `face-privacy.test.ts` for the checks
 * that fail if it stops being true.
 */

import type { ExpressionValues } from '@grandfun/shared';
import { NEUTRAL_EXPRESSION } from '@grandfun/shared';

import { mapBlendshapes } from './expression-map.js';

/** Where the model and WASM runtime are served from, outside dist/ — same rule as /bake/. */
const FACE_ASSET_BASE = '/face';
const MODEL_URL = `${FACE_ASSET_BASE}/face_landmarker.task`;
const WASM_BASE = `${FACE_ASSET_BASE}/wasm`;

/**
 * 15 Hz inference: a face does not change meaningfully in 16 ms, and inference is
 * tens-of-milliseconds work. 66 ms is the floor between calls, not a schedule.
 */
const MIN_DETECT_INTERVAL_MS = 66;

/**
 * A face at arm's length fills a 320×240 frame comfortably and costs a quarter of
 * 640×480. The tracker asks for exactly what it needs and nothing more.
 */
const VIDEO_CONSTRAINTS: MediaStreamConstraints = {
  video: { width: 320, height: 240, frameRate: 15 },
  audio: false,
};

/** Rolling window for the F3 stats. ~8 seconds at 15 Hz. */
const STAT_WINDOW = 120;

export interface FaceTrackerStats {
  /** Median and p95 of measured inference milliseconds over the recent window. */
  readonly medianMs: number;
  readonly p95Ms: number;
  /** Achieved detection rate. Should read 15 ± 1. */
  readonly rateHz: number;
}

export interface FaceTracker {
  /** The latest mapped eight channels. The caller smooths at render rate. */
  readonly target: ExpressionValues;
  readonly stats: FaceTrackerStats;
  /**
   * Stops the video track — `stop()`, not `enabled = false`, because stopping is what
   * extinguishes the hardware camera light, and a player who pressed off and still sees
   * a green light has been lied to.
   */
  stop(): void;
}

/** Minimal structural types for the dynamically imported landmarker. */
interface LandmarkerResult {
  readonly faceBlendshapes?: readonly {
    readonly categories: readonly { readonly categoryName: string; readonly score: number }[];
  }[];
}
interface Landmarker {
  detectForVideo(video: HTMLVideoElement, timestampMs: number): LandmarkerResult;
  close(): void;
}

function percentile(sorted: readonly number[], fraction: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.floor(sorted.length * fraction));
  return sorted[index] ?? 0;
}

/**
 * Acquire the camera and start inference. Rejects with the raw `getUserMedia` error so
 * the consent UI can name the failure — `NotAllowedError`, `NotFoundError`,
 * `NotReadableError` and `OverconstrainedError` each get a different message, because
 * the fix is different for each.
 */
export async function createFaceTracker(): Promise<FaceTracker> {
  const stream = await navigator.mediaDevices.getUserMedia(VIDEO_CONSTRAINTS);

  let landmarker: Landmarker | null = null;
  let stopped = false;

  const video = document.createElement('video');
  video.playsInline = true;
  video.muted = true;
  video.srcObject = stream;

  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    for (const track of stream.getTracks()) track.stop();
    video.srcObject = null;
    landmarker?.close();
    landmarker = null;
  };

  try {
    await video.play();

    // The dynamic import is the payload boundary: MediaPipe's JS is its own chunk,
    // fetched here and never on a cold load. The model and WASM come from /face/.
    const vision = await import('@mediapipe/tasks-vision');
    const fileset = await vision.FilesetResolver.forVisionTasks(WASM_BASE);
    landmarker = (await vision.FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
      runningMode: 'VIDEO',
      outputFaceBlendshapes: true,
      numFaces: 1,
    })) as unknown as Landmarker;
  } catch (error) {
    stop();
    throw error;
  }

  let target: ExpressionValues = NEUTRAL_EXPRESSION;
  const durations: number[] = [];
  const detectionTimes: number[] = [];

  const detect = (): void => {
    if (stopped || landmarker === null) return;
    const startedAt = performance.now();
    let result: LandmarkerResult;
    try {
      result = landmarker.detectForVideo(video, startedAt);
    } catch {
      // A single failed inference (tab backgrounded mid-frame, GPU context lost) is a
      // skipped tick, not a torn-down feature.
      schedule();
      return;
    }
    const elapsed = performance.now() - startedAt;
    durations.push(elapsed);
    if (durations.length > STAT_WINDOW) durations.shift();
    detectionTimes.push(startedAt);
    if (detectionTimes.length > STAT_WINDOW) detectionTimes.shift();

    const categories = result.faceBlendshapes?.[0]?.categories;
    if (categories !== undefined) {
      const scores = new Map<string, number>();
      for (const category of categories) scores.set(category.categoryName, category.score);
      target = mapBlendshapes(scores);
    }
    // No face in frame: hold the last pose rather than snapping to neutral — a covered
    // camera should read as a still face, not a face popping between extremes.
    schedule();
  };

  const schedule = (): void => {
    if (stopped) return;
    // `requestVideoFrameCallback` fires per camera frame (already capped at 15 fps by the
    // constraint); the timeout floor covers browsers without it and cameras that ignore
    // the frameRate hint. Never driven from the render loop.
    if ('requestVideoFrameCallback' in video) {
      const requestFrame = video.requestVideoFrameCallback.bind(video);
      setTimeout(() => {
        if (stopped) return;
        requestFrame(() => detect());
      }, MIN_DETECT_INTERVAL_MS);
    } else {
      setTimeout(detect, MIN_DETECT_INTERVAL_MS);
    }
  };
  schedule();

  return {
    get target(): ExpressionValues {
      return target;
    },
    get stats(): FaceTrackerStats {
      const sorted = [...durations].sort((a, b) => a - b);
      const first = detectionTimes[0];
      const last = detectionTimes[detectionTimes.length - 1];
      const spanS =
        first !== undefined && last !== undefined && detectionTimes.length > 1
          ? (last - first) / 1000
          : 0;
      return {
        medianMs: percentile(sorted, 0.5),
        p95Ms: percentile(sorted, 0.95),
        rateHz: spanS > 0 ? (detectionTimes.length - 1) / spanS : 0,
      };
    },
    stop,
  };
}

/**
 * The declined-camera face (goal 02 Step 6): a randomised blink every 3–7 seconds and a
 * slow gaze drift, so a player who said no still has an avatar that reads as alive.
 * Driven through the same channel shape as the tracker — one code path for faces.
 */
export function createIdleFace(): { sample(nowMs: number): ExpressionValues } {
  let nextBlinkAtMs = 3000 + Math.random() * 4000;
  let blinkStartedAtMs = Number.NEGATIVE_INFINITY;
  let driftSeed = Math.random() * 1000;

  return {
    sample(nowMs: number): ExpressionValues {
      if (nowMs >= nextBlinkAtMs) {
        blinkStartedAtMs = nowMs;
        nextBlinkAtMs = nowMs + 3000 + Math.random() * 4000;
        driftSeed = Math.random() * 1000;
      }
      // A blink is ~150 ms: down fast, up slower. The triangle is close enough.
      const blinkPhase = (nowMs - blinkStartedAtMs) / 150;
      const blink = blinkPhase < 1 ? 1 - Math.abs(blinkPhase * 2 - 1) : 0;
      return {
        ...NEUTRAL_EXPRESSION,
        blink,
        lookX: 0.25 * Math.sin(nowMs / 4700 + driftSeed),
        lookY: 0.12 * Math.sin(nowMs / 6100 + driftSeed * 2),
      };
    },
  };
}
