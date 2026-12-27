import { describe, expect, it } from 'vitest';

import {
  MAX_TEXTURE_REFERENCE_BYTES,
  TEXTURE_ENDPOINT,
  TEXTURE_REFERENCE_INSTRUCTION,
  TEXTURE_STYLE_PREAMBLE,
  TextureGenerationError,
  base64FromBytes,
  buildTexturePrompt,
  createTextureSourceClient,
  describeReferenceProblem,
  isSupportedReferenceType,
  parseGeneratedTexture,
  referenceDataUrl,
  textureErrorForStatus,
  type TextureFetch,
} from './texture-source.js';

// ---------------------------------------------------------------------------
// The prompt
// ---------------------------------------------------------------------------

describe('buildTexturePrompt', () => {
  it('puts the style rules ahead of the description', () => {
    const prompt = buildTexturePrompt('  red brick with sash windows  ');
    expect(prompt.startsWith(TEXTURE_STYLE_PREAMBLE)).toBe(true);
    expect(prompt.endsWith('red brick with sash windows')).toBe(true);
  });

  it('states the four things a texture map has to be', () => {
    // These are the failure modes the preamble exists to prevent — a photograph, in
    // perspective, with sky in it and the sun baked on. Asserted rather than trusted,
    // because losing one of them costs a round trip and a few cents every generation.
    expect(TEXTURE_STYLE_PREAMBLE).toContain('face-on');
    expect(TEXTURE_STYLE_PREAMBLE).toContain('edge to edge');
    expect(TEXTURE_STYLE_PREAMBLE).toContain('No baked lighting');
    expect(TEXTURE_STYLE_PREAMBLE).toContain('Not photorealistic');
  });
});

// ---------------------------------------------------------------------------
// References
// ---------------------------------------------------------------------------

describe('describeReferenceProblem', () => {
  it('accepts the three types the image API reads', () => {
    for (const type of ['image/png', 'image/jpeg', 'image/webp']) {
      expect(isSupportedReferenceType(type)).toBe(true);
      expect(describeReferenceProblem({ type, size: 1024 })).toBeNull();
    }
  });

  it('names the type it was given, so the message is actionable', () => {
    expect(describeReferenceProblem({ type: 'image/tiff', size: 1024 })).toContain('image/tiff');
    expect(describeReferenceProblem({ type: '', size: 1024 })).toContain('unknown type');
  });

  it('refuses a file past the cap before anything encodes it', () => {
    const problem = describeReferenceProblem({
      type: 'image/png',
      size: MAX_TEXTURE_REFERENCE_BYTES + 1,
    });
    expect(problem).toContain('8 MB');
  });
});

describe('base64FromBytes', () => {
  it('agrees with Buffer for a payload past the spread-argument limit', () => {
    // 200 KB: the size at which `btoa(String.fromCharCode(...bytes))` throws RangeError,
    // which is the entire reason this function chunks.
    const bytes = new Uint8Array(200_000);
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = index % 256;
    }
    expect(base64FromBytes(bytes)).toBe(Buffer.from(bytes).toString('base64'));
  });

  it('encodes empty input as empty', () => {
    expect(base64FromBytes(new Uint8Array(0))).toBe('');
  });
});

describe('referenceDataUrl', () => {
  const blobOf = (type: string, bytes: Uint8Array) => ({
    type,
    size: bytes.length,
    // Copied into a fresh `ArrayBuffer` rather than sliced out of `bytes.buffer`: the
    // latter is typed `ArrayBufferLike`, which a `Blob`-shaped `arrayBuffer()` does not
    // satisfy under `strict`.
    arrayBuffer: (): Promise<ArrayBuffer> => {
      const copy = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(copy).set(bytes);
      return Promise.resolve(copy);
    },
  });

  it('produces the data URL shape the route parses', async () => {
    const bytes = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
    await expect(referenceDataUrl(blobOf('image/png', bytes))).resolves.toBe(
      `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`,
    );
  });

  it('rejects an unsupported type without reading the bytes', async () => {
    let read = false;
    const blob = {
      type: 'image/gif',
      size: 10,
      arrayBuffer: (): Promise<ArrayBuffer> => {
        read = true;
        return Promise.resolve(new ArrayBuffer(10));
      },
    };
    await expect(referenceDataUrl(blob)).rejects.toBeInstanceOf(TextureGenerationError);
    expect(read).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Responses
// ---------------------------------------------------------------------------

describe('parseGeneratedTexture', () => {
  it('reads the route’s success envelope', () => {
    expect(
      parseGeneratedTexture({
        path: 'generated/red-brick.webp',
        url: '/content/models/generated/red-brick.webp',
        bytes: 148_233,
        model: 'gpt-image-1.5',
        reference: true,
      }),
    ).toEqual({
      path: 'generated/red-brick.webp',
      url: '/content/models/generated/red-brick.webp',
      bytes: 148_233,
      model: 'gpt-image-1.5',
      fromReference: true,
    });
  });

  it('is null for anything without a path and a url', () => {
    expect(parseGeneratedTexture(null)).toBeNull();
    expect(parseGeneratedTexture({ path: 'x.webp' })).toBeNull();
    expect(parseGeneratedTexture({ url: '/y.webp' })).toBeNull();
    expect(parseGeneratedTexture({ path: '', url: '/y.webp' })).toBeNull();
  });

  it('tolerates a missing byte count rather than failing the generation', () => {
    expect(parseGeneratedTexture({ path: 'a.webp', url: '/a.webp' })?.bytes).toBe(0);
  });
});

describe('textureErrorForStatus', () => {
  it('turns a 503 into the one message that says what to do', () => {
    const error = textureErrorForStatus(
      503,
      JSON.stringify({
        error: 'No OPENAI_API_KEY in the dev server environment.',
        hint: 'Export it.',
      }),
    );
    expect(error.kind).toBe('no-api-key');
    expect(error.message).toContain('OPENAI_API_KEY');
    expect(error.message).toContain('Export it.');
  });

  it('passes the upstream body through on a refusal', () => {
    const error = textureErrorForStatus(
      403,
      JSON.stringify({ error: 'Upstream refused the request.', upstream: '{"code":"unverified"}' }),
    );
    expect(error.kind).toBe('upstream-refused');
    expect(error.detail).toContain('unverified');
  });

  it('distinguishes a write failure from an API failure', () => {
    expect(textureErrorForStatus(500, '').kind).toBe('not-written');
    expect(textureErrorForStatus(502, '').kind).toBe('upstream-unreachable');
    expect(textureErrorForStatus(422, '').kind).toBe('bad-shape');
  });

  it('survives a body that is not JSON', () => {
    const error = textureErrorForStatus(500, '<html>nginx</html>');
    expect(error.detail).toBe('<html>nginx</html>');
  });
});

// ---------------------------------------------------------------------------
// The client
// ---------------------------------------------------------------------------

function stubFetch(
  status: number,
  body: string,
): { fetch: TextureFetch; calls: { url: string; body: unknown }[] } {
  const calls: { url: string; body: unknown }[] = [];
  const fetch: TextureFetch = (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) as unknown });
    return Promise.resolve({
      ok: status >= 200 && status < 300,
      status,
      text: () => Promise.resolve(body),
    });
  };
  return { fetch, calls };
}

describe('createTextureSourceClient', () => {
  const success = JSON.stringify({
    path: 'generated/brick.webp',
    url: '/content/models/generated/brick.webp',
    bytes: 1024,
    model: 'gpt-image-1.5',
    reference: false,
  });

  it('posts the composed prompt to the dev-server route', async () => {
    const { fetch, calls } = stubFetch(200, success);
    const client = createTextureSourceClient({ fetch });
    await client.generate({ description: 'red brick' });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(TEXTURE_ENDPOINT);
    const posted = calls[0]?.body as Record<string, unknown>;
    expect(String(posted['prompt'])).toContain(TEXTURE_STYLE_PREAMBLE);
    expect(String(posted['prompt'])).toContain('red brick');
    // No reference, so no reference instruction — it would be a lie to the model.
    expect(String(posted['prompt'])).not.toContain(TEXTURE_REFERENCE_INSTRUCTION);
    expect(posted['reference']).toBeUndefined();
  });

  it('adds the reference instruction only when a reference is sent', async () => {
    const { fetch, calls } = stubFetch(200, success);
    const client = createTextureSourceClient({ fetch });
    await client.generate({
      description: 'this building',
      reference: 'data:image/png;base64,AAA=',
    });

    const posted = calls[0]?.body as Record<string, unknown>;
    expect(String(posted['prompt'])).toContain(TEXTURE_REFERENCE_INSTRUCTION);
    expect(posted['reference']).toBe('data:image/png;base64,AAA=');
  });

  it('refuses an empty description without a round trip', async () => {
    const { fetch, calls } = stubFetch(200, success);
    const client = createTextureSourceClient({ fetch });
    await expect(client.generate({ description: '   ' })).rejects.toMatchObject({
      kind: 'bad-shape',
    });
    expect(calls).toHaveLength(0);
  });

  it('reports an unreachable dev server as such rather than as an API failure', async () => {
    const fetch: TextureFetch = () => Promise.reject(new Error('ECONNREFUSED'));
    const client = createTextureSourceClient({ fetch });
    await expect(client.generate({ description: 'brick' })).rejects.toMatchObject({
      kind: 'unreachable',
      status: 0,
    });
  });

  it('fails loudly when a 200 does not say where the file went', async () => {
    const { fetch } = stubFetch(200, JSON.stringify({ ok: true }));
    const client = createTextureSourceClient({ fetch });
    await expect(client.generate({ description: 'brick' })).rejects.toMatchObject({
      kind: 'unreadable-response',
    });
  });
});
