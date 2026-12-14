/**
 * Contract tests for the external-tool scorer.
 *
 * The whole fairness of "compare against a competitor" lives in one rule: a field
 * the tool does not offer is dropped from *both* sides. Drop it from one side
 * only and the comparison is rigged — in the tool's favour if it is dropped from
 * gold, against it if it is only dropped from the predictions. These cases pin
 * the rule rather than the numbers.
 */
import { describe, it, expect } from 'vitest';
import { scoreExternal } from '../external.js';

const CORPUS = [
  { id: 'a', gold: { full_name: ['Ada Lovelace'], email: ['ada@x.com'], address: ['1 Main St'] } },
  {
    id: 'b',
    gold: { full_name: ['Grace Hopper'], email: ['grace@x.com'], address: ['2 Oak Ave'] },
  },
];

function tool(overrides: Partial<Parameters<typeof scoreExternal>[0]> = {}) {
  return {
    label: 'stub',
    tool: 'stub',
    supportedFields: ['full_name', 'email'],
    predictions: {
      a: { full_name: ['Ada Lovelace'], email: ['ada@x.com'] },
      b: { full_name: ['Grace Hopper'], email: ['grace@x.com'] },
    },
    ...overrides,
  };
}

describe('scoreExternal', () => {
  it('scores every offered field correctly', () => {
    const score = scoreExternal(tool(), CORPUS);
    expect(score.summary.microF1).toBe(1);
    expect(score.exactMatchRate).toBe(1);
    expect(score.offered).toStrictEqual(['email', 'full_name']);
  });

  it('drops an unoffered field from the gold side as well', () => {
    // `address` is in the gold and not in the tool's list. Counting it as two
    // misses would score the tool on a recogniser it does not have.
    const score = scoreExternal(tool(), CORPUS);
    expect(score.notOffered).toStrictEqual(['address']);
    expect(score.summary.perField.map((field) => field.field)).toStrictEqual([
      'email',
      'full_name',
    ]);
  });

  it('does not let an unoffered field appear as a prediction either', () => {
    const score = scoreExternal(
      tool({
        predictions: {
          a: { full_name: ['Ada Lovelace'], email: ['ada@x.com'], address: ['1 Main St'] },
          b: { full_name: ['Grace Hopper'], email: ['grace@x.com'], address: ['2 Oak Ave'] },
        },
      }),
      CORPUS,
    );
    expect(score.summary.perField.every((field) => field.fp === 0)).toBe(true);
    expect(score.summary.microF1).toBe(1);
  });

  it('infers the offered set when the tool does not declare one', () => {
    const score = scoreExternal(tool({ supportedFields: undefined }), CORPUS);
    // The inference is "what it produced", so a field it produced nothing for is
    // not offered — and `address` therefore stays out of the comparison.
    expect(score.offered).toStrictEqual(['email', 'full_name']);
  });

  it('counts a document the tool skipped as missing values, not as absent', () => {
    const score = scoreExternal(
      tool({ predictions: { a: { full_name: ['Ada Lovelace'], email: ['ada@x.com'] } } }),
      CORPUS,
    );
    const name = score.summary.perField.find((field) => field.field === 'full_name');
    expect(name?.fn).toBe(1);
    expect(score.exactMatchRate).toBe(0.5);
  });

  it('applies the phone canonicaliser to both sides', () => {
    const corpus = [{ id: 'a', gold: { phone: ['+1 (415) 555-0142'] } }];
    const score = scoreExternal(
      {
        label: 'stub',
        tool: 'stub',
        supportedFields: ['phone'],
        predictions: { a: { phone: ['+14155550142'] } },
      },
      corpus,
    );
    expect(score.summary.microF1).toBe(1);
  });
});
