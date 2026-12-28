#!/usr/bin/env python3
"""Turns somebody's own sound collection into the small files in content/sounds.

    python3 -I scripts/sound-pack/build.py <sound effects folder> <music packs folder> [cue ...]

The sources are only read. Each take is trimmed to where it starts and stops, made mono, filtered,
brought to one loudness, faded, and written as a small MP3 with no tags and a name of its own.
recipe.json says which file becomes what. Needs ffmpeg and numpy, and scipy for the few sounds that
made.py works out by itself instead. Those of library `P` are read from local/wanted, which git and
the public build leave out. With cues named, only those are looked for and written.
"""

import json
import os
import re
import subprocess
import sys
import unicodedata

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from made import MAKE  # noqa: E402

RATE = 32000
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "content", "sounds")
LOCAL = os.path.join(HERE, "..", "..", "local")
AUDIO = (".wav", ".mp3", ".m4a", ".aif")
#: Loudest tenth of a second of a one-shot, and the average of a loop. dBFS.
SHOT_DB, LOOP_DB, PEAK_DB = -16.0, -24.0, -2.0
#: How much of a loop is repeated at each end, so MP3 padding never lands on the seam.
WRAP_S = 0.1


def plain(name):
    """macOS puts a narrow space in the times it writes into file names."""
    return unicodedata.normalize("NFKC", name).strip().lower()


def index(folder):
    found = {}
    for at, folders, names in os.walk(folder):
        folders.sort()
        for name in sorted(names):
            stem, extension = os.path.splitext(name)
            if extension.lower() in AUDIO and not name.startswith("."):
                found.setdefault(plain(stem), os.path.join(at, name))
    return found


def decode(path, rate):
    # Read as if recorded at another rate, which moves pitch and length together.
    chain = f"asetrate=48000*{rate},aresample={RATE}" if rate != 1 else f"aresample={RATE}"
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-t", "100", "-i", path, "-ac", "1", "-ar", "48000",
         "-af", f"aresample=48000,{chain}", "-ar", str(RATE), "-f", "f32le", "-"],
        check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def band(x, low, high):
    """Gentle filter in the frequency domain, both slopes 12 dB an octave."""
    size = len(x) + RATE // 4
    f = np.fft.rfftfreq(size, 1 / RATE)
    shape = 1 / np.sqrt(1 + (low / np.maximum(f, 1e-3)) ** 4)
    if high:
        shape = shape / np.sqrt(1 + (f / high) ** 4)
    return np.fft.irfft(np.fft.rfft(x, size) * shape, size)[: len(x)]


def loudness(x, window_s):
    n = max(1, min(len(x), int(window_s * RATE)))
    power = np.convolve(x * x, np.ones(n) / n, "valid")
    return np.sqrt(power.max())


def trim(x, start_db, stop_db):
    n = int(0.005 * RATE)
    frames = np.abs(x[: len(x) // n * n]).reshape(-1, n).max(axis=1)
    loud = np.flatnonzero(frames > frames.max() * 10 ** (start_db / 20))
    tail = np.flatnonzero(frames > frames.max() * 10 ** (stop_db / 20))
    return x[max(0, loud[0] - 1) * n : (tail[-1] + 2) * n]


def shot(x, spec):
    # "sharp" starts on the hit itself, for sounds that must land with a foot, a fist or a key.
    x = trim(x, -14 if spec.get("sharp") else -34, -52)[: int(spec["maxS"] * RATE)]
    fade_in, fade_out = int(0.002 * RATE), int(min(0.25, 0.35 * len(x) / RATE) * RATE)
    x[:fade_in] *= np.linspace(0, 1, fade_in)
    x[len(x) - fade_out :] *= np.linspace(1, 0, fade_out) ** 2
    return level(x, SHOT_DB, loudness(x, 0.1))


def loop(x, spec):
    """Crosses the end over the beginning, then repeats a little of each at the other end."""
    x = trim(x, -40, -40)
    over = int(min(1.0, len(x) / RATE / 5) * RATE)
    body = min(int(spec["maxS"] * RATE), len(x) - over)
    x = x[: body + over]
    ramp = np.sqrt(np.linspace(0, 1, over))
    head = x[:over] * ramp + x[body : body + over] * ramp[::-1]
    x = np.concatenate([head, x[over:body]])
    x = level(x, LOOP_DB, np.sqrt((x * x).mean()))
    wrap = int(WRAP_S * RATE)
    return np.concatenate([x[-wrap:], x, x[:wrap]])


def level(x, target_db, measured):
    x = x * 10 ** (target_db / 20) / max(measured, 1e-6)
    peak = 10 ** (PEAK_DB / 20)
    # Rounds the top off a click instead of turning the whole sound down for it.
    knee = 0.6 * peak
    over = np.abs(x) > knee
    x[over] = np.sign(x[over]) * (knee + (peak - knee) * np.tanh((np.abs(x[over]) - knee) / (peak - knee)))
    return x


def write(x, path, kbps):
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
         "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact",
         "-id3v2_version", "0", "-write_id3v1", "0", "-codec:a", "libmp3lame", "-b:a", f"{kbps}k", path],
        check=True, input=x.astype(np.float32).tobytes())


def kebab(name):
    return re.sub(r"([A-Z])", r"-\1", name).lower()


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    roots = {"effects": sys.argv[1], "packs": sys.argv[2], "local": LOCAL}
    only = set(sys.argv[3:])
    with open(os.path.join(HERE, "recipe.json"), encoding="utf8") as file:
        recipe = json.load(file)
    libraries = recipe["libraries"]
    shelves = {}
    missing, used, seconds, size = [], {}, 0.0, 0
    os.makedirs(OUT, exist_ok=True)
    for cue, spec in recipe["cues"].items():
        for number, take in enumerate(spec["takes"], 1):
            if only and cue not in only:
                continue
            source, start, stop = (take, 0, None) if isinstance(take, str) else take
            key, name = source.split(":", 1)
            library = libraries[key]
            is_made = library["root"] == "made"
            if key not in shelves:
                shelves[key] = (
                    MAKE
                    if is_made
                    else index(os.path.join(roots[library["root"]], library["folder"]))
                )
            path = shelves[key].get(plain(library["prefix"] + name))
            if path is None:
                missing.append(f"{cue} {number}: {source}")
                continue
            if used.setdefault(source, cue) != cue:
                missing.append(f"{cue} {number}: {source} is already {used[source]}")
            x = path() if is_made else decode(path, spec.get("rate", 1))
            x = x[int(start * RATE) : None if stop is None else int(stop * RATE)].copy()
            looped = spec.get("loop", False)
            if len(x) == 0 or np.abs(x).max() < 1e-4:
                missing.append(f"{cue} {number}: {source} is silent there")
                continue
            x = band(x, 45, spec.get("lowpass"))
            x = loop(x, spec) if looped else shot(x, spec)
            out = os.path.join(OUT, f"{kebab(cue)}-{number}.mp3")
            write(x, out, 56 if looped else 64)
            seconds += len(x) / RATE
            size += os.path.getsize(out)
    if missing:
        sys.exit("Not found, silent or used twice:\n  " + "\n  ".join(missing))
    print(f"{len(used)} sources, {seconds:.0f} s, {size / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
