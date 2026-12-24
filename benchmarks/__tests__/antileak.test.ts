/**
 * Anti-leakage synthetic board: generator determinism, nonce binding, tier
 * corruption, audit failures and configuration guards.
 */
import { describe, expect, it } from 'vitest';
import {
  ANTI_LEAK_GENERATOR_VERSION,
  ANTI_LEAK_TIERS,
  antiLeakClusterLabel,
  auditAntiLeak,
  generateAntiLeakDataset,
} from '../lib/antileak.js';
import type { AntiLeakDataset } from '../lib/antileak.js';

const base = { seed: 20261224, entities: 24, negatives: 96 } as const;

function dataset(overrides: Partial<Parameters<typeof generateAntiLeakDataset>[0]> = {}) {
  return generateAntiLeakDataset({ ...base, tier: 'clean', ...overrides });
}

describe('anti-leakage board generator', () => {
  it('is bit-identical for the same seed and differs across seeds', () => {
    const a = dataset();
    const b = dataset();
    const c = dataset({ seed: 20261225 });
    expect(a.manifest.digest).toBe(b.manifest.digest);
    expect(JSON.stringify(a.left)).toBe(JSON.stringify(b.left));
    expect(JSON.stringify(a.right)).toBe(JSON.stringify(b.right));
    expect(a.manifest.digest).not.toBe(c.manifest.digest);
    expect(a.manifest.nonce).not.toBe(c.manifest.nonce);
    // Every model code of one seed carries that seed's nonce and no other.
    for (const record of a.left) expect(String(record.mpn)).toContain(a.manifest.nonce);
    for (const record of c.left) expect(String(record.mpn)).not.toContain(a.manifest.nonce);
  });

  it('mints the declared universe, positives and hard negatives', () => {
    const board = dataset();
    expect(board.manifest.generatorVersion).toBe(ANTI_LEAK_GENERATOR_VERSION);
    expect(board.manifest.entities).toBe(24);
    expect(board.positives.size).toBe(24);
    expect(board.manifest.negatives).toBe(96);
    expect(board.universe.size).toBe(120);
    expect(board.left).toHaveLength(24);
    expect(board.right).toHaveLength(48);
    const ids = board.right.map((record) => String(record.id));
    expect(new Set(ids).size).toBe(48);
    expect(ids.filter((id) => id.startsWith('C'))).toHaveLength(24);
  });

  it('keeps distractors on-brand but off-model so lexical overlap alone fails', () => {
    const board = dataset();
    const leftByBrandType = new Map<string, string>();
    for (const record of board.left) {
      leftByBrandType.set(
        `${String(record.brand)}|${String(record.title).split(' ').at(-1)}`,
        String(record.mpn),
      );
    }
    const distractors = board.right.filter((record) => String(record.id).startsWith('C'));
    expect(distractors).toHaveLength(24);
    for (const distractor of distractors) {
      const key = `${String(distractor.brand)}|${String(distractor.title).split(' ').at(-1)}`;
      expect(leftByBrandType.has(key)).toBe(true);
      expect(leftByBrandType.get(key)).not.toBe(String(distractor.mpn));
    }
  });

  it('shares a rare series token inside each pair so hard negatives reach blocking', () => {
    const board = dataset();
    const leftById = new Map(board.left.map((record) => [String(record.id), record]));
    const first = String(leftById.get('L00')!.title).split(' ');
    const second = String(leftById.get('L01')!.title).split(' ');
    const series = first.find((token) => /S\d+$/.test(token))!;
    expect(series).toBeDefined();
    expect(second).toContain(series);
    expect(leftById.get('L00')!.mpn).not.toBe(leftById.get('L01')!.mpn);
    const distractor = board.right.find((record) => String(record.id) === 'C00')!;
    expect(String(distractor.title).split(' ')).toContain(series);
    expect(distractor.mpn).not.toBe(leftById.get('L00')!.mpn);
  });

  it('applies progressively stronger corruption from clean to heavy', () => {
    const leftById = new Map<string, Record<string, unknown>>();
    const clean = dataset({ tier: 'clean' });
    for (const record of clean.left) leftById.set(String(record.id), record);
    for (const offer of clean.right) {
      if (!String(offer.id).startsWith('R')) continue;
      const source = leftById.get(String(offer.id).replace('R', 'L'))!;
      expect(offer.title).toBe(source.title);
      expect(offer.description).toBe(source.description);
      expect(offer.mpn).toBe(source.mpn);
    }

    const differing = (tier: 'light' | 'heavy') => {
      const board = dataset({ tier });
      let changed = 0;
      let titles = 0;
      const left = new Map<string, Record<string, unknown>>();
      for (const record of board.left) left.set(String(record.id), record);
      for (const offer of board.right) {
        if (!String(offer.id).startsWith('R')) continue;
        const source = left.get(String(offer.id).replace('R', 'L'))!;
        if (offer.title !== source.title) changed++;
        titles++;
        // The model code survives every tier, so identity is still observable.
        expect(String(offer.mpn)).toBe(String(source.mpn));
        expect(String(offer.title)).toContain(String(offer.mpn));
      }
      return { changed, titles };
    };
    const light = differing('light');
    const heavy = differing('heavy');
    expect(light.changed).toBeGreaterThan(0);
    // Heavy applies two mutations and always permutes the tail, so it cannot
    // leave more titles intact than light on the same entities.
    expect(heavy.changed).toBeGreaterThanOrEqual(light.changed);
  });

  it('drops descriptions on part of the heavy-tier offers', () => {
    const board = dataset({ tier: 'heavy' });
    const dropped = board.right
      .filter((record) => String(record.id).startsWith('R'))
      .filter((record) => record.description === '');
    expect(dropped.length).toBeGreaterThan(0);
    expect(dropped.length).toBeLessThan(24);
  });

  it('builds twin entities that agree on every field but the last code character', () => {
    const board = dataset({ tier: 'twin' });
    const left = new Map(board.left.map((record) => [String(record.id), record]));
    const a = left.get('L00')!;
    const b = left.get('L01')!;
    expect(a.brand).toBe(b.brand);
    expect(a.description).toBe(b.description);
    expect(a.price).toBe(b.price);
    const aTitle = String(a.title)
      .split(' ')
      .filter((token) => token !== String(a.mpn));
    const bTitle = String(b.title)
      .split(' ')
      .filter((token) => token !== String(b.mpn));
    expect(aTitle).toEqual(bTitle);
    expect(String(a.mpn).slice(0, -1)).toBe(String(b.mpn).slice(0, -1));
    expect(String(a.mpn).slice(-1)).not.toBe(String(b.mpn).slice(-1));
    // Both cross-twin pairs are labelled negatives in the universe.
    expect(board.universe.has('L00|R01')).toBe(true);
    expect(board.universe.has('L01|R00')).toBe(true);
    expect(board.positives.has('L00|R01')).toBe(false);
    expect(board.positives.has('L01|R00')).toBe(false);
    expect(auditAntiLeak(board).issues).toEqual([]);
  });

  it('reports a broken twin invariant in the audit', () => {
    const board = dataset({ tier: 'twin' });
    const drifted = board.left.map((record, index) =>
      index === 1 ? { ...record, description: 'unrelated description' } : record,
    );
    const audit = auditAntiLeak({ ...board, left: drifted });
    expect(audit.ok).toBe(false);
    expect(audit.issues.some((issue) => issue.includes('twin pair L00/L01 differs'))).toBe(true);

    const recoded = board.left.map((record, index) =>
      index === 1 ? { ...record, mpn: `${String(record.mpn)}Z` } : record,
    );
    const auditCode = auditAntiLeak({ ...board, left: recoded });
    expect(auditCode.ok).toBe(false);
    expect(
      auditCode.issues.some((issue) => issue.includes('do not differ only in the last character')),
    ).toBe(true);
  });

  it('derives cluster labels from record ids for the B-cubed sweep', () => {
    expect(antiLeakClusterLabel('L00')).toBe('E0');
    expect(antiLeakClusterLabel('R01')).toBe('E1');
    expect(antiLeakClusterLabel('C23')).toBe('C23');
    expect(() => antiLeakClusterLabel('X00')).toThrow(/Malformed anti-leak record id/);
    expect(() => antiLeakClusterLabel('L')).toThrow(/Malformed anti-leak record id/);
    expect(() => antiLeakClusterLabel('Labc')).toThrow(/Malformed anti-leak record id/);
    const board = dataset();
    // Canonical and matching offers of one entity share a cluster; a distractor
    // is a singleton.
    expect(antiLeakClusterLabel(String(board.left[0]!.id))).toBe(
      antiLeakClusterLabel(`R${String(board.left[0]!.id).slice(1)}`),
    );
    expect(antiLeakClusterLabel(String(board.right.at(-1)!.id))).not.toBe('E0');
  });

  it('passes its own audit on every tier', () => {
    for (const tier of ANTI_LEAK_TIERS) {
      const audit = auditAntiLeak(dataset({ tier }));
      expect(audit.issues).toEqual([]);
      expect(audit.ok).toBe(true);
    }
  });

  it('rejects a record that lost its nonce or model code', () => {
    const board = dataset();
    const tampered: AntiLeakDataset = {
      ...board,
      left: board.left.map((record, index) =>
        index === 0 ? { ...record, title: 'tampered title without the code' } : record,
      ),
    };
    const audit = auditAntiLeak(tampered);
    expect(audit.ok).toBe(false);
    expect(audit.issues.some((issue) => issue.includes('title misses its model code'))).toBe(true);
  });

  it('rejects manifest drift, duplicate codes and a universe missing a positive', () => {
    const board = dataset();
    const missingPositive = new Set([...board.positives].slice(1));
    const auditMissing = auditAntiLeak({ ...board, positives: missingPositive });
    expect(auditMissing.ok).toBe(false);
    expect(auditMissing.issues.some((issue) => issue.includes('manifest positives'))).toBe(true);

    const duplicatedLeft = board.left.map((record, index) =>
      index === 1 ? { ...record, mpn: board.left[0]!.mpn, title: board.left[0]!.title } : record,
    );
    const auditDuplicate = auditAntiLeak({ ...board, left: duplicatedLeft });
    expect(auditDuplicate.ok).toBe(false);
    expect(auditDuplicate.issues.some((issue) => issue.includes('reuses model code'))).toBe(true);

    const universe = new Set(board.universe);
    const first = [...board.positives][0]!;
    universe.delete(first);
    const auditUniverse = auditAntiLeak({ ...board, universe });
    expect(auditUniverse.ok).toBe(false);
    expect(auditUniverse.issues.some((issue) => issue.includes('missing from the universe'))).toBe(
      true,
    );
  });

  it('rejects distractor codes that collide with a real entity', () => {
    const board = dataset();
    const collided = board.right.map((record) =>
      String(record.id) === 'C00' ? { ...record, mpn: board.left[0]!.mpn } : record,
    );
    const audit = auditAntiLeak({ ...board, right: collided });
    expect(audit.ok).toBe(false);
    expect(
      audit.issues.some((issue) => issue.includes('distractor C00 reuses a left model code')),
    ).toBe(true);
  });

  it('refuses configurations that cannot form a valid board', () => {
    expect(() => dataset({ seed: 1.5 })).toThrow(/seed must be an integer/);
    expect(() => dataset({ entities: 1 })).toThrow(/entities must be an integer >= 2/);
    expect(() => dataset({ tier: 'medium' as never })).toThrow(/Unknown anti-leak tier/);
    expect(() => dataset({ negatives: 10 })).toThrow(/negatives must be an integer >= entities/);
    expect(() => dataset({ entities: 2, negatives: 90 })).toThrow(/could not reach 90 negatives/);
  });
});
