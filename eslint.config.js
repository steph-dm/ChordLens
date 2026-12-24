import js from '@eslint/js';
import globals from 'globals';

const shared = globals['shared-node-browser'];

export default [
  { ignores: ['node_modules/', 'coverage/'] },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: shared },
    rules: {
      eqeqeq: 'error',
      'no-var': 'error',
      'prefer-const': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-shadow': 'error',
      'max-len': [
        'error',
        {
          code: 120,
          ignoreStrings: true,
          ignoreTemplateLiterals: true,
          ignoreRegExpLiterals: true,
          ignoreComments: true,
        },
      ],
    },
  },
  {
    // The runtime modules at the package root must also run in browsers,
    // so only tooling may use Node's globals.
    files: ['scripts/**', 'tests/**', 'examples/**', 'eslint.config.js'],
    languageOptions: { globals: { ...shared, ...globals.node } },
  },
  {
    // Tests pass arrays with holes on purpose, to check they are rejected.
    files: ['tests/**'],
    rules: { 'no-sparse-arrays': 'off' },
  },
  {
    files: ['scripts/browser-check.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
];
