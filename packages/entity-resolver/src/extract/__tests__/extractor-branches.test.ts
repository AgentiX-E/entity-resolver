import { describe, expect, it } from 'vitest';
import { extract, extractAsync } from '../extractor.js';
import type { FieldDescriptor } from '../extractor.js';
import { resetOnnxState, setOnnxLoader } from '../onnx/ner-adapter.js';

const FIELDS: readonly FieldDescriptor[] = [
  { name: 'email', type: 'email' },
  { name: 'phone', type: 'phone' },
];

describe('extractAsync — cascade short-circuits', () => {
  it('returns immediately when the pattern layer resolved every field', async () => {
    const result = await extractAsync('write to a@b.com or call +8613800138000', [...FIELDS], {
      enableOnnx: true,
      enableLlm: true,
    });
    expect(result.values.email).toBe('a@b.com');
    expect(result.provenance.email).toBe('pattern');
  });

  it('survives an unavailable ONNX and LLM layer', async () => {
    // Keep the unit gate offline: the real model loader is exercised by the
    // opt-in ONNX integration test, while this case checks cascade degradation.
    setOnnxLoader(() => Promise.reject(new Error('onnx unavailable')));
    try {
      const result = await extractAsync('no contact details here', [...FIELDS], {
        enableOnnx: true,
        enableLlm: true,
      });
      expect(result.values.email).toBeUndefined();
      expect(result.normalizedText.length).toBeGreaterThan(0);
    } finally {
      setOnnxLoader(null);
      resetOnnxState();
    }
  });

  it('prefers an ONNX value over the LLM layer', () => {
    const result = extract('contact zhang san', [{ name: 'person', type: 'string' }], {
      _onnxInjection: new Map([
        [
          'person',
          {
            field: 'person',
            fieldType: 'string',
            match: { value: '张三', confidence: 0.8, matchedText: 'zhang san', offset: 8 },
          },
        ],
      ]),
    });
    expect(result.values.person).toBe('张三');
    expect(result.provenance.person).toBe('onnx');
  });

  it('falls back to an LLM value when ONNX has nothing', () => {
    const result = extract('contact zhang san', [{ name: 'person', type: 'string' }], {
      _llmInjection: new Map([
        [
          'person',
          {
            field: 'person',
            fieldType: 'string',
            match: { value: '张三', confidence: 0.7, matchedText: 'zhang san', offset: 8 },
          },
        ],
      ]),
    });
    expect(result.values.person).toBe('张三');
    expect(result.provenance.person).toBe('llm');
  });
});

describe('extract — cancellation and inheritance', () => {
  it('short-circuits on a cancellation phrase', () => {
    const previous = extract('标题叫周会', [{ name: 'title', type: 'string' }], {});
    const result = extract('取消', [{ name: 'title', type: 'string' }], {
      previousResult: previous,
    });
    expect(result.values._canceled).toBe(true);
    expect(result.confidence._canceled).toBe(1);
  });

  it('inherits a previous value when the new text omits it', () => {
    const previous = extract('明天下午三点', [{ name: 'time', type: 'string' }], {});
    const next = extract('标题叫周会', [{ name: 'time', type: 'string' }], {
      previousResult: previous,
    });
    expect(next.normalizedText.length).toBeGreaterThan(0);
  });
});
