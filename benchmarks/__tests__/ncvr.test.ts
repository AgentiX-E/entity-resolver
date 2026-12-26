import { describe, expect, it } from 'vitest';
import { NCVR_ARCHIVE_SHA256, renderNcvrMarkdown, scoreNcvrPairs } from '../suites/ncvr.js';
import { parseOpenSanctionsPairs, projectOpenSanctionsEntity } from '../suites/opensanctions.js';

describe('NCVR 5-party board', () => {
  it('pins the official archive checksum', () => {
    expect(NCVR_ARCHIVE_SHA256).toMatch(/^[0-9a-f]{64}$/);
    expect(NCVR_ARCHIVE_SHA256.startsWith('4cecc0dd')).toBe(true);
  });

  it('scores a prepared NCVR sample through the shared zero-config chain', async () => {
    const rows = [
      {
        left: {
          id: 's0:1',
          properties: {
            name: ['jill williams'],
            firstName: ['jill'],
            lastName: ['williams'],
            address: ['troy'],
            postcode: ['27371'],
          },
        },
        right: {
          id: 's3:1',
          properties: {
            name: ['jill williams'],
            firstName: ['jill'],
            lastName: ['williams'],
            address: ['troy'],
            postcode: ['27371'],
          },
        },
        judgement: 'positive',
      },
      {
        left: {
          id: 's0:2',
          properties: {
            name: ['john smith'],
            firstName: ['john'],
            lastName: ['smith'],
            address: ['raleigh'],
            postcode: ['27601'],
          },
        },
        right: {
          id: 's1:2',
          properties: {
            name: ['john smith'],
            firstName: ['john'],
            lastName: ['smith'],
            address: ['raleigh'],
            postcode: ['27601'],
          },
        },
        judgement: 'positive',
      },
      {
        left: {
          id: 's0:3',
          properties: {
            name: ['john smith'],
            firstName: ['john'],
            lastName: ['smith'],
            address: ['raleigh'],
            postcode: ['27601'],
          },
        },
        right: {
          id: 's4:3',
          properties: {
            name: ['jane smith'],
            firstName: ['jane'],
            lastName: ['smith'],
            address: ['charlotte'],
            postcode: ['28202'],
          },
        },
        judgement: 'negative',
      },
      {
        left: {
          id: 's1:4',
          properties: {
            name: ['mary jones'],
            firstName: ['mary'],
            lastName: ['jones'],
            address: ['durham'],
            postcode: ['27701'],
          },
        },
        right: {
          id: 's2:4',
          properties: {
            name: ['mary johnson'],
            firstName: ['mary'],
            lastName: ['johnson'],
            address: ['durham'],
            postcode: ['27701'],
          },
        },
        judgement: 'negative',
      },
    ];
    const text = rows.map((row) => JSON.stringify(row)).join('\n');
    const pairs = parseOpenSanctionsPairs(text);
    expect(pairs).toHaveLength(4);
    const inputs = pairs.map((pair) => ({
      left: projectOpenSanctionsEntity(pair.left),
      right: projectOpenSanctionsEntity(pair.right),
      positive: pair.judgement === 'positive',
    }));
    const reading = await scoreNcvrPairs(inputs, { randomPairs: 20 });
    expect(reading.pairs).toBe(4);
    expect(reading.positives).toBe(2);
    expect(Number.isFinite(reading.bestF1)).toBe(true);
    expect(reading.lambda).toBeGreaterThan(0);
    expect(reading.lambda).toBeLessThan(1);
    expect(reading.comparisons.some((name) => name.startsWith('name:'))).toBe(true);
    expect(reading.bestF1).toBeGreaterThanOrEqual(reading.f1AtHalf);
  });

  it('renders a markdown report with the sample line', () => {
    const markdown = renderNcvrMarkdown({
      sample: 'synthetic-4',
      pairs: 4,
      positives: 2,
      bestF1: 0.9,
      bestPrecision: 0.9,
      bestRecall: 0.9,
      bestThresholdBits: 1,
      f1AtHalf: 0.8,
      precisionAtHalf: 0.8,
      recallAtHalf: 0.8,
      lambda: 0.5,
      comparisons: ['name:ensemble'],
      wallMs: 1,
    });
    expect(markdown).toContain('# NCVR 5-party');
    expect(markdown).toContain('Sample: synthetic-4');
    expect(markdown).toContain('name:ensemble');
  });
});
