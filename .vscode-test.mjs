import { defineConfig } from '@vscode/test-cli'

export default defineConfig({
  files: '.vscode-test-out/**/*.test.js',
  extensionDevelopmentPath: process.cwd(),
  launchArgs: ['--disable-extensions'],
  mocha: {
    ui: 'bdd',
    timeout: 30000,
  },
})
