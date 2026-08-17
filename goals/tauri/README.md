# Goal — GrandFun as a desktop app (Tauri)

Ship GrandFun as a double-clickable macOS application that opens maximised, shows no browser
chrome, and drops the player straight onto 16th and Mission — while remaining **exactly the
same client**. There is one Vite build in this repository and there will still be one when
this is done: the desktop app is a native window wrapped around `dist/`, plus the baked city
staged next to it. No second entry point, no `#ifdef desktop` in `src/main.ts`, no fork of
the client, and no change to what `pnpm build` produces or what `pnpm check:budget` measures.
If the desktop wrapper ever needs the client to behave differently, that is a bug in the
wrapper, not a feature of the client.

---

## Decision record

### Tauri v2, not Electron, not a PWA, not Wails

**Chosen: Tauri v2.** The whole app is a `tauri.conf.json`, a generated `main.rs` we do not
edit, and one Node staging script in `scripts/`. It adds no JavaScript to the bundle, no
second renderer, and no runtime dependency the browser build can see. The finished `.app` is
tens of megabytes rather than hundreds, which matters because "small" is the one aesthetic
this repository enforces with a CI gate.

**Rejected — Electron.** Electron ships its own Chromium, which would make the desktop app's
renderer _better understood_ than Tauri's (see the WKWebView risk below) — this is the real
argument for it and it is not a weak one. It loses anyway: a ~120 MB app to wrap a client
whose entire payload budget is 8 MB is an absurd ratio, and bundling a second browser engine
means the desktop build and the browser build stop being the same program in any meaningful
sense. It also makes an Electron-only bug possible, and this project cannot afford two
renderers to debug. **If Step 11 shows WKWebView cannot hold 60 fps and cannot be made to,
Electron is the documented fallback** — that is the honest reason it is written down here
rather than dismissed.

**Rejected — an installed PWA.** It is the cheapest option by far (a web manifest, zero new
languages) and it genuinely removes the address bar. It fails on control: the "app" is still
Safari or Chrome, the launch window size is the browser's business, fullscreen is a user
gesture away rather than the default, and on macOS an installed web app's behaviour changes
with the browser the user happens to have. "Feels like an independent game launcher" is
precisely what a PWA cannot promise.

**Rejected — Wails / Neutralino.** Same OS-webview trade-off as Tauri with a smaller
ecosystem and, for Wails, a Go toolchain this repository has no other use for. Tauri's Rust
side is code we can leave generated and never touch; adding Go would be a language we own.

**Rejected — a `--app` mode browser shortcut.** Chrome's `--app=http://localhost:5173`
removes the chrome and nothing else. It needs a dev server running, it is not distributable,
and it is a demo trick, not a product.

### The `/bake/` gap: stage the bake beside `dist/` at package time

This is the real hole. `scripts/dev-server.ts` mounts every middleware with `apply: 'serve'`,
so `/bake/`, `/api/deltas/`, `/api/models` and `/api/script` **do not exist in a production
build**. Meanwhile `packages/engine/src/runtime/runtime.ts:177` defaults
`cityBaseUri` to `/bake/`, and `src/main.ts` does not override it. Package `dist/` as-is and
the desktop app launches onto empty ground with nine console warnings — technically correct
behaviour (`docs/ARCHITECTURE.md` §6, "no bake on this machine yet"), and a shipped game with
no city in it.

**Chosen: a staging step.** `scripts/stage-desktop.mjs` copies `dist/` into `desktop/stage/`
and `pipeline/out/mission16th/bake/` into `desktop/stage/bake/`; `tauri.conf.json` points
`frontendDist` at `desktop/stage`. Tauri serves that directory at the origin root, so the
absolute-rooted URLs the client already emits — `/bake/tileset.json`,
`/models/character-male.glb`, `/assets/*.js` — resolve with **zero code changes anywhere in
`packages/` or `src/`**. No Rust, no custom protocol, no `@tauri-apps/api` import, no runtime
branch, and `TileSource`'s per-byte digest verification exercises the same `fetch` path it
does in the browser.

Why not the alternatives:

- **`bundle.resources` + the `asset:` protocol.** Requires `@tauri-apps/api` in `src/main.ts`
  to call `convertFileSrc`, an `assetProtocol` scope in the security config, and a runtime
  "am I in Tauri?" branch in the shell — which is the exact drift this goal exists to
  prevent. It buys nothing a directory copy does not.
- **A Rust static handler or custom protocol.** Same outcome, plus Rust we would then own.
  `desktop/src/main.rs` staying at its generated four lines is a feature.
- **Point `cityBaseUri` at a remote host.** Makes a "standalone game" require the network,
  and there is no CDN today. **This is nevertheless the correct answer later, and the
  threshold is knowable:** the bake is 3.9 MB at nine tiles; all ~1,936 SF tiles at the same
  density is roughly 800 MB, which no `.app` should contain. When coverage leaves the
  Mission, `cityBaseUri` becomes a real hosting decision — `TileSetManifest.baseUri` is
  already the single seam for it (`docs/ARCHITECTURE.md` §4, "Vendor neutrality"). Staging
  the copy is right _at nine tiles_ and wrong at nineteen hundred; that is a deliberate,
  dated decision, not an oversight.

### `desktop/`, not `src-tauri/`

The Tauri crate lives at `desktop/` because `src/` in this repository already means "the
client shell", and a sibling `src-tauri/` reads like a second one. It contains Rust, TOML and
JSON only — **no TypeScript, and no import of any `@grandfun/*` package**, so CLAUDE.md rule
#2's "Node lives in `pipeline/`, `server/`, `scripts/`" is untouched (Rust is not Node, and
the one new Node file goes in `scripts/` where Node is allowed). The ownership table in
CLAUDE.md and `docs/ARCHITECTURE.md` §1 has no row for it, which makes adding one Step 1 —
a docs change, agreed before any code, not discovered afterwards.

### The packaged app is play-only, and that is stated rather than hidden

No dev middleware in production means `/save` (`PUT /api/deltas/`), the model palette
(`GET /api/models`) and prompt-authored scripts (`POST /api/script`) all fail in the packaged
app. `/build` still opens and still lets you move things; the changes just do not persist,
and the overlay's hint bar says so. Authoring happens in `pnpm dev` — or in `tauri dev`,
which points at `http://localhost:5173` and therefore has the full authoring loop. Adding a
"desktop can't save" build flag would be new surface for a case the existing error path
already reports honestly.

---

## Open risks

1. **WKWebView is not Chrome.** Every number in `docs/benchmarks/phase0-2026-08-08.md` was
   measured in headless Chrome on ANGLE/Metal. macOS Tauri renders in WKWebView, a different
   WebGL2 implementation with a different shader compiler and different rAF pacing.
   Draw calls, triangles and material counts are computed by Three.js and by
   `render/scene-budget.ts`, so they are identical by construction — **frame time is the
   number at risk**, and Step 11 measures it before anything is claimed.
2. **Pointer lock may be unavailable or gesture-restricted in WKWebView.**
   `camera/follow-camera.ts:69` calls `domElement.requestPointerLock()`, and the follow
   camera is the whole third-person control scheme. WebKit's pointer-lock support has
   historically been narrower in an _embedded_ WKWebView than in Safari proper. Step 6 tests
   it directly rather than assuming either way.
3. **Module workers.** `stream/tile-decode-worker.ts` decodes glTF off the main thread and
   `tile-decoder.ts` silently falls back to the main thread if the pool fails. In WKWebView
   that fallback would show up as a frame-time cliff during streaming, not an error. Step 11
   must check the console, not just the fps.
4. **`public/models/` is gitignored and generated.** There is no `public/` directory in a
   clean checkout at all. A desktop build made without running
   `pipeline/src/characters/convert-character.py` ships a game with no player character, and
   nothing fails loudly. Step 8 exists only because of this.
5. **The bake is a build input the repository does not contain.** `pipeline/out/` is
   gitignored, so packaging requires a machine that has run `bake:fetch` and `bake`. There is
   no CI path to a desktop build and this plan does not create one.
6. **Rust toolchain in the loop.** `pnpm verify` must stay Rust-free. If desktop ever enters
   CI, CI grows a cargo cache and several minutes; that is a separate decision.
7. **Tauri v2 config key names.** v2 renamed a lot from v1 (`distDir` → `frontendDist`,
   `devPath` → `devUrl`, `fileDropEnabled` → `dragDropEnabled`, `tauri.windows` →
   `app.windows`). Every key below is written to v2 conventions, but **treat the JSON schema
   the CLI installs into `node_modules/@tauri-apps/cli/config.schema.json` as the authority,
   not this document** — Step 3 wires that schema into the config file precisely so the
   editor flags a stale key instead of the build failing mysteriously. Keys flagged
   _(verify)_ below are the ones most likely to have moved in a 2.x point release.
8. **macOS remaps F3.** The debug overlay is bound to F3, which macOS gives to Mission
   Control unless "Use F1, F2, etc. as standard function keys" is enabled. In a browser tab
   this is already true; in a game-shaped window players will read it as a broken key.

---

## Steps

### Step 1 — Record the boundary before writing any of it

**Outcome:** `desktop/` exists in the ownership table with an owner, so the first Rust file
lands inside an agreed boundary rather than creating one.

**Do:** Add a `desktop/` row to the package table in `CLAUDE.md` (§6, "Do not edit a package
you do not own") and to `docs/ARCHITECTURE.md` §1, owner **Claude Code**, described as
"Tauri desktop wrapper — Rust and config only; contains no TypeScript and imports no
`@grandfun/*` package". In `docs/ARCHITECTURE.md` §4a, add one sentence stating that a
packaged desktop build has none of the dev middleware, so `/save`, the model palette and
`/api/script` are dev-and-`tauri dev`-only. Set the `tauri` row in `goals/README.md` to
"In progress".

**Done when:** `grep -n desktop CLAUDE.md docs/ARCHITECTURE.md` prints the new rows, and
`pnpm lint` passes (prettier reformats Markdown tables and will fail the build if the new row
misaligns).

**Notes:** Doing this first is not ceremony. `docs/ARCHITECTURE.md` §1 currently accounts for
every top-level directory in the repository; a `desktop/` that appears without a row is the
beginning of a directory nobody owns.

---

### Step 2 — Install the toolchain and pin the versions

**Outcome:** Rust and the Tauri v2 CLI are installed, and the exact versions are written down
so a second machine reproduces this build.

**Do:**

```sh
# Rust, if absent. Tauri needs the stable toolchain and the Xcode command line tools.
xcode-select --install || true
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
rustc --version && cargo --version

# The CLI, as a root devDependency. NOT a dependency — nothing here reaches the browser.
pnpm add -D -w @tauri-apps/cli
pnpm exec tauri --version
```

Add to root `package.json` `scripts`:

```json
"tauri": "tauri",
"desktop": "tauri dev",
"desktop:build": "tauri build"
```

**Done when:** `pnpm exec tauri --version` prints a `2.x` version, `cargo --version` prints a
version, and `git diff package.json` shows `@tauri-apps/cli` under `devDependencies` and
nothing under `dependencies`.

**Notes:** `-w` is required — this is a pnpm workspace and a bare `pnpm add -D` at the root
is refused. Do **not** add `desktop/` to `pnpm-workspace.yaml`; it is not a JS package and
`pnpm install` must not try to resolve it.

---

### Step 3 — Scaffold `desktop/` and get a window onto the dev server

**Outcome:** `pnpm desktop` opens a native window running the real game against
`http://localhost:5173`, with the authoring middleware and the city working exactly as in a
browser tab.

**Do:** Run `pnpm exec tauri init` from the repo root and answer: app name `GrandFun`, window
title `GrandFun`, app directory `desktop` (not the default `src-tauri`), frontend dev URL
`http://localhost:5173`, frontend dist `../dist` (Step 9 repoints this), dev command
`pnpm dev`, build command `pnpm build`.

Then edit `desktop/tauri.conf.json` down to this shape — paths in it are relative to
`desktop/`, and `beforeDevCommand` / `beforeBuildCommand` run at the repo root:

```json
{
  "$schema": "../node_modules/@tauri-apps/cli/config.schema.json",
  "productName": "GrandFun",
  "version": "../package.json",
  "identifier": "fun.grandfun.desktop",
  "build": {
    "beforeDevCommand": "pnpm dev",
    "devUrl": "http://localhost:5173",
    "beforeBuildCommand": "pnpm build && pnpm check:budget && node scripts/stage-desktop.mjs",
    "frontendDist": "./stage"
  },
  "app": {
    "windows": [{ "title": "GrandFun" }],
    "security": { "csp": null }
  },
  "bundle": { "active": true, "targets": ["app", "dmg"] }
}
```

Run `pnpm desktop`.

**Done when:** a native window titled "GrandFun" appears with no address bar and no tab strip;
the character is standing on Mission terrain (not a flat grey plane); pressing `F3` (or
`fn`+`F3`) shows the overlay with a non-zero **tiles resident** count; and
`pnpm exec tauri build --help` exits 0, proving the CLI discovered `desktop/tauri.conf.json`
without a `--config` flag.

**Notes:**

- `identifier` must not end in `.app` — Tauri rejects it with a confusing bundling error.
- `"version": "../package.json"` reads the version out of the root manifest so it cannot
  drift. _(verify — if the CLI rejects the path form in your 2.x, hard-code `"0.1.0"`.)_
- If `tauri build --help` cannot find the config, either pass
  `--config desktop/tauri.conf.json` in the package scripts or keep the default `src-tauri/`
  directory name; the directory name is a preference, the working CLI is not.
- `csp: null` matches the browser (no CSP today). Tightening it is a separate, later job — do
  not invent one here and spend a debugging session on a blocked worker.

---

### Step 4 — Keep the repository clean before the first commit

**Outcome:** Rust build output and staged frontend copies cannot be committed, and
`pnpm verify` still passes untouched.

**Do:** Append to `.gitignore`:

```
# Tauri: Rust build output, generated schemas, and the staged desktop frontend.
desktop/target/
desktop/gen/
desktop/stage/
```

Append `desktop/gen/` and `desktop/stage/` to `.prettierignore` (both contain generated JSON
that prettier will otherwise reformat and then fail on). Leave `desktop/tauri.conf.json`
**out** of the ignore list — it is hand-edited and should be prettier-formatted like every
other JSON in the repo. Add `'desktop/**'` to the `ignores` array in `eslint.config.js` as
cheap insurance against a stray `.js` file appearing there.

**Done when:** `pnpm verify` passes end to end, `git status --porcelain` after a
`pnpm desktop` run lists no file under `desktop/target/` or `desktop/stage/`, and
`du -sh desktop/target` shows a directory that is (correctly) not in git.

**Notes:** `desktop/target/` reaches several hundred megabytes on the first release build.
Getting the ignore in before the first `cargo` run saves an unpleasant `git add .`.

---

### Step 5 — Make the window behave like a game, not a page

**Outcome:** The app opens maximised and focused on the primary display, with a window that
looks like a game window rather than a browser one.

**Do:** Expand the window object in `desktop/tauri.conf.json`:

```json
"windows": [
  {
    "label": "main",
    "title": "GrandFun",
    "width": 1440,
    "height": 900,
    "minWidth": 960,
    "minHeight": 600,
    "maximized": true,
    "fullscreen": false,
    "resizable": true,
    "decorations": true,
    "center": true,
    "focus": true,
    "dragDropEnabled": false
  }
]
```

**Done when:** `pnpm desktop` opens a window that already fills the display without being
dragged or resized; the F3 overlay's canvas dimensions match the display's logical size, not
1440×900; and dragging a `.glb` from Finder onto the window does nothing native (Tauri is not
intercepting it).

**Notes:**

- `maximized` and `dragDropEnabled` are the two _(verify)_ keys here — `dragDropEnabled` is
  the v2 rename of v1's `fileDropEnabled`, and if the schema flags it, the schema is right.
  With it left at its default, Tauri swallows drag events before the webview sees them, which
  would silently break any future in-window drop target.
- `width`/`height` still matter: they are the restored-down size after a user un-maximises.
- **Launching straight into `fullscreen: true` is deliberately rejected.** On macOS it forces
  a Space transition on every launch, hides the traffic lights, and makes devtools awkward
  during exactly the debugging this plan requires. Maximised on launch plus a fullscreen
  toggle (Step 7) is the behaviour real games ship.

---

### Step 6 — Verify pointer lock in WKWebView

**Outcome:** A yes-or-no answer, on the record, about whether the follow camera works in the
packaged webview — before anything else depends on it.

**Do:** With `pnpm desktop` running, right-click → _Inspect Element_ to open devtools. Click
the canvas once to arm the camera, then in the console:

```js
document.pointerLockElement; // expect the <canvas>, not null
```

Move the mouse in a circle without lifting it and confirm the camera keeps yawing past the
point where the cursor would have hit a screen edge. Press `Esc` and confirm
`document.pointerLockElement` returns to `null`. Record the result in this file under Step 6.

**Done when:** `document.pointerLockElement` is the canvas element and continuous 360° yaw is
observable, **or** the failure is captured — the exact console error, plus whether
`'requestPointerLock' in HTMLElement.prototype` is `true`.

**Notes:** If pointer lock is unavailable, the fallback is **hold-right-mouse to look**, added
to `packages/engine/src/camera/follow-camera.ts` behind a capability check
(`'requestPointerLock' in element`), so the browser keeps the pointer-lock path and only the
webview falls back. `packages/engine` is Claude Code's to change, so this is not an interface
change. Do **not** reach for `app.macOSPrivateApi` — that flag is for window transparency and
will not conjure a pointer-lock implementation.

---

### Step 7 — Give the player a fullscreen toggle

**Outcome:** One documented keystroke goes fullscreen and back, using whatever the platform
already provides.

**Do:** First check whether Tauri's default macOS menu already supplies it: launch the app and
press `⌃⌘F`. If the window goes fullscreen, this step is finished — write the keystroke into
`docs/GAMEPLAY.md`'s input table and stop.

If nothing happens, add the accelerator in `desktop/src/lib.rs` using Tauri's window API
(`window.set_fullscreen(!window.is_fullscreen()?)`) bound to a native menu item, not to a JS
key handler. Doing it natively keeps `@tauri-apps/api` out of `src/main.ts` and out of the
browser bundle — a JS fullscreen toggle would be a desktop-only branch in the shared shell,
which is exactly the drift this goal forbids.

**Done when:** pressing the documented keystroke fills the display and pressing it again
restores the maximised window, **and** the F3 overlay's frame time is still being updated in
fullscreen (i.e. the render loop survived the transition rather than being paused).

**Notes:** Whether Tauri v2's default menu includes _View → Toggle Full Screen_ is version
dependent — that is why this step starts by pressing the key rather than by writing code.

---

### Step 8 — Make sure the character is actually in the bundle

**Outcome:** `public/models/character-male.glb` and `public/models/clips-drunk.glb` exist, so
`pnpm build` copies them into `dist/` and the packaged app has a player.

**Do:**

```sh
ls -la public/models/
```

If it is missing, regenerate it — `public/models/` is gitignored and produced by
`pipeline/src/characters/convert-character.py` from `Animations/`; see that script's header
for its invocation. Then rebuild and confirm the files survive the build:

```sh
pnpm build
ls -la dist/models/
pnpm check:budget
```

**Done when:** `dist/models/character-male.glb` exists and `pnpm check:budget` still passes,
printing a total under 8 MB with the character GLB visible in its top-ten file list.

**Notes:** This is the failure mode most likely to ship silently. `runtime.ready` rejects when
the GLB is unusable, but a packaged app has no console anyone is watching — you get a city
with no player in it and no obvious reason why. `/models/clips-drunk.glb` is fetched lazily
and its absence is survivable; the character is not.

---

### Step 9 — Stage the frontend and the bake into one directory

**Outcome:** `desktop/stage/` contains the production client _and_ the baked city, so
`/bake/` resolves inside the packaged app with no code change anywhere in `packages/` or
`src/`.

**Do:** Write `scripts/stage-desktop.mjs` (Node, in `scripts/`, where Node is allowed — ~30
lines):

- Resolve `dist/` and `pipeline/out/mission16th/bake/` from `import.meta.url`.
- **Exit non-zero with a real message if either is missing** — "no bake at
  `pipeline/out/mission16th/bake` — run `pnpm --filter @grandfun/pipeline bake` first" beats a
  silently cityless app.
- `rm -rf desktop/stage`, then `fs.cp(dist, stage, { recursive: true })` and
  `fs.cp(bake, join(stage, 'bake'), { recursive: true })`.
- Print the staged byte total and the two source paths.

Confirm `desktop/tauri.conf.json` has `"frontendDist": "./stage"` and that
`beforeBuildCommand` runs `pnpm build && pnpm check:budget && node scripts/stage-desktop.mjs`
**in that order**.

**Done when:**

```sh
pnpm build && node scripts/stage-desktop.mjs
ls desktop/stage/index.html desktop/stage/bake/tileset.json desktop/stage/models/character-male.glb
du -sh desktop/stage
pnpm lint
```

all four files exist, `du` reports roughly 4–6 MB, and `pnpm lint` passes on the new script.

**Notes:**

- The order in `beforeBuildCommand` is the whole point: `check:budget` runs **before** the
  bake is staged, and it measures `dist/`, which never contains the bake. Copying the bake
  into `dist/` instead of a staging directory would have been one fewer file and would have
  made `pnpm check:budget` non-idempotent — passing on a fresh build, failing after a desktop
  build, until someone rebuilt. That trap is worth a 30-line script.
- ESLint's config for `scripts/**/*.mjs` declares only `process`, `console` and `URL` as
  globals (`eslint.config.js`). A staging script that reaches for `Buffer` or
  `structuredClone` will fail lint; use `node:fs/promises` and `fileURLToPath(new URL(…))`
  and it will not.
- Do not add `--emptyOutDir` gymnastics; Vite already empties `dist/`, so a stale bake cannot
  hide there.

---

### Step 10 — Package it and run it with the network off

**Outcome:** A `.app` that a person can double-click, which opens into the city with no dev
server, no terminal and no internet.

**Do:**

```sh
pnpm desktop:build
ls -la desktop/target/release/bundle/macos/GrandFun.app
du -sh desktop/target/release/bundle/macos/GrandFun.app
```

Quit every terminal running `pnpm dev`, turn on macOS Airplane Mode / disable Wi-Fi, then
open the `.app` from Finder.

**Done when:** the window opens maximised showing the Mission with buildings and street trees;
`F3` reports a non-zero **tiles resident** count and a **draw call** count at or under 150;
walking three blocks in any direction streams new tiles in rather than hitting a void; and
`du -sh` reports a bundle size you have written down.

**Notes:**

- macOS Gatekeeper will refuse to open an unsigned app downloaded from anywhere; locally
  built it opens after a right-click → _Open_. This is expected and it is **not** what
  Step 13 fixes — see _Out of scope_.
- If the city is missing here but present in `tauri dev`, the staging step did not run or
  `frontendDist` still points at `../dist`. Check `desktop/stage/bake/tileset.json` first.
- `/build` opens in this app but `/save` fails — expected, per the decision record.

---

### Step 11 — Measure WKWebView against the Chrome baseline

**Outcome:** A number, not a feeling, for whether the desktop app meets the frame budget —
and a written comparison against `docs/benchmarks/phase0-2026-08-08.md`.

**Do:** Run the same scripted benchmark the baseline used, inside the Tauri window. In
`pnpm desktop`, open devtools and:

```js
window.location.search = '?scene=phase0&bench=1';
```

The Phase 0 runtime pins the canvas to 1440×900 at DPR 1 and runs a deterministic 30 s route
after a 3 s warm-up, then publishes the report on `window.__GRANDFUN_BENCH__`. After it
finishes:

```js
copy(JSON.stringify(window.__GRANDFUN_BENCH__, null, 2));
```

Also, separately, play the _default_ scene for two minutes with `F3` open and watch memory and
tiles resident while streaming, and check the devtools console for any tile-decode worker
failure (a fallback to main-thread decode is silent and costs frame time).

Write the result into `docs/benchmarks/` as a dated file alongside the Chrome one, recording
machine, GPU string (`WEBGL_debug_renderer_info` may be masked in WKWebView — say so if it
is), median and 95th-percentile frame time, draw calls, triangles and materials.

**Done when:** the new benchmark file exists in `docs/benchmarks/`, its median frame time is
stated next to the Chrome baseline's **2.10 ms**, and its draw-call, triangle and material
counts match the baseline's **6 / 335,504 / 6** — those are computed by Three.js and
`render/scene-budget.ts`, so any divergence means something is culling or drawing differently
in WKWebView and is a finding in its own right.

**Notes:**

- Neither machine is the stated target (M1 Air), same as the existing report. Say so in the
  new file rather than implying otherwise.
- Median frame time above 16.67 ms at 1440×900 is a **stop**: it means the wrapper cannot meet
  the budget as configured, and the decision record's Electron fallback becomes live. Do not
  ship a desktop app that misses a budget the browser build meets.
- Heap growth over the two-minute streaming session should be flat; `tile-loader.ts` disposes
  on eviction and "~0 MB/min" is a budget row.

---

### Step 12 — Give it an identity

**Outcome:** The app has an icon in the Dock and a name in the menu bar, so it reads as a game
rather than a debug harness.

**Do:** Produce a 1024×1024 PNG source icon and run:

```sh
pnpm exec tauri icon path/to/grandfun-1024.png
```

This writes `desktop/icons/` (`.icns`, `.ico`, and the PNG set) and wires them into the
config's `bundle.icon` array. Commit `desktop/icons/` — it is small and it is source. Confirm
`productName` is `GrandFun` so the Dock label and the macOS application menu both read
"GrandFun" rather than the crate name.

**Done when:** after `pnpm desktop:build`, the built `.app` shows a non-placeholder icon in
Finder and in the Dock, and the macOS menu bar's application menu reads "GrandFun".

**Notes:** A real icon is a design task, not this plan's. A flat single-colour placeholder
that obeys CLAUDE.md's stylised-colour aesthetic is a perfectly good interim answer; a default
Tauri logo shipping in a build is not.

---

### Step 13 — Write down what shipped

**Outcome:** The next person can build this without reading the whole plan, and knows exactly
what the desktop build cannot do.

**Do:** Add a short "Desktop build" section to the root `README.md`: the prerequisites (Rust,
a bake, `public/models/`), the two commands (`pnpm desktop`, `pnpm desktop:build`), where the
`.app` lands, and the three limitations — no `/save`, no model palette, no `/api/script` in a
packaged build. Flip the `tauri` row in `goals/README.md` to "Shipped", and fill in the Step 6
pointer-lock result and the Step 11 frame time in this file.

**Done when:** `pnpm verify` passes; a `grep -n "pnpm desktop" README.md` finds the section;
and following only that section on a clean shell produces a running `.app`.

---

## Out of scope

**Explicitly in scope:** macOS only, a local unsigned `.app` and `.dmg`, the nine-tile Mission
bake staged inside the bundle, and a measured frame-time comparison against the Chrome
baseline.

**Explicitly out:**

- **Code signing and notarization.** Shipping a macOS app that opens without a right-click →
  _Open_ requires an Apple Developer Program membership, a Developer ID certificate, a signing
  identity in CI, an `altool`/`notarytool` submission step and a stapled ticket. It is its own
  project with its own credential-handling decisions, and none of it is a prerequisite for a
  window that opens maximised on your own machine.
- **Auto-update.** Tauri's updater needs a signing keypair, a hosted update manifest and a
  release process. There is no release process yet, so there is nothing to update from.
- **Windows and Linux.** Different webviews (WebView2 and WebKitGTK), different WebGL2
  behaviour, different origin scheme (`http://tauri.localhost`), and each needs its own
  measurement pass. The staging approach in Step 9 is platform-neutral, so this is deferred,
  not blocked.
- **Steam, App Store, or any storefront.** Both want signing, age ratings and a build
  pipeline; see above.
- **Any offline authoring path.** `/save`, the model palette and `/api/script` stay dev-only.
  Reimplementing the dev middleware in Rust would be a second implementation of
  `scripts/dev-server.ts` — including its `resolveWithin` confinement and its API-key
  handling — and a second thing to keep correct.
- **Hosting the city remotely.** Named in the decision record as the correct answer once
  coverage leaves the Mission. Doing it now would trade a working offline app for a
  dependency on a CDN that does not exist.
- **Native menus, tray icons, deep links, multi-window.** A game opens one window and gets out
  of the way. The only menu item this plan touches is fullscreen, and only if the platform
  does not already provide it.
- **Desktop builds in CI.** `pnpm verify` stays Rust-free. Adding cargo to CI to build an
  artefact nobody distributes yet buys minutes of build time and no confidence.
- **Tightening the CSP.** The browser build has none today. Adding one in the desktop wrapper
  only would make the two targets differ in a way that can break a worker or an asset fetch in
  exactly one of them — which is the drift this whole goal is arranged to prevent.
