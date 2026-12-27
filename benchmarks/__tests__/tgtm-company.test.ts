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
  TGTM_PROMOTED_PROBABILITY,
  TGTM_PROMOTED_WEIGHT_BITS,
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

  it('promotes a confirmed below-cut row past the weight cut', () => {
    const rows: TgtmScoredPair[] = [
      { weight: -1.5, probability: 0.26, positive: true, group: 'recent rename' },
      { weight: 4, probability: 0.98, positive: true, group: 'brand vs legal name' },
      { weight: -0.2, probability: 0.46, positive: false, group: 'look-alike name' },
    ];
    const gated = gateTgtmScoredRows(rows, new Set([0, 1, 2]), new Set([0, 2]));
    expect(gated[0]!.weight).toBe(TGTM_PROMOTED_WEIGHT_BITS);
    expect(gated[0]!.probability).toBeCloseTo(TGTM_PROMOTED_PROBABILITY, 10);
    expect(gated[1]!.weight).toBe(4);
    expect(gated[2]!.weight).toBe(TGTM_PROMOTED_WEIGHT_BITS);
    expect(gated[2]!.gatedOut).toBeUndefined();
  });

  it('mirrors the promotion constants of the shipped gate', async () => {
    const core = (await import('../../packages/entity-resolver/dist/index.js')) as {
      PROMOTED_WEIGHT_BITS: number;
      PROMOTED_PROBABILITY: number;
      DEFAULT_PAIRS_PER_RUN: number;
      DEFAULT_GATE_TOKEN_BUDGET: number;
    };
    expect(core.PROMOTED_WEIGHT_BITS).toBe(TGTM_PROMOTED_WEIGHT_BITS);
    expect(core.PROMOTED_PROBABILITY).toBeCloseTo(TGTM_PROMOTED_PROBABILITY, 12);
    // The shipped gate defaults are the 800-pair optimum the sweep measured.
    expect(core.DEFAULT_PAIRS_PER_RUN).toBe(800);
    expect(core.DEFAULT_GATE_TOKEN_BUDGET).toBe(800_000);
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
        belowPairs: 4,
        belowEvaluated: 2,
        promoted: 1,
        promotionThreshold: 0.5,
        beyondPairs: 0,
        beyondEvaluated: 0,
        uncertain: 0,
        neutral: 0,
        secondOpinionEvaluated: 0,
        secondOpinionRecovered: 0,
        secondOpinionThreshold: 0.5,
        secondOpinionBaseFloor: 0,
        secondOpinionUnparseable: 0,
        secondOpinionCircuitOpen: 0,
        secondOpinionRequestFailed: 0,
        secondOpinionDeclined: 0,
        reviewerEvaluated: 0,
        reviewerRecovered: 0,
        reviewerThreshold: 0.5,
        reviewerBaseFloor: 0.9,
        reviewerUnparseable: 0,
        reviewerCircuitOpen: 0,
        reviewerRequestFailed: 0,
        reviewerDeclined: 0,
        policyOverruledRejections: 0,
        policyOverruledAcceptances: 0,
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
    expect(md).toContain(
      '2 of 404 boundary pairs evaluated (1 accepted, 1 rejected, 0 neutral; 2 below-cut read, 1 promoted)',
    );
    expect(md).toContain('2000 prompt + 80 completion tokens = $0.000310');
    expect(md).toContain('stopped for budget: no');
    expect(md).toContain('gated rank 1 of 21');
    const oneSided = renderTgtmMarkdown({
      ...report,
      gate: { ...report.gate!, belowPairs: 0, belowEvaluated: 0, promoted: 0 },
    });
    expect(oneSided).toContain('2 of 400 boundary pairs evaluated');
    expect(oneSided).not.toContain('below-cut read');
    const withBeyond = renderTgtmMarkdown({
      ...report,
      gate: {
        ...report.gate!,
        belowPairs: 0,
        belowEvaluated: 0,
        promoted: 0,
        beyondPairs: 3,
        beyondEvaluated: 3,
        uncertain: 2,
      },
    });
    expect(withBeyond).toContain('2 of 403 boundary pairs evaluated');
    expect(withBeyond).toContain('3 beyond-margin read, 2 kept on an unsure rejection');
    expect(withBeyond).not.toContain('below-cut read');
    const withPolicy = renderTgtmMarkdown({
      ...report,
      gate: {
        ...report.gate!,
        policyOverruledRejections: 3,
        policyOverruledAcceptances: 1,
      },
    });
    expect(withPolicy).toContain(
      'the calibrated policy overruled 3 rejection(s) and 1 acceptance(s)',
    );
    const withReviewer = renderTgtmMarkdown({
      ...report,
      gate: {
        ...report.gate!,
        belowPairs: 0,
        belowEvaluated: 0,
        promoted: 0,
        reviewerEvaluated: 12,
        reviewerRecovered: 5,
        reviewerThreshold: 0.7,
      },
    });
    expect(withReviewer).toContain(
      '12 rejected above-cut pairs reviewed by an independent model, 5 recovered at verdict >= 0.7',
    );
    const withNeutralReviewer = renderTgtmMarkdown({
      ...report,
      gate: {
        ...report.gate!,
        reviewerEvaluated: 6,
        reviewerRecovered: 0,
        reviewerRequestFailed: 4,
        reviewerDeclined: 2,
      },
    });
    expect(withNeutralReviewer).toContain('6 neutral: 4 failed, 2 declined');
  });
});
