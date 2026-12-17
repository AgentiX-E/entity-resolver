/**
 * Opt-in end-to-end check of the real GLiNER ONNX loader.
 *
 * The unit gate must stay fast and offline, so the multi-hundred-megabyte model
 * is only loaded when `ONNX_INTEGRATION=1` is set. Set `ER_GLINER_MODEL_URL` to
 * a local `.onnx` file (or leave the default URL to exercise the downloader)
 * and `ER_GLINER_TOKENIZER` to a tokenizer repo id or local directory.
 */
import { describe, expect, it } from 'vitest';
import { loadGlinerModel } from '../model-loader.js';

const runIntegration = process.env.ONNX_INTEGRATION === '1';

describe.runIf(runIntegration)('GLiNER ONNX model loader (integration)', () => {
  it('extracts labelled spans from a sentence', async () => {
    const wrapper = await loadGlinerModel();
    const entities = await wrapper.extract(
      'Contact Dr. Alice Chen at Northbridge Labs about the platform role.',
      ['person name', 'organization'],
    );
    expect(entities.length).toBeGreaterThan(0);
    for (const entity of entities) {
      expect(entity.entity).not.toBe('');
      expect(entity.text).not.toBe('');
      expect(entity.score).toBeGreaterThanOrEqual(0);
      expect(entity.score).toBeLessThanOrEqual(1);
    }
    expect(entities.some((entity) => entity.entity === 'organization')).toBe(true);
  }, 600_000);
});
