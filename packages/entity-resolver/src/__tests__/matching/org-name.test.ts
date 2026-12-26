import { describe, expect, it } from 'vitest';
import { organizationCore } from '../../matching/org-name.js';
import { ensembleScorer, orgEnsembleScorer } from '../../matching/scorers/js/scorers.js';
import type { FieldMetadata } from '../../types/core.js';

const FIELD: FieldMetadata = {
  name: 'name',
  semanticType: 'company',
  cardinality: 10,
  isNumeric: false,
};

describe('organizationCore', () => {
  it('strips a trailing legal form', () => {
    expect(organizationCore('Wistron Corporation')).toBe('wistron');
    expect(organizationCore('Acme Inc.')).toBe('acme');
    expect(organizationCore('Beta Holdings Ltd')).toBe('beta');
  });

  it('strips parenthetical glosses before tokenizing', () => {
    expect(organizationCore('China Merchants Holdings (International)')).toBe('china merchants');
    expect(organizationCore('UPM (company)')).toBe('upm');
  });

  it('stops at one remaining token so a bare name is not emptied', () => {
    expect(organizationCore('Company')).toBe('company');
    expect(organizationCore('')).toBe('');
  });

  it('keeps the full name when no legal form is present', () => {
    expect(organizationCore('China Construction Bank')).toBe('china construction bank');
  });
});

describe('org_ensemble scorer', () => {
  it('scores a legal-form-only difference as a perfect match', () => {
    expect(orgEnsembleScorer.score('Wistron Corporation', 'Wistron', FIELD)).toBe(1);
    expect(orgEnsembleScorer.score('Acme Inc', 'ACME Ltd', FIELD)).toBe(1);
  });

  it('never scores below the raw ensemble', () => {
    const pairs = [
      ['John Smith', 'Jon Smith'],
      ['AT&T', 'AT&T'],
      ['China National Building Material Company', 'China National Building Material'],
      ['UPM (company)', 'UPM Kymmene'],
    ] as const;
    for (const [a, b] of pairs) {
      const raw = ensembleScorer.score(a, b, FIELD);
      expect(orgEnsembleScorer.score(a, b, FIELD)).toBeGreaterThanOrEqual(raw);
    }
  });

  it('keeps distinct organizations apart', () => {
    expect(orgEnsembleScorer.score('Acme Inc', 'Globex Corp', FIELD)).toBeLessThan(0.5);
  });

  it('uses the core of both values', () => {
    const withRaw = ensembleScorer.score('UPM (company)', 'UPM Kymmene', FIELD);
    const withCore = orgEnsembleScorer.score('UPM (company)', 'UPM Kymmene', FIELD);
    expect(withCore).toBeGreaterThanOrEqual(withRaw);
    expect(withCore).toBeGreaterThan(0.8);
  });
});
