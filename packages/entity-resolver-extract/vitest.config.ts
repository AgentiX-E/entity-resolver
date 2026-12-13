import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json'],
      // All dimensions target ≥95%.
      thresholds: { statements: 95, branches: 95, functions: 95, lines: 95 },
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.d.ts',
        'src/**/*.test.ts',
        'src/types/**',
        // Type-only modules have no runtime statements.
        'src/**/types.ts',
        // Downloads the ONNX model on first use; covered by the opt-in
        // integration job (ONNX_INTEGRATION=1), not the unit gate.
        'src/onnx/model-loader.ts',
        'dist/**',
      ],
    },
  },
});
