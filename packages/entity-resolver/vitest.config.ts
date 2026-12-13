import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Never collect tests from build output: a stale `dist` copy runs the
    // same assertions twice and reports a failure from code nobody edited.
    // Vitest 5 no longer excludes `dist` by default.
    exclude: ['**/node_modules/**', '**/dist/**', '**/coverage/**'],
    environment: 'jsdom',
    coverage: {
      provider: 'v8',
      reporter: ['text'],
      // Umbrella package is a pure facade (re-exports only) —
      // coverage thresholds are not meaningful for re-export code.
      // Re-export correctness is verified by integration tests.
      thresholds: { statements: 0, branches: 0, functions: 0, lines: 0 },
    },
    server: {
      deps: {
        inline: [/@agentix-e\/entity-resolver/],
      },
    },
  },
});
