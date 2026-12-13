/**
 * `extractDocument` when the model answers with nothing, or does not answer.
 *
 * Both are recorded against the fields the call was about: an empty reply must
 * not be reported as a schema violation, and a transport failure must not be
 * disguised as a missing field.
 */
import { describe, it, expect } from 'vitest';
import type { LLMProvider, LLMRequest, LLMResponse } from '@agentix-e/entity-resolver-core';
import { extractDocument } from '../document/extract-document.js';
import type { FieldSpec } from '../document/types.js';

// The pattern layer resolves `email` on its own, so a second field it cannot
// find is what puts the model on the critical path.
const FIELDS: FieldSpec[] = [
  { name: 'email', type: 'email', description: 'contact email address' },
  { name: 'account', type: 'number', description: 'bank account number' },
];

function providerReplying(content: string, finishReason?: 'stop' | 'length'): LLMProvider {
  return {
    id: 'test:stub',
    model: 'stub',
    complete: (_request: LLMRequest): Promise<LLMResponse> =>
      Promise.resolve({
        content,
        usage: { promptTokens: 5, completionTokens: 0 },
        model: 'stub',
        ...(finishReason === undefined ? {} : { finishReason }),
      }),
  };
}

const TEXT = 'Contact: ann@example.com';

describe('extractDocument — empty model reply', () => {
  it('reports an empty reply instead of a schema failure', async () => {
    const result = await extractDocument(TEXT, {
      fields: FIELDS,
      provider: providerReplying(''),
    });

    // The pattern layer still saw the address; what matters here is that the
    // model's silence is named as silence, not as an invalid payload.
    expect(result.fields.email!.value).toBe('ann@example.com');
    expect(result.fields.account!.missingReason ?? '').not.toMatch(/schema/i);
    expect(result.cost.calls).toBeGreaterThan(0);
  });

  it('names a truncated reply as a budget problem', async () => {
    const result = await extractDocument(TEXT, {
      fields: FIELDS,
      provider: providerReplying('', 'length'),
    });

    expect(result.fields.account!.missingReason ?? '').toMatch(/budget|truncat/i);
  });
});

describe('extractDocument — provider throws a non-Error', () => {
  it('records the failure text without throwing', async () => {
    const failing: LLMProvider = {
      id: 'test:failing',
      model: 'stub',
      // Some HTTP stacks reject with a plain string.
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
      complete: () => Promise.reject('socket hang up'),
    };

    const result = await extractDocument(TEXT, { fields: FIELDS, provider: failing });

    // The transport error text reaches the field that was being asked about.
    expect(result.fields.account!.missingReason ?? '').toContain('socket hang up');
  });
});
