import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const platformImports = {
  group: ['react', 'react-dom', 'react/*', 'pixi.js', '@tma.js/*', 'cloudflare:*', '@cloudflare/*'],
  message:
    'Game packages must stay independent of the UI, Telegram and Cloudflare (spec section 9).',
};

export default defineConfig(
  {
    ignores: [
      '**/dist/**',
      '**/dist-practice/**',
      '**/.wrangler/**',
      '**/worker-configuration.d.ts',
      'playwright-report/**',
      'test-results/**',
      // Drop-in copies from the design threads, kept identical to the originals.
      'apps/mini-app/src/design/*.js',
    ],
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  { files: ['*.config.{js,ts}'], languageOptions: { globals: globals.node } },
  {
    // Plain scripts, outside every TypeScript project.
    files: ['scripts/**/*.mjs'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node, parserOptions: { projectService: false } },
  },
  {
    files: ['apps/mini-app/src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['packages/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [platformImports] }] },
  },
);
