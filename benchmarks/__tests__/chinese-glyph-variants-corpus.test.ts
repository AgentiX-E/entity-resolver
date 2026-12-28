/**
 * Chinese-glyph-variant linkage corpus integrity.
 *
 * The corpus is the visual-signal exam for `cjk_stroke` and the `stroke`
 * blocking transform: every true pair differs by an OCR-style glyph
 * confusion in the name, the organisation or both, while the clean class only
 * reformats contact fields and the eight opaque pairs replace every character
 * so ordinary token blocking finds no key. An exam whose labels do not line
 * up with the CSV files, or whose glyph classes are missing, would report a
 * score for a capability the data never tested. These checks prove-read the
 * corpus: counts, unique ids, one-to-one mapping, class balance, the three
 * distractor tiers, the stroke-similarity floor on true pairs and the
 * blocking opacity of the opaque pairs.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'csv-parse/sync';
import {
  cjkStrokeSimilarity,
  strokeBlockingText,
} from '../../packages/entity-resolver/dist/index.js';

const DIR = new URL('../datasets/chinese-glyph-variants/', import.meta.url);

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

const leftById = new Map(left.map((row) => [row.id, row]));
const rightById = new Map(right.map((row) => [row.id, row]));

describe('Chinese-glyph-variants linkage corpus', () => {
  it('has the published row and true-pair counts', () => {
    expect(left).toHaveLength(240);
    expect(right).toHaveLength(240);
    expect(mapping).toHaveLength(180);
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

  it('maps every true pair to one existing left and right row', () => {
    const seenLeft = new Set<string>();
    const seenRight = new Set<string>();
    for (const pair of mapping) {
      const l = leftById.get(pair.idLeft);
      const r = rightById.get(pair.idRight);
      expect(l, pair.idLeft).toBeDefined();
      expect(r, pair.idRight).toBeDefined();
      expect(l!.city, pair.idLeft).toBe(r!.city);
      expect(seenLeft.has(pair.idLeft), pair.idLeft).toBe(false);
      expect(seenRight.has(pair.idRight), pair.idRight).toBe(false);
      seenLeft.add(pair.idLeft);
      seenRight.add(pair.idRight);
    }
    expect(seenLeft.size).toBe(180);
    expect(seenRight.size).toBe(180);
  });

  it('balances the true classes and the three distractor tiers', () => {
    let both = 0;
    let nameOnly = 0;
    let orgOnly = 0;
    let clean = 0;
    let opaque = 0;
    let missingContact = 0;
    let reformattedPhone = 0;
    let reformattedEmail = 0;

    for (const pair of mapping) {
      const l = leftById.get(pair.idLeft)!;
      const r = rightById.get(pair.idRight)!;
      const nameChanged = l.name !== r.name;
      const orgChanged = l.organization !== r.organization;
      if (l.name.length === 2 && l.organization.length === 2 && nameChanged && orgChanged) {
        opaque++;
      } else if (nameChanged && orgChanged) both++;
      else if (nameChanged) nameOnly++;
      else if (orgChanged) orgOnly++;
      else clean++;
      if (r.phone === '' || r.email === '') missingContact++;
      if (r.phone.startsWith('+86-')) reformattedPhone++;
      if (r.email !== '' && r.email === r.email.toUpperCase()) reformattedEmail++;
    }

    expect({ both, nameOnly, orgOnly, clean, opaque }).toEqual({
      both: 43,
      nameOnly: 43,
      orgOnly: 43,
      clean: 43,
      opaque: 8,
    });
    expect(missingContact).toBe(137);
    expect(reformattedPhone).toBe(43);
    expect(reformattedEmail).toBe(43);

    const mappedRight = new Set(mapping.map((pair) => pair.idRight));
    const distractors = right.filter((row) => !mappedRight.has(row.id));
    expect(distractors).toHaveLength(60);
    const sameOrgCity = distractors.filter((row) =>
      left.some((l) => l.organization === row.organization && l.city === row.city),
    );
    // Same organisation and city but another person; a name conflict must
    // keep the pair below the match threshold.
    expect(sameOrgCity).toHaveLength(20);
    expect(sameOrgCity.some((row) => left.some((l) => l.name[0] === row.name[0]))).toBe(true);
    const glyphTwins = distractors.filter(
      (row) =>
        !sameOrgCity.includes(row) &&
        left.some(
          (l) =>
            l.city === row.city &&
            cjkStrokeSimilarity(l.name, row.name) >= 0.55 &&
            l.organization !== row.organization,
        ),
    );
    // Same surname and look-alike given name, same city, different company.
    expect(glyphTwins).toHaveLength(20);
    const unrelated = distractors.filter(
      (row) => !sameOrgCity.includes(row) && !glyphTwins.includes(row),
    );
    expect(unrelated).toHaveLength(20);
  });

  it('keeps every true pair stroke-close and connected by a stroke blocking token', () => {
    for (const pair of mapping) {
      const l = leftById.get(pair.idLeft)!;
      const r = rightById.get(pair.idRight)!;
      expect(cjkStrokeSimilarity(l.name, r.name), `${pair.idLeft} name`).toBeGreaterThanOrEqual(
        0.75,
      );
      expect(
        cjkStrokeSimilarity(l.organization, r.organization),
        `${pair.idLeft} organization`,
      ).toBeGreaterThanOrEqual(0.8);
      const leftTokens = new Set(strokeBlockingText(`${l.name} ${l.organization}`).split(' '));
      const rightTokens = strokeBlockingText(`${r.name} ${r.organization}`).split(' ');
      expect(
        rightTokens.some((token) => token.startsWith('hz') && leftTokens.has(token)),
        `${pair.idLeft} stroke token`,
      ).toBe(true);
      if (l.name.length === 2 && l.organization.length === 2) {
        // Opaque pairs share no raw character between sides: ordinary token
        // blocking has no key to use, the stroke tokens above are the bridge.
        const rawShared =
          Array.from(l.name + l.organization).some((ch) => r.name.includes(ch)) ||
          Array.from(l.name + l.organization).some((ch) => r.organization.includes(ch));
        expect(rawShared, `${pair.idLeft} opaque shares no raw character`).toBe(false);
      }
    }
  });

  it('pins the canonical glyph similarities the board tests', () => {
    // Same stroke skeleton holds across different characters.
    expect(cjkStrokeSimilarity('未', '末')).toBe(1);
    expect(cjkStrokeSimilarity('己', '已')).toBe(1);
    // One-stroke losses and OCR confusions keep high visual similarity.
    expect(cjkStrokeSimilarity('侯', '候')).toBeCloseTo(0.9, 6);
    expect(cjkStrokeSimilarity('王', '玉')).toBeCloseTo(0.8, 6);
    expect(cjkStrokeSimilarity('陈', '阵')).toBeCloseTo(1 - 3 / 7, 6);
    // A glyph pair separated by sound still reads as a visual pair.
    expect(cjkStrokeSimilarity('清', '请')).toBeGreaterThan(0.7);
    expect(cjkStrokeSimilarity('Zhang', 'Wang')).toBe(0);
  });

  it('keeps distraction records out of the ground-truth mapping', () => {
    const truePairs = new Set(mapping.map((pair) => `${pair.idLeft}|${pair.idRight}`));
    const mappedRight = new Set(mapping.map((pair) => pair.idRight));
    const leftNames = new Set(left.map((row) => row.name));
    for (const r of right) {
      if (mappedRight.has(r.id)) continue;
      expect(truePairs.has(`${r.id}|${r.id}`)).toBe(false);
      // A distractor must never be an exact name clone of a left identity.
      expect(leftNames.has(r.name), r.id).toBe(false);
    }
  });
});
