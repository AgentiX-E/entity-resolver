/**
 * Chinese-variants linkage corpus integrity.
 *
 * The corpus is the exam for the CJK tokenizer, the Traditional → Simplified
 * fold and the pinyin scorer. An exam whose labels do not correspond to the
 * files, or whose variant classes are absent, would report a model result for
 * a capability the data never tested. These checks are the proof-reader: ids
 * are unique, the mapping covers real rows, and every declared variant class
 * occurs often enough to move F1.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'csv-parse/sync';
import {
  cjkOrganizationSimilarity,
  cjkPinyinSimilarity,
  traditionalToSimplified,
} from '../../packages/entity-resolver-core/dist/index.js';

const DIR = new URL('../datasets/chinese-variants/', import.meta.url);

interface Row {
  id: string;
  name: string;
  organization: string;
  phone: string;
  email: string;
  city: string;
}

function loadCsv<T>(name: string): T[] {
  return parse(readFileSync(new URL(name, DIR), 'utf-8'), {
    columns: true,
    skip_empty_lines: true,
    bom: true,
  }) as T[];
}

const left = loadCsv<Row>('left.csv');
const right = loadCsv<Row>('right.csv');
const mapping = loadCsv<{ idLeft: string; idRight: string }>('perfect_mapping.csv');

const leftById = new Map(left.map((row) => [row.id!, row]));
const rightById = new Map(right.map((row) => [row.id!, row]));

describe('Chinese-variants linkage corpus', () => {
  it('is large enough for the linkage board', () => {
    expect(left).toHaveLength(120);
    expect(right).toHaveLength(120);
    expect(mapping).toHaveLength(90);
  });

  it('has unique ids, stable columns and non-empty identifying fields', () => {
    expect(new Set(left.map((row) => row.id)).size).toBe(left.length);
    expect(new Set(right.map((row) => row.id)).size).toBe(right.length);
    const columns = ['id', 'name', 'organization', 'phone', 'email', 'city'];
    expect(Object.keys(left[0]!)).toEqual(columns);
    expect(Object.keys(right[0]!)).toEqual(columns);
    for (const row of [...left, ...right]) {
      expect(row.name, row.id).not.toBe('');
      expect(row.organization, row.id).not.toBe('');
      expect(row.city, row.id).not.toBe('');
    }
  });

  it('maps every true pair to exactly one existing left and right row', () => {
    const seenLeft = new Set<string>();
    const seenRight = new Set<string>();
    for (const pair of mapping) {
      expect(leftById.has(pair.idLeft), pair.idLeft).toBe(true);
      expect(rightById.has(pair.idRight), pair.idRight).toBe(true);
      expect(seenLeft.has(pair.idLeft), pair.idLeft).toBe(false);
      expect(seenRight.has(pair.idRight), pair.idRight).toBe(false);
      seenLeft.add(pair.idLeft);
      seenRight.add(pair.idRight);
    }
  });

  it('includes same-organization different-person hard negatives', () => {
    // These are the pairs a shared company name alone would wrongly link.
    const trueRightIds = new Set(mapping.map((pair) => pair.idRight));
    const leftOrganizations = new Set(left.map((row) => row.organization));
    const hardNegatives = right.filter(
      (row) => !trueRightIds.has(row.id) && leftOrganizations.has(row.organization),
    );
    expect(hardNegatives.length).toBeGreaterThanOrEqual(6);
  });

  it('covers every declared script and format variant often enough to matter', () => {
    let traditional = 0;
    let pinyinName = 0;
    let pinyinOrg = 0;
    let abbreviatedOrg = 0;
    let homophone = 0;
    let missingContact = 0;
    let reformattedPhone = 0;
    let reformattedEmail = 0;

    for (const pair of mapping) {
      const l = leftById.get(pair.idLeft)!;
      const r = rightById.get(pair.idRight)!;

      if (
        r.name !== l.name &&
        traditionalToSimplified(r.name) === traditionalToSimplified(l.name)
      ) {
        traditional++;
      }
      if (/[A-Za-z]/.test(r.name) && /[\u4e00-\u9fff]/.test(l.name)) pinyinName++;
      if (/[A-Za-z]/.test(r.organization) && /[\u4e00-\u9fff]/.test(l.organization)) {
        pinyinOrg++;
      }
      if (r.organization.length < l.organization.length) abbreviatedOrg++;
      if (
        cjkPinyinSimilarity(l.name, r.name) === 1 &&
        traditionalToSimplified(r.name) !== traditionalToSimplified(l.name)
      ) {
        homophone++;
      }
      if (r.phone === '' || r.email === '') missingContact++;
      if (r.phone !== '' && r.phone !== l.phone) reformattedPhone++;
      if (r.email !== '' && r.email !== l.email) reformattedEmail++;
    }

    expect(traditional, 'Traditional/Simplified name pairs').toBeGreaterThanOrEqual(15);
    expect(pinyinName, 'pinyin name pairs').toBeGreaterThanOrEqual(15);
    expect(pinyinOrg, 'pinyin organisation pairs').toBeGreaterThanOrEqual(15);
    expect(abbreviatedOrg, 'abbreviated organisation pairs').toBeGreaterThanOrEqual(30);
    expect(homophone, 'homophone name pairs').toBeGreaterThanOrEqual(15);
    expect(missingContact, 'pairs with missing contact fields').toBeGreaterThanOrEqual(40);
    expect(reformattedPhone, 'reformatted phone pairs').toBeGreaterThanOrEqual(30);
    expect(reformattedEmail, 'reformatted email pairs').toBeGreaterThanOrEqual(30);
  });

  it('links every true organisation with cjk_org and separates shared-prefix negatives', () => {
    // The script-switching and abbreviated organisation classes are the reason
    // `cjk_org` exists: bigram IDF cosine returned 0 on all 23 romanised
    // organisations and spread the 44 abbreviations across levels. The brand
    // core must reconcile every labelled pair while a shared city/prefix stays
    // below the weak threshold.
    for (const pair of mapping) {
      const l = leftById.get(pair.idLeft)!;
      const r = rightById.get(pair.idRight)!;
      expect(cjkOrganizationSimilarity(l.organization, r.organization), pair.idLeft).toBe(1);
    }
    const leftRow = leftById.get('cv-l-118')!;
    const rightRow = rightById.get('cv-r-118')!;
    expect(cjkOrganizationSimilarity(leftRow.organization, rightRow.organization)).toBeLessThan(
      0.6,
    );
  });

  it('keeps negatives from accidentally being labelled matches', () => {
    const truePairs = new Set(mapping.map((pair) => `${pair.idLeft}|${pair.idRight}`));
    for (let i = 0; i < left.length; i++) {
      for (let j = 0; j < right.length; j++) {
        if (i >= 90 || j >= 90) {
          // Negative rows never form part of the ground truth.
          expect(truePairs.has(`${left[i]!.id}|${right[j]!.id}`)).toBe(false);
        }
      }
    }
  });
});
