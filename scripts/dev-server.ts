/**
 * The Upstart authoring dev server.
 *
 * This is a Vite plugin, which makes it Node code, which is why it lives in `scripts/` —
 * ARCHITECTURE.md confines Node to `pipeline/`, `server/` and `scripts/`, and this is
 * neither of the first two. In particular it is deliberately *not* in `server/`: that
 * package is owned by another engineer, and adding a route to it would be an interface
 * change requiring review rather than a local decision.
 *
 * Nothing here ships. Every middleware is registered under `apply: 'serve'`, so a
 * production build contains none of it. That is the correct shape: authoring is something
 * you do on your own machine against your own checkout, and the public game is a read-only
 * artefact built from the result.
 *
 * It exists because authoring needs four things the browser cannot do alone:
 *
 *   1. Read the baked city, which is a gitignored directory outside `public/`.
 *   2. Write edits back into the repository, so a build survives a reload and a re-bake,
 *      and shows up in `git diff` like any other source change.
 *   3. List and serve the model drop folder, so dragging an FBX into `content/models/`
 *      is the whole import workflow.
 *   4. Reach an LLM with a key that must never be handed to the browser — for object
 *      scripts, and for the generated facade textures that land back in the drop folder.
 *
 * The keys for (4) come from `.env` at the repo root, which is where `scripts/meshy/api.mjs`
 * already reads `MESHY_API_KEY` from. One file, one convention, loaded by Node on the server
 * side only — see {@link loadRootEnv}.
 */

import { createReadStream } from 'node:fs';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, join, normalize, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Plugin } from 'vite';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Gitignored, and the only place in the working copy a secret is expected to sit. */
const ENV_FILE = join(REPO_ROOT, '.env');

/**
 * Read `.env` into `process.env`, if there is one.
 *
 * Vite's own `loadEnv` is not what is wanted here: it hands values to the *client* bundle,
 * and only `VITE_`-prefixed ones, which is exactly the shape an API key must never have.
 * These variables are read in this file, in the Node process, and go no further.
 *
 * A missing file is not an error — the shell is an equally good place to put a key, and CI
 * has neither. Node gives the shell precedence over the file when both define a name, so
 * `OPENAI_API_KEY=… pnpm dev` still wins over a stale line in `.env`.
 *
 * Returns whether a file was read, so a caller can say so.
 */
export function loadRootEnv(path: string = ENV_FILE): boolean {
  try {
    process.loadEnvFile(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * The bake lives under `pipeline/out/`, which `.gitignore` excludes as "large, regenerable,
 * never committed". That is the right call for a 3.8 MB build artefact, and it is also why
 * the client cannot simply fetch it from `public/` — hence this middleware.
 */
const BAKE_DIR = join(REPO_ROOT, 'pipeline', 'out', 'mission16th', 'bake');

/**
 * Edits go in `content/`, at the repo root and tracked in git — NOT beside the bake under
 * `pipeline/out/`, which is gitignored and would silently discard every edit the first time
 * anyone cleaned a build directory. Deltas are the only irreplaceable artefact in this
 * system: the bake regenerates from digest-pinned sources, a hand-placed building does not.
 */
const DELTAS_DIR = join(REPO_ROOT, 'content', 'deltas');
const MODELS_DIR = join(REPO_ROOT, 'content', 'models');

/**
 * The MediaPipe face model and WASM runtime, vendored (gitignored) into `content/face/` —
 * outside `dist/` for the same reason baked tiles live outside it: they are fetched only
 * after the camera opt-in, so they are not part of the initial download the 8 MB gate
 * measures. `content/face/README.md` records versions and upstream URLs.
 */
const FACE_DIR = join(REPO_ROOT, 'content', 'face');

const CITY_FILE = join(REPO_ROOT, 'content', 'sf', 'city.bin');

const BAKE_ROUTE = '/bake/';
const FACE_ROUTE = '/face/';
/** What a phone starts with, which is only made when the game is published. */
const PHONE_CITY_ROUTE = '/content/sf/phone/';
const DELTAS_ROUTE = '/api/deltas/';
/** The catalogue of what is in the drop folder. */
const MODELS_INDEX_ROUTE = '/api/models';
/** The files themselves. Separate route because one is JSON and the other is bytes. */
const MODELS_ROUTE = '/content/models/';
const SCRIPT_ROUTE = '/api/script';
const TEXTURE_ROUTE = '/api/texture';

/**
 * Mirrors `TileId`'s pattern in `packages/shared/src/tile.ts` (`sf_p012_m003`).
 *
 * This is a path-safety control rather than a convenience: the tile id is interpolated into
 * a filename, so anything not exactly this shape is rejected before it reaches the
 * filesystem.
 */
const TILE_ID_PATTERN = /^sf_[pm]\d{3,}_[pm]\d{3,}$/;

/** 4 MB. A tile's whole delta document is JSON in the low kilobytes; this is pure backstop. */
const MAX_DELTA_BODY_BYTES = 4 * 1024 * 1024;

const CONTENT_TYPES = new Map<string, string>([
  ['.json', 'application/json; charset=utf-8'],
  ['.glb', 'model/gltf-binary'],
  ['.gltf', 'model/gltf+json'],
  ['.bin', 'application/octet-stream'],
  // The drop folder's formats. `.fbx` and `.obj` have no registered media type worth
  // quoting; the browser loaders read them as bytes and text respectively either way.
  ['.fbx', 'application/octet-stream'],
  ['.obj', 'text/plain; charset=utf-8'],
  ['.mtl', 'text/plain; charset=utf-8'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  // MediaPipe's runtime, served from /face/. `.wasm` must be exact or streaming
  // compilation refuses it; `.task` is an opaque model bundle.
  ['.wasm', 'application/wasm'],
  ['.task', 'application/octet-stream'],
  ['.js', 'text/javascript; charset=utf-8'],
]);

/** What counts as an importable model rather than one of its attachments. */
const MODEL_EXTENSIONS = new Set(['.glb', '.gltf', '.fbx', '.obj']);
const TEXTURE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

/**
 * How deep the drop folder is walked, and how many entries are reported.
 *
 * Exporters emit one folder per model containing the mesh and its maps, so two levels is
 * the shape that actually occurs; four is slack. The cap is a guard against someone
 * pointing this at a directory with an asset library in it and wondering why the editor
 * hangs — the listing is loaded synchronously by the palette.
 */
const MODELS_MAX_DEPTH = 4;
const MODELS_MAX_ENTRIES = 2000;

function extensionOf(path: string): string {
  const dot = path.lastIndexOf('.');
  return dot === -1 ? '' : path.slice(dot).toLowerCase();
}

/**
 * Resolve `relativePath` inside `root`, or return null if it escapes.
 *
 * The `sep` suffix on the prefix test is load-bearing: without it a sibling directory whose
 * name merely starts with the root's name (`.../bake-scratch` against `.../bake`) passes a
 * naive `startsWith` and escapes the sandbox.
 */
function resolveWithin(root: string, relativePath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(relativePath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) {
    return null;
  }
  const target = resolve(root, normalize(decoded));
  if (target !== root && !target.startsWith(root + sep)) {
    return null;
  }
  return target;
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.statusCode = statusCode;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('content-length', Buffer.byteLength(body));
  // Authoring data changes under the server's feet constantly. A cached delta document is
  // always wrong and always confusing.
  res.setHeader('cache-control', 'no-store');
  res.end(body);
}

async function readBody(req: IncomingMessage, limitBytes: number): Promise<string> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    // The stream is typed as yielding `any`; narrowing through the runtime guard is how
    // this file keeps its promise not to contain a cast.
    if (!Buffer.isBuffer(chunk)) {
      continue;
    }
    total += chunk.length;
    if (total > limitBytes) {
      throw new Error(`Request body exceeds ${limitBytes} bytes.`);
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * A structural check on a posted delta document.
 *
 * This deliberately re-states a subset of `isTileDeltaDocument` from `packages/shared`
 * rather than importing it. That validator is browser contract source, and pulling it into
 * Node tooling would make `scripts/` a consumer of the shared package's module graph for no
 * benefit. The authoritative validation runs in the editor before the PUT; this is the
 * defensive half, and it only has to be strict enough that nothing malformed is written to
 * disk under a name derived from request input.
 */
function describeDeltaDocumentProblem(document: unknown, expectedTileId: string): string | null {
  if (!isRecord(document)) {
    return 'Body must be a TileDeltaDocument object.';
  }
  if (document['tileId'] !== expectedTileId) {
    return `Document tileId ${JSON.stringify(document['tileId'])} does not match the request path "${expectedTileId}".`;
  }
  if (!Array.isArray(document['deltas'])) {
    return 'Document is missing a `deltas` array.';
  }
  if (typeof document['schemaVersion'] !== 'number') {
    return 'Document is missing a numeric `schemaVersion`.';
  }
  if (typeof document['contractVersion'] !== 'string') {
    return 'Document is missing a `contractVersion` string.';
  }
  return null;
}

function serveBake(): Plugin {
  return {
    name: 'upstart:serve-bake',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? '';
        if (!url.startsWith(BAKE_ROUTE)) {
          next();
          return;
        }
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          sendJson(res, 405, { error: 'The bake is read-only.' });
          return;
        }

        const pathPart = url.slice(BAKE_ROUTE.length).split('?')[0] ?? '';
        const filePath = resolveWithin(BAKE_DIR, pathPart);
        if (filePath === null) {
          sendJson(res, 400, { error: 'Bad path.' });
          return;
        }

        void stat(filePath).then(
          (fileStat) => {
            if (!fileStat.isFile()) {
              sendJson(res, 404, { error: 'Not a file.' });
              return;
            }
            res.statusCode = 200;
            res.setHeader(
              'content-type',
              CONTENT_TYPES.get(extensionOf(filePath)) ?? 'application/octet-stream',
            );
            res.setHeader('content-length', fileStat.size);
            res.setHeader('cache-control', 'no-store');
            if (req.method === 'HEAD') {
              res.end();
              return;
            }
            createReadStream(filePath).pipe(res);
          },
          () => {
            // The overwhelmingly likely cause is that the bake was never run, not that one
            // file is missing — so say the thing that is actually actionable.
            sendJson(res, 404, {
              error: `Not found in the bake: ${pathPart}`,
              hint: `Expected ${BAKE_DIR}. Run \`pnpm --filter @upstart/pipeline bake\` if that directory does not exist.`,
            });
          },
        );
      });
    },
  };
}

/** The `/bake/` handler's shape, copied exactly rather than inventing a second one. */
function serveFace(): Plugin {
  return {
    name: 'upstart:serve-face',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? '';
        if (!url.startsWith(FACE_ROUTE)) {
          next();
          return;
        }
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          sendJson(res, 405, { error: 'The face assets are read-only.' });
          return;
        }

        const pathPart = url.slice(FACE_ROUTE.length).split('?')[0] ?? '';
        const filePath = resolveWithin(FACE_DIR, pathPart);
        if (filePath === null) {
          sendJson(res, 400, { error: 'Bad path.' });
          return;
        }

        void stat(filePath).then(
          (fileStat) => {
            if (!fileStat.isFile()) {
              sendJson(res, 404, { error: 'Not a file.' });
              return;
            }
            res.statusCode = 200;
            res.setHeader(
              'content-type',
              CONTENT_TYPES.get(extensionOf(filePath)) ?? 'application/octet-stream',
            );
            res.setHeader('content-length', fileStat.size);
            res.setHeader('cache-control', 'no-store');
            if (req.method === 'HEAD') {
              res.end();
              return;
            }
            createReadStream(filePath).pipe(res);
          },
          () => {
            sendJson(res, 404, {
              error: `Not found: ${pathPart}`,
              hint: `Expected ${FACE_DIR}. See content/face/README.md for how to vendor the MediaPipe assets.`,
            });
          },
        );
      });
    },
  };
}

function persistDeltas(): Plugin {
  return {
    name: 'upstart:persist-deltas',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? '';
        if (!url.startsWith(DELTAS_ROUTE)) {
          next();
          return;
        }

        const tileId = url.slice(DELTAS_ROUTE.length).split('?')[0] ?? '';
        if (!TILE_ID_PATTERN.test(tileId)) {
          sendJson(res, 400, { error: `Not a tile id: ${JSON.stringify(tileId)}.` });
          return;
        }
        const filePath = join(DELTAS_DIR, `${tileId}.json`);

        if (req.method === 'GET') {
          void readFile(filePath, 'utf8').then(
            (text) => {
              res.statusCode = 200;
              res.setHeader('content-type', 'application/json; charset=utf-8');
              res.setHeader('cache-control', 'no-store');
              res.end(text);
            },
            () => {
              // A tile nobody has edited has no document, and that is the normal case
              // rather than an error: an empty delta list composes to the generated base.
              sendJson(res, 200, { tileId, deltas: [], exists: false });
            },
          );
          return;
        }

        if (req.method !== 'PUT' && req.method !== 'POST') {
          sendJson(res, 405, { error: 'Use GET to read or PUT to write.' });
          return;
        }

        void (async (): Promise<void> => {
          let document: unknown;
          try {
            document = JSON.parse(await readBody(req, MAX_DELTA_BODY_BYTES));
          } catch (error) {
            sendJson(res, 400, { error: `Unreadable body: ${String(error)}` });
            return;
          }

          const problem = describeDeltaDocumentProblem(document, tileId);
          if (problem !== null) {
            sendJson(res, 422, { error: problem });
            return;
          }

          try {
            await mkdir(DELTAS_DIR, { recursive: true });
            // Two-space JSON with a trailing newline: these files are committed, so they
            // are read in `git diff` far more often than by the parser, and an append-only
            // log only diffs cleanly if each delta occupies its own lines.
            await writeFile(filePath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
          } catch (error) {
            sendJson(res, 500, { error: `Could not write ${filePath}: ${String(error)}` });
            return;
          }

          const deltas = isRecord(document) ? document['deltas'] : undefined;
          sendJson(res, 200, {
            tileId,
            deltaCount: Array.isArray(deltas) ? deltas.length : 0,
            path: filePath.slice(REPO_ROOT.length + 1),
          });
        })();
      });
    },
  };
}

/** One importable file in the drop folder, with whatever sits next to it. */
interface DropFolderModel {
  /** Slash-separated, relative to `content/models/`. Also the URL suffix. */
  readonly path: string;
  /** Filename without its extension. What the palette shows. */
  readonly name: string;
  readonly format: string;
  readonly bytes: number;
  /**
   * Image files in the same directory.
   *
   * Proximity is the whole heuristic, and it is the right one: every exporter writes a
   * model's maps beside it. It is offered rather than assumed — an OBJ that arrives with no
   * usable material reference still lists these, which is what makes "reassign the texture
   * by hand" a two-click operation instead of a re-export.
   */
  readonly textures: readonly string[];
  /** The companion `.mtl`, for an OBJ that has one. */
  readonly materialLibrary: string | null;
}

interface DropFolderListing {
  readonly models: readonly DropFolderModel[];
  /** Every image in the folder, so the inspector can offer one a model did not ship with. */
  readonly textures: readonly string[];
  /** True when the walk stopped at {@link MODELS_MAX_ENTRIES}, so the UI can say so. */
  readonly truncated: boolean;
}

interface WalkedFile {
  readonly absolutePath: string;
  readonly path: string;
  readonly directory: string;
  readonly extension: string;
  readonly bytes: number;
}

async function walkDropFolder(root: string): Promise<{ files: WalkedFile[]; truncated: boolean }> {
  const files: WalkedFile[] = [];
  let truncated = false;

  async function descend(directory: string, depth: number): Promise<void> {
    if (depth > MODELS_MAX_DEPTH || truncated) {
      return;
    }
    const entries = await readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      if (truncated) {
        return;
      }
      // Dotfiles are the exporter's leftovers and the OS's bookkeeping, never content.
      if (entry.name.startsWith('.')) {
        continue;
      }
      const absolutePath = join(directory, entry.name);
      if (entry.isDirectory()) {
        await descend(absolutePath, depth + 1);
        continue;
      }
      if (!entry.isFile()) {
        continue;
      }
      if (files.length >= MODELS_MAX_ENTRIES) {
        truncated = true;
        return;
      }
      const relativePath = relative(root, absolutePath).split(sep).join(posix.sep);
      files.push({
        absolutePath,
        path: relativePath,
        directory: posix.dirname(relativePath),
        extension: extensionOf(entry.name),
        bytes: (await stat(absolutePath)).size,
      });
    }
  }

  await descend(root, 0);
  return { files, truncated };
}

function listDropFolder(files: readonly WalkedFile[], truncated: boolean): DropFolderListing {
  const texturesByDirectory = new Map<string, string[]>();
  const materialByDirectory = new Map<string, string>();
  const textures: string[] = [];

  for (const file of files) {
    if (TEXTURE_EXTENSIONS.has(file.extension)) {
      textures.push(file.path);
      const bucket = texturesByDirectory.get(file.directory);
      if (bucket === undefined) {
        texturesByDirectory.set(file.directory, [file.path]);
      } else {
        bucket.push(file.path);
      }
    } else if (file.extension === '.mtl' && !materialByDirectory.has(file.directory)) {
      materialByDirectory.set(file.directory, file.path);
    }
  }

  const models = files
    .filter((file) => MODEL_EXTENSIONS.has(file.extension))
    .map((file): DropFolderModel => {
      const base = file.path.slice(file.path.lastIndexOf(posix.sep) + 1);
      return {
        path: file.path,
        name: base.slice(0, base.length - file.extension.length),
        format: file.extension.slice(1),
        bytes: file.bytes,
        textures: texturesByDirectory.get(file.directory) ?? [],
        materialLibrary: materialByDirectory.get(file.directory) ?? null,
      };
    })
    .sort((a, b) => a.path.localeCompare(b.path));

  return { models, textures: textures.sort(), truncated };
}

/**
 * The drop folder: list it, and serve what is in it.
 *
 * There is no upload endpoint and there should not be one. The import workflow the game
 * wants is "drag the file into `content/models/`", which the operating system already does
 * perfectly well — an upload form would be a second, worse way to do the same thing, and it
 * would put a write path for arbitrary binaries on a server that has no authentication.
 */
function serveModels(): Plugin {
  return {
    name: 'upstart:serve-models',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? '';
        const isIndex = url === MODELS_INDEX_ROUTE || url.startsWith(`${MODELS_INDEX_ROUTE}?`);
        if (!isIndex && !url.startsWith(MODELS_ROUTE)) {
          next();
          return;
        }
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          sendJson(res, 405, {
            error: 'The drop folder is read-only. Copy files into it instead.',
          });
          return;
        }

        if (isIndex) {
          void walkDropFolder(MODELS_DIR).then(
            ({ files, truncated }) => {
              sendJson(res, 200, listDropFolder(files, truncated));
            },
            () => {
              // A missing folder is the first-run state, not a failure. An empty listing
              // lets the palette render its "drop a model in here" message unaided.
              sendJson(res, 200, {
                models: [],
                textures: [],
                truncated: false,
                hint: `Create ${relative(REPO_ROOT, MODELS_DIR)} and drop a .glb, .fbx or .obj into it.`,
              });
            },
          );
          return;
        }

        const pathPart = url.slice(MODELS_ROUTE.length).split('?')[0] ?? '';
        const filePath = resolveWithin(MODELS_DIR, pathPart);
        if (filePath === null) {
          sendJson(res, 400, { error: 'Bad path.' });
          return;
        }

        void stat(filePath).then(
          (fileStat) => {
            if (!fileStat.isFile()) {
              sendJson(res, 404, { error: 'Not a file.' });
              return;
            }
            res.statusCode = 200;
            res.setHeader(
              'content-type',
              CONTENT_TYPES.get(extensionOf(filePath)) ?? 'application/octet-stream',
            );
            res.setHeader('content-length', fileStat.size);
            res.setHeader('cache-control', 'no-store');
            if (req.method === 'HEAD') {
              res.end();
              return;
            }
            createReadStream(filePath).pipe(res);
          },
          () => {
            sendJson(res, 404, { error: `Not in the drop folder: ${pathPart}` });
          },
        );
      });
    },
  };
}

/** 32 KB. A prompt plus the object's description; anything larger is a mistake. */
const MAX_SCRIPT_BODY_BYTES = 32 * 1024;

/**
 * Sonnet by default: script generation here is a paragraph of prose in and forty lines of
 * JavaScript out, which is squarely in its range, and the editor is interactive enough that
 * latency is part of the feel. Override with `UPSTART_SCRIPT_MODEL` for a harder prompt.
 */
const DEFAULT_SCRIPT_MODEL = 'claude-sonnet-5';
const ANTHROPIC_MESSAGES_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2023-06-01';
/**
 * 8192, not the ~600 tokens a forty-line script actually costs.
 *
 * On Sonnet 5 *omitting* the `thinking` field runs adaptive thinking rather than disabling
 * it — a silent change from 4.6 — and `max_tokens` is a hard cap on thinking and response
 * text *together*. So the real budget is a few thousand tokens of reasoning about the scene
 * API plus the script, and the 2048 this used to be truncated the body mid-function. The
 * remedy is headroom, not turning thinking off: this is a human-triggered authoring call on
 * localhost, once per "generate", so it costs nothing in the frame budget and the ceiling
 * only binds when something has gone wrong.
 */
const MAX_SCRIPT_TOKENS = 8192;

/**
 * Proxies one prompt to the Anthropic API.
 *
 * **The key never reaches the browser.** It is read from the shell environment on the Node
 * side and used here; the client posts a prompt to a same-origin route and gets text back.
 * Putting the key in a `VITE_`-prefixed variable would inline it into the bundle, and a
 * bundle is a public artefact — that is the entire reason this route exists rather than the
 * editor calling the API directly.
 *
 * What comes back is *text*, not something that has been run. Evaluating it is the browser's
 * decision, it is local-only, and it is never serialised into a delta — see
 * `docs/GAMEPLAY.md` and the note in `content/deltas/README.md`.
 */
function proxyScriptPrompts(): Plugin {
  return {
    name: 'upstart:proxy-script-prompts',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? '';
        if (url !== SCRIPT_ROUTE && !url.startsWith(`${SCRIPT_ROUTE}?`)) {
          next();
          return;
        }
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'POST a prompt.' });
          return;
        }

        // Re-read on each request rather than once at boot: pasting a key into `.env` and
        // pressing the button again is the loop, and restarting Vite to pick up a line in a
        // file it never parses is a bad answer to "why does this say 503".
        loadRootEnv();
        const apiKey = process.env['ANTHROPIC_API_KEY'];
        if (apiKey === undefined || apiKey.length === 0) {
          sendJson(res, 503, {
            error: 'No ANTHROPIC_API_KEY in the dev server environment.',
            hint: 'Put `ANTHROPIC_API_KEY=sk-…` in .env at the repo root — the same file MESHY_API_KEY lives in — or export it in the shell you run `pnpm dev` from. Never a VITE_ variable: that would ship the key in the bundle.',
          });
          return;
        }

        void (async (): Promise<void> => {
          let body: unknown;
          try {
            body = JSON.parse(await readBody(req, MAX_SCRIPT_BODY_BYTES));
          } catch (error) {
            sendJson(res, 400, { error: `Unreadable body: ${String(error)}` });
            return;
          }
          if (
            !isRecord(body) ||
            typeof body['prompt'] !== 'string' ||
            body['prompt'].length === 0
          ) {
            sendJson(res, 422, { error: 'Body must be `{ prompt: string, system?: string }`.' });
            return;
          }
          const system = typeof body['system'] === 'string' ? body['system'] : undefined;
          const model = typeof body['model'] === 'string' ? body['model'] : undefined;

          let upstream: Response;
          try {
            upstream = await fetch(ANTHROPIC_MESSAGES_URL, {
              method: 'POST',
              headers: {
                'content-type': 'application/json',
                'x-api-key': apiKey,
                'anthropic-version': ANTHROPIC_VERSION,
              },
              body: JSON.stringify({
                model: model ?? process.env['UPSTART_SCRIPT_MODEL'] ?? DEFAULT_SCRIPT_MODEL,
                max_tokens: MAX_SCRIPT_TOKENS,
                ...(system === undefined ? {} : { system }),
                messages: [{ role: 'user', content: body['prompt'] }],
              }),
            });
          } catch (error) {
            sendJson(res, 502, { error: `Could not reach the API: ${String(error)}` });
            return;
          }

          const text = await upstream.text();
          if (!upstream.ok) {
            // Passed through rather than flattened: the API's own message says whether the
            // key is wrong, the model name is wrong, or the account is out of credit, and
            // all three have different fixes.
            sendJson(res, upstream.status, {
              error: 'Upstream refused the request.',
              upstream: text,
            });
            return;
          }
          res.statusCode = 200;
          res.setHeader('content-type', 'application/json; charset=utf-8');
          res.setHeader('cache-control', 'no-store');
          res.end(text);
        })();
      });
    },
  };
}

// ---------------------------------------------------------------------------
// Texture generation
// ---------------------------------------------------------------------------

/**
 * 12 MB. A prompt is a paragraph; the rest is one base64 reference photograph.
 *
 * A phone photo is 3–6 MB and base64 inflates by a third, so this is one large reference
 * with room to spare and nowhere near the 50 MB the image API itself accepts. The point of
 * the cap is that an accidental 200 MB post is refused before it is buffered, not that any
 * legitimate reference is close to it.
 */
const MAX_TEXTURE_BODY_BYTES = 12 * 1024 * 1024;

/**
 * Where generated textures land, inside the drop folder.
 *
 * Inside rather than beside it so the existing pieces do the work: `/api/models` already
 * walks this tree and reports every image it finds, `/content/models/` already serves them,
 * and the inspector's texture picker is already fed from that listing. A generated facade
 * is therefore reusable on the next building the moment it is written, and still there
 * after a reload, without a second catalogue or a second route.
 */
const GENERATED_TEXTURES_DIR = join(MODELS_DIR, 'generated');

const OPENAI_IMAGES_URL = 'https://api.openai.com/v1/images/generations';
const OPENAI_IMAGE_EDITS_URL = 'https://api.openai.com/v1/images/edits';

/**
 * `gpt-image-1.5` is the current default for both endpoints and the one that follows a
 * reference photograph closely enough to be worth the round trip. `UPSTART_TEXTURE_MODEL`
 * overrides it — an organisation that has not completed OpenAI's verification for the GPT
 * image models will need `dall-e-2`, which the edits endpoint also accepts.
 */
const DEFAULT_TEXTURE_MODEL = 'gpt-image-1.5';

/**
 * The only size this route will ask for.
 *
 * CLAUDE.md caps textures at 1K and `MAX_EDITOR_TEXTURE_SIZE_PX` enforces it in the browser,
 * so of the three sizes the image models offer exactly one is legal. Asking for a portrait
 * facade and having the editor reject it on arrival would be a worse way to learn that.
 */
const TEXTURE_SIZE = '1024x1024';

/**
 * `medium`, not `low`.
 *
 * This is a one-shot authoring call — a human presses Generate, waits, and then looks at the
 * result on a wall for the rest of the project. `low` is visibly mushy at 1024 px and the
 * saving is a few cents per building. `UPSTART_TEXTURE_QUALITY` moves it either way.
 */
const DEFAULT_TEXTURE_QUALITY = 'medium';

/**
 * WebP at 90, because this folder is committed.
 *
 * A 1024² PNG facade is 1.5–2 MB and a WebP of the same image is around 150 KB with no
 * difference anyone can see on a wall at street distance. The block's own atlases are
 * already `.webp` for the same reason.
 */
const TEXTURE_OUTPUT_FORMAT = 'webp';
const TEXTURE_OUTPUT_COMPRESSION = 90;

/** `data:image/png;base64,...` — the only reference form this route accepts. */
const DATA_URL_PATTERN = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/;

/** What the image models will read as a reference. Matches {@link DATA_URL_PATTERN}. */
const REFERENCE_MIME_EXTENSIONS = new Map<string, string>([
  ['image/png', '.png'],
  ['image/jpeg', '.jpg'],
  ['image/webp', '.webp'],
]);

/**
 * Filesystem-safe, readable, and derived from the prompt rather than from a clock.
 *
 * The name ends up in `git status` and in the inspector's texture picker, so `victorian-bay-
 * window.webp` is worth the twelve lines that produce it — `texture-1740000000000.webp` is
 * not something anyone can pick out of a list of forty.
 */
export function textureSlug(source: string): string {
  const slug = source
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .split('-')
    .filter((word) => word.length > 0)
    .slice(0, 6)
    .join('-');
  return slug.length === 0 ? 'texture' : slug.slice(0, 48);
}

/**
 * The first free `slug.ext`, `slug-2.ext`, `slug-3.ext` in `directory`.
 *
 * Generating twice from the same prompt is the normal way this is used — you ask again
 * because the first one was not right — so the second file must not silently overwrite the
 * first. Both stay, both are in the picker, and you choose.
 */
export async function freeTexturePath(
  directory: string,
  slug: string,
  extension: string,
): Promise<string> {
  for (let attempt = 1; attempt <= 999; attempt += 1) {
    const name = attempt === 1 ? `${slug}${extension}` : `${slug}-${String(attempt)}${extension}`;
    const candidate = join(directory, name);
    try {
      await stat(candidate);
    } catch {
      return candidate;
    }
  }
  throw new Error(`999 textures already named ${slug}. Rename some of them.`);
}

/**
 * The image's real format, read from its first bytes rather than from what we asked for.
 *
 * `output_format` is a request, and a model that ignores it — or an override that set
 * `dall-e-2`, which has no such parameter — would otherwise leave PNG bytes in a file named
 * `.webp`. Three.js decodes by content and would not care; `git` and every image viewer
 * would.
 */
export function imageExtensionOf(bytes: Buffer): string {
  if (
    bytes.length >= 12 &&
    bytes.toString('ascii', 0, 4) === 'RIFF' &&
    bytes.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return '.webp';
  }
  if (bytes.length >= 8 && bytes.toString('hex', 0, 8) === '89504e470d0a1a0a') {
    return '.png';
  }
  if (bytes.length >= 3 && bytes.toString('hex', 0, 3) === 'ffd8ff') {
    return '.jpg';
  }
  return '.bin';
}

export interface ParsedReference {
  readonly bytes: Buffer;
  readonly mime: string;
  readonly filename: string;
}

/** `null` for anything that is not one of the three image types, base64, and non-empty. */
export function parseReferenceDataUrl(value: string): ParsedReference | null {
  const match = DATA_URL_PATTERN.exec(value.trim());
  const mime = match?.[1];
  const payload = match?.[2];
  if (mime === undefined || payload === undefined) {
    return null;
  }
  const bytes = Buffer.from(payload.replace(/\s+/g, ''), 'base64');
  if (bytes.length === 0) {
    return null;
  }
  return { bytes, mime, filename: `reference${REFERENCE_MIME_EXTENSIONS.get(mime) ?? '.png'}` };
}

/** The first `b64_json` in an images response, or `null` if there is not one. */
export function firstImageBase64(body: unknown): string | null {
  if (!isRecord(body) || !Array.isArray(body['data'])) {
    return null;
  }
  for (const entry of body['data']) {
    if (isRecord(entry) && typeof entry['b64_json'] === 'string' && entry['b64_json'].length > 0) {
      return entry['b64_json'];
    }
  }
  return null;
}

/**
 * Prompt in, a texture file in `content/models/generated/` out.
 *
 * **The key never reaches the browser**, for the same reason as `/api/script`: it is read
 * from the Node shell and used here, and a `VITE_`-prefixed variable would be inlined into a
 * public bundle. See {@link proxyScriptPrompts}.
 *
 * ## Why this may write a file when `/api/models` may not
 *
 * The drop folder is deliberately read-only and has no upload endpoint — an unauthenticated
 * write path for arbitrary binaries is a bad thing to leave running on a laptop, and
 * "drag the file into the folder" is a better import workflow anyway. This route does not
 * reopen that. The bytes it writes never came from the request: they came from a call this
 * server made to OpenAI, and the filename is derived by {@link textureSlug} from the prompt
 * rather than taken from anything the caller sent. A posted reference image is forwarded
 * upstream and discarded — it is never written to disk, under any name.
 *
 * The result has to land in the repository rather than in a blob URL because a texture that
 * evaporates on reload is not an edit to the city, and because the next building wants to
 * be able to reuse it.
 */
function generateTextures(): Plugin {
  return {
    name: 'upstart:generate-textures',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? '';
        if (url !== TEXTURE_ROUTE && !url.startsWith(`${TEXTURE_ROUTE}?`)) {
          next();
          return;
        }
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'POST a prompt.' });
          return;
        }

        loadRootEnv();
        const apiKey = process.env['OPENAI_API_KEY'];
        if (apiKey === undefined || apiKey.length === 0) {
          sendJson(res, 503, {
            error: 'No OPENAI_API_KEY in the dev server environment.',
            hint: 'Put `OPENAI_API_KEY=sk-…` in .env at the repo root — the same file MESHY_API_KEY lives in — and press Generate again; no restart needed. A shell export works too. Never a VITE_ variable: that would ship the key in the bundle.',
          });
          return;
        }

        void (async (): Promise<void> => {
          let body: unknown;
          try {
            body = JSON.parse(await readBody(req, MAX_TEXTURE_BODY_BYTES));
          } catch (error) {
            sendJson(res, 400, { error: `Unreadable body: ${String(error)}` });
            return;
          }
          if (
            !isRecord(body) ||
            typeof body['prompt'] !== 'string' ||
            body['prompt'].trim().length === 0
          ) {
            sendJson(res, 422, {
              error: 'Body must be `{ prompt: string, reference?: string, name?: string }`.',
            });
            return;
          }

          const prompt = body['prompt'].trim();
          const rawReference = body['reference'];
          const model =
            typeof body['model'] === 'string' && body['model'].length > 0
              ? body['model']
              : (process.env['UPSTART_TEXTURE_MODEL'] ?? DEFAULT_TEXTURE_MODEL);
          const quality = process.env['UPSTART_TEXTURE_QUALITY'] ?? DEFAULT_TEXTURE_QUALITY;

          let reference: ParsedReference | null = null;
          if (typeof rawReference === 'string' && rawReference.length > 0) {
            reference = parseReferenceDataUrl(rawReference);
            if (reference === null) {
              sendJson(res, 422, {
                error: 'The reference must be a base64 data URL of a PNG, JPEG or WebP image.',
              });
              return;
            }
          }

          let upstream: Response;
          try {
            if (reference === null) {
              upstream = await fetch(OPENAI_IMAGES_URL, {
                method: 'POST',
                headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
                body: JSON.stringify({
                  model,
                  prompt,
                  n: 1,
                  size: TEXTURE_SIZE,
                  quality,
                  background: 'opaque',
                  output_format: TEXTURE_OUTPUT_FORMAT,
                  output_compression: TEXTURE_OUTPUT_COMPRESSION,
                }),
              });
            } else {
              // Multipart rather than the newer JSON `images: [{ image_url }]` form: this is
              // the shape every version of the edits endpoint has accepted, and `FormData`
              // and `Blob` are Node globals here, so it costs nothing to use the older one.
              const form = new FormData();
              form.append('model', model);
              form.append('prompt', prompt);
              form.append('n', '1');
              form.append('size', TEXTURE_SIZE);
              form.append('quality', quality);
              form.append('output_format', TEXTURE_OUTPUT_FORMAT);
              form.append('output_compression', String(TEXTURE_OUTPUT_COMPRESSION));
              // Copied into a plain `Uint8Array`: a Node `Buffer` may be backed by a
              // `SharedArrayBuffer`, which `BlobPart` does not accept.
              form.append(
                'image',
                new Blob([new Uint8Array(reference.bytes)], { type: reference.mime }),
                reference.filename,
              );
              upstream = await fetch(OPENAI_IMAGE_EDITS_URL, {
                method: 'POST',
                headers: { authorization: `Bearer ${apiKey}` },
                body: form,
              });
            }
          } catch (error) {
            sendJson(res, 502, { error: `Could not reach the API: ${String(error)}` });
            return;
          }

          const text = await upstream.text();
          if (!upstream.ok) {
            // Verbatim, for the same reason as the script proxy: 401 is a bad key, 403 an
            // unverified organisation, 400 a refused prompt, 429 a rate limit. Different fixes.
            sendJson(res, upstream.status, {
              error: 'Upstream refused the request.',
              upstream: text,
            });
            return;
          }

          let parsed: unknown;
          try {
            parsed = JSON.parse(text);
          } catch {
            sendJson(res, 502, { error: 'The image API returned something that is not JSON.' });
            return;
          }
          const base64 = firstImageBase64(parsed);
          if (base64 === null) {
            sendJson(res, 502, {
              error: 'The image API returned no image.',
              upstream: text.slice(0, 400),
            });
            return;
          }

          const bytes = Buffer.from(base64, 'base64');
          const slug = textureSlug(
            typeof body['name'] === 'string' && body['name'].length > 0 ? body['name'] : prompt,
          );
          let filePath: string;
          try {
            await mkdir(GENERATED_TEXTURES_DIR, { recursive: true });
            filePath = await freeTexturePath(GENERATED_TEXTURES_DIR, slug, imageExtensionOf(bytes));
            await writeFile(filePath, bytes);
          } catch (error) {
            sendJson(res, 500, { error: `Could not write the texture: ${String(error)}` });
            return;
          }

          const relativePath = relative(MODELS_DIR, filePath).split(sep).join(posix.sep);
          sendJson(res, 200, {
            path: relativePath,
            url: `${MODELS_ROUTE}${relativePath}`,
            bytes: bytes.length,
            model,
            reference: reference !== null,
          });
        })();
      });
    },
  };
}

/**
 * Cuts the city up for a phone as `build-static.mjs` does, in memory and only once one asks: a phone
 * on the same network, or a narrow window, goes the way it does in the published game.
 */
function servePhoneCity(): Plugin {
  let made: Promise<ReadonlyMap<string, Buffer>> | null = null;
  let madeOfMs = 0;
  async function pieceOf(name: string): Promise<Buffer | null> {
    const { mtimeMs } = await stat(CITY_FILE);
    if (made === null || mtimeMs !== madeOfMs) {
      madeOfMs = mtimeMs;
      const { phoneCity } = await import('./sf-phone-city.mjs');
      made = readFile(CITY_FILE).then(phoneCity);
    }
    return (await made).get(name) ?? null;
  }
  return {
    name: 'upstart:serve-phone-city',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? '';
        if (!url.startsWith(PHONE_CITY_ROUTE)) {
          next();
          return;
        }
        const name = url.slice(PHONE_CITY_ROUTE.length).split('?')[0] ?? '';
        const missing = (): void => {
          // The game then takes the whole city, as it does from a server that has no pieces.
          sendJson(res, 404, { error: `No such piece of the city: ${name}` });
        };
        pieceOf(name).then((bytes) => {
          if (bytes === null) {
            missing();
            return;
          }
          res.statusCode = 200;
          res.setHeader('content-type', 'application/octet-stream');
          res.setHeader('content-length', bytes.length);
          res.setHeader('cache-control', 'no-store');
          res.end(req.method === 'HEAD' ? undefined : bytes);
        }, missing);
      });
    },
  };
}

export function upstartDevServer(): readonly Plugin[] {
  return [
    serveBake(),
    serveFace(),
    servePhoneCity(),
    persistDeltas(),
    serveModels(),
    proxyScriptPrompts(),
    generateTextures(),
  ];
}

/** The URLs the browser half of the editor talks to. Kept beside the routes that serve them. */
export const DEV_SERVER_ROUTES = Object.freeze({
  bake: BAKE_ROUTE,
  face: FACE_ROUTE,
  deltas: DELTAS_ROUTE,
  modelsIndex: MODELS_INDEX_ROUTE,
  models: MODELS_ROUTE,
  script: SCRIPT_ROUTE,
  texture: TEXTURE_ROUTE,
});

export const DEV_SERVER_PATHS = Object.freeze({
  envFile: ENV_FILE,
  bakeDir: BAKE_DIR,
  faceDir: FACE_DIR,
  deltasDir: DELTAS_DIR,
  modelsDir: MODELS_DIR,
  generatedTexturesDir: GENERATED_TEXTURES_DIR,
});
