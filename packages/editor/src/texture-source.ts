/**
 * A description of a wall in, a texture file in the drop folder out.
 *
 * The browser never sees an API key. `scripts/dev-server.ts` holds `OPENAI_API_KEY` from
 * the shell it was started in, calls the OpenAI image API, writes the result into
 * `content/models/generated/` and answers with the URL it can be fetched from. This module
 * talks only to that local route. Do not add a `VITE_`-prefixed key, a key field in the
 * panel, or a direct call to `api.openai.com` — a `VITE_` variable is inlined into the
 * bundle, which is how a personal key ends up in a public build. Same rule, same reasons, as
 * `script-source.ts`.
 *
 * ## Why the file is written server-side rather than kept as a blob
 *
 * A texture held as an object URL dies with the tab, and the next building cannot reuse it.
 * Writing it into the drop folder means `/api/models` lists it, the inspector's picker
 * offers it on every other building, and it survives a reload — which is the difference
 * between generating a facade and *building* with one. It also means it shows up in
 * `git status`, which is correct: an authored texture is source.
 *
 * ## What this does not do
 *
 * It does not assign anything. It returns a URL and the caller decides what that means —
 * in practice `overlay.ts` turns it into a `createSetPropertyCommand` per slot so the whole
 * generation is one undo entry. Nothing here touches a material.
 */

// ---------------------------------------------------------------------------
// The prompt
// ---------------------------------------------------------------------------

/**
 * What every generated texture is asked to be, before the user's own words.
 *
 * The image models default to photography: asked for "a Victorian bay window" they return a
 * photograph of a house, in perspective, with sky and pavement and a parked car in it. None
 * of that can be a wall texture. This preamble states the four things that actually matter —
 * flat-on, edge to edge, no lighting baked in, GrandFun's stylised palette — and it is a
 * constant rather than a suggestion in the panel's placeholder because getting it wrong
 * costs a round trip and a few cents every time.
 *
 * "No baked shadows" is the one worth defending: the renderer has exactly one realtime
 * shadow caster and flat, cheaply-lit materials, so a map that arrives with its own painted
 * highlights fights the scene's lighting from every angle except the one it was drawn for.
 */
export const TEXTURE_STYLE_PREAMBLE = `A flat, straight-on texture map for a building surface in a stylised city game.

Requirements:
- Orthographic and face-on. No perspective, no vanishing points, no camera angle.
- The surface fills the whole frame, edge to edge. No sky, no ground, no street, no
  neighbouring buildings, no border, no margin, no drop shadow around the image.
- Flat, readable colour with clean shapes. Not photorealistic, not painterly, not 3D-rendered.
- No baked lighting: no sun, no cast shadows, no highlights, no ambient occlusion. The
  renderer lights it.
- No people, no vehicles, no text or signage unless the description asks for it.

The surface to draw:`;

/** The preamble and the user's description, as the one string the image API takes. */
export function buildTexturePrompt(description: string, preamble = TEXTURE_STYLE_PREAMBLE): string {
  return `${preamble}\n\n${description.trim()}`;
}

/**
 * The extra sentence a reference photograph gets.
 *
 * Without it the edits endpoint treats the photo as something to retouch and hands back a
 * slightly-adjusted photograph — still in perspective, still with sky in it. What is wanted
 * is the *same building*, redrawn flat: the reference is the subject, not the canvas.
 */
export const TEXTURE_REFERENCE_INSTRUCTION =
  'Redraw the building in the reference image as a flat, face-on texture map following the ' +
  'requirements above. Keep its materials, colours, window layout and proportions; discard ' +
  'its perspective, its lighting, its surroundings and anything that is not the facade.';

// ---------------------------------------------------------------------------
// References
// ---------------------------------------------------------------------------

/** What the route will forward to the image API. Anything else is refused before the post. */
export const TEXTURE_REFERENCE_TYPES = Object.freeze(['image/png', 'image/jpeg', 'image/webp']);

/**
 * 8 MB of file, which is ~10.7 MB of base64 against the route's 12 MB body cap.
 *
 * Checked here as well as on the server so that dragging in a 40 MB TIFF fails instantly and
 * says why, rather than after the browser has spent a second encoding it.
 */
export const MAX_TEXTURE_REFERENCE_BYTES = 8 * 1024 * 1024;

export function isSupportedReferenceType(type: string): boolean {
  return TEXTURE_REFERENCE_TYPES.includes(type);
}

/** `null` when the file is fine; otherwise the sentence to show instead of generating. */
export function describeReferenceProblem(file: { type: string; size: number }): string | null {
  if (!isSupportedReferenceType(file.type)) {
    return `A reference must be a PNG, JPEG or WebP. That one is ${file.type.length === 0 ? 'of unknown type' : file.type}.`;
  }
  if (file.size > MAX_TEXTURE_REFERENCE_BYTES) {
    return `A reference must be under ${String(Math.round(MAX_TEXTURE_REFERENCE_BYTES / (1024 * 1024)))} MB. That one is ${(file.size / (1024 * 1024)).toFixed(1)} MB.`;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/** One kind per distinct fix, for the same reason as `ScriptGenerationErrorKind`. */
export const TEXTURE_GENERATION_ERROR_KINDS = Object.freeze([
  /** No `OPENAI_API_KEY` in the dev server's environment (503). */
  'no-api-key',
  /** The proxy could not read the body we sent (400). */
  'bad-request',
  /** The proxy rejected the body's shape, or the reference's (422). */
  'bad-shape',
  /** The proxy could not reach the API at all (502) — offline, DNS, firewall. */
  'upstream-unreachable',
  /** The API refused: bad key, unverified organisation, refused prompt, rate limit. */
  'upstream-refused',
  /** The image arrived but could not be written into the drop folder (500). */
  'not-written',
  /** The dev server is not running, or the browser could not reach it. */
  'unreachable',
  /** A 200 whose body is not a result we can read. */
  'unreadable-response',
] as const);

export type TextureGenerationErrorKind = (typeof TEXTURE_GENERATION_ERROR_KINDS)[number];

export class TextureGenerationError extends Error {
  readonly kind: TextureGenerationErrorKind;
  /** The HTTP status, or `0` when the request never produced one. */
  readonly status: number;
  /** The upstream API's own message, when there was one. Worth showing verbatim. */
  readonly detail: string | null;

  constructor(
    kind: TextureGenerationErrorKind,
    message: string,
    status: number,
    detail: string | null = null,
  ) {
    super(message);
    this.name = 'TextureGenerationError';
    this.kind = kind;
    this.status = status;
    this.detail = detail;
  }
}

// ---------------------------------------------------------------------------
// Response parsing
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** What the route answers with on success. */
export interface GeneratedTexture {
  /** Slash-separated, relative to `content/models/`. What the palette calls it. */
  readonly path: string;
  /** Fetchable now, and listed by `/api/models` from here on. */
  readonly url: string;
  readonly bytes: number;
  /** The image model that drew it, so the status line can say which one. */
  readonly model: string;
  /** Whether a reference image was used. */
  readonly fromReference: boolean;
}

/** Hand-written and dependency-free, next to the type it guards. */
export function parseGeneratedTexture(body: unknown): GeneratedTexture | null {
  if (!isRecord(body)) {
    return null;
  }
  const path = body['path'];
  const url = body['url'];
  const bytes = body['bytes'];
  if (
    typeof path !== 'string' ||
    path.length === 0 ||
    typeof url !== 'string' ||
    url.length === 0
  ) {
    return null;
  }
  return Object.freeze({
    path,
    url,
    bytes: typeof bytes === 'number' && Number.isFinite(bytes) ? bytes : 0,
    model: typeof body['model'] === 'string' ? body['model'] : 'unknown',
    fromReference: body['reference'] === true,
  });
}

/** The proxy's error envelope: `{ error, hint?, upstream? }`. Best-effort. */
function readErrorEnvelope(text: string): { message: string | null; detail: string | null } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { message: null, detail: text.length === 0 ? null : text };
  }
  if (!isRecord(parsed)) {
    return { message: null, detail: text };
  }
  const error = parsed['error'];
  const hint = parsed['hint'];
  const upstream = parsed['upstream'];
  const message =
    typeof error === 'string' ? (typeof hint === 'string' ? `${error} ${hint}` : error) : null;
  const detail = typeof upstream === 'string' ? upstream : null;
  return { message, detail };
}

export function textureErrorForStatus(status: number, text: string): TextureGenerationError {
  const { message, detail } = readErrorEnvelope(text);
  switch (status) {
    case 503:
      return new TextureGenerationError(
        'no-api-key',
        message ??
          'The dev server has no OPENAI_API_KEY. Export it in the shell you run `pnpm dev` from, then restart it.',
        status,
        detail,
      );
    case 400:
      return new TextureGenerationError(
        'bad-request',
        message ?? 'The dev server could not read the request body.',
        status,
        detail,
      );
    case 422:
      return new TextureGenerationError(
        'bad-shape',
        message ?? 'The dev server rejected the request shape.',
        status,
        detail,
      );
    case 500:
      return new TextureGenerationError(
        'not-written',
        message ?? 'The image arrived but could not be written into content/models/generated/.',
        status,
        detail,
      );
    case 502:
      return new TextureGenerationError(
        'upstream-unreachable',
        message ?? 'The dev server could not reach the OpenAI API. Check the machine is online.',
        status,
        detail,
      );
    default:
      return new TextureGenerationError(
        'upstream-refused',
        // 401 is a bad key, 403 an organisation that has not completed OpenAI's
        // verification for the image models, 400 a refused prompt, 429 a rate limit — all
        // different fixes, so the API's own words go through untouched.
        message ?? `The OpenAI image API refused the request (HTTP ${String(status)}).`,
        status,
        detail,
      );
  }
}

// ---------------------------------------------------------------------------
// The client
// ---------------------------------------------------------------------------

/** The subset of `fetch` this module uses. `globalThis.fetch` satisfies it. */
export type TextureFetch = (
  url: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body: string;
    signal?: AbortSignal;
  },
) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

export interface TextureGenerationRequest {
  /** What the wall should look like, in the user's own words. */
  readonly description: string;
  /** A photograph to work from, as a base64 data URL. Optional. */
  readonly reference?: string | null;
  /** Names the file. Defaults to words taken from the description. */
  readonly name?: string;
  /** Overrides the dev server's default image model. */
  readonly model?: string;
  readonly signal?: AbortSignal;
}

export interface TextureSourceClient {
  generate(request: TextureGenerationRequest): Promise<GeneratedTexture>;
}

export interface TextureSourceClientOptions {
  readonly fetch: TextureFetch;
  /** Defaults to the dev server's `/api/texture`. */
  readonly endpoint?: string;
  /** Overrides {@link TEXTURE_STYLE_PREAMBLE}. Useful when iterating on it. */
  readonly preamble?: string;
  readonly model?: string;
}

export const TEXTURE_ENDPOINT = '/api/texture';

export function createTextureSourceClient(
  options: TextureSourceClientOptions,
): TextureSourceClient {
  const endpoint = options.endpoint ?? TEXTURE_ENDPOINT;
  const preamble = options.preamble ?? TEXTURE_STYLE_PREAMBLE;
  const defaultModel = options.model;
  const doFetch = options.fetch;

  return {
    async generate(request): Promise<GeneratedTexture> {
      const description = request.description.trim();
      if (description.length === 0) {
        throw new TextureGenerationError('bad-shape', 'Describe the surface first.', 0);
      }
      const reference = request.reference ?? null;
      const prompt =
        reference === null
          ? buildTexturePrompt(description, preamble)
          : `${buildTexturePrompt(description, preamble)}\n\n${TEXTURE_REFERENCE_INSTRUCTION}`;
      const model = request.model ?? defaultModel;
      const signal = request.signal;

      let response: { ok: boolean; status: number; text(): Promise<string> };
      try {
        response = await doFetch(endpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            prompt,
            ...(reference === null ? {} : { reference }),
            ...(request.name === undefined ? {} : { name: request.name }),
            ...(model === undefined ? {} : { model }),
          }),
          ...(signal === undefined ? {} : { signal }),
        });
      } catch (error) {
        throw new TextureGenerationError(
          'unreachable',
          `Could not reach ${endpoint}. Is \`pnpm dev\` running?`,
          0,
          error instanceof Error ? error.message : String(error),
        );
      }

      const text = await response.text();
      if (!response.ok) {
        throw textureErrorForStatus(response.status, text);
      }

      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        throw new TextureGenerationError(
          'unreadable-response',
          'The dev server returned something that is not JSON.',
          response.status,
          text.slice(0, 400),
        );
      }

      const generated = parseGeneratedTexture(body);
      if (generated === null) {
        throw new TextureGenerationError(
          'unreadable-response',
          'The dev server did not say where it wrote the texture.',
          response.status,
          text.slice(0, 400),
        );
      }
      return generated;
    },
  };
}

// ---------------------------------------------------------------------------
// Turning a picked file into something postable
// ---------------------------------------------------------------------------

/**
 * Base64, in 8 KB chunks.
 *
 * `btoa(String.fromCharCode(...bytes))` is the one-liner everybody writes and it throws
 * `RangeError: too many arguments` somewhere around a hundred kilobytes, because the spread
 * becomes one argument per byte. A reference photograph is megabytes. The chunk size is
 * arbitrary and any value well under the argument limit works.
 */
export function base64FromBytes(bytes: Uint8Array): string {
  const CHUNK = 8192;
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + CHUNK));
  }
  return btoa(binary);
}

/** The `Blob` surface this module needs. A DOM `File` satisfies it, and so does a test's. */
export interface ReferenceBlob {
  readonly type: string;
  readonly size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/**
 * A picked file as the `data:image/png;base64,…` string the route accepts.
 *
 * Rejects before reading rather than after: a 40 MB TIFF should fail in the moment the user
 * picks it, not a second later once the browser has finished encoding something the server
 * will refuse anyway.
 */
export async function referenceDataUrl(file: ReferenceBlob): Promise<string> {
  const problem = describeReferenceProblem(file);
  if (problem !== null) {
    throw new TextureGenerationError('bad-shape', problem, 0);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  return `data:${file.type};base64,${base64FromBytes(bytes)}`;
}
