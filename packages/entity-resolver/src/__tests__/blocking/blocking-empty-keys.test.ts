/**
 * Blocking defaults and empty-value paths.
 *
 * Every blocking strategy has a "this record contributes no key" path, and the
 * pipeline relies on it: a record whose field is blank must not be blocked on
 * the empty string, or every blank record lands in the same block and the
 * candidate set explodes. These cases pin that behaviour down.
 */
import { describe, it, expect } from 'vitest';
import { standardBlocking, buildBlockingKey, buildBlockingKeys } from '../../blocking/standard.js';
import { tokenBlocking, multiPassBlocking } from '../../blocking/strategies.js';
import type { BlockingPass } from '../../blocking/types.js';

const records = [
  { id: '1', name: 'ann lee' },
  { id: '2', name: 'ann lee' },
  { id: '3', name: 'bob ray' },
];

describe('standardBlocking defaults', () => {
  it('falls back to the id field and the strip/lowercase pair', () => {
    // No passes, no fields, no transforms: the defaults key on `id`, which is
    // unique here, so no pair survives.
    const result = standardBlocking(records, {});
    expect(result.totalRecords).toBe(3);
    expect(result.pairs).toHaveLength(0);
    expect(result.reductionRatio).toBeGreaterThanOrEqual(0);
  });
});

describe('buildBlockingKey', () => {
  const pass = (fields: string[], transforms: BlockingPass['transforms']): BlockingPass => ({
    fields,
    transforms,
  });

  it('produces no key for a blank field', () => {
    expect(buildBlockingKey({ name: '   ' }, pass(['name'], ['strip']))).toBe('');
    expect(buildBlockingKeys({ name: '' }, pass(['name'], ['strip']))).toEqual([]);
  });

  it('produces no key when a transform empties the value', () => {
    // digits_only on a name without digits leaves nothing to block on.
    expect(buildBlockingKey({ name: 'ann lee' }, pass(['name'], ['digits_only']))).toBe('');
  });
});

describe('tokenBlocking', () => {
  it('defaults to the name field and de-duplicates a repeated token', () => {
    const repeated = [{ name: 'ann ann lee' }, { name: 'ann lee' }, { name: 'bob ray' }];
    const result = tokenBlocking(repeated, {});
    expect(result.pairs).toHaveLength(1);
    expect(result.blockCount).toBeGreaterThan(0);
  });

  it('ignores records without the blocking field', () => {
    const result = tokenBlocking([{ name: 'ann lee' }, { other: 'x' }, { name: 'ann lee' }], {});
    expect(result.pairs).toHaveLength(1);
  });
});

describe('multiPassBlocking', () => {
  it('skips a record whose pass key is empty', () => {
    const result = multiPassBlocking(records, {
      passes: [{ fields: ['missing'], transforms: ['strip'] }],
    });
    expect(result.pairs).toHaveLength(0);
    expect(result.blockCount).toBe(0);
  });

  it('unions pairs across passes', () => {
    const result = multiPassBlocking(records, {
      passes: [
        { fields: ['name'], transforms: ['strip', 'lowercase'] },
        { fields: ['id'], transforms: ['strip'] },
      ],
    });
    expect(result.pairs.length).toBeGreaterThanOrEqual(1);
  });
});
