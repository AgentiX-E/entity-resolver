import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    exclude: ['**/node_modules/**', '**/dist/**', '**/coverage/**'],
    include: ['scripts/__tests__/**/*.test.ts'],
    environment: 'node',
  },
});
