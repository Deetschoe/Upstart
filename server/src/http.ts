/**
 * The static half of the process: the built client, the baked city, and `/healthz`.
 *
 * One origin serves `/`, `/bake/…` and `/ws`, which is why there is no CORS configuration
 * anywhere in this repository. `DEFAULT_CITY_BASE_URI` is `'/bake/'` and keeps working
 * unchanged because of it.
 *
 * The bake is not in the image. It lives on a mounted volume, so re-baking the world is
 * writing files to a volume rather than redeploying code — which matters because the bake is
 * gitignored and regenerating it needs network access to sources that fail often enough to
 * matter. An absent volume is therefore an ordinary state, not an error: a null city renders
 * as empty ground and the relay still runs.
 */

import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { createServer } from 'node:http';

import type { Gate } from './gate.js';
import { join, normalize, resolve, sep } from 'node:path';

const HEALTH_PATH = '/healthz';
const BAKE_ROUTE = '/bake/';
const FACE_ROUTE = '/face/';

/**
 * Tile assets are content-addressed and their digests are verified by `TileSource`, so a
 * stale cached tile is impossible by construction and a year is safe.
 */
const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable';
/** Vite fingerprints everything under `assets/`; an hour is a compromise for what it does not. */
const CLIENT_CACHE = 'public, max-age=3600';
/** The entry point names every other file, so a cached one pins a whole stale deploy. */
const NO_CACHE = 'no-cache';

const CONTENT_TYPES = new Map<string, string>([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.map', 'application/json; charset=utf-8'],
  ['.wasm', 'application/wasm'],
  ['.glb', 'model/gltf-binary'],
  ['.gltf', 'model/gltf+json'],
  ['.bin', 'application/octet-stream'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.svg', 'image/svg+xml'],
  ['.ico', 'image/x-icon'],
  ['.txt', 'text/plain; charset=utf-8'],
]);

export interface HttpServerOptions {
  /** The built client (`dist/`), or null to serve no client at all. */
  readonly clientDir: string | null;
  /** The baked city, or null when no volume is mounted. */
  readonly bakeDir: string | null;
  /**
   * The MediaPipe face model and WASM runtime, or null when face tracking is not
   * provisioned. Same volume story as the bake: fetched only after the camera opt-in,
   * so deliberately not part of the image or the 8 MB client payload.
   */
  readonly faceDir?: string | null;
  /**
   * Shared-password gate. Omitted or null means an open site, which is the correct default:
   * a game meant to be public must not be locked out by a variable nobody set.
   */
  readonly gate?: Gate | null;
}

function extensionOf(path: string): string {
  const dot = path.lastIndexOf('.');
  return dot === -1 ? '' : path.slice(dot).toLowerCase();
}

/**
 * Resolve `relativePath` inside `root`, or return null if it escapes.
 *
 * Copied in spirit from `scripts/dev-server.ts` rather than imported: Node code in `server/`
 * may not import `scripts/`, and a path-confinement check is the last thing that should be
 * shared across a boundary it is not allowed to cross.
 *
 * The `sep` suffix on the prefix test is load-bearing: without it a sibling directory whose
 * name merely starts with the root's name (`.../bake-scratch` against `.../bake`) passes a
 * naive `startsWith` and escapes the sandbox. Decoding first matters just as much — `%2e%2e%2f`
 * is `../` to the filesystem and not to a naive string test.
 */
function resolveWithin(root: string, relativePath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(relativePath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const target = resolve(root, normalize(decoded));
  if (target !== root && !target.startsWith(root + sep)) return null;
  return target;
}

function sendText(res: ServerResponse, statusCode: number, body: string): void {
  res.statusCode = statusCode;
  res.setHeader('content-type', 'text/plain; charset=utf-8');
  res.setHeader('content-length', Buffer.byteLength(body));
  res.setHeader('cache-control', 'no-store');
  res.end(body);
}

async function sendFile(
  res: ServerResponse,
  filePath: string,
  cacheControl: string,
  headOnly: boolean,
): Promise<boolean> {
  let fileStat;
  try {
    fileStat = await stat(filePath);
  } catch {
    return false;
  }
  if (!fileStat.isFile()) return false;

  res.statusCode = 200;
  res.setHeader(
    'content-type',
    CONTENT_TYPES.get(extensionOf(filePath)) ?? 'application/octet-stream',
  );
  res.setHeader('content-length', fileStat.size);
  res.setHeader('cache-control', cacheControl);
  if (headOnly) {
    res.end();
    return true;
  }
  createReadStream(filePath).pipe(res);
  return true;
}

async function handle(
  req: IncomingMessage,
  res: ServerResponse,
  options: HttpServerOptions,
): Promise<void> {
  // Before anything else, including the method check: an unauthenticated caller learns
  // nothing about what this server does, not even which verbs it accepts.
  const gate = options.gate ?? null;
  if (gate !== null && !gate.allows(req)) {
    gate.challenge(req, res);
    return;
  }
  gate?.issue(req, res);

  const method = req.method ?? 'GET';
  if (method !== 'GET' && method !== 'HEAD') {
    sendText(res, 405, 'Method not allowed.');
    return;
  }
  const headOnly = method === 'HEAD';
  const pathname = new URL(req.url ?? '/', 'http://server.invalid').pathname;

  if (pathname === HEALTH_PATH) {
    sendText(res, 200, 'ok');
    return;
  }

  if (pathname.startsWith(BAKE_ROUTE)) {
    if (options.bakeDir === null) {
      sendText(res, 404, 'No bake is mounted.');
      return;
    }
    const filePath = resolveWithin(options.bakeDir, pathname.slice(BAKE_ROUTE.length));
    if (filePath === null) {
      sendText(res, 400, 'Bad path.');
      return;
    }
    if (!(await sendFile(res, filePath, IMMUTABLE_CACHE, headOnly))) {
      sendText(res, 404, 'Not found.');
    }
    return;
  }

  if (pathname.startsWith(FACE_ROUTE)) {
    const faceDir = options.faceDir ?? null;
    if (faceDir === null) {
      sendText(res, 404, 'No face assets are mounted.');
      return;
    }
    const filePath = resolveWithin(faceDir, pathname.slice(FACE_ROUTE.length));
    if (filePath === null) {
      sendText(res, 400, 'Bad path.');
      return;
    }
    // The model and WASM are pinned versions recorded in content/face/README.md, so a
    // long cache is safe the same way the digest-addressed bake's is.
    if (!(await sendFile(res, filePath, IMMUTABLE_CACHE, headOnly))) {
      sendText(res, 404, 'Not found.');
    }
    return;
  }

  if (options.clientDir === null) {
    sendText(res, 404, 'No client build is mounted.');
    return;
  }
  const filePath = resolveWithin(
    options.clientDir,
    pathname === '/' ? 'index.html' : pathname.slice(1),
  );
  if (filePath === null) {
    sendText(res, 400, 'Bad path.');
    return;
  }
  const cacheControl = filePath.endsWith('index.html') ? NO_CACHE : CLIENT_CACHE;
  if (await sendFile(res, filePath, cacheControl, headOnly)) return;

  // SPA fallback, but only for paths that could be a route. Answering a missing `.js` with
  // HTML produces a syntax error in the console instead of a 404, which is a far worse hour.
  if (extensionOf(pathname) !== '') {
    sendText(res, 404, 'Not found.');
    return;
  }
  if (!(await sendFile(res, join(options.clientDir, 'index.html'), NO_CACHE, headOnly))) {
    sendText(res, 404, 'Not found.');
  }
}

export function createHttpServer(options: HttpServerOptions): Server {
  return createServer((req, res) => {
    void handle(req, res, options).catch(() => sendText(res, 500, 'Internal error.'));
  });
}
