/**
 * Voice signalling: the only part of voice chat that touches our server.
 *
 * Voice audio is WebRTC peer-to-peer — DTLS-SRTP encrypted between browsers, never
 * through the relay (goals/avatars/03). What the relay carries is the negotiation: SDP
 * offers, answers and ICE candidates, as text control messages on the socket that
 * already exists, addressed by `PlayerId`. The relay forwards them and never parses the
 * payload — it has no reason to understand SDP, and not understanding it is what keeps
 * the relay unable to listen.
 *
 * `NET_SCHEMA_VERSION` stays 1: text control messages are additive, exactly as the
 * join/roster messages were (net-control.ts).
 *
 * ## Glare
 *
 * Both peers offering at once is real. The tiebreak is stateless: **the lower `PlayerId`
 * is always the offerer.** Ids are relay-assigned and unique within an instance, so the
 * rule needs no negotiation about who negotiates.
 */

import { isNonEmptyString, isNonNegativeInteger, isRecord } from './internal/guards.js';
import type { PlayerId } from './net.js';

export const VOICE_SIGNAL_TYPES = ['voice-offer', 'voice-answer', 'voice-ice'] as const;
export type VoiceSignalType = (typeof VOICE_SIGNAL_TYPES)[number];

/**
 * An SDP offer/answer is typically 2–4 KB; an ICE candidate line under 200 bytes. 8 KB
 * bounds what one anonymous socket can make the relay copy to another player. The relay
 * enforces this cap; the payload is otherwise opaque to it.
 */
export const NET_VOICE_MAX_PAYLOAD_BYTES = 8192;

/**
 * Both directions. C → S: `from` must be the sender's own id — the relay verifies it
 * against the socket and drops forgeries, because an offer that appears to come from
 * someone else is the impersonation attack on this channel. S → C: forwarded verbatim.
 */
export interface VoiceSignalMessage {
  readonly type: VoiceSignalType;
  readonly from: PlayerId;
  readonly to: PlayerId;
  /** JSON the two peers agreed on (an `RTCSessionDescriptionInit` or `RTCIceCandidateInit`). */
  readonly payload: string;
}

export function isVoiceSignalMessage(value: unknown): value is VoiceSignalMessage {
  if (!isRecord(value)) return false;
  const from = value['from'];
  const to = value['to'];
  const payload = value['payload'];
  return (
    typeof value['type'] === 'string' &&
    (VOICE_SIGNAL_TYPES as readonly string[]).includes(value['type']) &&
    isNonNegativeInteger(from) &&
    from <= 0xffff &&
    isNonNegativeInteger(to) &&
    to <= 0xffff &&
    isNonEmptyString(payload) &&
    payload.length <= NET_VOICE_MAX_PAYLOAD_BYTES
  );
}

// ---------------------------------------------------------------------------
// The mesh policy constants (goal 03 Step 4)
// ---------------------------------------------------------------------------

/** Connect to a peer that comes within this range. You hear your corner, not Twin Peaks. */
export const VOICE_CONNECT_RADIUS_M = 30;

/**
 * Stay connected until the peer passes this range — a hysteresis band, because a single
 * threshold flickers whenever two players stand on it, and here flickering means
 * renegotiating a peer connection several times a second.
 */
export const VOICE_DISCONNECT_RADIUS_M = 40;

/**
 * The practical ceiling of a browser peer-to-peer mesh is about 8 uplinks
 * (goals/avatars/README, voice decision record). `NET_INSTANCE_CAP` is 30, so proximity
 * plus this cap is what makes a mesh survive a full instance.
 */
export const VOICE_MAX_PEERS = 8;

/** Opus mono at this rate is comfortably better than a phone call. */
export const VOICE_MAX_BITRATE_BPS = 32000;
