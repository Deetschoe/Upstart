/**
 * Prompt in, script source out.
 *
 * The browser never sees an API key. `scripts/dev-server.ts` holds `ANTHROPIC_API_KEY`
 * from the shell it was started in and proxies `POST /api/script` to the Anthropic Messages
 * API; this module talks only to that local route. Do not add a `VITE_`-prefixed key, a
 * key field in the panel, or a direct call to `api.anthropic.com` — a `VITE_` variable is
 * inlined into the bundle, which is how a personal key ends up in a public build.
 *
 * The generated code is **local only** — see the invariant at the top of
 * `script-binding.ts`. Nothing here writes anywhere; it returns a string to its caller.
 */

import { SCRIPT_API_REFERENCE } from './script-binding.js';

// ---------------------------------------------------------------------------
// The system prompt
// ---------------------------------------------------------------------------

/**
 * Given no shape, a model writes `import * as THREE from 'three'` and a
 * `requestAnimationFrame` loop — reasonable code for a blank page, and none of it runs
 * here. So the prompt states the whole surface, states that it is the whole surface, and
 * asks for bare code: an ES module, a fenced block, or a paragraph of explanation all cost
 * a round trip to strip or a failed compile.
 */
export const SCRIPT_SYSTEM_PROMPT = `You write short behaviour scripts for objects in GrandFun, a browser city sim.

Your output is the BODY of a function. It runs once, immediately, with a single variable
in scope called \`api\`:

${SCRIPT_API_REFERENCE}

Rules:
- Output raw JavaScript only. No markdown fences, no prose, no explanation.
- No imports, no exports, no \`require\`. There is no module system.
- Do not use \`window\`, \`document\`, \`fetch\`, \`localStorage\`, \`setTimeout\`,
  \`setInterval\` or \`requestAnimationFrame\`. They are unavailable or shadowed. Per-frame
  work goes in \`api.onTick\`; time comes from its \`dt\` argument and \`api.elapsed()\`.
- \`api\` is the entire API. Do not invent methods on it. Do not touch THREE or any scene
  graph directly.
- Register handlers at the top level; the body itself runs only once.
- The body must finish in well under a millisecond, and each \`onTick\` call must too.
  No loops over thousands of items, no allocation-heavy work per frame.
- Coordinates are metres in a local frame: +x East, +y Up, +z South. Angles are radians.
- Prefer motion that is a function of \`api.elapsed()\` over accumulating state, so the
  object cannot drift.

Example, for "bob up and down, greet me when I walk up, and answer when I click it":

const base = api.getPosition();
api.onTick(() => {
  api.setPosition({ x: base.x, y: base.y + Math.sin(api.elapsed() * 2) * 0.25, z: base.z });
});
api.onEnter(() => {
  api.say('Morning!');
});
api.onInteract(() => {
  api.say('Nice day for it.');
});`;

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/**
 * Every one of these has a different fix, which is the whole reason they are separate.
 * "Request failed" sends the user to read a proxy they did not write.
 */
export const SCRIPT_GENERATION_ERROR_KINDS = Object.freeze([
  /** No `ANTHROPIC_API_KEY` in the dev server's environment (503). */
  'no-api-key',
  /** The proxy could not read the body we sent (400). */
  'bad-request',
  /** The proxy rejected the body's shape (422). */
  'bad-shape',
  /** The proxy could not reach the API at all (502) — offline, DNS, firewall. */
  'upstream-unreachable',
  /** The API refused: bad key, unknown model, no credit, rate limit. Status passed through. */
  'upstream-refused',
  /** The dev server is not running, or the browser could not reach it. */
  'unreachable',
  /** A 200 whose body is not a message we can read. */
  'unreadable-response',
  /** A readable message with no text in it. */
  'empty-response',
] as const);

export type ScriptGenerationErrorKind = (typeof SCRIPT_GENERATION_ERROR_KINDS)[number];

export class ScriptGenerationError extends Error {
  readonly kind: ScriptGenerationErrorKind;
  /** The HTTP status, or `0` when the request never produced one. */
  readonly status: number;
  /** The upstream API's own message, when there was one. Worth showing verbatim. */
  readonly detail: string | null;

  constructor(
    kind: ScriptGenerationErrorKind,
    message: string,
    status: number,
    detail: string | null = null,
  ) {
    super(message);
    this.name = 'ScriptGenerationError';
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

/**
 * Pulls the assistant's text out of an Anthropic message.
 *
 * `content` is a list of blocks and only `text` blocks matter — a `thinking` or `tool_use`
 * block in the list is not an error, it is just not the answer. Returns `null` when there
 * is no text at all, which the caller reports as `empty-response` rather than compiling an
 * empty script.
 */
export function extractMessageText(body: unknown): string | null {
  if (!isRecord(body)) {
    return null;
  }
  const content = body['content'];
  if (!Array.isArray(content)) {
    return null;
  }
  const parts: string[] = [];
  for (const block of content) {
    if (isRecord(block) && block['type'] === 'text' && typeof block['text'] === 'string') {
      parts.push(block['text']);
    }
  }
  const joined = parts.join('').trim();
  return joined.length === 0 ? null : joined;
}

const FENCE = /^```[a-zA-Z]*\n([\s\S]*?)\n?```$/;

/**
 * Strips one markdown fence.
 *
 * The system prompt asks for bare code and mostly gets it, but "mostly" compiled into a
 * frame loop is a syntax error at attach time with a confusing message. Only a fence that
 * wraps the *entire* response is removed — a fence in the middle is part of a reply that
 * was never code, and mangling it would hide that.
 */
export function stripCodeFence(text: string): string {
  const trimmed = text.trim();
  const match = FENCE.exec(trimmed);
  const inner = match?.[1];
  return inner === undefined ? trimmed : inner.trim();
}

// ---------------------------------------------------------------------------
// The client
// ---------------------------------------------------------------------------

/** The subset of `fetch` this module uses. `globalThis.fetch` satisfies it. */
export type ScriptFetch = (
  url: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body: string;
    signal?: AbortSignal;
  },
) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

export interface ScriptGenerationRequest {
  readonly prompt: string;
  /** Overrides {@link SCRIPT_SYSTEM_PROMPT}. Rarely wanted; useful when iterating on it. */
  readonly system?: string;
  /** Overrides the dev server's default model. */
  readonly model?: string;
  readonly signal?: AbortSignal;
}

export interface GeneratedScript {
  /** Ready to hand to `attach` — fences stripped, whitespace trimmed. */
  readonly source: string;
  /** The prompt it came from, so the binding can carry it. */
  readonly prompt: string;
}

export interface ScriptSourceClient {
  generate(request: ScriptGenerationRequest): Promise<GeneratedScript>;
}

export interface ScriptSourceClientOptions {
  readonly fetch: ScriptFetch;
  /** Defaults to the dev server's `/api/script`. */
  readonly endpoint?: string;
  /** Defaults to {@link SCRIPT_SYSTEM_PROMPT}. */
  readonly system?: string;
  readonly model?: string;
}

export const SCRIPT_ENDPOINT = '/api/script';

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

function errorForStatus(status: number, text: string): ScriptGenerationError {
  const { message, detail } = readErrorEnvelope(text);
  switch (status) {
    case 503:
      return new ScriptGenerationError(
        'no-api-key',
        message ??
          'The dev server has no ANTHROPIC_API_KEY. Export it in the shell you run `pnpm dev` from, then restart it.',
        status,
        detail,
      );
    case 400:
      return new ScriptGenerationError(
        'bad-request',
        message ?? 'The dev server could not read the request body.',
        status,
        detail,
      );
    case 422:
      return new ScriptGenerationError(
        'bad-shape',
        message ?? 'The dev server rejected the request shape.',
        status,
        detail,
      );
    case 502:
      return new ScriptGenerationError(
        'upstream-unreachable',
        message ?? 'The dev server could not reach the Anthropic API. Check the machine is online.',
        status,
        detail,
      );
    default:
      return new ScriptGenerationError(
        'upstream-refused',
        // 401 is a bad key, 404 a bad model name, 429 rate limit, 400 a malformed request
        // upstream — all different fixes, so the API's own words go through untouched.
        message ?? `The Anthropic API refused the request (HTTP ${status}).`,
        status,
        detail,
      );
  }
}

export function createScriptSourceClient(options: ScriptSourceClientOptions): ScriptSourceClient {
  const endpoint = options.endpoint ?? SCRIPT_ENDPOINT;
  const defaultSystem = options.system ?? SCRIPT_SYSTEM_PROMPT;
  const defaultModel = options.model;
  const doFetch = options.fetch;

  return {
    async generate(request): Promise<GeneratedScript> {
      const prompt = request.prompt.trim();
      if (prompt.length === 0) {
        throw new ScriptGenerationError('bad-shape', 'Write a prompt first.', 0);
      }
      const model = request.model ?? defaultModel;
      const signal = request.signal;

      let response: { ok: boolean; status: number; text(): Promise<string> };
      try {
        response = await doFetch(endpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            prompt,
            system: request.system ?? defaultSystem,
            ...(model === undefined ? {} : { model }),
          }),
          ...(signal === undefined ? {} : { signal }),
        });
      } catch (error) {
        throw new ScriptGenerationError(
          'unreachable',
          `Could not reach ${endpoint}. Is \`pnpm dev\` running?`,
          0,
          error instanceof Error ? error.message : String(error),
        );
      }

      const text = await response.text();
      if (!response.ok) {
        throw errorForStatus(response.status, text);
      }

      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        throw new ScriptGenerationError(
          'unreadable-response',
          'The API returned something that is not JSON.',
          response.status,
          text.slice(0, 400),
        );
      }

      const messageText = extractMessageText(body);
      if (messageText === null) {
        throw new ScriptGenerationError(
          'empty-response',
          'The model returned no code. Try describing the behaviour more concretely.',
          response.status,
          text.slice(0, 400),
        );
      }

      const source = stripCodeFence(messageText);
      if (source.length === 0) {
        throw new ScriptGenerationError(
          'empty-response',
          'The model returned an empty code block.',
          response.status,
          null,
        );
      }
      return Object.freeze({ source, prompt });
    },
  };
}
