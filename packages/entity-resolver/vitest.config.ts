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
      // A facade is still code: `src/index.ts` names every symbol it
      // forwards, and a re-export that names the wrong one is a facade's
      // characteristic failure. Zero thresholds here made the gate vacuous for
      // the only file in the repository without one.
      thresholds: { statements: 95, branches: 95, functions: 95, lines: 95 },
    },
    server: {
      deps: {
        inline: [/@agentix-e\/entity-resolver/],
      },
    },
  },
});
