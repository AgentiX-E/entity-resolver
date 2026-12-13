import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      thresholds: { statements: 95, branches: 95, functions: 95, lines: 95 },
      // Config files and test helpers are plumbing, not product code. Declaring
      // `exclude` replaces the defaults, so the test patterns are repeated here.
      exclude: [
        '**/*.config.ts',
        '**/dist/**',
        '**/coverage/**',
        '**/__tests__/**',
        '**/*.test.ts',
        '**/*.soak.ts',
      ],
    },
  },
});
