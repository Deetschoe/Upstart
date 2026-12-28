#!/usr/bin/env python3
"""Cuts loops for the chase out of tracks you own: local/wanted/star-1.mp3 to star-4.mp3.

    python3 scripts/sound-pack/music.py

Writes local/wanted-music/star-1.mp3 to star-4.mp3, which the development server gives to the game
in place of the music chase.py composes. The whole folder is out of git, and `pnpm build:static`
leaves it out as well: only `pnpm build:static:own-music` puts it in, and that is for whoever may
publish the tracks. Each loop is a whole number of bars, starts on a beat where the track is loud,
and ends where the next beat sounds like the first. Needs ffmpeg, numpy and scipy.
"""

import os
import re
import subprocess
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from build import RATE, WRAP_S  # noqa: E402

LOCAL = os.path.join(HERE, "..", "..", "local")
SHORTEST_S, LONGEST_S = 60, 88
LUFS = -16.0
KBPS = 80
#: Both ends of the seam at once, for this long.
SEAM_S = 0.09
HOP = 320


def decode(path):
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", path, "-ac", "2", "-ar", str(RATE), "-f", "f32le", "-"],
        check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(np.float64)


def picture(mono):
    """A coarse spectrogram: how loud each of 40 bands is, a hundred times a second."""
    size = 2048
    window = np.hanning(size)
    count = (len(mono) - size) // HOP
    edges = np.geomspace(3, size // 2, 41).astype(int)
    out = np.zeros((count, 40))
    for i in range(count):
        power = np.abs(np.fft.rfft(mono[i * HOP : i * HOP + size] * window)) ** 2
        out[i] = np.add.reduceat(power, edges[:-1])
    return np.log(out + 1e-3)


def beat_frames(onset):
    """The beat, in frames and to a fraction of one."""
    x = onset - onset.mean()
    size = 1 << int(np.ceil(np.log2(len(x) * 2)))
    ac = np.fft.irfft(np.abs(np.fft.rfft(x, size)) ** 2)[: len(x)]
    second = RATE / HOP
    lags = np.arange(second * 60 / 190, second * 60 / 85, 0.02)
    at = np.arange(len(ac))
    # Over many bars, because a loop of a hundred beats is off by a hundred times the error.
    score = sum(np.interp(lags * k, at, ac) for k in (1, 2, 4, 8, 16, 32, 64))
    return lags[int(np.argmax(score))]


def best_loop(pixels, beat):
    second = RATE / HOP
    level = np.exp(pixels).sum(axis=1)
    onset = np.maximum(0, np.diff(pixels, axis=0)).sum(axis=1)
    span = int(4 * second)
    loud = np.convolve(np.log(level), np.ones(int(20 * second)) / int(20 * second), "valid")
    floor = np.percentile(loud, 60)
    best = (-np.inf, 0, 0)
    # On a beat: the strongest one within half a beat of each step along the track.
    for step in range(int((len(pixels) - SHORTEST_S * second) / beat / 4)):
        near = int(step * 4 * beat)
        start = near + int(np.argmax(onset[near : near + int(4 * beat)]))
        if start >= len(loud) or loud[start] < floor:
            continue
        for bars in range(int(SHORTEST_S * second / beat / 4), int(LONGEST_S * second / beat / 4) + 1):
            if bars % 4:
                continue
            for shift in (-1, 0, 1):
                end = start + int(round(bars * 4 * beat)) + shift
                if end + span >= len(pixels):
                    break
                a, b = pixels[start : start + span], pixels[end : end + span]
                likeness = np.corrcoef(a.ravel(), b.ravel())[0, 1]
                quiet = np.percentile(np.log(level[start:end]), 15)
                score = likeness + 0.12 * (loud[start] - floor) + 0.03 * quiet
                if score > best[0]:
                    best = (score, start, end, likeness)
    return best


def line_up(x, start, end):
    """To the sample: the two ends are slid over each other until they agree."""
    n, reach = int(0.05 * RATE), HOP * 2
    head = x[start : start + n].mean(axis=1)
    tail = x[end - reach : end + n + reach].mean(axis=1)
    return end - reach + int(np.argmax(np.correlate(tail, head, "valid")))


def loudness(path):
    said = subprocess.run(["ffmpeg", "-i", path, "-af", "ebur128", "-f", "null", "-"],
                          capture_output=True, text=True).stderr
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", said)[-1])


def write(x, path):
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "-",
         "-map_metadata", "-1", "-id3v2_version", "0", "-write_id3v1", "0",
         "-codec:a", "libmp3lame", "-joint_stereo", "1", "-b:a", f"{KBPS}k", path],
        check=True, input=x.astype(np.float32).tobytes())


def main():
    out = os.path.join(LOCAL, "wanted-music")
    os.makedirs(out, exist_ok=True)
    for star in range(1, 5):
        x = decode(os.path.join(LOCAL, "wanted", f"star-{star}.mp3"))
        pixels = picture(x.mean(axis=1))
        beat = beat_frames(np.maximum(0, np.diff(pixels, axis=0)).sum(axis=1))
        _, first, last, likeness = best_loop(pixels, beat)
        # A hair early, so that the first drum is whole.
        start = max(0, first * HOP - int(0.02 * RATE))
        end = line_up(x, start, last * HOP - int(0.02 * RATE))
        seam = int(SEAM_S * RATE)
        ramp = np.linspace(0, 1, seam)[:, None]
        body = x[start:end].copy()
        body[:seam] = body[:seam] * np.sqrt(ramp) + x[end : end + seam] * np.sqrt(1 - ramp)
        wrap = int(WRAP_S * RATE)
        path = os.path.join(out, f"star-{star}.mp3")
        gain = 1.0
        for _ in range(2):
            loud = np.tanh(body * gain / 0.95) * 0.95 if np.abs(body).max() * gain > 0.95 else body * gain
            write(np.concatenate([loud[-wrap:], loud, loud[:wrap]]), path)
            gain *= 10 ** ((LUFS - loudness(path)) / 20)
        print(f"star {star}: {60 * RATE / HOP / beat:.1f} beats a minute, from {start / RATE:.1f} s, "
              f"{(end - start) / RATE:.1f} s long, ends alike {likeness:.2f}, {loudness(path):.1f} LUFS, "
              f"{os.path.getsize(path) / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
