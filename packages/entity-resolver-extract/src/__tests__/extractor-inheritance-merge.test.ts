/**
 * Extractor-layer inheritance merge contract.
 *
 * `inheritSlots()` returns the authoritative, conflict-resolved values: it
 * rejects a low-confidence replacement and discards non-target fields during
 * an explicit modification. `extract()` must adopt that resolution for every
 * inherited field, not only for fields it failed to extract this turn.
 */
import { describe, it, expect } from 'vitest';
import { extract } from '../extractor.js';
import { buildExtractionContext } from '../context/slot-inheritance.js';

function llmInject(
  field: string,
  value: unknown,
  confidence: number,
  matchedText = field,
): Map<string, any> {
  return new Map([
    [
      field,
      {
        field,
        fieldType: 'string',
        match: { value, confidence, matchedText, offset: 0 },
      },
    ],
  ]);
}

describe('extract() adopts authoritative inheritance resolution', () => {
  it('does not let a low-confidence new value replace a high-confidence inherited value', () => {
    const previous = buildExtractionContext(
      { time: '15:00:00' },
      { time: 0.95 },
      { time: 'pattern' },
    );

    // New turn extracts time with confidence 0.4 (< 0.95 * 0.8).
    // inheritSlots rejects it and keeps '15:00:00' as authoritative.
    const result = extract('maybe', [{ name: 'time', type: 'string' }], {
      previousContext: previous,
      _llmInjection: llmInject('time', '09:00:00', 0.4),
    });

    expect(result.values.time).toBe('15:00:00');
  });

  it('discards a non-target field extracted during an explicit modification', () => {
    const previous = buildExtractionContext(
      { time: '15:00:00', title: 'Meeting' },
      { time: 0.95, title: 0.9 },
      { time: 'pattern', title: 'pattern' },
    );

    const injection = llmInject('time', '17:00:00', 0.95, '5点');
    injection.set('title', {
      field: 'title',
      fieldType: 'string',
      match: { value: 'Standup', confidence: 0.95, matchedText: 'Standup', offset: 0 },
    });

    // '改成5点' is a modification of `time`; `title` is a non-target field and
    // its freshly extracted 'Standup' must be ignored in favour of 'Meeting'.
    const result = extract(
      '改成5点',
      [
        { name: 'time', type: 'string' },
        { name: 'title', type: 'string' },
      ],
      { previousContext: previous, _llmInjection: injection },
    );

    expect(result.values.time).toBe('17:00:00');
    expect(result.values.title).toBe('Meeting');
  });
});
