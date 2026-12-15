/**
 * Chinese per-field-ambiguity linkage corpus integrity.
 *
 * Every hard negative in this corpus differs from a true pair in exactly one
 * field; the other four are byte-identical. That construction is the proof the
 * corpus can measure per-field ablations: if the data were misaligned or a
 * group changed two fields, dropping one comparison would not leave the cross
 * pairs indistinguishable from the truth, and the ablation row would be
 * measuring the generator rather than the pipeline.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'csv-parse/sync';
import {
  cjkOrganizationSimilarity,
  cjkPinyinSimilarity,
  getScorer,
} from '../../packages/entity-resolver-core/dist/index.js';

const DIR = new URL('../datasets/chinese-field-ambiguity/', import.meta.url);

interface Row {
  id: string;
  name: string;
  organization: string;
  email: string;
  phone: string;
  city: string;
}

function loadCsv<T>(name: string): T[] {
  return parse(readFileSync(new URL(name, DIR), 'utf-8'), {
    columns: true,
    skip_empty_lines: true,
    bom: true,
  }) as T[];
}

const FIELDS = ['name', 'organization', 'email', 'phone', 'city'] as const;
const left = loadCsv<Row>('left.csv');
const right = loadCsv<Row>('right.csv');
const mapping = loadCsv<{ idLeft: string; idRight: string }>('perfect_mapping.csv');
const leftById = new Map(left.map((row) => [row.id, row]));
const rightById = new Map(right.map((row) => [row.id, row]));

function crossSimilarity(field: (typeof FIELDS)[number], a: string, b: string): number {
  if (field === 'name') return cjkPinyinSimilarity(a, b);
  if (field === 'organization') return cjkOrganizationSimilarity(a, b);
  const scorer = getScorer('token_set') as { score: (x: string, y: string, m: object) => number };
  return scorer.score(a, b, {});
}

describe('Chinese per-field-ambiguity linkage corpus', () => {
  it('has 100 true pairs in 20 groups of five entities', () => {
    expect(left).toHaveLength(100);
    expect(right).toHaveLength(100);
    expect(mapping).toHaveLength(100);
  });

  it('has unique ids and the declared columns', () => {
    expect(new Set(left.map((row) => row.id)).size).toBe(100);
    expect(new Set(right.map((row) => row.id)).size).toBe(100);
    expect(Object.keys(left[0]!)).toEqual(['id', ...FIELDS]);
    expect(Object.keys(right[0]!)).toEqual(['id', ...FIELDS]);
  });

  it('maps every true pair to an identical left/right record', () => {
    for (const pair of mapping) {
      const l = leftById.get(pair.idLeft);
      const r = rightById.get(pair.idRight);
      expect(l, pair.idLeft).toBeDefined();
      expect(r, pair.idRight).toBeDefined();
      for (const field of FIELDS) expect(r![field], `${pair.idLeft}:${field}`).toBe(l![field]);
    }
  });

  it('gives every five-entity group one varying field and four constants', () => {
    const dimensions = new Map<string, Set<number>>();
    for (let groupStart = 0; groupStart < 100; groupStart += 5) {
      const group = left.slice(groupStart, groupStart + 5);
      const varying = FIELDS.filter((field) => new Set(group.map((row) => row[field])).size === 5);
      const constant = FIELDS.filter((field) => new Set(group.map((row) => row[field])).size === 1);
      expect(varying).toHaveLength(1);
      expect(constant).toHaveLength(4);
      const dimension = varying[0]!;
      const set = dimensions.get(dimension) ?? new Set<number>();
      set.add(groupStart);
      dimensions.set(dimension, set);
    }
    expect([...dimensions.keys()].sort()).toEqual([...FIELDS].sort());
    for (const set of dimensions.values()) expect(set.size).toBe(4);
  });

  it('has 400 one-field hard negatives ready for candidate generation', () => {
    let hardNegatives = 0;
    for (let groupStart = 0; groupStart < 100; groupStart += 5) {
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 5; j++) {
          if (i === j) continue;
          const l = left[groupStart + i]!;
          const r = right[groupStart + j]!;
          const differing = FIELDS.filter((field) => l[field] !== r[field]);
          expect(differing).toHaveLength(1);
          hardNegatives++;
        }
      }
    }
    expect(hardNegatives).toBe(400);
  });

  it('keeps every cross-field value below its comparison weak threshold', () => {
    const limits: Record<(typeof FIELDS)[number], number> = {
      name: 0.7,
      organization: 0.7,
      email: 0.75,
      phone: 0.75,
      city: 0.5,
    };
    for (let groupStart = 0; groupStart < 100; groupStart += 5) {
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 5; j++) {
          if (i === j) continue;
          for (const field of FIELDS) {
            const a = left[groupStart + i]![field];
            const b = right[groupStart + j]![field];
            if (a === b) continue;
            expect(crossSimilarity(field, a, b), `${field}:${a}:${b}`).toBeLessThan(limits[field]);
          }
        }
      }
    }
  });
});
