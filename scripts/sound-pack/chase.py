#!/usr/bin/env python3
"""Composes the music of being wanted: four layers that play together, one more for every star.

    python3 scripts/sound-pack/chase.py [folder for the four mixes as WAV]

Writes content/sounds/chase/layer-1.mp3 to layer-4.mp3. Nothing in it is a recording: every drum
and every note is worked out below, so it belongs to the game like the code does. All four are
the same 24 bars, cut on the same sample, and go round without a seam because everything that
rings on past the end is laid over the beginning. Needs ffmpeg, numpy and scipy.
"""

import os
import sys

import numpy as np
from scipy.signal import butter, sosfilt

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build import RATE, WRAP_S, write  # noqa: E402
from made import decay, noise, seconds, through, tone  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "content", "sounds", "chase")
BPM = 150
BARS = 24
STEP = int(round(RATE * 60 / BPM / 4))
LENGTH = STEP * 16 * BARS
#: The low E of a bass guitar.
LOW_E = 41.2
KBPS = 64

#: Semitones over E, bar by bar. Eight bars on the run, eight up the hill, eight round the corner.
ROOTS = [0, 0, 0, 0, 3, 3, 0, 0] + [8, 8, 10, 10, 0, 0, 3, 1] + [5, 5, 8, 8, 1, 1, 10, 11]
IS_MINOR = {0: True, 3: False, 8: False, 10: False, 1: False, 5: True, 11: False}


def hz_of(semitones, octave=0):
    return LOW_E * 2 ** (octave + semitones / 12)


class Track:
    """A loop that things are laid on. What runs over the end comes out at the beginning."""

    def __init__(self):
        self.x = np.zeros(LENGTH)

    def lay(self, step, sound, gain=1.0):
        at = int(step * STEP) % LENGTH
        for start in range(0, len(sound), LENGTH):
            part = sound[start : start + LENGTH]
            first = part[: LENGTH - at]
            self.x[at : at + len(first)] += first * gain
            self.x[: len(part) - len(first)] += part[len(first) :] * gain

    def passed(self, kind, hz, order=2):
        """Filtered as a loop: once round to settle, and the second time counts."""
        twice = np.concatenate([self.x, self.x])
        return sosfilt(butter(order, hz, kind, fs=RATE, output="sos"), twice)[LENGTH:]


def hall(x, tail_s, amount, seed, dark=3500):
    t = seconds(tail_s)
    tail = through(noise(tail_s, seed) * np.exp(-t / (tail_s / 5.5)), "band", (250, dark))
    padded = np.zeros(LENGTH)
    padded[: len(tail)] = tail
    wet = np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(padded), LENGTH)
    return x + wet * amount * np.sqrt((x * x).mean()) / max(np.sqrt((wet * wet).mean()), 1e-9)


# ---- instruments ---------------------------------------------------------------


def saw(hz, length_s, detune=(0.0,), seed=0):
    """Out of its overtones, so nothing folds back down from the top."""
    t = seconds(length_s)
    rng = np.random.default_rng(seed)
    out = np.zeros(len(t))
    for cents in detune:
        f = hz * 2 ** (cents / 1200)
        phase = rng.uniform(0, 2 * np.pi)
        for k in range(1, int(min(40, 11000 / f)) + 1):
            out += np.sin(k * (2 * np.pi * f * t + phase)) / k
    return out / len(detune)


def kick():
    t = seconds(0.3)
    body = tone(47 + 130 * np.exp(-t / 0.022)) * decay(t, 0.1, 0.001)
    click = through(noise(0.3, 5), "band", (1500, 6000)) * decay(t, 0.004, 0.0004)
    return np.tanh(2.0 * body) * 0.9 + click * 0.5


def snare(seed=6):
    t = seconds(0.28)
    shell = tone(185 + 60 * np.exp(-t / 0.01)) * decay(t, 0.05) + 0.5 * tone(np.full(len(t), 331.0)) * decay(t, 0.03)
    wires = through(noise(0.28, seed), "band", (1400, 9000)) * decay(t, 0.075, 0.001)
    return np.tanh(1.6 * (shell * 0.8 + wires * 1.3))


def clap():
    t = seconds(0.25)
    x = through(noise(0.25, 7), "band", (900, 5200))
    shape = sum(np.where(t >= at, np.exp(-(t - at) / 0.006), 0) for at in (0, 0.011, 0.021))
    return x * (shape * 0.7 + np.where(t > 0.028, np.exp(-(t - 0.028) / 0.05), 0))


def hat(tau_s, seed):
    t = seconds(min(0.4, tau_s * 7))
    metal = sum(np.sign(np.sin(2 * np.pi * f * t)) for f in (3170, 4210, 5330, 6470, 7910))
    return through(noise(len(t) / RATE + 0.001, seed)[: len(t)] + 0.12 * metal, "high", 7000) * decay(t, tau_s, 0.0008)


def tom(hz):
    t = seconds(0.4)
    return np.tanh(1.8 * tone(hz * (1 + 0.7 * np.exp(-t / 0.03))) * decay(t, 0.12)) + 0.15 * noise(0.4, 9)[: len(t)] * decay(t, 0.01)


def crash(seed):
    t = seconds(2.4)
    return through(noise(2.4, seed), "high", 3600) * decay(t, 0.6, 0.002)


def bass_note(semitones, length_s, accent):
    t = seconds(length_s + 0.03)
    raw = saw(hz_of(semitones, 1), length_s + 0.03, (-6, 6), 11)
    close, wide = through(raw, "low", 620), through(raw, "low", 3400 if accent else 2000)
    pluck = np.exp(-t / 0.075)
    x = close * (1 - pluck) + wide * pluck + 0.9 * np.sin(2 * np.pi * hz_of(semitones) * t)
    gate = np.minimum(1, t / 0.003) * np.clip((length_s + 0.02 - t) / 0.02, 0, 1)
    return np.tanh(1.7 * x) * gate


def pluck_note(semitones, octave, seed):
    t = seconds(0.22)
    raw = saw(hz_of(semitones, octave), 0.22, (-9, 0, 9), seed)
    return (through(raw, "low", 3600) * np.exp(-t / 0.03) + through(raw, "low", 1100)) * decay(t, 0.06)


def brass(notes, length_s, seed):
    t = seconds(length_s + 0.12)
    out = sum(saw(hz_of(n, 2), length_s + 0.12, (-11, -4, 5, 12), seed + i) for i, n in enumerate(notes))
    swell = np.minimum(1, t / 0.018) * np.where(t < length_s, 1, np.exp(-(t - length_s) / 0.03))
    bright = np.exp(-t / 0.12)
    return np.tanh(0.9 * (through(out, "low", 3400) * bright + through(out, "low", 1400) * (1 - bright))) * swell


def chug(semitones, length_s, is_muted, seed):
    """A power chord through a small loud amplifier."""
    t = seconds(length_s)
    strings = sum(saw(hz_of(semitones + n, 1), length_s, (-5, 5), seed + n) for n in (0, 7, 12))
    driven = np.tanh(6 * through(strings, "high", 110))
    cab = through(through(driven, "low", 1100 if is_muted else 3300, 3), "high", 130)
    shape = np.exp(-t / 0.045) if is_muted else np.exp(-t / 0.7)
    return cab * np.minimum(1, t / 0.002) * shape * np.clip((length_s - t) / 0.01, 0, 1)


# ---- the piece -----------------------------------------------------------------

E = None
RIFFS = (
    (0, E, 0, 0, 12, E, 0, E, 3, E, 0, 0, 6, E, 5, E),
    (0, E, 0, 0, 12, E, 0, E, 3, E, 5, E, 6, 5, 3, E),
    (0, 0, E, 0, 12, 0, E, 10, E, 0, 7, E, 5, 3, 0, E),
)


def third(root):
    return 3 if IS_MINOR[root] else 4


def rhythm():
    """One star: the drums walk fast and the bass does not stop."""
    drums, bass = Track(), Track()
    k, rim = kick(), tom(420)[: int(0.06 * RATE)]
    closed, loose = hat(0.016, 21), hat(0.045, 22)
    for bar in range(BARS):
        at = bar * 16
        is_turn = bar % 8 == 7
        for step in (0, 4, 8, 12) + ((14,) if bar % 2 else (7,)) + ((10, 15) if is_turn else ()):
            drums.lay(at + step, k, 1.0 if step % 4 == 0 else 0.7)
        for step in range(16):
            drums.lay(at + step, loose if step % 4 == 2 else closed, (0.75, 0.3, 0.95, 0.45)[step % 4])
        for step in (3, 6, 11):
            drums.lay(at + step, rim, 0.24)
        riff = RIFFS[2 if bar >= 16 else bar % 2]
        for step, note in enumerate(riff):
            if note is None:
                continue
            is_long = step + 1 < 16 and riff[step + 1] is None
            length_s = STEP * (1.7 if is_long else 0.85) / RATE
            root = ROOTS[bar] if ROOTS[bar] < 8 else ROOTS[bar] - 12
            # The riff's blue notes belong over E. Over the other chords it leans on the octave.
            tune = note if ROOTS[bar] == 0 or note in (0, 12, 7) else {3: third(ROOTS[bar]), 6: 7, 5: 12, 10: 12}[note]
            bass.lay(at + step, bass_note(root + tune, length_s, step % 4 == 0), 0.62)
    return hall(drums.x, 0.35, 0.1, 31), bass.x


def drive():
    """Two: a snare to run to, and a line of sixteenths over it."""
    drums, line = Track(), Track()
    s, c, open_hat = snare(), clap(), hat(0.11, 23)
    for bar in range(BARS):
        at = bar * 16
        for step in (4, 12):
            drums.lay(at + step, s, 0.75)
            drums.lay(at + step, c, 0.4)
        for step, gain in ((7, 0.16), (9, 0.22), (15, 0.18)):
            drums.lay(at + step, s, gain)
        if bar % 4 == 3:
            for i, step in enumerate((13, 14, 15)):
                drums.lay(at + step, s, 0.3 + i * 0.13)
        for step in (2, 6, 10, 14):
            drums.lay(at + step, open_hat, 0.26)
        root = ROOTS[bar]
        chord = (0, 7, 12, 12 + third(root), 19, 12 + third(root), 12, 7)
        for step in range(16):
            note = root + chord[(step * (3 if bar % 2 else 1)) % 8]
            line.lay(at + step, pluck_note(note, 2, 40 + step), 0.34 if step % 4 == 0 else 0.24)
    return hall(drums.x, 0.5, 0.18, 32), hall(line.x, 0.9, 0.3, 33)


#: Where the lead goes: the step, how long, and the note two octaves over E. It never jumps.
LEAD = (
    (0, 12, 12), (12, 4, 15), (16, 14, 18), (30, 2, 17), (32, 12, 15), (44, 4, 12), (48, 16, 10),
    (64, 12, 15), (76, 4, 19), (80, 12, 22), (92, 4, 19), (96, 14, 18), (110, 2, 17), (112, 16, 12),
    (128, 14, 20), (142, 2, 19), (144, 16, 15), (160, 14, 22), (174, 2, 20), (176, 16, 17),
    (192, 8, 24), (200, 8, 22), (208, 8, 19), (216, 8, 18), (224, 12, 19), (236, 4, 15), (240, 16, 13),
)


def alarm():
    """Three: the siren itself, sung by a synthesiser, and brass that answers it."""
    goal = np.zeros(LENGTH)
    loud = np.zeros(LENGTH)
    for step, length, note in LEAD:
        a, b = step * STEP, (step + length) * STEP
        goal[a:b] = note
        loud[a:b] = 1
        loud[max(a, b - int(0.03 * RATE)) : b] = 0.35
    goal[256 * STEP :] = goal[256 * STEP - 1]
    # A hand on a slide: always late, always arriving.
    slide = np.exp(-seconds(0.6) / 0.055)
    slide /= slide.sum()
    pitch = np.convolve(np.concatenate([np.full(len(slide), goal[0]), goal]), slide)[len(slide) : len(slide) + LENGTH]
    swell = np.convolve(loud, np.ones(400) / 400, "same")
    t = np.arange(LENGTH) / RATE
    hz = hz_of(pitch, 2) * 2 ** (0.35 / 12 * np.sin(2 * np.pi * 5.6 * t))
    phase = 2 * np.pi * np.cumsum(hz) / RATE
    voice = sum(np.sin(k * phase * d) / k * (0.8 if k % 2 else 0.5) for k in range(1, 9) for d in (1, 1.004))
    lead = Track()
    lead.x = np.tanh(1.1 * voice) * swell
    sung = Track()
    sung.x = lead.passed("low", 3000)
    # Round the corner it falls silent, and a real wail comes up from below instead.
    bend = seconds(STEP * 16 * 4 / RATE)
    wail = 0.5 - 0.5 * np.cos(2 * np.pi * bend / (STEP * 32 / RATE))
    rising = np.tanh(2 * tone(hz_of(12, 2) * 2 ** (wail * 0.95))) * np.minimum(1, bend / 1.5)
    sung.lay(256, through(rising, "low", 2400), 0.5)
    sung.lay(320, through(rising * np.linspace(1, 1.3, len(rising)), "low", 3000), 0.5)

    horns = Track()
    for bar in range(BARS):
        root = ROOTS[bar]
        notes = (root, root + third(root), root + 7, root + 12)
        hits = ((0, 1.6), (3, 0.9), (6, 1.6)) if bar % 2 == 0 else ((10, 0.9), (12, 0.9), (14, 1.6))
        for step, length in hits:
            horns.lay(bar * 16 + step, brass(notes, length * STEP / RATE, 60 + bar), 0.34)
    drums = Track()
    toms = [tom(hz) for hz in (190, 150, 118, 92)]
    for bar in range(3, BARS, 4):
        for i, step in enumerate((8, 9, 10, 11, 12, 13, 14, 15)):
            drums.lay(bar * 16 + step, toms[i // 2], 0.5 + 0.03 * i)
    return hall(sung.x, 1.3, 0.42, 34), hall(horns.x, 0.8, 0.25, 35), drums.x


def panic():
    """Four: no gaps left. Guitars, twice the kicks, and two notes that will not agree."""
    guitar, drums, high = Track(), Track(), Track()
    k, ride = kick(), hat(0.2, 24)
    for bar in range(BARS):
        at = bar * 16
        root = ROOTS[bar] if ROOTS[bar] < 8 else ROOTS[bar] - 12
        for step in range(16):
            is_open = step in ((0, 6, 12) if bar % 2 == 0 else (0, 3, 6, 10))
            length_s = STEP * (2.6 if is_open else 0.95) / RATE
            guitar.lay(at + step, chug(root, length_s, not is_open, 80 + step), 0.5 if is_open else 0.34)
        for step in (1, 2, 5, 6, 9, 11, 13) if bar % 4 == 3 else (2, 6, 10, 11):
            drums.lay(at + step, k, 0.5)
        for step in range(0, 16, 2):
            drums.lay(at + step, ride, 0.24 if step % 4 else 0.34)
        if bar % 4 == 0:
            drums.lay(at, crash(90 + bar), 0.42)
        tense = (24, 25) if IS_MINOR[ROOTS[bar]] else (24, 23)
        for step in range(0, 16, 2):
            note = ROOTS[bar] % 12 + tense[(step // 2) % 2]
            t = seconds(STEP * 2 / RATE)
            shiver = 0.6 + 0.4 * np.sin(2 * np.pi * 20 * t)
            tremolo = through(saw(hz_of(note, 2), STEP * 2 / RATE, (-8, 8), bar), "band", (700, 6000))
            high.lay(at + step, tremolo * shiver * np.minimum(1, t / 0.008) * np.clip((t[-1] - t) / 0.01, 0, 1), 0.2)
    up = seconds(STEP * 32 / RATE)
    riser = noise(len(up) / RATE + 0.001, 97)[: len(up)] * (up / up[-1]) ** 2.5
    for bar in (6, 14, 22):
        drums.lay(bar * 16, through(riser, "band", (1500, 9000)), 0.35)
    return guitar.passed("high", 95), drums.x, hall(high.x, 0.9, 0.35, 36)


def ducked(x, depth):
    """Makes room for the kick, which is what makes the rest of it breathe."""
    beat = np.arange(LENGTH) % (STEP * 4) / RATE
    return x * (1 - depth * np.exp(-beat / 0.06))


def rms_db(x):
    return 20 * np.log10(np.sqrt((x * x).mean()) + 1e-12)


def at_db(x, db):
    return x * 10 ** ((db - rms_db(x)) / 20)


def main():
    drums1, bass = rhythm()
    drums2, line = drive()
    lead, horns, toms = alarm()
    guitar, drums4, high = panic()
    layers = [
        at_db(drums1, -23) + ducked(at_db(bass, -23.5), 0.55),
        at_db(drums2, -25) + ducked(at_db(line, -28), 0.4),
        ducked(at_db(lead, -26.5) + at_db(horns, -27), 0.35) + at_db(toms, -32),
        ducked(at_db(guitar, -26), 0.4) + at_db(drums4, -26.5) + ducked(at_db(high, -32), 0.3),
    ]
    os.makedirs(OUT, exist_ok=True)
    wrap = int(WRAP_S * RATE)
    mix = np.zeros(LENGTH)
    for number, layer in enumerate(layers, 1):
        mix += layer
        # One level for all of them, or they would no longer add up to what was mixed.
        around = np.concatenate([layer[-wrap:], layer, layer[:wrap]]) * 1.35
        path = os.path.join(OUT, f"layer-{number}.mp3")
        write(np.clip(around, -0.98, 0.98), path, KBPS)
        print(f"{number}: layer {rms_db(layer):.1f} dB, with those below {rms_db(mix):.1f} dB, "
              f"peak {np.abs(mix).max():.2f}, {os.path.getsize(path) / 1e6:.2f} MB")
        if len(sys.argv) > 1:
            from scipy.io import wavfile

            loud = mix / max(1, np.abs(mix).max())
            wavfile.write(os.path.join(sys.argv[1], f"crime-mix-{number}.wav"), RATE, (loud * 32000).astype(np.int16))


if __name__ == "__main__":
    main()
