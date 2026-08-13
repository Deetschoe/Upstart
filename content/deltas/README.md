# Human edit deltas

One `<tileId>.json` per edited tile, each a `TileDeltaDocument` as defined in
`packages/shared/src/delta.ts`. Written by the editor through the dev server's
`/api/deltas/<tileId>` route, and **committed to git**.

## Why these are tracked when everything else generated is not

Because they are the only artefact in the project that cannot be regenerated. The bake
rebuilds from digest-pinned sources in `pipeline/sources.lock.json`; a hand-placed building
rebuilds from nobody. That is also why they live here at the repo root rather than beside
the bake under `pipeline/out/`, which is gitignored and would discard every edit the first
time someone cleaned a build directory.

## The rules that make them work

```
final tile = generated_base + rules + ordered human deltas
```

Deltas beat rules; rules beat generation. The log is **append-only**, attributed and
timestamped, ordered by `(ts, deltaId)`. An undo in the editor appends a new delta that
reverses the effect — it never rewrites history, because a delta that was already applied
against a given `baseBakeRevision` is a record of something that happened.

Every feature a human has touched is _pinned_ and is never regenerated or re-ruled, which
is what stops the next bake from quietly reverting your work.

## The acceptance test

Edit twenty buildings, re-run the pipeline from scratch, confirm all twenty edits re-apply.
If that does not pass, stop — every hour of editing after that point is at risk.
