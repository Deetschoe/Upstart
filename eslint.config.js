import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettierConfig from 'eslint-config-prettier';

/**
 * Lint is where the architecture rules in docs/ARCHITECTURE.md stop being prose.
 *
 * Three constraints are machine-enforced here:
 *   1. Dependency direction — a package may not import "upward".
 *   2. Three.js containment — only UpstartEngine and the editor may import `three`.
 *   3. No raw lat/lon identifiers in browser runtime code.
 */

/** Turn a list of forbidden workspace scopes into a `no-restricted-imports` rule. */
function forbidImports(owner, forbidden) {
  return {
    'no-restricted-imports': [
      'error',
      {
        patterns: forbidden.map((name) => ({
          group: [name, `${name}/*`],
          message: `Dependency direction violation: ${owner} must not import ${name}. See docs/ARCHITECTURE.md.`,
        })),
      },
    ],
  };
}

const THREE_ONLY_IN_ENGINE = {
  'no-restricted-imports': [
    'error',
    {
      patterns: [
        {
          group: ['three', 'three/*'],
          message:
            'Only @upstart/engine (UpstartEngine) and @upstart/editor may import three directly. Everything else goes through the UpstartEngine surface.',
        },
      ],
    },
  ],
};

/** Raw geodetic coordinates must never reach browser runtime code. */
const NO_RAW_LATLON = {
  'no-restricted-syntax': [
    'error',
    {
      selector: 'Identifier[name=/^(lat|lon|lng|latitude|longitude)$/]',
      message:
        'Runtime code uses the local ENU frame in metres, not lat/lon. Convert in the pipeline and use LocalPosition from @upstart/shared.',
    },
  ],
};

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      // `pnpm build:server` output. Same reason as `dist/`: bundled, generated, and not
      // source we own — without this, running the documented build before `pnpm verify`
      // fails lint on Vite's own SSR preamble.
      'dist-server/**',
      // What `scripts/build-static.mjs` assembles: copies of dist/ and content/.
      'deploy/**',
      'node_modules/**',
      'coverage/**',
      'packages/*/dist/**',
      // The Tauri desktop wrapper is Rust, TOML and JSON. It contains no TypeScript by design;
      // this ignore is insurance against a stray `.js` appearing there and being linted with
      // the browser architecture rules, which do not apply to a native shell.
      'desktop/**',
      // Third-party source assets and generated pipeline output are not source we own.
      'assets/**',
      // Vendored MediaPipe runtime (content/face/README.md). Google's build output.
      'content/face/**',
      'pipeline/out/**',
      'pipeline/.cache/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts'],
    rules: {
      // TypeScript resolves globals; the core rule only produces false positives here.
      'no-undef': 'off',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },

  // ---- Dependency direction -------------------------------------------------
  {
    files: ['packages/shared/src/**/*.ts'],
    rules: forbidImports('@upstart/shared', [
      '@upstart/engine',
      '@upstart/game',
      '@upstart/net',
      '@upstart/editor',
      '@upstart/rules',
      'three',
    ]),
  },
  {
    files: ['packages/net/src/**/*.ts', 'packages/rules/src/**/*.ts'],
    rules: forbidImports('this package', ['@upstart/engine', '@upstart/game', '@upstart/editor']),
  },
  {
    // Safari on an iPhone has neither, whatever the DOM types say.
    files: ['packages/*/src/**/*.ts', 'src/**/*.ts'],
    ignores: ['**/*.test.ts', 'packages/engine/src/input/pointer-lock.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        ...['pointerLockElement', 'exitPointerLock'].map((property) => ({
          object: 'document',
          property,
          message:
            'Throws on an iPhone. Use pointerHolder and releasePointer from input/pointer-lock.',
        })),
      ],
    },
  },
  {
    files: ['packages/engine/src/**/*.ts'],
    rules: forbidImports('@upstart/engine', ['@upstart/game', '@upstart/editor', '@upstart/rules']),
  },
  {
    files: ['packages/editor/src/**/*.ts'],
    rules: forbidImports('@upstart/editor', ['@upstart/game', '@upstart/net']),
  },
  {
    files: ['pipeline/src/**/*.ts'],
    rules: forbidImports('pipeline', [
      '@upstart/engine',
      '@upstart/game',
      '@upstart/editor',
      '@upstart/net',
    ]),
  },
  {
    files: ['server/src/**/*.ts', 'server/cloudflare/src/**/*.ts'],
    rules: forbidImports('server', ['@upstart/engine', '@upstart/game', '@upstart/editor']),
  },

  // ---- Three.js containment -------------------------------------------------
  {
    files: [
      'packages/game/src/**/*.ts',
      'packages/net/src/**/*.ts',
      'packages/rules/src/**/*.ts',
      'pipeline/src/**/*.ts',
      'server/src/**/*.ts',
      'server/cloudflare/src/**/*.ts',
      'src/**/*.ts',
    ],
    rules: THREE_ONLY_IN_ENGINE,
  },

  // ---- Coordinate rules -----------------------------------------------------
  {
    files: [
      'packages/engine/src/**/*.ts',
      'packages/game/src/**/*.ts',
      'packages/editor/src/**/*.ts',
      'src/**/*.ts',
    ],
    rules: NO_RAW_LATLON,
  },

  // ---- Build tooling --------------------------------------------------------
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      // Same Node surface as `tools/`: the Meshy asset pipeline and the parity harness
      // in scripts/ are Node programs that fetch, buffer and sleep like the bake does.
      ecmaVersion: 2023,
      sourceType: 'module',
      // The union of what this repository's build tooling actually reaches for: the
      // Meshy asset pipeline and parity harness fetch/buffer/sleep, `fit-sf-georef.mjs`
      // decodes a GLB's UTF-8 JSON chunk, `net-bots.mjs` drives the relay over Node's
      // global `WebSocket` on timers.
      globals: {
        AbortSignal: 'readonly',
        Buffer: 'readonly',
        TextDecoder: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        WebSocket: 'readonly',
        clearInterval: 'readonly',
        clearTimeout: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        process: 'readonly',
        setInterval: 'readonly',
        setTimeout: 'readonly',
      },
    },
  },
  {
    // `tools/` holds measurement harnesses that drive a real browser: they are Node
    // programs, not browser code, and printing to stdout is their entire output format.
    // `pipeline/tools/` is the same kind of thing — the bake's entry point, which installs
    // a resolve hook and prints a report.
    files: ['tools/**/*.mjs', 'pipeline/tools/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: {
        AbortController: 'readonly',
        Buffer: 'readonly',
        TextDecoder: 'readonly',
        TextEncoder: 'readonly',
        URL: 'readonly',
        WebSocket: 'readonly',
        clearInterval: 'readonly',
        clearTimeout: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        process: 'readonly',
        setInterval: 'readonly',
        setTimeout: 'readonly',
      },
    },
  },

  prettierConfig,
);
