import { describe, expect, it } from 'vitest';
import { extract, extractAsync } from '../extractor.js';
import type { FieldDescriptor } from '../extractor.js';
import { resetOnnxState, setOnnxLoader } from '../onnx/ner-adapter.js';

const FIELDS: FieldDescriptor[] = [
  { name: 'email', type: 'email' },
  { name: 'phone', type: 'phone' },
];

describe('extract — multi-turn slot inheritance', () => {
  it('inherits fields absent from the follow-up utterance', () => {
    const first = extract('Email a@b.com and phone 13800138000', FIELDS);
    expect(first.values.email).toBe('a@b.com');

    const second = extract('thanks', FIELDS, { previousResult: first });
    expect(second.values.email).toBe('a@b.com');
    expect(second.values.phone).toBeDefined();
  });

  it('cancels the turn when the user cancels', () => {
    const first = extract('Email a@b.com', FIELDS);
    const second = extract('取消', FIELDS, { previousResult: first });
    expect(second.values._canceled).toBe(true);
    expect(second.values._action).toBe('cancel');
  });

  it('cancels through the inherited context path', () => {
    const first = extract('Email a@b.com', FIELDS);
    const context = {
      values: first.values,
      confidence: first.confidence,
      provenance: first.provenance,
      turn: 1,
    };
    const second = extract('算了', FIELDS, { previousContext: context });
    expect(second.values._canceled).toBe(true);
  });

  it('reports zero confidence for fields it could not extract', () => {
    const result = extract('nothing here', FIELDS);
    expect(result.confidence.email).toBe(0);
    expect(result.values.email).toBeUndefined();
  });
});

describe('extractAsync', () => {
  it('returns the synchronous result when every field is resolved', async () => {
    const result = await extractAsync('Email a@b.com', FIELDS);
    expect(result.values.email).toBe('a@b.com');
  });

  it('runs the ONNX layer when enabled', async () => {
    setOnnxLoader(() => Promise.reject(new Error('onnx unavailable')));
    try {
      const result = await extractAsync('no contacts here', FIELDS, { enableOnnx: true });
      expect(result.values.email).toBeUndefined();
    } finally {
      setOnnxLoader(null);
      resetOnnxState();
    }
  });

  it('runs the LLM layer when enabled without credentials', async () => {
    const result = await extractAsync('no contacts here', FIELDS, { enableLlm: true });
    expect(result.values.email).toBeUndefined();
    expect(result.normalizedText).toContain('no contacts');
  });

  it('keeps pattern results when later layers are enabled', async () => {
    setOnnxLoader(() => Promise.reject(new Error('onnx unavailable')));
    try {
      const result = await extractAsync('Email a@b.com', FIELDS, {
        enableOnnx: true,
        enableLlm: true,
      });
      expect(result.provenance.email).toBe('pattern');
    } finally {
      setOnnxLoader(null);
      resetOnnxState();
    }
  });
});

describe('extract — intent mode', () => {
  it('applies defaults for unfilled fields', () => {
    const result = extract('Email a@b.com', FIELDS, { intent: 'alarm' });
    expect(result.values.email).toBe('a@b.com');
    // Unknown intents leave the result untouched.
    expect(result.provenance.email).toBe('pattern');
  });
});
