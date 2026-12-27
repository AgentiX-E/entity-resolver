/**
 * OpenSanctions corpus blocking board: shipped key families, block-size
 * arithmetic, key-sharing intersections and the end-to-end reading on a
 * prepared corpus directory.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import {
  OS_BLOCKING_STRATEGIES,
  OS_UNCOVERED_EXAMPLE_LIMIT,
  largestBlock,
  renderOpenSanctionsBlockingMarkdown,
  runOpenSanctionsBlockingBoard,
  shareAnyKey,
  summariseBlockSizes,
} from '../suites/opensanctions-blocking.js';

function writeGzipJsonl(filePath: string, rows: readonly unknown[]): void {
  const text = rows.map((row) => JSON.stringify(row)).join('\n') + '\n';
  fs.writeFileSync(filePath, zlib.gzipSync(Buffer.from(text, 'utf-8')));
}

const tempDirs: string[] = [];

function makePreparedDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'os-blocking-'));
  tempDirs.push(dir);
  writeGzipJsonl(path.join(dir, 'entities.jsonl.gz'), [
    { id: 'e1', name: 'Al Smith', primary: 'Al Smith' },
    { id: 'e2', name: 'Al Smith', primary: 'Al Smith' },
    { id: 'e3', name: 'Al Jones', primary: 'Al Jones' },
    { id: 'e4', name: 'Alice Smith', primary: 'Alice Smith' },
  ]);
  writeGzipJsonl(path.join(dir, 'pairs.jsonl.gz'), [
    { left: 'e1', right: 'e2', judgement: 'positive' },
    { left: 'e1', right: 'e3', judgement: 'negative' },
    { left: 'e1', right: 'e4', judgement: 'negative' },
  ]);
  writeGzipJsonl(path.join(dir, 'clusters.jsonl.gz'), [
    { id: 'e1', cluster: 'c1' },
    { id: 'e2', cluster: 'c1' },
    { id: 'e3', cluster: 'c2' },
  ]);
  fs.writeFileSync(
    path.join(dir, 'meta.json'),
    JSON.stringify({
      repo: 'sanctions-er-anon/opensanctions_pairs',
      revision: 'v1',
      pairsSha256: 'a'.repeat(64),
      clustersSha256: 'b'.repeat(64),
      pairs: 3,
      positives: 1,
      skippedPairs: 0,
      entities: 4,
      genericEntities: 0,
      clusters: 2,
      clusterRows: 3,
      sources: 1,
    }),
  );
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('corpus blocking strategies', () => {
  it('evaluates ten key families through the shipped key builders', () => {
    expect(OS_BLOCKING_STRATEGIES.map((s) => s.name)).toStrictEqual([
      'name_tokens',
      'name_tokens_vocab',
      'name_trigrams',
      'name_tokens_min4',
      'primary_prefix3',
      'primary_prefix4',
      'primary_exact',
      'name_tokens_translit',
      'name_tokens_pinyin',
      'name_tokens_boundary_free',
    ]);
    const tokens = OS_BLOCKING_STRATEGIES[0]!;
    expect(tokens.pass).toStrictEqual({
      fields: ['name'],
      transforms: ['lowercase'],
      strategy: 'token',
    });
    const vocab = OS_BLOCKING_STRATEGIES[1]!;
    expect(vocab.vocabulary).toBe(true);
    expect(vocab.pass.strategy).toBe('token');
    const trigrams = OS_BLOCKING_STRATEGIES[2]!;
    expect(trigrams.pass.tokenization).toBe('trigram');
    const min4 = OS_BLOCKING_STRATEGIES[3]!;
    expect(min4.pass.minTokenLength).toBe(4);
    const prefix3 = OS_BLOCKING_STRATEGIES[4]!;
    expect(prefix3.pass.transforms).toStrictEqual(['strip', 'lowercase', 'substring:0:3']);
    expect(prefix3.pass.strategy).toBe('composite');
    const translit = OS_BLOCKING_STRATEGIES[7]!;
    expect(translit.pass).toStrictEqual({
      fields: ['name'],
      transforms: ['lowercase', 'transliterate'],
      strategy: 'token',
    });
    const pinyin = OS_BLOCKING_STRATEGIES[8]!;
    expect(pinyin.pass).toStrictEqual({
      fields: ['name'],
      transforms: ['lowercase', 'pinyin'],
      strategy: 'token',
    });
    const boundaryFree = OS_BLOCKING_STRATEGIES[9]!;
    expect(boundaryFree.pass).toStrictEqual({
      fields: ['name'],
      transforms: ['lowercase', 'compact_boundaries'],
      strategy: 'token',
    });
  });

  it('reports key intersections and empty-slice cases', () => {
    const flat = [1, 2, 2, 3, 3];
    const offsets = [0, 2, 4, 5];
    expect(shareAnyKey(flat, offsets, 0, 1)).toBe(true); // {1,2} ∩ {2,3}
    expect(shareAnyKey(flat, offsets, 0, 2)).toBe(false); // {1,2} ∩ {3}
    const withEmpty = [1, 2];
    const emptyOffsets = [0, 0, 2, 2];
    expect(shareAnyKey(withEmpty, emptyOffsets, 0, 1)).toBe(false);
    expect(shareAnyKey(withEmpty, emptyOffsets, 1, 2)).toBe(false);
  });

  it('computes block statistics and the Cartesian reduction', () => {
    const summary = summariseBlockSizes([3, 1, 2], 6);
    expect(summary).toStrictEqual({
      keys: 3,
      maxBlock: 3,
      meanBlock: 2,
      rawCandidatePairs: 4,
      cartesianPairs: 15,
      reductionRatio: 1 - 4 / 15,
    });
    expect(summariseBlockSizes([], 0)).toStrictEqual({
      keys: 0,
      maxBlock: 0,
      meanBlock: 0,
      rawCandidatePairs: 0,
      cartesianPairs: 0,
      reductionRatio: 0,
    });
  });
});

describe('largest block detection', () => {
  it('finds the first largest key and handles an empty histogram', () => {
    expect(largestBlock([3, 1, 2], ['a', 'b', 'c'])).toStrictEqual({
      index: 0,
      size: 3,
      key: 'a',
    });
    // A tie keeps the earlier key in corpus insertion order.
    expect(largestBlock([2, 2], ['x', 'y'])).toStrictEqual({ index: 0, size: 2, key: 'x' });
    expect(largestBlock([], [])).toStrictEqual({ index: -1, size: 0, key: '' });
  });
});

describe('corpus blocking board on a prepared directory', () => {
  it('scores every strategy with positive, negative and cluster readings', async () => {
    const dir = makePreparedDir();
    const report = await runOpenSanctionsBlockingBoard(dir);
    expect(report.meta.entities).toBe(4);
    expect(report.strategies).toHaveLength(10);
    const byName = Object.fromEntries(report.strategies.map((s) => [s.name, s]));
    for (const reading of report.strategies) {
      expect(reading.entities).toBe(4);
      expect(reading.keyedEntities).toBe(4);
      expect(reading.labelledPairs).toBe(3);
      expect(reading.labelledPositives).toBe(1);
      expect(reading.positiveRecall).toBe(1);
      expect(reading.labelledNegatives).toBe(2);
      expect(reading.missingEntities).toBe(0);
    }
    // Word tokens cover "al" and "smith" across both negative pairs.
    expect(byName['name_tokens']).toMatchObject({
      keys: 4,
      maxBlock: 3,
      rawCandidatePairs: 6,
      cartesianPairs: 6,
      reductionRatio: 0,
      negativePruneRate: 0,
      clusterPairs: 1,
      clusterRecall: 1,
      largestBlockKey: 'name:al',
      largestBlockShare: 0.5,
    });
    // A four-character minimum drops "al": only the "smith" pair of the
    // negative pairs survives, and the shared-prefix cluster recall stays 1.
    expect(byName['name_tokens_min4']).toMatchObject({
      keys: 3,
      maxBlock: 3,
      rawCandidatePairs: 3,
      reductionRatio: 0.5,
      negativePruneRate: 0.5,
    });
    // Three-character prefix merges the three "Al ..." names.
    expect(byName['primary_prefix3']).toMatchObject({
      keys: 2,
      maxBlock: 3,
      rawCandidatePairs: 3,
      negativePruneRate: 0.5,
      clusterPairs: 1,
      clusterRecall: 1,
    });
    // Four-character prefixes and exact names separate "Al Smith" from "Al Jones".
    expect(byName['primary_prefix4']).toMatchObject({
      keys: 3,
      maxBlock: 2,
      rawCandidatePairs: 1,
      reductionRatio: 1 - 1 / 6,
      negativePruneRate: 1,
      clusterRecall: 1,
    });
    expect(byName['primary_exact']).toMatchObject({
      keys: 3,
      maxBlock: 2,
      rawCandidatePairs: 1,
      negativePruneRate: 1,
    });
    expect(report.strategies.every((s) => s.wallMs >= 0)).toBe(true);
  });

  it('drops tokens above the shipped corpus-wide frequency ceiling', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'os-blocking-vocab-'));
    tempDirs.push(dir);
    const entities: unknown[] = [];
    for (let i = 0; i < 33; i++) {
      entities.push({ id: `a${i}`, name: 'Acme', primary: 'Acme', generic: false });
    }
    for (let i = 0; i < 7; i++) {
      entities.push({ id: `u${i}`, name: `Unique${i}`, primary: `Unique${i}`, generic: false });
    }
    writeGzipJsonl(path.join(dir, 'entities.jsonl.gz'), entities);
    writeGzipJsonl(path.join(dir, 'pairs.jsonl.gz'), [
      { left: 'a0', right: 'a1', judgement: 'positive' },
      { left: 'u0', right: 'u1', judgement: 'negative' },
    ]);
    writeGzipJsonl(path.join(dir, 'clusters.jsonl.gz'), [{ id: 'a0', cluster: 'c0' }]);
    fs.writeFileSync(
      path.join(dir, 'meta.json'),
      JSON.stringify({
        repo: 'sanctions-er-anon/opensanctions_pairs',
        revision: 'v1',
        pairsSha256: 'a'.repeat(64),
        clustersSha256: 'b'.repeat(64),
        pairs: 2,
        positives: 1,
        skippedPairs: 0,
        entities: 40,
        genericEntities: 0,
        clusters: 1,
        clusterRows: 1,
        sources: 1,
      }),
    );
    const report = await runOpenSanctionsBlockingBoard(dir);
    const raw = report.strategies.find((s) => s.name === 'name_tokens')!;
    const pruned = report.strategies.find((s) => s.name === 'name_tokens_vocab')!;
    // "acme" sits in 33 of 40 records, above the max(32, ceil(40 * 0.01)) = 32
    // ceiling, so the shipped vocabulary drops it: the 33 placeholders emit no
    // key and the shared-key positive pair is no longer covered.
    expect(raw.keyedEntities).toBe(40);
    expect(raw.positiveRecall).toBe(1);
    expect(raw.keys).toBeGreaterThan(pruned.keys);
    expect(pruned.keyedEntities).toBe(7);
    expect(pruned.positiveRecall).toBe(0);
    expect(pruned.labelledPairs).toBe(2);
  });

  it('reports uncovered named positives with bounded examples', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'os-blocking-uncovered-'));
    tempDirs.push(dir);
    writeGzipJsonl(path.join(dir, 'entities.jsonl.gz'), [
      { id: 'p1', name: 'Ivan Petrov', primary: 'Ivan Petrov', generic: false },
      { id: 'p2', name: 'Иван Петров', primary: 'Иван Петров', generic: false },
      { id: 'p3', name: 'Ivan Petrov', primary: 'Ivan Petrov', generic: false },
    ]);
    writeGzipJsonl(path.join(dir, 'pairs.jsonl.gz'), [
      // A cross-script positive: no word token is shared, so every token key family misses it.
      { left: 'p1', right: 'p2', judgement: 'positive' },
      { left: 'p1', right: 'p3', judgement: 'positive' },
    ]);
    writeGzipJsonl(path.join(dir, 'clusters.jsonl.gz'), [
      { id: 'p1', cluster: 'c1' },
      { id: 'p2', cluster: 'c2' },
      { id: 'p3', cluster: 'c1' },
    ]);
    fs.writeFileSync(
      path.join(dir, 'meta.json'),
      JSON.stringify({
        repo: 'sanctions-er-anon/opensanctions_pairs',
        revision: 'v1',
        pairsSha256: 'a'.repeat(64),
        clustersSha256: 'b'.repeat(64),
        pairs: 2,
        positives: 2,
        skippedPairs: 0,
        entities: 3,
        genericEntities: 0,
        clusters: 2,
        clusterRows: 3,
        sources: 1,
      }),
    );
    const report = await runOpenSanctionsBlockingBoard(dir);
    const tokens = report.strategies.find((s) => s.name === 'name_tokens')!;
    expect(tokens.namedPositives).toBe(2);
    expect(tokens.namedPositiveMisses).toBe(1);
    expect(tokens.uncoveredExamples).toStrictEqual([
      { left: 'p1', right: 'p2', leftName: 'Ivan Petrov', rightName: 'Иван Петров' },
    ]);
    expect(tokens.uncoveredExamples.length).toBeLessThanOrEqual(OS_UNCOVERED_EXAMPLE_LIMIT);
    // The transliterated family bridges the Cyrillic and Latin spellings of
    // the same name: the cross-script positive shares `ivan` and `petrov`.
    const translit = report.strategies.find((s) => s.name === 'name_tokens_translit')!;
    expect(translit.namedPositiveMisses).toBe(0);
    expect(translit.uncoveredExamples).toStrictEqual([]);
    // The pinyin and boundary-free families keep the same short name pairs.
    for (const family of ['name_tokens_pinyin', 'name_tokens_boundary_free']) {
      const reading = report.strategies.find((s) => s.name === family)!;
      expect(reading.namedPositives).toBe(2);
      expect(reading.namedPositiveMisses).toBe(1);
    }
    const markdown = renderOpenSanctionsBlockingMarkdown(report);
    expect(markdown).toContain('## Uncovered named positives');
    expect(markdown).toContain('`p1` (Ivan Petrov) vs `p2` (Иван Петров)');
    expect(markdown).toContain('name_tokens_translit');
    expect(markdown).toContain('name_tokens_pinyin');
    expect(markdown).toContain('name_tokens_boundary_free');
  });

  it('separates placeholder-caption pairs from named-entity pairs', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'os-blocking-generic-'));
    tempDirs.push(dir);
    writeGzipJsonl(path.join(dir, 'entities.jsonl.gz'), [
      { id: 'g1', name: 'Occupancy', primary: 'Occupancy', generic: true },
      { id: 'g2', name: 'Occupancy', primary: 'Occupancy', generic: true },
      { id: 'a1', name: 'Al Smith', primary: 'Al Smith', generic: false },
      { id: 'a2', name: 'Al Smith', primary: 'Al Smith', generic: false },
      { id: 'a3', name: 'Bob Jones', primary: 'Bob Jones', generic: false },
    ]);
    writeGzipJsonl(path.join(dir, 'pairs.jsonl.gz'), [
      { left: 'g1', right: 'g2', judgement: 'positive' },
      { left: 'a1', right: 'a2', judgement: 'positive' },
      { left: 'a1', right: 'a3', judgement: 'negative' },
      { left: 'g1', right: 'a3', judgement: 'negative' },
    ]);
    writeGzipJsonl(path.join(dir, 'clusters.jsonl.gz'), [
      { id: 'g1', cluster: 'c0' },
      { id: 'g2', cluster: 'c0' },
      { id: 'a1', cluster: 'c1' },
      { id: 'a2', cluster: 'c1' },
      { id: 'a3', cluster: 'c2' },
    ]);
    fs.writeFileSync(
      path.join(dir, 'meta.json'),
      JSON.stringify({
        repo: 'sanctions-er-anon/opensanctions_pairs',
        revision: 'v1',
        pairsSha256: 'a'.repeat(64),
        clustersSha256: 'b'.repeat(64),
        pairs: 4,
        positives: 2,
        skippedPairs: 0,
        entities: 5,
        genericEntities: 2,
        clusters: 3,
        clusterRows: 5,
        sources: 1,
      }),
    );
    const report = await runOpenSanctionsBlockingBoard(dir);
    const exact = report.strategies.find((s) => s.name === 'primary_exact')!;
    expect(exact.labelledPositives).toBe(2);
    expect(exact.positiveRecall).toBe(1);
    // Pairs touching a generic entity (two placeholders or a cross pair) are
    // excluded from the named subset; the name-vs-name negative pair is the
    // subset's only negative and is pruned.
    expect(exact.genericEntities).toBe(2);
    expect(exact.namedPairs).toBe(2);
    expect(exact.namedPositives).toBe(1);
    expect(exact.namedPositives).toBeLessThan(exact.labelledPositives);
    expect(exact.namedPositiveRecall).toBe(1);
    expect(exact.namedNegatives).toBe(1);
    expect(exact.namedNegativePruneRate).toBe(1);
    const markdown = renderOpenSanctionsBlockingMarkdown(report);
    expect(markdown).toContain(
      'Placeholder-caption entities (caption equals the schema label, e.g. Occupancy): 2 of 5.',
    );
  });

  it('renders every strategy and the checksum line as Markdown', async () => {
    const report = await runOpenSanctionsBlockingBoard(makePreparedDir());
    const markdown = renderOpenSanctionsBlockingMarkdown(report);
    expect(markdown).toContain('# OpenSanctions Pairs — corpus-scale blocking board');
    expect(markdown).toContain('pairs sha256 `' + 'a'.repeat(64) + '`');
    for (const strategy of OS_BLOCKING_STRATEGIES) {
      expect(markdown).toContain(`| ${strategy.name} |`);
    }
    expect(markdown).toContain('## Named-entity subset');
    expect(markdown).toContain('Placeholder-caption entities');
    expect(markdown).toContain('## Largest block');
    expect(markdown).toContain('**name_tokens**: key `name:al` holds 3 entities');
    expect(markdown).toContain('Total wall time');
  });
});
