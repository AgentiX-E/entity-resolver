import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Never collect tests from build output: a stale `dist` copy runs the
    // same assertions twice and reports a failure from code nobody edited.
    // Vitest 5 no longer excludes `dist` by default.
    exclude: ['**/node_modules/**', '**/dist/**', '**/coverage/**'],
    include: ['benchmarks/__tests__/**/*.test.ts'],
    environment: 'node',
    globals: true,
  },
});
