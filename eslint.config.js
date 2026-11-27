// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const globals = require('globals');

module.exports = defineConfig([
  expoConfig,
  {
    files: ['**/__tests__/**', '**/*.test.*', 'jest.setup.js'],
    languageOptions: { globals: { ...globals.jest, ...globals.node } },
  },
  {
    ignores: ['dist/*', 'node_modules/*', 'supabase/functions/*', '.expo/*', 'ios/*', 'android/*'],
  },
]);
