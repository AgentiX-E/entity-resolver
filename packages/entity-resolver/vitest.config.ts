import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Never collect tests from build output: a stale `dist` copy runs the
    // same assertions twice and reports a failure from code nobody edited.
    // Vitest 5 no longer excludes `dist` by default.
    exclude: ['**/node_modules/**', '**/dist/**', '**/coverage/**', '**/__tests__/e2e/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json'],
      // All dimensions target ≥95%.
      thresholds: { statements: 95, branches: 95, functions: 95, lines: 95 },
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.d.ts',
        'src/**/*.test.ts',
        'src/**/*.spec.ts',
        'src/**/__tests__/**',
        'src/**/*.soak.ts',
        'src/benchmarks/data/**',
        'src/types/**',
        'src/interfaces/**',
        // Type-only modules have no runtime statements.
        'src/**/types.ts',
        // Type-only module: declarations and doc comments, no runtime code.
        'src/pipeline/unified.ts',
        // Generated WASM scorer bundle and its Rust source.
        'src/matching/scorers/wasm/scorers/**',
        'src/matching/scorers/wasm/rust-scorer/**',
        // Downloads the ONNX model on first use; covered by the opt-in
        // integration job (ONNX_INTEGRATION=1), not the unit gate.
        'src/extract/onnx/model-loader.ts',
        // Web Component custom elements require a browser layout engine; their
        // data/headless/SVG layers and studio session logic are covered.
        'src/studio/components/*.ts',
        'dist/**',
      ],
    },
  },
});
