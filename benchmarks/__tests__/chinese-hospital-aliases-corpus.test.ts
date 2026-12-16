/**
 * Chinese-hospital-alias linkage corpus integrity.
 *
 * The corpus is a real-world exam for `cjk_org`: registered Chinese hospital
 * names on the left, Hanzi aliases on the right. Labels, files and the alias
 * mix must line up or the board measures a capability the data never tested.
 * The similarity spot checks pin the failure classes that motivated the
 * scorer — parallel and parenthetical names, ordinal conflicts, sibling
 * district campuses and region/affiliation prefixes.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'csv-parse/sync';
import { cjkOrganizationSimilarity } from '../../packages/entity-resolver-core/dist/index.js';

const DIR = new URL('../datasets/chinese-hospital-aliases/', import.meta.url);

interface Row {
  id: string;
  organization: string;
  city: string;
  province: string;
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

const leftById = new Map(left.map((row) => [row.id, row]));
const rightById = new Map(right.map((row) => [row.id, row]));

describe('Chinese-hospital-aliases linkage corpus', () => {
  it('has the published institution, alias and true-pair counts', () => {
    expect(left).toHaveLength(346);
    expect(right).toHaveLength(749);
    expect(mapping).toHaveLength(749);
  });

  it('has unique ids, stable columns and identifying fields', () => {
    expect(new Set(left.map((row) => row.id)).size).toBe(left.length);
    expect(new Set(right.map((row) => row.id)).size).toBe(right.length);
    const columns = ['id', 'organization', 'city', 'province'];
    expect(Object.keys(left[0]!)).toEqual(columns);
    expect(Object.keys(right[0]!)).toEqual(columns);
    for (const row of [...left, ...right]) {
      expect(row.organization, row.id).not.toBe('');
      expect(row.province, row.id).not.toBe('');
    }
    // The source registry leaves a handful of city cells blank; the pipeline
    // treats them as missing evidence rather than inventing a value.
    expect(left.filter((row) => row.city === '').length).toBeLessThanOrEqual(10);
    expect(right.filter((row) => row.city === '').length).toBeLessThanOrEqual(20);
  });

  it('contains only Hanzi aliases and covers many provincial regions', () => {
    expect(right.every((row) => /[\u4e00-\u9fff]/.test(row.organization))).toBe(true);
    expect(new Set(left.map((row) => row.province)).size).toBeGreaterThanOrEqual(25);
  });

  it('maps every alias to one existing institution with matching geography', () => {
    const seenRight = new Set<string>();
    for (const pair of mapping) {
      const l = leftById.get(pair.idLeft);
      const r = rightById.get(pair.idRight);
      expect(l, pair.idLeft).toBeDefined();
      expect(r, pair.idRight).toBeDefined();
      expect(seenRight.has(pair.idRight), pair.idRight).toBe(false);
      seenRight.add(pair.idRight);
      expect(r!.city, pair.idRight).toBe(l!.city);
      expect(r!.province, pair.idRight).toBe(l!.province);
    }
    expect(seenRight.size).toBe(right.length);
    // Every registered institution owns at least one Hanzi alias.
    expect(new Set(mapping.map((pair) => pair.idLeft)).size).toBe(left.length);
  });

  it('links most true aliases with cjk_org and keeps known negatives below weak', () => {
    let exact = 0;
    let moderateOrBetter = 0;
    for (const pair of mapping) {
      const l = leftById.get(pair.idLeft)!;
      const r = rightById.get(pair.idRight)!;
      const score = cjkOrganizationSimilarity(l.organization, r.organization);
      if (score === 1) exact++;
      if (score >= 0.75) moderateOrBetter++;
    }
    // The administrative-suffix normalisation in `isSuffixDominant` lifts
    // `上海市X医院` / `交通大学…附属X医院` aliases to exact, the spelling-variant
    // rule lifts a plain region+hospital name (`上海市肺科医院` / `上海肺科医院`),
    // and `isAbbreviationOf` lifts head-dropped abbreviations with a distinctive
    // body (`北大肿瘤`, `苏大附一`); the floor is pinned so a regression in any
    // rule fails the corpus test.
    expect(exact).toBeGreaterThanOrEqual(662);
    expect(moderateOrBetter).toBeGreaterThanOrEqual(663);
  });

  it('separates the failure classes the scorer was hardened for', () => {
    // Research-institute prefix is not an education affiliation.
    expect(cjkOrganizationSimilarity('北京肿瘤医院', '医科院肿瘤医院')).toBeLessThan(0.5);
    // District campuses with the same trailing hospital name are siblings.
    expect(
      cjkOrganizationSimilarity('佛山市顺德区第一人民医院', '佛山市第一人民医院'),
    ).toBeLessThan(0.5);
    expect(
      cjkOrganizationSimilarity('杭州市临安区第一人民医院', '杭州市第一人民医院'),
    ).toBeLessThan(0.5);
    // Region or university prefix before a shared hospital brand is an alias.
    expect(cjkOrganizationSimilarity('上海瑞金医院', '上海交通大学医学院附属瑞金医院')).toBe(1);
    expect(cjkOrganizationSimilarity('北京宣武医院', '首都医科大学宣武医院')).toBe(1);
    // An omitted city spelling suffix is an orthographic variant and matches
    // exactly, like the ordinal/affiliation-carrying variants.
    expect(cjkOrganizationSimilarity('上海市肺科医院', '上海肺科医院')).toBe(1);
    // University and ordinal abbreviations of real aliases.
    expect(cjkOrganizationSimilarity('浙江大学医学院附属第一医院', '浙大一院')).toBe(1);
    expect(cjkOrganizationSimilarity('南京大学医学院附属鼓楼医院', '南京鼓楼医院')).toBe(1);
    expect(cjkOrganizationSimilarity('上海市第六人民医院', '上海六院')).toBe(1);
    // A different university modifier or a different body is not an alias.
    expect(cjkOrganizationSimilarity('浙江中医药大学附属第二医院', '浙大二院')).toBeLessThan(0.6);
    expect(cjkOrganizationSimilarity('四川大学华西医院', '四川大学华西空港医院')).toBeLessThan(0.6);
    // Campuses map to the parent institution.
    expect(cjkOrganizationSimilarity('北京协和医院东单院区', '中国医学科学院北京协和医院')).toBe(1);
    // A compass-direction campus attached to the head is the same pattern.
    expect(cjkOrganizationSimilarity('中山大学附属第一医院东院', '中山大学附属第一医院')).toBe(1);
    // A head-dropped abbreviation with a distinctive body is an alias.
    expect(cjkOrganizationSimilarity('苏州大学附属第一医院', '苏大附一')).toBe(1);
  });
});
