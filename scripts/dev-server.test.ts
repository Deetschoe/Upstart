import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  DEV_SERVER_PATHS,
  DEV_SERVER_ROUTES,
  firstImageBase64,
  freeTexturePath,
  imageExtensionOf,
  loadRootEnv,
  parseReferenceDataUrl,
  textureSlug,
} from './dev-server.js';

describe('DEV_SERVER_ROUTES', () => {
  it('serves generated textures from inside the drop folder', () => {
    // The whole design rests on this: `/api/models` walks `content/models/`, so a texture
    // written under it is listed, served and reusable without a second route.
    expect(DEV_SERVER_PATHS.generatedTexturesDir.startsWith(DEV_SERVER_PATHS.modelsDir)).toBe(true);
    expect(DEV_SERVER_ROUTES.texture).toBe('/api/texture');
  });
});

describe('textureSlug', () => {
  it('makes a readable filename out of a description', () => {
    expect(textureSlug('Red brick Mission storefront, tall sash windows')).toBe(
      'red-brick-mission-storefront-tall-sash',
    );
  });

  it('keeps the name short enough to read in a picker', () => {
    const slug = textureSlug('a '.repeat(200));
    expect(slug.length).toBeLessThanOrEqual(48);
  });

  it('never returns an empty name', () => {
    expect(textureSlug('...')).toBe('texture');
    expect(textureSlug('')).toBe('texture');
  });

  it('strips anything that is not safe in a path', () => {
    expect(textureSlug('../../etc/passwd')).toBe('etc-passwd');
    expect(textureSlug('a/b\\c')).toBe('a-b-c');
  });
});

describe('imageExtensionOf', () => {
  it('reads the format from the bytes rather than from what we asked for', () => {
    const webp = Buffer.concat([
      Buffer.from('RIFF', 'ascii'),
      Buffer.from([0, 0, 0, 0]),
      Buffer.from('WEBP', 'ascii'),
    ]);
    expect(imageExtensionOf(webp)).toBe('.webp');
    expect(imageExtensionOf(Buffer.from('89504e470d0a1a0a0000', 'hex'))).toBe('.png');
    expect(imageExtensionOf(Buffer.from('ffd8ffe000104a46', 'hex'))).toBe('.jpg');
  });

  it('does not guess at bytes it does not recognise', () => {
    expect(imageExtensionOf(Buffer.from('not an image'))).toBe('.bin');
    expect(imageExtensionOf(Buffer.alloc(0))).toBe('.bin');
  });
});

describe('parseReferenceDataUrl', () => {
  it('reads a PNG data URL', () => {
    const bytes = Buffer.from([137, 80, 78, 71]);
    const parsed = parseReferenceDataUrl(`data:image/png;base64,${bytes.toString('base64')}`);
    expect(parsed?.mime).toBe('image/png');
    expect(parsed?.filename).toBe('reference.png');
    expect(parsed?.bytes.equals(bytes)).toBe(true);
  });

  it('names the file by its type, because the edits endpoint reads the extension', () => {
    expect(parseReferenceDataUrl('data:image/jpeg;base64,/9j/4AAQ')?.filename).toBe(
      'reference.jpg',
    );
    expect(parseReferenceDataUrl('data:image/webp;base64,UklGRg==')?.filename).toBe(
      'reference.webp',
    );
  });

  it('refuses anything that is not one of the three image types', () => {
    expect(parseReferenceDataUrl('data:image/gif;base64,R0lGOD')).toBeNull();
    expect(parseReferenceDataUrl('data:text/html;base64,PGh0bWw+')).toBeNull();
    expect(parseReferenceDataUrl('https://example.com/photo.png')).toBeNull();
    expect(parseReferenceDataUrl('data:image/png;base64,')).toBeNull();
  });
});

describe('firstImageBase64', () => {
  it('takes the first image out of an images response', () => {
    expect(firstImageBase64({ data: [{ b64_json: 'AAA=' }, { b64_json: 'BBB=' }] })).toBe('AAA=');
  });

  it('skips entries that carry no image, rather than returning an empty file', () => {
    expect(firstImageBase64({ data: [{ revised_prompt: 'x' }, { b64_json: 'BBB=' }] })).toBe(
      'BBB=',
    );
    expect(firstImageBase64({ data: [{ b64_json: '' }] })).toBeNull();
    expect(firstImageBase64({ data: [] })).toBeNull();
    expect(firstImageBase64({ error: { message: 'nope' } })).toBeNull();
    expect(firstImageBase64(null)).toBeNull();
  });
});

describe('freeTexturePath', () => {
  let directory = '';

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'grandfun-textures-'));
  });

  afterAll(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('uses the bare slug when nothing is in the way', async () => {
    expect(basename(await freeTexturePath(directory, 'brick-facade', '.webp'))).toBe(
      'brick-facade.webp',
    );
  });

  it('counts up rather than overwriting a texture already on disk', async () => {
    // Two prompts describing the same thing is the normal case, not the edge case: the
    // second one must not silently replace the facade the first one is already wearing.
    await writeFile(join(directory, 'brick-facade.webp'), 'first');
    expect(basename(await freeTexturePath(directory, 'brick-facade', '.webp'))).toBe(
      'brick-facade-2.webp',
    );

    await writeFile(join(directory, 'brick-facade-2.webp'), 'second');
    expect(basename(await freeTexturePath(directory, 'brick-facade', '.webp'))).toBe(
      'brick-facade-3.webp',
    );
  });

  it('keeps the extension the sniffed bytes asked for', async () => {
    expect(basename(await freeTexturePath(directory, 'sign', '.png'))).toBe('sign.png');
  });
});

describe('loadRootEnv', () => {
  let directory = '';

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'grandfun-env-'));
  });

  afterAll(async () => {
    await rm(directory, { recursive: true, force: true });
    delete process.env['GRANDFUN_ENV_TEST'];
    delete process.env['GRANDFUN_ENV_TEST_SHELL'];
  });

  it('reads a repo-root .env into process.env', async () => {
    const path = join(directory, 'loaded.env');
    await writeFile(path, 'GRANDFUN_ENV_TEST=from-file\n');

    expect(loadRootEnv(path)).toBe(true);
    expect(process.env['GRANDFUN_ENV_TEST']).toBe('from-file');
  });

  it('lets the shell win over the file', async () => {
    // `OPENAI_API_KEY=… pnpm dev` has to beat a stale line in .env, or debugging a key
    // becomes "which of these two places is it reading".
    process.env['GRANDFUN_ENV_TEST_SHELL'] = 'from-shell';
    const path = join(directory, 'shell.env');
    await writeFile(path, 'GRANDFUN_ENV_TEST_SHELL=from-file\n');

    loadRootEnv(path);

    expect(process.env['GRANDFUN_ENV_TEST_SHELL']).toBe('from-shell');
  });

  it('treats a missing file as "no file", not as an error', () => {
    // CI has no .env and must still boot the dev server.
    expect(loadRootEnv(join(directory, 'absent.env'))).toBe(false);
  });

  it('points at the repo root, beside the file the meshy scripts read', () => {
    expect(DEV_SERVER_PATHS.envFile.endsWith('/.env')).toBe(true);
  });
});
