import js from '@eslint/js';
import pluginJsonc from 'eslint-plugin-jsonc';

export default [
  js.configs.recommended,
  ...pluginJsonc.configs['flat/recommended-with-jsonc'],
  {
    files: ['scripts/**/*.js', 'tests/**/*.js'],
    rules: {
      'no-unused-vars': 'error',
      'no-unused-labels': 'error'
    },
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        require: 'readonly',
        module: 'readonly',
        process: 'readonly',
        __dirname: 'readonly',
        console: 'readonly',
        exports: 'readonly',
        setTimeout: 'readonly',
        setInterval: 'readonly',
        clearTimeout: 'readonly',
        clearInterval: 'readonly',
        fetch: 'readonly',
        URL: 'readonly'
      }
    },
    ignores: ['node_modules/', 'dist/', 'coverage/']
  },
  {
    files: ['tests/**/*.js', 'scripts/**/*.test.js'],
    languageOptions: {
      globals: {
        describe: 'readonly',
        it: 'readonly',
        test: 'readonly',
        expect: 'readonly',
        beforeAll: 'readonly',
        afterAll: 'readonly',
        jest: 'readonly'
      }
    }
  }
];
