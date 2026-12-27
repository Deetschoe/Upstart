/**
 * A static file server for a bake directory.
 *
 * The seam this pipeline bakes against is "a directory of static files fetched over HTTP
 * from an object store". Everything in the bake — relative uris, exact `byteLength`, exact
 * `sha256`, three tiers fetched separately — is a claim about that seam, and a claim that
 * has only ever been tested by reading files off a local disk has not really been tested.
 * So the pipeline ships the smallest possible object store: GET, HEAD, 404, correct
 * `Content-Type`, correct `Content-Length`, and CORS open so a browser can use it.
 *
 * It exists for two callers. `pnpm bake:serve` points a browser (or UpstartEngine's dev
 * build) at the bake without anyone installing a web server; `validate/loadtest.ts` drives
 * it from Node and asserts the runtime's fetch sequence actually works end to end.
 *
 * It is a **development** server. It reads the file from disk on every request, has no
 * caching, no compression, no range support and no rate limiting, and it binds to loopback
 * by default. None of that is an oversight and none of it should be relaxed to make it
 * "production ready" — the production object store is S3 or R2, and this is a test double.
 */

import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, posix, resolve, sep } from 'node:path';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';

/** Content types for everything a bake contains. Anything else is served as bytes. */
const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.md': 'text/markdown; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
};

export interface RequestRecord {
  readonly method: string;
  /** Path relative to the served root, without a leading slash. */
  readonly path: string;
  readonly status: number;
  readonly byteLength: number;
}

export interface StaticServerOptions {
  /** Directory to serve. Everything outside it is unreachable. */
  readonly root: string;
  /** 0 asks the OS for a free port, which is what the load test wants. */
  readonly port?: number;
  readonly host?: string;
}

export interface StaticServer {
  /** Base URL with a trailing slash, ready to resolve a relative uri against. */
  readonly url: string;
  readonly port: number;
  /** Every request served, in order. The load test asserts the three-tier sequence on it. */
  readonly requests: readonly RequestRecord[];
  close(): Promise<void>;
}

function contentTypeFor(path: string): string {
  const dot = path.lastIndexOf('.');
  const extension = dot === -1 ? '' : path.slice(dot).toLowerCase();
  return CONTENT_TYPES[extension] ?? 'application/octet-stream';
}

/**
 * Resolves a request path to a file inside `root`, or null.
 *
 * Two independent defences, because path traversal is the one bug in a file server that
 * matters: the decoded path is normalised and rejected if it climbs out, and the resolved
 * absolute path is then checked to be a descendant of the resolved root. Either alone
 * would probably do; both cost nothing.
 */
function resolveWithin(root: string, requestPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(requestPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;

  const normalised = posix.normalize(decoded.replace(/^\/+/, ''));
  if (normalised.startsWith('..') || normalised.startsWith('/')) return null;

  const rootAbsolute = resolve(root);
  const candidate = resolve(join(rootAbsolute, ...normalised.split('/')));
  if (candidate !== rootAbsolute && !candidate.startsWith(rootAbsolute + sep)) return null;
  return candidate;
}

/** Starts the server and resolves once it is listening. */
export function startStaticServer(options: StaticServerOptions): Promise<StaticServer> {
  const host = options.host ?? '127.0.0.1';
  const requests: RequestRecord[] = [];

  const handle = (request: IncomingMessage, response: ServerResponse): void => {
    const method = request.method ?? 'GET';
    const rawPath = (request.url ?? '/').split('?')[0] ?? '/';

    const finish = (status: number, body: Uint8Array, type: string): void => {
      requests.push({
        method,
        path: rawPath.replace(/^\/+/, ''),
        status,
        byteLength: body.byteLength,
      });
      response.writeHead(status, {
        'content-type': type,
        'content-length': String(body.byteLength),
        // The bake is public static data with no credentials attached; a browser build of
        // the engine served from a different origin has to be able to read it.
        'access-control-allow-origin': '*',
        'cache-control': 'no-store',
      });
      if (method === 'HEAD') response.end();
      else response.end(body);
    };

    if (method !== 'GET' && method !== 'HEAD') {
      finish(405, new TextEncoder().encode('method not allowed\n'), 'text/plain; charset=utf-8');
      return;
    }

    const path = resolveWithin(options.root, rawPath);
    if (path === null || !existsSync(path) || !statSync(path).isFile()) {
      finish(404, new TextEncoder().encode('not found\n'), 'text/plain; charset=utf-8');
      return;
    }

    finish(200, new Uint8Array(readFileSync(path)), contentTypeFor(path));
  };

  const server: Server = createServer(handle);

  return new Promise<StaticServer>((fulfil, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 0, host, () => {
      const address = server.address();
      if (address === null || typeof address === 'string') {
        reject(new Error('the server bound to a pipe rather than a TCP port'));
        return;
      }
      fulfil({
        url: `http://${host}:${String(address.port)}/`,
        port: address.port,
        requests,
        close: () =>
          new Promise<void>((done, fail) => {
            server.close((error) => (error === undefined ? done() : fail(error)));
            // Without this, a keep-alive connection the load test never closed keeps the
            // process alive for the socket timeout and the test suite appears to hang.
            server.closeAllConnections();
          }),
      });
    });
  });
}
