import { CONTRACT_VERSION } from '@upstart/shared';

/**
 * The multiplayer protocol: the binary snapshot codec and the interpolation buffer.
 *
 * Both halves are derived from `NET_SNAPSHOT_LAYOUT` in `@upstart/shared` rather than
 * from hand-written offsets, so the encoder, the decoder and the contract cannot drift
 * apart. Never JSON on this path — the control channel (`join`, `ack`, `roster`, `leave`)
 * rides the same socket as WebSocket *text* frames and lives in `@upstart/shared`'s
 * `net-control.ts`, because WebSocket distinguishes text from binary natively and that is
 * cheaper than an envelope byte on every snapshot.
 *
 * Nothing here imports `three`. The codec is arithmetic over a `DataView` and the
 * interpolation buffer is arithmetic over numbers — including a hand-written slerp — which
 * is what lets Node test the whole package without a GPU, a socket or a clock. Time is
 * always a parameter, never read from the environment.
 *
 * Instance id is a parameter from day one even though the alpha ships exactly one instance.
 *
 * `connectRelay` is the one part of this package that touches the environment — a native
 * `WebSocket` and `performance.now()`, both of which Node has too, which is how two clients
 * are tested headlessly against a real relay from `server/`.
 */
export const PACKAGE_INFO = Object.freeze({
  name: '@upstart/net',
  role: 'Multiplayer protocol — binary codec and interpolation',
  contractVersion: CONTRACT_VERSION,
});

export {
  NET_FRAME_HEADER_BYTES,
  decodeInstanceFrame,
  decodeSnapshot,
  encodeInstanceFrame,
  encodeSnapshot,
} from './codec.js';

export {
  NET_SAMPLE_RETENTION_MS,
  createInterpolationBuffer,
  slerpQuaternion,
} from './interpolation.js';
export type {
  InterpolatedTransform,
  InterpolationBuffer,
  InterpolationOptions,
} from './interpolation.js';

export { createQuietSender } from './quiet.js';
export type { QuietSender, QuietSenderOptions } from './quiet.js';

export { decodeExpressionFrame, encodeExpressionFrame, expressionChanged } from './expression.js';

export {
  CLOCK_SYNC_PING_INTERVAL_MS,
  CLOCK_SYNC_SLEW_MS_PER_S,
  CLOCK_SYNC_WINDOW,
  createClockSync,
} from './clock-sync.js';
export type { ClockSync, ClockSyncSample } from './clock-sync.js';

export { RelayRefusal, connectRelay } from './client.js';
export type {
  ExpressionListener,
  FriendsOptions,
  GameEventListener,
  LeaveListener,
  LocalPlayerSnapshot,
  RelayClient,
  RelayConnectOptions,
  RelayErrorListener,
  RemotePlayerTransform,
  RosterListener,
  SnapshotListener,
  VoiceSignalListener,
} from './client.js';
