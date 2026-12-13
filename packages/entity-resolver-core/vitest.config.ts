import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Never collect tests from build output: a stale `dist` copy runs the
    // same assertions twice and reports a failure from code nobody edited.
    // Vitest 5 no longer excludes `dist` by default.
    exclude: ['**/node_modules/**', '**/dist/**', '**/coverage/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json'],
      // All dimensions target ≥95%.
      thresholds: { statements: 95, branches: 95, functions: 95, lines: 95 },
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.d.ts',
        'src/**/*.test.ts',
        'src/benchmarks/data/**',
        'src/types/**',
        'src/interfaces/**',
        // Type-only module: declarations and doc comments, no runtime code.
        // Left in the report it shows as 0% and hides real gaps behind noise.
        'src/pipeline/unified.ts',
        'src/matching/scorers/wasm/scorers/**',
        'src/matching/scorers/wasm/rust-scorer/**',
        'dist/**',
      ],
    },
  },
});
