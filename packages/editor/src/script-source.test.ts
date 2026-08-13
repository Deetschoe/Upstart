import { describe, expect, it, vi } from 'vitest';
import {
  SCRIPT_ENDPOINT,
  SCRIPT_GENERATION_ERROR_KINDS,
  SCRIPT_SYSTEM_PROMPT,
  ScriptGenerationError,
  createScriptSourceClient,
  extractMessageText,
  stripCodeFence,
  type ScriptFetch,
} from './script-source.js';

/** A fetch that answers once with the given status and body. */
function respondWith(status: number, body: string): ScriptFetch {
  return () =>
    Promise.resolve({
      ok: status >= 200 && status < 300,
      status,
      text: () => Promise.resolve(body),
    });
}

function message(text: string): string {
  return JSON.stringify({
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    content: [{ type: 'text', text }],
  });
}

async function kindOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ScriptGenerationError) {
      return error.kind;
    }
    return `unexpected: ${String(error)}`;
  }
  return 'resolved';
}

describe('extractMessageText', () => {
  it('joins the text blocks and ignores the rest', () => {
    expect(
      extractMessageText({
        content: [
          { type: 'thinking', thinking: 'hmm' },
          { type: 'text', text: 'api.say(' },
          { type: 'text', text: "'hi');" },
        ],
      }),
    ).toBe("api.say('hi');");
  });

  it('returns null for anything without usable text', () => {
    expect(extractMessageText(null)).toBeNull();
    expect(extractMessageText({})).toBeNull();
    expect(extractMessageText({ content: 'a string' })).toBeNull();
    expect(extractMessageText({ content: [] })).toBeNull();
    expect(extractMessageText({ content: [{ type: 'text', text: '   ' }] })).toBeNull();
    expect(extractMessageText({ content: [{ type: 'tool_use', name: 'x' }] })).toBeNull();
  });
});

describe('stripCodeFence', () => {
  it('unwraps a fence around the whole response', () => {
    expect(stripCodeFence('```js\napi.say("hi");\n```')).toBe('api.say("hi");');
    expect(stripCodeFence('```\napi.say("hi");\n```')).toBe('api.say("hi");');
  });

  it('leaves unfenced code alone', () => {
    expect(stripCodeFence('  api.say("hi");  ')).toBe('api.say("hi");');
  });

  it('leaves a fence that is only part of the reply alone', () => {
    const reply = 'Here you go:\n```js\napi.say("hi");\n```\nHope that helps.';
    expect(stripCodeFence(reply)).toBe(reply);
  });
});

describe('createScriptSourceClient', () => {
  it('posts the prompt and the system prompt to the local proxy', async () => {
    const fetchSpy = vi.fn(respondWith(200, message('api.say("hi");')));
    const client = createScriptSourceClient({ fetch: fetchSpy });
    const generated = await client.generate({ prompt: '  greet me  ' });

    expect(generated).toEqual({ source: 'api.say("hi");', prompt: 'greet me' });
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe(SCRIPT_ENDPOINT);
    expect(init?.method).toBe('POST');
    const sent: unknown = JSON.parse(init?.body ?? '');
    expect(sent).toMatchObject({ prompt: 'greet me', system: SCRIPT_SYSTEM_PROMPT });
  });

  it('never sends an API key from the browser', async () => {
    const fetchSpy = vi.fn(respondWith(200, message('api.say("hi");')));
    await createScriptSourceClient({ fetch: fetchSpy }).generate({ prompt: 'p' });
    const init = fetchSpy.mock.calls[0]?.[1];
    expect(Object.keys(init?.headers ?? {})).toEqual(['content-type']);
    expect(init?.body ?? '').not.toContain('api-key');
  });

  it('constrains generation to the tiny script API', () => {
    expect(SCRIPT_SYSTEM_PROMPT).toContain('onTick');
    expect(SCRIPT_SYSTEM_PROMPT).toContain('onInteract');
    expect(SCRIPT_SYSTEM_PROMPT).toContain('onEnter');
    expect(SCRIPT_SYSTEM_PROMPT).toContain('No imports');
    expect(SCRIPT_SYSTEM_PROMPT).toContain('requestAnimationFrame');
  });

  it('strips a fence the model added anyway', async () => {
    const client = createScriptSourceClient({
      fetch: respondWith(200, message('```javascript\napi.setScale(2);\n```')),
    });
    expect((await client.generate({ prompt: 'bigger' })).source).toBe('api.setScale(2);');
  });

  it('passes an explicit model through', async () => {
    const fetchSpy = vi.fn(respondWith(200, message('api.say("hi");')));
    await createScriptSourceClient({ fetch: fetchSpy }).generate({
      prompt: 'p',
      model: 'claude-opus-5',
    });
    expect(JSON.parse(fetchSpy.mock.calls[0]?.[1]?.body ?? '')).toMatchObject({
      model: 'claude-opus-5',
    });
  });

  it('omits the model key entirely when there is none, so the server default wins', async () => {
    const fetchSpy = vi.fn(respondWith(200, message('api.say("hi");')));
    await createScriptSourceClient({ fetch: fetchSpy }).generate({ prompt: 'p' });
    const sent: unknown = JSON.parse(fetchSpy.mock.calls[0]?.[1]?.body ?? '');
    expect(Object.keys(sent as Record<string, unknown>)).toEqual(['prompt', 'system']);
  });

  it('keeps every failure class distinguishable', async () => {
    const client = (status: number, body: string) =>
      createScriptSourceClient({ fetch: respondWith(status, body) });

    expect(
      await kindOf(
        client(503, JSON.stringify({ error: 'No ANTHROPIC_API_KEY', hint: 'Export it.' })).generate(
          {
            prompt: 'p',
          },
        ),
      ),
    ).toBe('no-api-key');
    expect(await kindOf(client(400, '{"error":"Unreadable body"}').generate({ prompt: 'p' }))).toBe(
      'bad-request',
    );
    expect(await kindOf(client(422, '{"error":"bad shape"}').generate({ prompt: 'p' }))).toBe(
      'bad-shape',
    );
    expect(await kindOf(client(502, '{"error":"offline"}').generate({ prompt: 'p' }))).toBe(
      'upstream-unreachable',
    );
    expect(
      await kindOf(
        client(401, '{"error":"Upstream refused.","upstream":"invalid x-api-key"}').generate({
          prompt: 'p',
        }),
      ),
    ).toBe('upstream-refused');
    expect(await kindOf(client(200, 'not json').generate({ prompt: 'p' }))).toBe(
      'unreadable-response',
    );
    expect(
      await kindOf(client(200, JSON.stringify({ content: [] })).generate({ prompt: 'p' })),
    ).toBe('empty-response');
  });

  it('reports the key hint and the upstream text verbatim, so the fix is obvious', async () => {
    const client = createScriptSourceClient({
      fetch: respondWith(
        503,
        JSON.stringify({ error: 'No ANTHROPIC_API_KEY.', hint: 'Export it.' }),
      ),
    });
    await expect(client.generate({ prompt: 'p' })).rejects.toThrow(
      'No ANTHROPIC_API_KEY. Export it.',
    );

    const refused = createScriptSourceClient({
      fetch: respondWith(
        404,
        JSON.stringify({ error: 'Upstream refused.', upstream: 'model: nope' }),
      ),
    });
    await refused.generate({ prompt: 'p' }).catch((error: unknown) => {
      expect(error).toBeInstanceOf(ScriptGenerationError);
      if (error instanceof ScriptGenerationError) {
        expect(error.status).toBe(404);
        expect(error.detail).toBe('model: nope');
      }
    });
  });

  it('says the dev server is down rather than flattening to "request failed"', async () => {
    const client = createScriptSourceClient({
      fetch: () => Promise.reject(new TypeError('Failed to fetch')),
    });
    await expect(client.generate({ prompt: 'p' })).rejects.toThrow('pnpm dev');
    expect(await kindOf(client.generate({ prompt: 'p' }))).toBe('unreachable');
  });

  it('refuses an empty prompt without a round trip', async () => {
    const fetchSpy = vi.fn(respondWith(200, message('x')));
    const client = createScriptSourceClient({ fetch: fetchSpy });
    expect(await kindOf(client.generate({ prompt: '   ' }))).toBe('bad-shape');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('enumerates its error kinds', () => {
    expect(new Set(SCRIPT_GENERATION_ERROR_KINDS).size).toBe(SCRIPT_GENERATION_ERROR_KINDS.length);
  });
});
