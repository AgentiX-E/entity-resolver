import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Playwright specs live beside the unit tests but belong to `playwright test`.
    exclude: ['**/node_modules/**', '**/dist/**', 'src/__tests__/e2e/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json'],
      thresholds: { statements: 95, branches: 95, functions: 95, lines: 95 },
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.d.ts',
        'src/**/*.test.ts',
        'src/**/*.spec.ts',
        'src/components/*.ts',
        'src/index.ts',
        'dist/**',
      ],
    },
    environment: 'jsdom',
  },
});
