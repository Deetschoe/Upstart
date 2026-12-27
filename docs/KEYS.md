# Keys

The game itself needs none. Three authoring features do, and they all read `.env` at the repo
root (gitignored). Create it and fill in what you want:

| Variable            | Unlocks                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------ |
| `OPENAI_API_KEY`    | Generating a building's texture from a prompt or a photo, in `/build`                                  |
| `ANTHROPIC_API_KEY` | Generating an object script from a prompt, in `/build`                                                 |
| `MESHY_API_KEY`     | `scripts/meshy/` — the block asset pipeline. Spends credits                                            |
| `SOJO_SERVER_KEY`   | Written by the Sojo CLI, never by hand. The relay's key for verified events (see `ARCHITECTURE.md` §7) |

The dev server reads the file on every request, so pasting a key in and pressing the button
again is enough; no restart. A variable exported in your shell beats the file. None of these
is ever a `VITE_` variable — that would inline the key into the browser bundle.
