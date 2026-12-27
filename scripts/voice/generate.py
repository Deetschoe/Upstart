"""
Records the player's own lines with an open text-to-speech model, offline.

The lines are `packages/engine/src/audio/voice-lines.json`, which the game reads too. The output is
`content/voice/<voice>/<situation>-<n>.mp3`, mono and small. Nothing is sent anywhere.

The model is Kokoro-82M (Apache 2.0, weights included) and is not in this repository. Put
`kokoro-v1.0.onnx` and `voices-v1.0.bin`, from the `model-files-v1.0` release of
https://github.com/thewh1teagle/kokoro-onnx, in a folder of their own, then:

    uv venv --python 3.12 .venv
    uv pip install --python .venv/bin/python kokoro-onnx==0.6.1 faster-whisper
    .venv/bin/python -I scripts/voice/generate.py --model /that/folder [--only hello-2]

Each take is transcribed by a small local recogniser and the clearest of a few is kept, because
the model is at its weakest on sentences this short. `ffmpeg` has to be on the path.
"""

import argparse
import difflib
import json
import re
import subprocess
from pathlib import Path

import numpy as np
from faster_whisper import WhisperModel
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parents[2]
LINES = ROOT / "packages/engine/src/audio/voice-lines.json"
OUT = ROOT / "content/voice"

# The name in the game, the model's preset, its accent and how fast it naturally talks.
VOICES = {
    "low": ("am_fenrir", "en-us", 1.06),
    "mellow": ("am_puck", "en-us", 1.04),
    "clear": ("bf_emma", "en-gb", 1.06),
    "bright": ("af_heart", "en-us", 1.06),
}
SPEEDS = (1.0, 0.94, 1.08, 0.88)
GOOD_ENOUGH = 0.97
LEVEL_DB = -19.0
PEAK_DB = -1.5


def words(text: str) -> str:
    return " ".join(re.findall(r"[a-z0-9']+", text.lower().replace("neighbor", "neighbour")))


def trim(audio: np.ndarray, rate: int) -> np.ndarray:
    """Cuts the silence off both ends, leaving enough not to clip a consonant."""
    step = rate // 100
    count = len(audio) // step
    loud = np.sqrt((audio[: count * step].reshape(count, step) ** 2).mean(axis=1))
    heard = np.flatnonzero(loud > loud.max() * 0.02)
    start = max(0, heard[0] * step - int(0.02 * rate))
    end = min(len(audio), (heard[-1] + 1) * step + int(0.09 * rate))
    cut = audio[start:end].copy()
    fade = int(0.008 * rate)
    cut[:fade] *= np.linspace(0, 1, fade)
    cut[-fade:] *= np.linspace(1, 0, fade)
    return cut


def level(audio: np.ndarray) -> np.ndarray:
    """Same loudness for every line, measured where somebody is speaking."""
    speaking = audio[np.abs(audio) > np.abs(audio).max() * 0.05]
    gain = 10 ** (LEVEL_DB / 20) / np.sqrt((speaking**2).mean())
    # A soft knee, so one hard consonant does not decide how loud the sentence is.
    ceiling = 10 ** (PEAK_DB / 20)
    return ceiling * np.tanh(audio * gain / ceiling)


def ffmpeg(arguments: list[str], data: bytes) -> bytes:
    command = ["ffmpeg", "-v", "error", *arguments, "pipe:1"]
    return subprocess.run(command, input=data, capture_output=True, check=True).stdout


def encode(audio: np.ndarray, rate: int) -> bytes:
    raw = ["-f", "f32le", "-ar", str(rate), "-ac", "1", "-i", "pipe:0"]
    small = ["-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "40k"]
    plain = ["-map_metadata", "-1", "-id3v2_version", "0", "-f", "mp3"]
    return ffmpeg([*raw, *small, *plain], audio.astype("<f4").tobytes())


def decode(clip: bytes) -> np.ndarray:
    """What the recogniser wants, from the very file that ships."""
    heard = ["-f", "mp3", "-i", "pipe:0", "-f", "f32le", "-ac", "1", "-ar", "16000"]
    return np.frombuffer(ffmpeg(heard, clip), dtype="<f4").copy()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", type=Path, required=True)
    parser.add_argument("--only", help="one clip, such as hello-2")
    parser.add_argument("--report", type=Path, help="where to write what the recogniser heard")
    args = parser.parse_args()

    speak = Kokoro(str(args.model / "kokoro-v1.0.onnx"), str(args.model / "voices-v1.0.bin"))
    listen = WhisperModel("base.en", device="cpu", compute_type="int8")
    report = []
    for voice, (preset, accent, pace) in VOICES.items():
        folder = OUT / voice
        folder.mkdir(parents=True, exist_ok=True)
        for situation, lines in json.loads(LINES.read_text()).items():
            for index, line in enumerate(lines):
                name = f"{situation}-{index + 1}"
                if args.only not in (None, name):
                    continue
                best = None
                for speed in SPEEDS:
                    raw, rate = speak.create(line, voice=preset, speed=pace * speed, lang=accent)
                    take = level(trim(raw.astype(np.float32), rate))
                    clip = encode(take, rate)
                    heard = "".join(part.text for part in listen.transcribe(decode(clip))[0])
                    score = difflib.SequenceMatcher(None, words(line), words(heard)).ratio()
                    if best is None or score > best[0]:
                        best = (score, heard.strip(), len(take) / rate)
                        (folder / f"{name}.mp3").write_bytes(clip)
                    if best[0] >= GOOD_ENOUGH:
                        break
                report.append({"voice": voice, "clip": name, "line": line, "heard": best[1],
                               "score": round(best[0], 3), "seconds": round(best[2], 2)})
                print(f"{voice:7} {name:12} {best[0]:.2f} {best[2]:.1f}s  {best[1]}", flush=True)
    if args.report is not None:
        args.report.write_text(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()
