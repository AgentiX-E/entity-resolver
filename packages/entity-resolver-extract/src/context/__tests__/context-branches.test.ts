import { describe, expect, it } from 'vitest';
import {
  applyIntentContext,
  lookupIntent,
  registerIntent,
  resolveIntent,
} from '../intent-context.js';
import type { IntentDefinition } from '../intent-context.js';
import { detectCorrection, detectModification, inheritSlots } from '../slot-inheritance.js';
import type { ExtractionContext } from '../slot-inheritance.js';

const MINIMAL_INTENT: IntentDefinition = {
  name: 'booking',
  fields: [{ name: 'guest', type: 'string', boost: 0.2, required: true }],
};

describe('intent registry — optional definition parts', () => {
  it('registers an intent without synonyms', () => {
    registerIntent(MINIMAL_INTENT);
    expect(lookupIntent('booking')?.name).toBe('booking');
  });

  it('builds an empty default set for an intent without defaults', () => {
    const resolved = resolveIntent('booking');
    expect(resolved?.defaults).toStrictEqual({});
  });

  it('falls back to the field name when no description is given', () => {
    const resolved = resolveIntent('booking');
    expect(resolved?.prioritizedFields[0]?.description).toBe('guest');
  });
});

describe('applyIntentContext', () => {
  it('boosts only known and positive confidences', () => {
    const boosted = applyIntentContext({ guest: 0.5, other: 0 }, {
      boosts: { guest: 0.2, other: 0.3 },
    } as never);
    expect(boosted.guest).toBeCloseTo(0.7, 5);
    expect(boosted.other).toBe(0);
  });
});

describe('slot inheritance', () => {
  const previous: ExtractionContext = {
    values: { time: '10:00', title: 'standup', _internal: 'x' },
    confidence: { time: 0.9, title: 0.9 },
    provenance: { time: 'pattern', title: 'pattern' },
  };

  it('skips internal fields when inheriting', () => {
    const result = inheritSlots({}, {}, previous, 'nothing to change');
    expect(result.values).not.toHaveProperty('_internal');
  });

  it('detects a modification of a mapped field', () => {
    const modification = detectModification('把时间改成11点', previous);
    expect(modification).toStrictEqual({ isModification: true, changedField: 'time' });
  });

  it('reports a modification without a target for an unmapped field', () => {
    const modification = detectModification('改成别的', {
      values: { note: 'x' },
      confidence: { note: 1 },
      provenance: { note: 'pattern' },
    });
    expect(modification).toStrictEqual({ isModification: true });
  });

  it('ignores a new value for a non-target field during a modification', () => {
    const result = inheritSlots({ title: 'review' }, { title: 0.99 }, previous, '把时间改成11点');
    expect(result.values.title).toBe('standup');
    expect(result.modifiedFields).toStrictEqual([]);
  });

  it('applies a new value for the target field during a modification', () => {
    const result = inheritSlots({ time: '11:00' }, { time: 0.9 }, previous, '把时间改成11点');
    expect(result.values.time).toBe('11:00');
    expect(result.modifiedFields).toStrictEqual(['time']);
  });

  it('inherits when the new confidence is materially lower', () => {
    const result = inheritSlots({ title: 'review' }, { title: 0.1 }, previous, 'nothing to change');
    expect(result.values.title).toBe('standup');
    expect(result.inheritedFields).toContain('title');
  });

  it('defaults a missing confidence pair to zero', () => {
    const result = inheritSlots(
      { note: 'new' },
      {},
      { values: { note: 'old' }, confidence: {}, provenance: {} },
      'note',
    );
    expect(result.values.note).toBe('new');
    expect(result.modifiedFields).toStrictEqual(['note']);
  });

  it('adds fields that were absent from the previous context', () => {
    const result = inheritSlots({ place: 'room 2' }, { place: 0.8 }, previous, 'nothing to change');
    expect(result.values.place).toBe('room 2');
  });

  it('flags cancellation', () => {
    const result = inheritSlots({}, {}, previous, '取消');
    expect(result.canceled).toBe(true);
    expect(result.values).toStrictEqual({ _canceled: true });
  });

  it('detects a correction phrase', () => {
    expect(detectCorrection('不是，应该是明天')).toBe(true);
    expect(detectCorrection('明天下午三点')).toBe(false);
  });
});
