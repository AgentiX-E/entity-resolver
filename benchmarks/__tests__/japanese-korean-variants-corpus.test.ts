/**
 * Japanese/Korean variants linkage corpus integrity.
 *
 * The corpus is the exam for kana/Hangul romanisation in `cjk_pinyin`, the
 * `cjk_romanize` blocking transform and the punctuation-insensitive contact
 * scorers. An exam whose labels do not correspond to the files, or whose
 * variant classes are absent, would report a capability the data never tested.
 * These checks are the proof-reader: ids are unique, the mapping covers real
 * rows, every declared script/format variant occurs often enough to move F1,
 * and no negative row silently duplicates a true identity.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'csv-parse/sync';
import {
  cjkPinyinSimilarity,
  cjkRomanizeKey,
  hasHangul,
  hasKana,
} from '../../packages/entity-resolver-core/dist/index.js';

const DIR = new URL('../datasets/japanese-korean-variants/', import.meta.url);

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

describe('Japanese/Korean variants linkage corpus', () => {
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
    const trueRightIds = new Set(mapping.map((pair) => pair.idRight));
    const leftOrganizations = new Set(left.map((row) => row.organization));
    const hardNegatives = right.filter(
      (row) => !trueRightIds.has(row.id) && leftOrganizations.has(row.organization),
    );
    expect(hardNegatives.length).toBeGreaterThanOrEqual(6);
  });

  it('covers every declared script and format variant often enough to matter', () => {
    let kanaPair = 0;
    let crossJapanese = 0;
    let crossKorean = 0;
    let japaneseName = 0;
    let koreanName = 0;
    let halfwidth = 0;
    let macron = 0;
    let wapuro = 0;
    let missingContact = 0;
    let reformattedPhone = 0;
    let reformattedEmail = 0;
    let orgRomanizeKey = 0;
    let cityRomanizeKey = 0;
    let nameSimilarityOne = 0;
    let orgSimilarityOne = 0;
    let citySimilarityOne = 0;

    for (const pair of mapping) {
      const l = leftById.get(pair.idLeft)!;
      const r = rightById.get(pair.idRight)!;

      if (hasKana(l.name)) japaneseName++;
      if (hasHangul(l.name)) koreanName++;
      if (hasKana(l.name) && hasKana(r.name) && l.name !== r.name) kanaPair++;
      if (hasKana(l.name) && !hasKana(r.name) && !/[\u4e00-\u9fff]/.test(r.name)) {
        crossJapanese++;
      }
      if (hasHangul(l.name) && !hasHangul(r.name)) crossKorean++;
      if (/[\uff66-\uff9f]/.test(r.name)) halfwidth++;
      if (/[āēīōū]/i.test(r.name)) macron++;
      if (/(ou|oo|uu)/.test(r.name) && hasKana(l.name)) wapuro++;
      if (r.phone === '' || r.email === '') missingContact++;
      if (r.phone !== '' && r.phone !== l.phone) reformattedPhone++;
      if (r.email !== '' && r.email !== l.email) reformattedEmail++;
      if (cjkRomanizeKey(l.organization) === cjkRomanizeKey(r.organization)) orgRomanizeKey++;
      if (cjkRomanizeKey(l.city) === cjkRomanizeKey(r.city)) cityRomanizeKey++;
      if (cjkPinyinSimilarity(l.name, r.name) === 1) nameSimilarityOne++;
      if (cjkPinyinSimilarity(l.organization, r.organization) === 1) orgSimilarityOne++;
      if (cjkPinyinSimilarity(l.city, r.city) === 1) citySimilarityOne++;
    }

    expect(japaneseName, 'Japanese left names').toBe(45);
    expect(koreanName, 'Korean left names').toBe(45);
    expect(kanaPair, 'kana-to-kana name pairs').toBeGreaterThanOrEqual(15);
    expect(crossJapanese, 'kana-to-romaji name pairs').toBeGreaterThanOrEqual(20);
    expect(crossKorean, 'Hangul-to-Latin name pairs').toBeGreaterThanOrEqual(20);
    expect(halfwidth, 'halfwidth katakana names').toBeGreaterThanOrEqual(4);
    expect(macron, 'macron long-vowel names').toBeGreaterThanOrEqual(10);
    expect(wapuro, 'wapuro long-vowel names').toBeGreaterThanOrEqual(4);
    expect(missingContact, 'pairs with missing contact fields').toBeGreaterThanOrEqual(40);
    expect(reformattedPhone, 'reformatted phone pairs').toBeGreaterThanOrEqual(30);
    expect(reformattedEmail, 'reformatted email pairs').toBeGreaterThanOrEqual(30);
    expect(orgRomanizeKey, 'organisation pairs with an equal romanize key').toBeGreaterThanOrEqual(
      80,
    );
    expect(cityRomanizeKey, 'city pairs with an equal romanize key').toBeGreaterThanOrEqual(80);
    expect(nameSimilarityOne, 'name pairs that canonicalise equal').toBeGreaterThanOrEqual(85);
    expect(orgSimilarityOne, 'organisation pairs that canonicalise equal').toBeGreaterThanOrEqual(
      85,
    );
    expect(citySimilarityOne, 'city pairs that canonicalise equal').toBeGreaterThanOrEqual(85);
  });

  it('keeps negatives from accidentally duplicating a true identity', () => {
    const truePairs = new Set(mapping.map((pair) => `${pair.idLeft}|${pair.idRight}`));
    for (let i = 0; i < left.length; i++) {
      for (let j = 0; j < right.length; j++) {
        if (i >= 90 || j >= 90) {
          expect(truePairs.has(`${left[i]!.id}|${right[j]!.id}`)).toBe(false);
        }
      }
    }
    for (const negative of right.slice(90)) {
      for (const positive of left.slice(0, 90)) {
        const sameName = negative.name === positive.name;
        const samePhone = negative.phone !== '' && negative.phone === positive.phone;
        const sameEmail = negative.email !== '' && negative.email === positive.email;
        expect(sameName && (samePhone || sameEmail), `${negative.id} vs ${positive.id}`).toBe(
          false,
        );
      }
    }
  });
});
