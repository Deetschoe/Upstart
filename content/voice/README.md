# The player's voice

Four voices saying the same 50 short lines, one small mono MP3 each, fetched the first time a
line is wanted and never at load. They live here and not in `public/` for the reason
`content/face/` does: the 8 MB gate measures the first download.

## Where they come from

Synthetic speech, made offline by `scripts/voice/generate.py` with **Kokoro-82M** by hexgrad
(Apache License 2.0, https://huggingface.co/hexgrad/Kokoro-82M), which was trained in part on
Koniwa (CC BY 3.0) and SIWIS (CC BY 4.0). Its model card also says that part of the training
audio was itself synthetic, from commercial speech services it does not name. No system voice and no recording of anybody was used.
The folder names are the game's own; which model voice each one is stands in the script. The
credit ships in `credits.txt`.

## To change or add a line

Edit `packages/engine/src/audio/voice-lines.json`, then run the script; its header says how. It
sets every file to the same level and writes down what a local speech recogniser heard, next to
what was meant. The model is not kept in the repository.
