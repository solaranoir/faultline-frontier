import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
  ...['src', 'src/content'].map((root) => ({
    // Issue 405: application code reads the catalog and loads module content
    // on demand; the full registry would put every lesson in the shared bundle.
    // (src/engine has a registry of its own, which is fine.)
    files: [`${root}/**/*.{ts,tsx}`],
    ignores: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/**/testing/**', 'src/content/registry.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: root === 'src' ? '(^|/)content/registry$' : '(^|/)content/registry$|^\\.{1,2}/registry$',
              message:
                'Import the catalog (content/catalog) and load module content with content/bodies; the full registry is for tests and tools (issue 405).',
            },
          ],
        },
      ],
    },
  })),
])
