/**
 * TGTM Directory company-matching board: dataset projection, accuracy
 * accounting over the published test universe, published-method ranking and
 * report rendering.
 */
import { describe, expect, it } from 'vitest';
import {
  TGTM_EDITION,
  TGTM_GROUPS,
  TGTM_PAIRS_SHA256,
  TGTM_PAIRS_URL,
  TGTM_PUBLISHED_METHODS,
  TGTM_RECENT_GROUP,
  bestTgtmCut,
  gateTgtmScoredRows,
  publishedRank,
  renderTgtmMarkdown,
  summariseTgtmScoring,
  tgtmPairInputs,
} from '../suites/tgtm-company.js';
import type { TgtmBoardReport, TgtmRawPair, TgtmScoredPair } from '../suites/tgtm-company.js';

const rawPair = (overrides: Partial<TgtmRawPair> = {}): TgtmRawPair => ({
  pair_id: 't0001',
  group: 'brand vs legal name',
  record_a_name: 'Nordson Corporation',
  record_a_domain: 'nordson.com',
  record_a_city: '',
  record_a_region: '',
  record_b_name: 'NORDSON CORP',
  record_b_domain: '',
  record_b_city: 'WESTLAKE',
  record_b_region: 'OH',
  same_company: true,
  source_a_url: 'https://example.test/a',
  source_b_url: 'https://example.test/b',
  ...overrides,
});

describe('TGTM board registry', () => {
  it('pins the published pairs URL and checksum', () => {
    expect(TGTM_PAIRS_URL).toBe(
      'https://thegtmdirectory.com/data/company-matching/company-matching-pairs.json',
    );
    expect(TGTM_PAIRS_SHA256).toMatch(/^[0-9a-f]{64}$/);
    expect(TGTM_EDITION).toBe('2026-10');
  });

  it('carries the five official test groups and the separate recent-rename group', () => {
    expect(TGTM_GROUPS).toStrictEqual([
      'brand vs legal name',
      'renamed company',
      'alias',
      'look-alike name',
      'random pair',
    ]);
    expect(TGTM_RECENT_GROUP).toBe('recent rename');
  });

  it('embeds the 21 published methods with the official ordering of the top method', () => {
    expect(TGTM_PUBLISHED_METHODS).toHaveLength(21);
    const ranked = TGTM_PUBLISHED_METHODS.filter((m) => m.ranked);
    expect(ranked).toHaveLength(20);
    expect(ranked[0]!.name).toBe('GPT-6.1 Sol');
    expect(ranked[0]!.accuracy).toBeCloseTo(0.9637, 4);
    expect(TGTM_PUBLISHED_METHODS.find((m) => m.name === 'DeepSeek V4.1 Flash')!.ranked).toBe(
      false,
    );
  });
});

describe('tgtmPairInputs', () => {
  it('projects both sides onto the four published columns and keeps the label and group', () => {
    const inputs = tgtmPairInputs([rawPair()]);
    expect(inputs).toStrictEqual([
      {
        left: {
          name: 'Nordson Corporation',
          domain: 'nordson.com',
          city: '',
          region: '',
        },
        right: {
          name: 'NORDSON CORP',
          domain: '',
          city: 'WESTLAKE',
          region: 'OH',
        },
        positive: true,
        group: 'brand vs legal name',
      },
    ]);
  });

  it('keeps a negative pair labelled false', () => {
    const [input] = tgtmPairInputs([rawPair({ same_company: false, group: 'look-alike name' })]);
    expect(input!.positive).toBe(false);
    expect(input!.group).toBe('look-alike name');
  });
});

describe('TGTM accuracy accounting', () => {
  // One perfect positive, one weak positive, one confident negative and one
  // look-alike false positive; recent rename is scored separately.
  const scored: TgtmScoredPair[] = [
    { weight: 12, probability: 0.9998, positive: true, group: 'brand vs legal name' },
    { weight: 2, probability: 0.8, positive: true, group: 'alias' },
    { weight: -4, probability: 0.06, positive: false, group: 'look-alike name' },
    { weight: 6, probability: 0.985, positive: false, group: 'look-alike name' },
    { weight: 5, probability: 0.97, positive: true, group: 'renamed company' },
    { weight: 9, probability: 0.998, positive: true, group: 'recent rename' },
  ];

  it('maximises accuracy on the 1,600-pair test universe and excludes recent renames', () => {
    // The test rows are the five non-recent pairs. The cut at 2 predicts every
    // test pair at or above 2 bits: three true positives (12, 2, 5), the 6-bit
    // look-alike false positive and the -4 negative stays negative -> 4/5.
    const cut = bestTgtmCut(scored);
    expect(cut).toBe(2);
    const summary = summariseTgtmScoring(scored, cut);
    expect(summary.bestAccuracy).toBeCloseTo(4 / 5, 6);
    expect(summary.bestPrecision).toBeCloseTo(3 / 4, 6);
    expect(summary.bestRecall).toBe(1);
    expect(summary.withoutAliasAccuracy).toBeCloseTo(3 / 4, 6);
    expect(summary.recentRenameRecall).toBe(1);
    expect(summary.groupAccuracy['look-alike name']).toBeCloseTo(0.5, 6);
    expect(summary.groupAccuracy['brand vs legal name']).toBe(1);
    expect(summary.groupAccuracy['renamed company']).toBe(1);
  });

  it('reports the fixed probability-0.5 reading on the same universe', () => {
    const summary = summariseTgtmScoring(scored, 2);
    expect(summary.atHalf.accuracy).toBeCloseTo(4 / 5, 6);
    expect(summary.atHalf.precision).toBeCloseTo(3 / 4, 6);
    expect(summary.atHalf.recall).toBe(1);
  });

  it('prefers the highest weight on an accuracy tie and handles all-negative data', () => {
    // Both cuts give accuracy 1: cut Infinity predicts nothing.
    expect(bestTgtmCut([])).toBe(Infinity);
    const tie: TgtmScoredPair[] = [
      { weight: 3, probability: 0.9, positive: false, group: 'random pair' },
      { weight: 1, probability: 0.7, positive: false, group: 'random pair' },
    ];
    expect(bestTgtmCut(tie)).toBe(Infinity);
  });
});

describe('gateTgtmScoredRows', () => {
  it('marks rejected rows gated out and keeps them in the universe as negatives', () => {
    const rows: TgtmScoredPair[] = [
      { weight: 6, probability: 0.985, positive: true, group: 'brand vs legal name' },
      { weight: 2, probability: 0.8, positive: false, group: 'look-alike name' },
      { weight: 1, probability: 0.7, positive: true, group: 'recent rename' },
    ];
    const gated = gateTgtmScoredRows(rows, new Set([0]));
    expect(gated[0]!.gatedOut).toBeUndefined();
    expect(gated[1]!.gatedOut).toBe(true);
    expect(gated[2]!.gatedOut).toBe(true);
    const cut = bestTgtmCut(gated);
    const summary = summariseTgtmScoring(gated, cut);
    // The gated-out false positive no longer counts as a positive prediction.
    expect(summary.bestAccuracy).toBeCloseTo(1, 6);
    expect(summary.atHalf.accuracy).toBeCloseTo(1, 6);
    // The gated-out recent rename is a miss at the cut.
    expect(summary.recentRenameRecall).toBe(0);
  });
});

describe('publishedRank', () => {
  it('ranks above the methods it beats and shares the rank on a tie', () => {
    // 0.8475 ties Jev 1.14 (10th): nine ranked methods are strictly higher.
    expect(publishedRank(0.8475)).toBe(10);
    expect(publishedRank(0.9)).toBe(5);
    expect(publishedRank(0.5)).toBe(21);
  });
});

describe('renderTgtmMarkdown', () => {
  it('renders the reading rows, group table and published leaderboard', () => {
    const scored: TgtmScoredPair[] = [
      { weight: 9, probability: 0.998, positive: true, group: 'brand vs legal name' },
      { weight: -3, probability: 0.1, positive: false, group: 'look-alike name' },
    ];
    const cut = bestTgtmCut(scored);
    const report: TgtmBoardReport = {
      datasetUrl: TGTM_PAIRS_URL,
      edition: TGTM_EDITION,
      pairs: 1700,
      testPairs: 2,
      recentRenamePairs: 0,
      positives: 1,
      summary: summariseTgtmScoring(scored, cut),
      comparisons: ['name:org_ensemble', 'city:levenshtein'],
      lambda: 0.7,
      wallMs: 12,
      methods: TGTM_PUBLISHED_METHODS,
    };
    const md = renderTgtmMarkdown(report);
    expect(md).toContain('# TGTM Directory company-matching board');
    expect(md).toContain('| Best operating point');
    expect(md).toContain('| Fixed 0.5 probability cut');
    expect(md).toContain('| brand vs legal name | 1 | 1.0000 |');
    expect(md).toContain('GPT-6.1 Sol');
    expect(md).toContain('Logistic regression');
    expect(md).toContain('name:org_ensemble');
    expect(md).not.toContain('Bounded LLM gate');
  });

  it('renders the gated reading section when the gate ran', () => {
    const scored: TgtmScoredPair[] = [
      { weight: 9, probability: 0.998, positive: true, group: 'brand vs legal name' },
      { weight: -3, probability: 0.1, positive: false, group: 'look-alike name' },
    ];
    const cut = bestTgtmCut(scored);
    const gateSummary = summariseTgtmScoring(gateTgtmScoredRows(scored, new Set([0])), cut);
    const report: TgtmBoardReport = {
      datasetUrl: TGTM_PAIRS_URL,
      edition: TGTM_EDITION,
      pairs: 1700,
      testPairs: 2,
      recentRenamePairs: 0,
      positives: 1,
      summary: summariseTgtmScoring(scored, cut),
      comparisons: ['name:org_ensemble'],
      lambda: 0.7,
      wallMs: 12,
      methods: TGTM_PUBLISHED_METHODS,
      gate: {
        threshold: 0.5,
        pairsPerRun: 400,
        evaluated: 2,
        accepted: 1,
        rejected: 1,
        neutral: 0,
        unparseable: 0,
        circuitOpen: 0,
        requestFailed: 0,
        declined: 0,
        promptTokens: 2000,
        completionTokens: 80,
        costUSD: 0.00031,
        stoppedForBudget: false,
        gatedCut: cut,
        gatedBestAccuracy: gateSummary.bestAccuracy,
        gatedBestPrecision: gateSummary.bestPrecision,
        gatedBestRecall: gateSummary.bestRecall,
        gatedBestF1: gateSummary.bestF1,
        gatedAtHalf: gateSummary.atHalf,
        gatedRecentRenameRecall: gateSummary.recentRenameRecall,
        gatedRank: publishedRank(gateSummary.bestAccuracy),
      },
    };
    const md = renderTgtmMarkdown(report);
    expect(md).toContain('## Bounded LLM gate (fixed 0.5 probability boundary, label-free)');
    expect(md).toContain('| Gated best operating point | 1.0000 |');
    expect(md).toContain('2 of 400 boundary pairs evaluated (1 accepted, 1 rejected, 0 neutral)');
    expect(md).toContain('2000 prompt + 80 completion tokens = $0.000310');
    expect(md).toContain('stopped for budget: no');
    expect(md).toContain('gated rank 1 of 21');
  });
});
