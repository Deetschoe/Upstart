/**
 * The GrandFun authoring dev server.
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
 *   4. Reach an LLM with a key that must never be handed to the browser.
 */

import { createReadStream } from 'node:fs';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, join, normalize, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Plugin } from 'vite';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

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

const BAKE_ROUTE = '/bake/';
const FACE_ROUTE = '/face/';
const DELTAS_ROUTE = '/api/deltas/';
/** The catalogue of what is in the drop folder. */
const MODELS_INDEX_ROUTE = '/api/models';
/** The files themselves. Separate route because one is JSON and the other is bytes. */
const MODELS_ROUTE = '/content/models/';
const SCRIPT_ROUTE = '/api/script';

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
    name: 'grandfun:serve-bake',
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
              hint: `Expected ${BAKE_DIR}. Run \`pnpm --filter @grandfun/pipeline bake\` if that directory does not exist.`,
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
    name: 'grandfun:serve-face',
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
    name: 'grandfun:persist-deltas',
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
    name: 'grandfun:serve-models',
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
 * latency is part of the feel. Override with `GRANDFUN_SCRIPT_MODEL` for a harder prompt.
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
    name: 'grandfun:proxy-script-prompts',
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

        const apiKey = process.env['ANTHROPIC_API_KEY'];
        if (apiKey === undefined || apiKey.length === 0) {
          sendJson(res, 503, {
            error: 'No ANTHROPIC_API_KEY in the dev server environment.',
            hint: 'Export it in the shell you run `pnpm dev` from. Do not put it in a VITE_ variable — that would ship it in the bundle.',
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
                model: model ?? process.env['GRANDFUN_SCRIPT_MODEL'] ?? DEFAULT_SCRIPT_MODEL,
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

export function grandfunDevServer(): readonly Plugin[] {
  return [serveBake(), serveFace(), persistDeltas(), serveModels(), proxyScriptPrompts()];
}

/** The URLs the browser half of the editor talks to. Kept beside the routes that serve them. */
export const DEV_SERVER_ROUTES = Object.freeze({
  bake: BAKE_ROUTE,
  face: FACE_ROUTE,
  deltas: DELTAS_ROUTE,
  modelsIndex: MODELS_INDEX_ROUTE,
  models: MODELS_ROUTE,
  script: SCRIPT_ROUTE,
});

export const DEV_SERVER_PATHS = Object.freeze({
  bakeDir: BAKE_DIR,
  faceDir: FACE_DIR,
  deltasDir: DELTAS_DIR,
  modelsDir: MODELS_DIR,
});
