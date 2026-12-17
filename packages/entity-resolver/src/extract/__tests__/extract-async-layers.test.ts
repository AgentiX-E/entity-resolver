/**
 * The ONNX and LLM layers of `extractAsync`, with the model boundary stubbed.
 *
 * With no model present both layers return nothing, so the merge loops that
 * copy their values into the result were never executed by the existing suite.
 * These cases hand the cascade a real payload — including an explicit `null`
 * for a field the layer could not resolve — and check that provenance and
 * confidence follow the value that was actually used.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { FieldDescriptor } from '../extractor.js';

const onnxExtract = vi.fn();
const llmExtract = vi.fn();

vi.mock('../onnx/ner-adapter.js', () => ({
  onnxExtract: (text: string, fields: readonly FieldDescriptor[]) => onnxExtract(text, fields),
}));

vi.mock('../llm/llm-extractor.js', () => ({
  llmExtract: (text: string, fields: readonly FieldDescriptor[]) => llmExtract(text, fields),
}));

const { extractAsync } = await import('../extractor.js');

const FIELDS: FieldDescriptor[] = [
  { name: 'email', type: 'email' },
  { name: 'full_name', type: 'person_name' },
];

describe('extractAsync — model layer merge', () => {
  beforeEach(() => {
    onnxExtract.mockReset();
    llmExtract.mockReset();
  });

  it('fills missing fields from the ONNX layer and marks them as such', async () => {
    onnxExtract.mockResolvedValue({
      values: { full_name: 'Ann Lee', email: null },
      confidence: 0.72,
    });

    const result = await extractAsync('nothing here', FIELDS, { enableOnnx: true });

    expect(result.values.full_name).toBe('Ann Lee');
    expect(result.provenance.full_name).toBe('onnx');
    expect(result.confidence.full_name).toBeCloseTo(0.72);
    // A `null` from the layer means "not found", so the field stays missing
    // instead of being recorded as an empty value.
    expect(result.values.email).toBeUndefined();
  });

  it('falls through to the LLM layer for what ONNX could not resolve', async () => {
    onnxExtract.mockResolvedValue({ values: { full_name: 'Ann Lee' }, confidence: 0.7 });
    llmExtract.mockResolvedValue({ values: { email: 'ann@example.com' }, confidence: 0.9 });

    const result = await extractAsync('nothing here', FIELDS, {
      enableOnnx: true,
      enableLlm: true,
    });

    expect(result.provenance.full_name).toBe('onnx');
    expect(result.provenance.email).toBe('llm');
    expect(result.values.email).toBe('ann@example.com');
    // The LLM is only asked for the fields the earlier layers left open.
    const [, asked] = llmExtract.mock.calls[0] as [string, FieldDescriptor[]];
    expect(asked.map((f) => f.name)).toStrictEqual(['email']);
  });

  it('ignores a layer that reports no values at all', async () => {
    onnxExtract.mockResolvedValue({ confidence: 0.5 });
    llmExtract.mockResolvedValue({ confidence: 0.5 });

    const result = await extractAsync('nothing here', FIELDS, {
      enableOnnx: true,
      enableLlm: true,
    });

    expect(result.values.full_name).toBeUndefined();
    // The synchronous pass still owns provenance for every field, so an
    // unresolved field keeps its `pattern` origin rather than gaining a layer.
    expect(result.provenance.full_name).toBe('pattern');
  });
});
