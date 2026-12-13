/**
 * Soak/scale tests — never part of the default suite.
 *
 * `load-test-100m.soak.ts` streams 100M records through DuckDB and needs hours
 * on a developer machine, so it runs only via `pnpm test:soak`.
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.soak.ts'],
    testTimeout: 3_600_000,
    hookTimeout: 600_000,
  },
});
