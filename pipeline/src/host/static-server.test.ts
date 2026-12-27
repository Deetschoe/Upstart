import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startStaticServer } from './static-server.js';
import type { StaticServer } from './static-server.js';

const root = mkdtempSync(join(tmpdir(), 'upstart-host-'));
mkdirSync(join(root, 'tiles', 'sf_m001_p006'), { recursive: true });

const GLB = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0]);
writeFileSync(join(root, 'tileset.json'), '{"schemaVersion":1}');
writeFileSync(join(root, 'tiles', 'sf_m001_p006', 'lod0.glb'), GLB);
writeFileSync(join(root, 'report.md'), '# report\n');
writeFileSync(join(root, 'secret.txt'), 'not part of the bake');

// A file the request path can only reach by climbing out of the served root.
const outside = mkdtempSync(join(tmpdir(), 'upstart-outside-'));
writeFileSync(join(outside, 'passwd'), 'root:x:0:0');

let server: StaticServer;
beforeAll(async () => {
  server = await startStaticServer({ root });
});
afterAll(async () => {
  await server.close();
  rmSync(root, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
});

describe('startStaticServer', () => {
  it('binds a real loopback port and hands back a base a relative uri resolves against', () => {
    // Every path in a bake is relative to `baseUri`, so the url has to end in a slash: a
    // missing one would make `new URL('tiles/x/lod0.glb', base)` drop the last segment.
    expect(server.url).toBe(`http://127.0.0.1:${String(server.port)}/`);
    expect(server.url.endsWith('/')).toBe(true);
    expect(server.port).toBeGreaterThan(0);
    expect(new URL('tiles/sf_m001_p006/lod0.glb', server.url).pathname).toBe(
      '/tiles/sf_m001_p006/lod0.glb',
    );
  });

  it('serves a file byte for byte, with the length the client will check against', () => {
    // `createHttpTileSource` compares what it received against a declared byteLength. A
    // server that transformed the bytes — transcoding, gzip without the header — would make
    // an honest bake look corrupt.
    return fetch(new URL('tiles/sf_m001_p006/lod0.glb', server.url)).then(async (response) => {
      expect(response.status).toBe(200);
      expect(response.headers.get('content-length')).toBe('12');
      expect(response.headers.get('content-type')).toBe('model/gltf-binary');
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(GLB);
    });
  });

  it('labels each of the bake formats', async () => {
    const typeOf = async (path: string): Promise<string | null> =>
      (await fetch(new URL(path, server.url))).headers.get('content-type');
    expect(await typeOf('tileset.json')).toBe('application/json; charset=utf-8');
    expect(await typeOf('report.md')).toBe('text/markdown; charset=utf-8');
    expect(await typeOf('secret.txt')).toBe('application/octet-stream');
  });

  it('answers HEAD with the headers and no body, which is how a size check works', async () => {
    const response = await fetch(new URL('tiles/sf_m001_p006/lod0.glb', server.url), {
      method: 'HEAD',
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-length')).toBe('12');
    expect((await response.arrayBuffer()).byteLength).toBe(0);
  });

  it('is readable from a browser build served from another origin', async () => {
    // The bake is public static data with no credentials. Without this header a browser
    // UpstartEngine on localhost:5173 could not read a bake on localhost:8080.
    const response = await fetch(new URL('tileset.json', server.url));
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    // And no caching, so editing a bake and reloading shows the edit rather than yesterday.
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('404s a missing file rather than hanging or 500ing', async () => {
    const response = await fetch(new URL('tiles/sf_p099_p099/lod0.glb', server.url));
    expect(response.status).toBe(404);
    expect(await response.text()).toBe('not found\n');
  });

  it('404s a directory, because a bake has no index pages', async () => {
    const response = await fetch(new URL('tiles/', server.url));
    expect(response.status).toBe(404);
  });

  it('refuses anything that is not a read', async () => {
    // An object store bucket is read-only to the runtime. Accepting a PUT here would let a
    // test accidentally depend on a capability production does not have.
    for (const method of ['PUT', 'POST', 'DELETE']) {
      const response = await fetch(new URL('tileset.json', server.url), { method });
      expect(response.status).toBe(405);
    }
  });

  it('ignores a query string, since the bake is addressed by path alone', async () => {
    const response = await fetch(new URL('tileset.json?v=2', server.url));
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('{"schemaVersion":1}');
  });
});

describe('startStaticServer, against a path that tries to leave the root', () => {
  it('refuses a traversal that would otherwise reach a real file', async () => {
    // The one bug in a file server that actually matters, and the only way to test it
    // honestly: aim at a file that genuinely exists one level above the served root, so a
    // missing guard is a 200 rather than a 404 for a path that was never going to resolve.
    // `..` is percent-encoded because Node's fetch normalises the literal form away.
    const escape = `/%2e%2e/${basename(outside)}/passwd`;
    const status = async (path: string): Promise<number> =>
      (await fetch(`http://127.0.0.1:${String(server.port)}${path}`)).status;
    expect(existsSync(join(root, '..', basename(outside), 'passwd'))).toBe(true);
    expect(await status(escape)).toBe(404);
    expect(await status(`/tiles/%2e%2e/%2e%2e/${basename(outside)}/passwd`)).toBe(404);
    expect(await status(`/..%2f${basename(outside)}%2fpasswd`)).toBe(404);
  });

  it('refuses a null byte, which some filesystems truncate on', async () => {
    const response = await fetch(`http://127.0.0.1:${String(server.port)}/tileset.json%00.txt`);
    expect(response.status).toBe(404);
  });

  it('serves a path that only looks like a traversal', async () => {
    // `tiles/x/../../tileset.json` normalises back inside the root and is a legal relative
    // reference. Rejecting it would be over-eager and would break a hand-written manifest.
    const response = await fetch(
      `http://127.0.0.1:${String(server.port)}/tiles/sf_m001_p006/%2e%2e/%2e%2e/tileset.json`,
    );
    expect(response.status).toBe(200);
  });
});

describe('the request log', () => {
  it('records every request in order, which is what the load test asserts on', async () => {
    const local = await startStaticServer({ root });
    try {
      await fetch(new URL('tileset.json', local.url));
      await fetch(new URL('nope.json', local.url));
      await fetch(new URL('tiles/sf_m001_p006/lod0.glb', local.url), { method: 'HEAD' });
      expect(
        local.requests.map((request) => [request.method, request.path, request.status]),
      ).toEqual([
        ['GET', 'tileset.json', 200],
        ['GET', 'nope.json', 404],
        ['HEAD', 'tiles/sf_m001_p006/lod0.glb', 200],
      ]);
      // The recorded byteLength is what the file weighs, even for a HEAD that sent nothing.
      expect(local.requests[2]?.byteLength).toBe(12);
    } finally {
      await local.close();
    }
  });

  it('strips the leading slash, so a path matches the uri in the manifest', async () => {
    const local = await startStaticServer({ root });
    try {
      await fetch(new URL('tiles/sf_m001_p006/lod0.glb', local.url));
      expect(local.requests[0]?.path).toBe('tiles/sf_m001_p006/lod0.glb');
    } finally {
      await local.close();
    }
  });
});

describe('close', () => {
  it('frees the port and stops answering', async () => {
    const local = await startStaticServer({ root });
    const url = new URL('tileset.json', local.url);
    expect((await fetch(url)).status).toBe(200);
    await local.close();
    await expect(fetch(url)).rejects.toThrow();
  });

  it('does not leave a keep-alive connection holding the process open', async () => {
    // Without `closeAllConnections`, a socket the load test never read to completion keeps
    // the event loop alive for the full socket timeout and the suite looks hung.
    const local = await startStaticServer({ root });
    await fetch(new URL('tileset.json', local.url));
    const start = process.hrtime.bigint();
    await local.close();
    const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
    expect(elapsedMs).toBeLessThan(1_000);
  });
});
