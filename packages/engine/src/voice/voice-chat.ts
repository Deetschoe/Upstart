/**
 * Proximity voice: one `RTCPeerConnection` per nearby player, spatialised.
 *
 * The audio is peer-to-peer and DTLS-SRTP encrypted between browsers by construction —
 * the relay only ever carries the signalling envelopes (`net-voice.ts`). The mesh is
 * bounded by {@link desiredPeers}: you hear the people on your corner, not the people in
 * Twin Peaks, and no client ever holds more than eight connections.
 *
 * ## Glare
 *
 * Both sides run the same proximity policy, so both may decide to connect in the same
 * tick. The tiebreak is stateless: **the lower `PlayerId` creates the offer**; the
 * higher side creates its connection when the offer arrives, and offers itself only when
 * none came, which is how somebody who turns the microphone on later gets connected
 * ({@link isOursToOffer}). Acceptance counts as
 * "connected" for the hysteresis band, so the two sides' slightly different distance
 * estimates cannot flap a connection that one of them wanted.
 *
 * ## Push-to-talk
 *
 * Mute is `track.enabled = false`, never `track.stop()` — re-acquisition takes hundreds
 * of milliseconds and would clip the first syllable of every sentence. (This is the
 * deliberate opposite of the camera, which *is* stopped on toggle-off so the hardware
 * light goes out.) The track starts muted: open mic is an opt-in, not a default.
 */

import { AudioAnalyser, AudioListener, PositionalAudio } from 'three';
import type { Camera, Object3D } from 'three';

import type { LocalPosition, PlayerId, VoiceSignalMessage, VoiceSignalType } from '@upstart/shared';
import { VOICE_MAX_BITRATE_BPS } from '@upstart/shared';

import { desiredPeers, isOursToOffer } from './mesh.js';
import type { PeerCandidate } from './mesh.js';

/**
 * A public STUN server, overridable so a self-hosted `coturn` is a config change and not
 * a code edit (goal 03 Step 7).
 */
const DEFAULT_STUN_URL = 'stun:stun.l.google.com:19302';

/** Voice is conversational at 3 m and faint at 30 — the rolloff the ref distance sets up. */
const REF_DISTANCE_M = 3;

/** fftSize for the level analyser. 32 bins is plenty for "is this person talking". */
const ANALYSER_FFT_SIZE = 32;

/** Smoothing for the speaking level: fast attack, slower release, so syllables do not strobe. */
const LEVEL_ATTACK = 0.6;
const LEVEL_RELEASE = 0.08;

export interface VoiceChatOptions {
  readonly localPlayerId: PlayerId;
  /** The rendering camera. Voice owns the `AudioListener` it hangs there — the shell may
   * not import three, and nothing else in the engine needs one. */
  readonly camera: Camera;
  /** Local microphone stream from the consent panel. Its tracks start muted here. */
  readonly stream: MediaStream;
  /** Sends a signalling envelope through the relay. `from` is stamped by the client. */
  readonly sendSignal: (type: VoiceSignalType, to: PlayerId, payload: string) => void;
  /** Where a remote player's avatar hangs in the scene, or null while not visible. */
  readonly avatarRoot: (playerId: PlayerId) => Object3D | null;
  readonly stunUrl?: string;
}

export interface VoiceChatStats {
  readonly connected: number;
  readonly failed: number;
}

export interface VoiceChat {
  /** Feed every incoming `voice-*` message here. Unknown peers create connections. */
  handleSignal(message: VoiceSignalMessage): void;
  /** One policy tick: connect, drop, and (re)attach positional audio to avatars. */
  update(self: LocalPosition, candidates: readonly PeerCandidate[]): void;
  /** Push-to-talk. `true` while `V` is held (or open mic is on). */
  setTransmitting(on: boolean): void;
  readonly transmitting: boolean;
  /** Smoothed incoming level per peer, 0..1 — drives the speaking indicator and the mouth. */
  levels(): ReadonlyMap<PlayerId, number>;
  stats(): VoiceChatStats;
  dispose(): void;
}

interface Peer {
  readonly connection: RTCPeerConnection;
  /** ICE candidates that arrived before the remote description. Flushed after it lands. */
  pendingCandidates: RTCIceCandidateInit[];
  remoteDescribed: boolean;
  positional: PositionalAudio | null;
  analyser: AudioAnalyser | null;
  /**
   * The long-standing Chromium workaround: a `MediaStreamAudioSourceNode` is silent
   * unless the same stream is also attached to a live `<audio>` element. Muted, hidden,
   * held for the peer's lifetime.
   */
  keepAlive: HTMLAudioElement | null;
  level: number;
}

export function createVoiceChat(options: VoiceChatOptions): VoiceChat {
  const { localPlayerId, camera, stream, sendSignal, avatarRoot } = options;
  const listener = new AudioListener();
  camera.add(listener);
  const iceServers = [{ urls: options.stunUrl ?? DEFAULT_STUN_URL }];

  const peers = new Map<PlayerId, Peer>();
  const levelsView = new Map<PlayerId, number>();
  /** Since when somebody in range has been without a connection. */
  const wantedSinceMs = new Map<PlayerId, number>();
  let transmitting = false;
  let failed = 0;
  let disposed = false;

  for (const track of stream.getAudioTracks()) track.enabled = false;

  const teardown = (playerId: PlayerId): void => {
    const peer = peers.get(playerId);
    if (peer === undefined) return;
    peers.delete(playerId);
    levelsView.delete(playerId);
    peer.connection.close();
    if (peer.positional !== null) {
      peer.positional.parent?.remove(peer.positional);
      // Guarded: `disconnect` throws if the source was never connected.
      try {
        peer.positional.getOutput().disconnect();
      } catch {
        /* already disconnected */
      }
    }
    if (peer.keepAlive !== null) {
      peer.keepAlive.srcObject = null;
      peer.keepAlive.remove();
    }
  };

  const attachRemoteStream = (playerId: PlayerId, peer: Peer, remote: MediaStream): void => {
    const positional = new PositionalAudio(listener);
    positional.setRefDistance(REF_DISTANCE_M);
    positional.setMediaStreamSource(remote);
    peer.positional = positional;
    peer.analyser = new AudioAnalyser(positional, ANALYSER_FFT_SIZE);

    const keepAlive = document.createElement('audio');
    keepAlive.muted = true;
    keepAlive.autoplay = true;
    keepAlive.srcObject = remote;
    peer.keepAlive = keepAlive;

    const root = avatarRoot(playerId);
    if (root !== null) root.add(positional);
  };

  const createPeer = (playerId: PlayerId): Peer => {
    const connection = new RTCPeerConnection({ iceServers });
    const peer: Peer = {
      connection,
      pendingCandidates: [],
      remoteDescribed: false,
      positional: null,
      analyser: null,
      keepAlive: null,
      level: 0,
    };
    peers.set(playerId, peer);

    for (const track of stream.getAudioTracks()) {
      const sender = connection.addTrack(track, stream);
      // Opus mono at ~32 kbit/s. Applied per sender; a failure here degrades bitrate,
      // never the call, so it is fire-and-forget.
      const parameters = sender.getParameters();
      parameters.encodings = [{ maxBitrate: VOICE_MAX_BITRATE_BPS }];
      void sender.setParameters(parameters).catch(() => undefined);
    }

    connection.onicecandidate = (event): void => {
      if (event.candidate !== null) {
        sendSignal('voice-ice', playerId, JSON.stringify(event.candidate.toJSON()));
      }
    };

    connection.ontrack = (event): void => {
      const remote = event.streams[0] ?? new MediaStream([event.track]);
      attachRemoteStream(playerId, peer, remote);
    };

    connection.onconnectionstatechange = (): void => {
      // `disconnected` recovers on its own more often than not, so it is ignored;
      // `failed` is final for this connection. The proximity policy re-offers on a
      // later tick with a fresh connection, which is the retry.
      if (connection.connectionState === 'failed') {
        failed += 1;
        teardown(playerId);
      }
    };

    return peer;
  };

  const offerTo = (playerId: PlayerId): void => {
    const peer = createPeer(playerId);
    void peer.connection
      .createOffer()
      .then(async (offer) => {
        await peer.connection.setLocalDescription(offer);
        sendSignal('voice-offer', playerId, JSON.stringify(offer));
      })
      .catch(() => teardown(playerId));
  };

  const handleOffer = (from: PlayerId, description: RTCSessionDescriptionInit): void => {
    // A repeated offer replaces the connection — the remote side gave up on the old one.
    if (peers.has(from)) teardown(from);
    const peer = createPeer(from);
    void peer.connection
      .setRemoteDescription(description)
      .then(async () => {
        peer.remoteDescribed = true;
        for (const candidate of peer.pendingCandidates) {
          await peer.connection.addIceCandidate(candidate).catch(() => undefined);
        }
        peer.pendingCandidates = [];
        const answer = await peer.connection.createAnswer();
        await peer.connection.setLocalDescription(answer);
        sendSignal('voice-answer', from, JSON.stringify(answer));
      })
      .catch(() => teardown(from));
  };

  return {
    handleSignal(message: VoiceSignalMessage): void {
      if (disposed || message.to !== localPlayerId) return;
      let payload: unknown;
      try {
        payload = JSON.parse(message.payload);
      } catch {
        return;
      }
      if (typeof payload !== 'object' || payload === null) return;

      if (message.type === 'voice-offer') {
        handleOffer(message.from, payload as RTCSessionDescriptionInit);
        return;
      }
      const peer = peers.get(message.from);
      if (peer === undefined) return;
      if (message.type === 'voice-answer') {
        void peer.connection
          .setRemoteDescription(payload as RTCSessionDescriptionInit)
          .then(async () => {
            peer.remoteDescribed = true;
            for (const candidate of peer.pendingCandidates) {
              await peer.connection.addIceCandidate(candidate).catch(() => undefined);
            }
            peer.pendingCandidates = [];
          })
          .catch(() => teardown(message.from));
        return;
      }
      // voice-ice. Before the remote description lands, candidates are buffered — adding
      // one early throws and would cost the whole negotiation.
      const candidate = payload as RTCIceCandidateInit;
      if (peer.remoteDescribed) {
        void peer.connection.addIceCandidate(candidate).catch(() => undefined);
      } else {
        peer.pendingCandidates.push(candidate);
      }
    },

    update(self: LocalPosition, candidates: readonly PeerCandidate[]): void {
      if (disposed) return;
      const wanted = desiredPeers(self, candidates, new Set(peers.keys()));

      for (const playerId of [...peers.keys()]) {
        if (!wanted.has(playerId)) teardown(playerId);
      }
      const nowMs = performance.now();
      for (const playerId of wantedSinceMs.keys()) {
        if (!wanted.has(playerId) || peers.has(playerId)) wantedSinceMs.delete(playerId);
      }
      for (const playerId of wanted) {
        if (peers.has(playerId)) continue;
        const sinceMs = wantedSinceMs.get(playerId) ?? nowMs;
        wantedSinceMs.set(playerId, sinceMs);
        if (isOursToOffer(localPlayerId, playerId, nowMs - sinceMs)) offerTo(playerId);
      }

      for (const [playerId, peer] of peers) {
        // The avatar pool recycles roots, so the attachment is re-checked every tick
        // rather than trusted from the moment the track arrived.
        if (peer.positional !== null) {
          const root = avatarRoot(playerId);
          if (root !== null && peer.positional.parent !== root) root.add(peer.positional);
        }
        if (peer.analyser !== null) {
          const raw = peer.analyser.getAverageFrequency() / 128;
          const rate = raw > peer.level ? LEVEL_ATTACK : LEVEL_RELEASE;
          peer.level += (Math.min(1, raw) - peer.level) * rate;
          levelsView.set(playerId, peer.level);
        }
      }
    },

    setTransmitting(on: boolean): void {
      transmitting = on;
      for (const track of stream.getAudioTracks()) track.enabled = on;
    },

    get transmitting(): boolean {
      return transmitting;
    },

    levels(): ReadonlyMap<PlayerId, number> {
      return levelsView;
    },

    stats(): VoiceChatStats {
      return { connected: peers.size, failed };
    },

    dispose(): void {
      disposed = true;
      for (const playerId of [...peers.keys()]) teardown(playerId);
      listener.parent?.remove(listener);
      // The stream belongs to the consent panel, which owns stopping it; muting here is
      // the courteous default so a disposed session cannot keep transmitting.
      for (const track of stream.getAudioTracks()) track.enabled = false;
    },
  };
}
