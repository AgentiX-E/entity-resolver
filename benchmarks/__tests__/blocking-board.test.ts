/**
 * Blocking board (WDC Block small): variant construction, candidate-set
 * metrics and markdown rendering.
 */
import { describe, expect, it } from 'vitest';
import {
  PUBLISHED_BLOCKERS,
  blockingVariants,
  candidateMetrics,
  renderBlockingMarkdown,
} from '../suites/blocking.js';
import type { BlockingBoardReport } from '../suites/blocking.js';

describe('blocking board variants', () => {
  it('leads with the shipped pair-wise product passes', () => {
    const variants = blockingVariants();
    const shipped = variants[0]!;
    expect(shipped.name.startsWith('shipped')).toBe(true);
    expect(shipped.passes.map((p) => `${p.fields[0]}:${p.transforms[0]}`)).toStrictEqual([
      'title:lowercase',
      'title:digit_runs',
    ]);
    expect(shipped.passes.every((p) => p.strategy === 'token')).toBe(true);
  });

  it('isolates the word pass, a description pass and the frequency ceiling', () => {
    const [shipped, wordOnly, withDescription, capped] = blockingVariants();
    expect(wordOnly!.passes).toHaveLength(1);
    expect(wordOnly!.passes[0]!.transforms).toStrictEqual(['lowercase']);
    expect(withDescription!.passes).toHaveLength(3);
    expect(withDescription!.passes[2]!.fields).toStrictEqual(['description']);
    expect(capped!.passes.every((p) => p.maxTokenFrequency === 500)).toBe(true);
  });

  it('does not mutate the shipped configuration when raising the ceiling', () => {
    const first = blockingVariants()[0]!.passes;
    blockingVariants();
    expect(first.every((p) => p.maxTokenFrequency === undefined)).toBe(true);
  });

  it('adds cosine top-k retrieval variants with k and digit flags', () => {
    const topk = blockingVariants().filter((v) => v.name.startsWith('cosine top-k'));
    expect(topk.map((v) => v.name)).toStrictEqual([
      'cosine top-k k=50 (title words, no digit runs)',
      'cosine top-k k=50 (title words + digit runs)',
      'cosine top-k k=80 (title words + digit runs)',
    ]);
    expect(topk.map((v) => v.passes[0]!.strategy)).toStrictEqual(['topk', 'topk', 'topk']);
    expect(topk.map((v) => v.passes[0]!.topK)).toStrictEqual([50, 50, 80]);
    expect(topk.map((v) => v.passes[0]!.digitTokens)).toStrictEqual([false, true, true]);
  });

  it('adds a bm25 top-k variant over the same title and digit keys', () => {
    const bm25 = blockingVariants().filter((v) => v.name.startsWith('bm25 top-k'));
    expect(bm25).toHaveLength(1);
    expect(bm25[0]!.passes[0]!.strategy).toBe('topk');
    expect(bm25[0]!.passes[0]!.topK).toBe(50);
    expect(bm25[0]!.passes[0]!.scoring).toBe('bm25');
    expect(bm25[0]!.passes[0]!.digitTokens).toBe(true);
  });

  it('adds bm253 top-k variants over character tri-grams', () => {
    const bm253 = blockingVariants().filter((v) => v.name.startsWith('bm253 top-k'));
    expect(bm253.map((v) => v.passes[0]!.topK)).toStrictEqual([50, 100]);
    expect(
      bm253.every(
        (v) =>
          v.passes[0]!.strategy === 'topk' &&
          v.passes[0]!.scoring === 'bm25' &&
          v.passes[0]!.tokenization === 'trigram' &&
          v.passes[0]!.digitTokens === undefined,
      ),
    ).toBe(true);
  });
});

describe('blocking board candidate metrics', () => {
  it('counts positive pairs kept by the candidate set', () => {
    const candidates = new Set(['1|2', '1|3', '4|5']);
    const { hits, recall } = candidateMetrics(candidates, ['1|2', '4|5', '7|8', '9|9']);
    expect(hits).toBe(2);
    expect(recall).toBe(0.5);
  });

  it('reports zero recall when there are no positives to keep', () => {
    expect(candidateMetrics(new Set(['1|2']), []).recall).toBe(0);
  });
});

describe('blocking board markdown', () => {
  const report: BlockingBoardReport = {
    generatedAt: '2026-12-25T00:00:00.000Z',
    dataset: {
      name: 'WDC-Block-small',
      leftRecords: 5000,
      rightRecords: 5000,
      cartesianProduct: 25_000_000,
      testPairs: 4500,
      positivePairs: 500,
    },
    shippedEndToEnd: {
      labelledUniverse: 4500,
      labelledInCandidates: 1739,
      precision: 0.3728,
      recall: 0.838,
      f1: 0.516,
      threshold: -2.6837,
      totalMs: 4118,
    },
    retrievalEndToEnd: [
      {
        name: 'cosine top-k k=50 (title words + digit runs)',
        labelledInCandidates: 1845,
        precision: 0.3685,
        recall: 0.86,
        f1: 0.5159,
        threshold: -2.1465,
        totalMs: 3825,
      },
    ],
    variants: [
      {
        name: 'shipped (title, title digit runs)',
        passes: [],
        candidates: 302_270,
        positivePairs: 500,
        positiveHits: 472,
        recall: 0.944,
        reductionRatio: 0.98791,
        blockingMs: 452,
      },
    ],
    published: PUBLISHED_BLOCKERS,
  };

  it('renders candidate, end-to-end and published tables', () => {
    const md = renderBlockingMarkdown(report);
    expect(md).toContain(
      '| shipped (title, title digit runs) | 302,270 | 98.79% | 0.9440 | 472/500 |',
    );
    expect(md).toContain('| F1 | 0.5160 |');
    expect(md).toContain('| BM25 | 50 | 96.86% | 250,000 |');
    expect(md).toContain(
      '| cosine top-k k=50 (title words + digit runs) | 1,845 | 0.3685 | 0.8600 | 0.5159 |',
    );
    expect(md).toContain('Protocol differs');
  });
});
