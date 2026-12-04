import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  // templates/ holds the files of the starters, checked by each starter's own type check in the end-to-end test
  { ignores: ['dist/', 'build-test/', 'node_modules/', 'coverage/', '.e2e/', 'templates/'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    languageOptions: { globals: { process: 'readonly', console: 'readonly', setTimeout: 'readonly', clearTimeout: 'readonly', URL: 'readonly', fetch: 'readonly', document: 'readonly', globalThis: 'readonly' } },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
);
