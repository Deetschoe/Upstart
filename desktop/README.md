# GrandFun desktop

A macOS window onto the **live** GrandFun deployment. It opens maximised, has no address bar,
and drops straight into whatever the server is serving right now.

It is a wrapper and nothing else. It embeds no HTML, no JavaScript and no bake — so the game
in this window is always current, and shipping a new deploy never means shipping a new app.
Nothing in here is part of the browser build: `desktop/` is outside the pnpm workspace, is
ignored by ESLint and `tsc`, and `pnpm verify` never touches it.

The built app is **2.9 MB**, on a 1.0 MB `.dmg`.

## Prerequisites

Rust (stable) and the Xcode command line tools. Node is used only to run the Tauri CLI.

```sh
xcode-select --install || true
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
cd desktop && npm install
```

`npm`, not `pnpm`: `desktop/` is deliberately not a workspace package, and pnpm refuses to
install into a directory that sits under a workspace root without being a member of it. Its
`node_modules/` holds one dev dependency — the Tauri CLI — and reaches the browser bundle
never.

## Run it

```sh
cd desktop
npm run dev     # tauri dev  — debug build, devtools available via right-click → Inspect Element
npm run build   # tauri build — release .app and .dmg
```

The release artefacts land at:

```
desktop/target/release/bundle/macos/GrandFun.app
desktop/target/release/bundle/dmg/GrandFun_0.1.0_aarch64.dmg
```

`open desktop/target/release/bundle/macos/GrandFun.app` runs it. Gatekeeper lets a locally
built unsigned app open directly; one that has been _downloaded_ needs a right-click → **Open**
the first time. See "Not done" below.

## First launch: the password

The deployment is behind the shared-password gate in `server/src/gate.ts`. **A WKWebView does
not draw the Basic auth prompt** — with no navigation delegate, a `401` simply renders as the
gate's own page, "This build is not public yet.", and there is nowhere to type. So the wrapper
sets the gate cookie itself, from a password you configure once.

Create `~/.grandfun.env`:

```sh
cat > ~/.grandfun.env <<'EOF'
GRANDFUN_PASSWORD=the-shared-password
EOF
chmod 600 ~/.grandfun.env
```

Then launch. The first page load sets `grandfun_gate` and reloads once; every load after that
is already authenticated, and so is the relay's WebSocket upgrade at `/ws` — which is the
reason `gate.ts` accepts a cookie at all, since a page cannot put an `Authorization` header on
a WebSocket.

**No password is stored in this repository, and none is compiled into the binary.** Leave
`GRANDFUN_PASSWORD` unset and the wrapper injects no cookie code at all; if the deployment is
ungated that is the correct configuration, and if it is gated you will see the gate's page.

If the password is wrong, the app reloads exactly once and then stays on the rejection page —
the cookie is its own guard, so there is no reload loop.

## Pointing it somewhere else

The default URL is `build.frontendDist` in `tauri.conf.json`. It is the only place the URL is
written down; there is no constant in the Rust.

To override it without recompiling, either put it in `~/.grandfun.env`:

```
GRANDFUN_URL=http://localhost:5173
```

or set the environment variable, which wins over the file:

```sh
GRANDFUN_URL=http://localhost:5173 \
  desktop/target/release/bundle/macos/GrandFun.app/Contents/MacOS/grandfun-desktop
```

The env var only reaches the app when it is launched from a shell — a double-clicked `.app`
inherits nothing from your login shell. That is what the dotfile is for.

`GRANDFUN_URL=http://localhost:5173` against `pnpm dev` gives you the full authoring loop —
`/save`, the model palette, `/api/script` — in the desktop window.

## What it does to the page, and what it deliberately does not

| Behaviour               | How                                                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------------------ |
| Maximised on launch     | `maximized: true` in `tauri.conf.json`; `1440×900` is the restored-down size, `960×600` the minimum          |
| Fullscreen              | `⌃⌘F` — Tauri v2's default macOS menu already carries **View → Toggle Full Screen**, so no code              |
| Pointer lock            | Works. Verified in this WKWebView: `'requestPointerLock' in HTMLElement.prototype` is `true`                 |
| No right-click menu     | One injected `contextmenu` listener that calls `preventDefault`                                              |
| No stray text selection | Injected CSS: `user-select: none`, re-enabled on `input`, `textarea` and `[contenteditable]`                 |
| Stays on its own origin | `on_navigation` allows the launch host only — a wrapper that follows any link is an address-bar-less browser |
| No native drag-and-drop | `dragDropEnabled: false`, so the webview sees drop events instead of Tauri swallowing them                   |
| No zoom hotkeys         | `zoomHotkeysEnabled: false` — `⌘+` in a game window is an accident, not an intent                            |

**The remote page gets no IPC access to the host.** There are no capability files, so no
permission is granted to anything; and Tauri v2 gates remote origins separately again, through
a capability's `remote.urls` field, which no capability here sets. (`dangerousRemoteDomainIpcAccess`
is v1 and does not exist in the v2 schema.) `withGlobalTauri` is `false`, so there is no
`window.__TAURI__` for the page to find in the first place. The page can do exactly what it can
do in Safari, and no more — which is the point: the browser build is the real product, and a
wrapper that gave the page native powers would make the two targets different programs.

`csp` is `null`, matching the browser build, which has no CSP today. Tauri's CSP is injected
into locally-served assets, and there are none here — the remote origin's own headers are the
only ones that apply, exactly as in a tab.

## Measured

Verified on macOS 15 (Darwin 25.4), Apple silicon, against a local server emulating
`server/src/gate.ts`:

- Window opened at `1470×803` logical on a `1470×956` screen — maximised, not the `1440×900`
  restored size.
- `pointerLockSupported: true`, `exitPointerLock: true`.
- `webgl2: true`; module workers construct (`new Worker(url, { type: 'module' })` succeeds), so
  `stream/tile-decode-worker.ts` should not be falling back to main-thread decode.
- `'requestFullscreen' in HTMLElement.prototype` is **`false`** — WebKit only exposes the
  prefixed `webkitRequestFullscreen`. No engine code calls either, so this costs nothing today;
  it is why fullscreen is the native `⌃⌘F` menu item rather than a JS call.
- Gate: `401` → cookie set → reload → `200`. One reload, no loop.

Frame time in WKWebView has **not** been measured against the Chrome baseline in
`docs/benchmarks/`. That is a real gap and it is the number most at risk in a webview swap.

## Not done

- **Code signing and notarization.** The `.app` is unsigned. Fine locally; a downloaded copy
  needs right-click → Open.
- **Auto-update.** Not needed, and that is the whole design: the app is a window onto the live
  site, so the game updates when the server does. Only the wrapper itself would ever need an
  update, and it changes about once a year.
- **Windows and Linux.** Different webviews (WebView2, WebKitGTK), each needing its own pass.
- **Offline play.** By construction. No server, no game. The alternative — staging `dist/` and
  the bake inside the bundle — is what `goals/tauri/README.md` planned and what this replaces.
- **A real icon.** `icons/icon.png` is a flat placeholder in the shell's background colour.
  Regenerate the set with `npx tauri icon path/to/1024.png`, then delete the iOS, Android and
  Windows output it also writes; only `icon.icns` is used here.
