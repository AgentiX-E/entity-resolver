/**
 * Contract tests for the zero-shot baseline.
 *
 * The baseline exists to be a fair opponent, so what it must not do is more
 * important than what it must: it must not repair a malformed reply into
 * something the scorer would accept, it must not chunk the document (chunking is
 * the pipeline's contribution), and it must not report a call it did not make.
 */
import { describe, it, expect } from 'vitest';
import { parseZeroShotReply, zeroShotExtract } from '../suites/zeroshot.js';
import type {
  LLMProvider,
  LLMResponse,
} from '../../packages/entity-resolver-core/dist/llm/providers.js';

const FIELDS = [
  { name: 'full_name', description: 'every person the document names' },
  { name: 'email', description: 'every address' },
] as const;

function providerOf(reply: string, usage = { promptTokens: 100, completionTokens: 20 }) {
  const calls: { system: string; user: string; maxTokens?: number }[] = [];
  const provider: LLMProvider = {
    id: 'stub',
    model: 'stub-1',
    async complete(request): Promise<LLMResponse> {
      calls.push({ system: request.system, user: request.user, maxTokens: request.maxTokens });
      return { content: reply, usage, model: 'stub-1', finishReason: 'stop' };
    },
  };
  return { provider, calls };
}

describe('parseZeroShotReply', () => {
  it('reads a JSON object of arrays', () => {
    const fields = parseZeroShotReply(
      '{"full_name":["Ada Lovelace"],"email":["ada@x.com"]}',
      FIELDS,
    );
    expect(fields['full_name']).toStrictEqual({ status: 'ok', value: ['Ada Lovelace'] });
    expect(fields['email']).toStrictEqual({ status: 'ok', value: ['ada@x.com'] });
  });

  it('accepts a fenced reply, because models fence', () => {
    const fields = parseZeroShotReply('```json\n{"email":["a@b.com"]}\n```', FIELDS);
    expect(fields['email']).toStrictEqual({ status: 'ok', value: ['a@b.com'] });
  });

  it('reports invalid JSON as missing rather than repairing it', () => {
    const fields = parseZeroShotReply('The name is Ada Lovelace.', FIELDS);
    expect(fields['full_name']).toStrictEqual({ status: 'missing', missingReason: 'invalid_json' });
    expect(fields['email']).toStrictEqual({ status: 'missing', missingReason: 'invalid_json' });
  });

  it('accepts a bare string where the schema asked for an array', () => {
    // Generous about shape, strict about content: the value is still what the
    // model said, and refusing it would measure the schema rather than the model.
    const fields = parseZeroShotReply('{"email":"a@b.com"}', FIELDS);
    expect(fields['email']).toStrictEqual({ status: 'ok', value: ['a@b.com'] });
  });

  it('drops empty, non-string and blank entries', () => {
    const fields = parseZeroShotReply('{"full_name":["", 42, "  ", "Ada"]}', FIELDS);
    expect(fields['full_name']).toStrictEqual({ status: 'ok', value: ['Ada'] });
  });

  it('marks an absent field missing with a reason', () => {
    const fields = parseZeroShotReply('{"email":[]}', FIELDS);
    expect(fields['full_name']).toStrictEqual({ status: 'missing', missingReason: 'absent' });
  });

  it('handles a JSON scalar without throwing', () => {
    const fields = parseZeroShotReply('"just a string"', FIELDS);
    expect(fields['email']).toStrictEqual({ status: 'missing', missingReason: 'absent' });
  });
});

describe('zeroShotExtract', () => {
  it('asks once, with the whole document', async () => {
    const tail = 'SIGNATORY: Zoe Quill';
    const document = `${'body line\n'.repeat(600)}${tail}`;
    const { provider, calls } = providerOf('{"full_name":["Zoe Quill"]}');

    const result = await zeroShotExtract(document, { fields: FIELDS, provider });

    expect(calls).toHaveLength(1);
    // Chunking is the pipeline's contribution; the baseline sees the document.
    expect(calls[0]!.user).toContain(tail);
    expect(result.cost.calls).toBe(1);
    expect(result.cost.promptTokens).toBe(100);
    expect(result.fields['full_name']).toStrictEqual({ status: 'ok', value: ['Zoe Quill'] });
  });

  it('reports the provider usage it was given', async () => {
    const { provider } = providerOf('{"email":["a@b.com"]}', {
      promptTokens: 7,
      completionTokens: 3,
    });
    const result = await zeroShotExtract('doc', { fields: FIELDS, provider });
    expect(result.cost).toStrictEqual({ calls: 1, promptTokens: 7, completionTokens: 3 });
  });

  it('forwards the reply so the artifact can explain a failure', async () => {
    const seen: string[] = [];
    const { provider } = providerOf('{"email":["a@b.com"]}');
    await zeroShotExtract('doc', {
      fields: FIELDS,
      provider,
      onModelResponse: (event) => seen.push(event.finishReason ?? 'none'),
    });
    expect(seen).toStrictEqual(['stop']);
  });

  it('refuses to run without a provider instead of returning an empty result', async () => {
    await expect(zeroShotExtract('doc', { fields: FIELDS })).rejects.toThrow(/needs a provider/);
  });

  it('caps the document when a cap is given, and does not when it is not', async () => {
    const { provider, calls } = providerOf('{}');
    await zeroShotExtract('abcdefghij', { fields: FIELDS, provider, maxChars: 4 });
    expect(calls[0]!.user).toContain('Document:\nabcd');
    expect(calls[0]!.user).not.toContain('abcde');
  });
});
