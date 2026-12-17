/**
 * The reasoning extraction corpus.
 *
 * Every earlier extraction corpus is exact on the deterministic layer, the weak
 * tier and the strong tier, so none of them can separate a better model from a
 * saturated one. This set is built for that question: semantic traps that the
 * pattern layer falls into (phone-shaped membership, policy and patient
 * identifiers; organizations named as background clients or past employers;
 * former roles in an employment history; people named in minutes with no way
 * to reach them), plus values the pattern layer does not know how to find
 * (organizations without a legal suffix, a title written in prose).
 *
 * The integrity rules match the other corpora: new documents, every gold
 * value stated in its document, absence represented, and the traps counted so
 * a later edit cannot quietly remove the headroom this board measures.
 */
import { describe, expect, it } from 'vitest';
import {
  canonicalize,
  scoreFields,
} from '../../packages/entity-resolver/dist/extract/document/evaluate.js';
import { extractDocument } from '../../packages/entity-resolver/dist/extract/document/extract-document.js';
import { BENCHMARK_FIELDS, loadCorpus } from '../suites/extraction.js';

const REASONING = new URL('../datasets/doc-extract/corpus-reasoning.jsonl', import.meta.url);
const EARLIER_CORPORA = [
  new URL('../datasets/doc-extract/corpus.jsonl', import.meta.url),
  new URL('../datasets/doc-extract/corpus-heldout.jsonl', import.meta.url),
  new URL('../datasets/doc-extract/corpus-crosscheck.jsonl', import.meta.url),
  new URL('../datasets/doc-extract/corpus-adversarial.jsonl', import.meta.url),
  new URL('../datasets/doc-extract/corpus-hard.jsonl', import.meta.url),
  new URL('../datasets/doc-extract/corpus-frontier.jsonl', import.meta.url),
];

function digits(text: string): string {
  return text.replace(/\D/g, '');
}

describe('reasoning extraction corpus', () => {
  const documents = loadCorpus(REASONING.pathname);

  it('is large enough to say something about a change', () => {
    expect(documents.length).toBeGreaterThanOrEqual(30);
    expect(documents.length * BENCHMARK_FIELDS.length).toBeGreaterThanOrEqual(180);
  });

  it('has unique ids and unique texts', () => {
    expect(new Set(documents.map((doc) => doc.id)).size).toBe(documents.length);
    expect(new Set(documents.map((doc) => doc.text)).size).toBe(documents.length);
  });

  it('does not reuse a document from any earlier corpus', () => {
    const earlierTexts = new Set<string>();
    const earlierIds = new Set<string>();
    for (const path of EARLIER_CORPORA) {
      for (const doc of loadCorpus(path.pathname)) {
        earlierTexts.add(canonicalize(doc.text));
        earlierIds.add(doc.id);
      }
    }
    for (const doc of documents) {
      expect(earlierIds.has(doc.id)).toBe(false);
      expect(earlierTexts.has(canonicalize(doc.text))).toBe(false);
    }
  });

  it('keeps every gold value findable in its own document', () => {
    const failures: string[] = [];
    for (const doc of documents) {
      const haystack = canonicalize(doc.text);
      const numeric = digits(doc.text);
      for (const field of BENCHMARK_FIELDS) {
        for (const value of doc.gold[field.name] ?? []) {
          const found =
            field.name === 'phone'
              ? numeric.includes(digits(value).slice(-8))
              : haystack.includes(canonicalize(value));
          if (!found) failures.push(`${doc.id}.${field.name}: ${value}`);
        }
      }
    }
    expect(failures, `gold values not present in their document:\n${failures.join('\n')}`).toEqual(
      [],
    );
  });

  it('covers absence, not only presence', () => {
    let empty = 0;
    for (const doc of documents) {
      for (const field of BENCHMARK_FIELDS) {
        if ((doc.gold[field.name] ?? []).length === 0) empty++;
      }
    }
    expect(empty).toBeGreaterThanOrEqual(4);
  });

  it('carries phone-shaped identifiers that are not phone numbers', () => {
    const idLabels =
      /(?:membership number|account number|policy number|claim reference|patient id|company registration number|合同编号|会员卡号)/i;
    const traps = documents.filter((doc) => idLabels.test(doc.text));
    expect(traps.length).toBeGreaterThanOrEqual(6);
    for (const doc of traps) {
      const phoneGold = doc.gold.phone ?? [];
      const trapLine = doc.text.split('\n').find((line) => idLabels.test(line))!;
      const trapDigits = digits(trapLine).slice(-8);
      expect(digits(trapLine).length, doc.id).toBeGreaterThanOrEqual(10);
      expect(
        phoneGold.some((value) => digits(value).slice(-8) === trapDigits),
        doc.id,
      ).toBe(false);
    }
  });

  it('carries unreachable-name traps that grammar cannot absorb', () => {
    // After the identifier-label rule, phone-shaped identifiers are refused by
    // every tier at zero token cost. The board keeps its headroom from a
    // different kind of trap: a person introduced by an audience label
    // (`Member:`, `Patient:`, `Guest:`) whose only nearby digits are an
    // identifier, so no contact belongs to them. The deterministic layer must
    // leave full_name empty and the model tiers are measured on whether they
    // mistake the named party for a contact.
    const audience =
      /(?:^|\n)(?:Member|Patient|Applicant|Attendee|Guest|会员|患者|学生)[:：]\s*\S+/;
    const traps = documents.filter(
      (doc) => audience.test(doc.text) && (doc.gold.full_name ?? []).length === 0,
    );
    expect(traps.length).toBeGreaterThanOrEqual(8);
  });

  it('keeps deterministic recall headroom below 0.90 for the model tiers', async () => {
    const predictions: Array<Record<string, string[]>> = [];
    for (const doc of documents) {
      const result = await extractDocument(doc.text, {
        fields: BENCHMARK_FIELDS,
        minConfidence: 0.5,
      });
      const prediction: Record<string, string[]> = {};
      for (const field of BENCHMARK_FIELDS) {
        const outcome = result.fields[field.name];
        prediction[field.name] =
          outcome?.status === 'ok'
            ? Array.isArray(outcome.value)
              ? outcome.value.map(String)
              : typeof outcome.value === 'string'
                ? [outcome.value]
                : typeof outcome.normalized === 'string'
                  ? [outcome.normalized]
                  : []
            : [];
      }
      predictions.push(prediction);
    }
    const scored = scoreFields(
      predictions,
      documents.map((doc) => doc.gold),
    );
    // The pattern layer is now precise: identifier-label guards and the
    // background-scope rule left it with zero false positives on this board.
    // Headroom is recall — bare organizations, prose titles and names with no
    // pattern anchor are still the model's job.
    expect(scored.microPrecision).toBeGreaterThanOrEqual(0.99);
    expect(scored.microRecall).toBeLessThan(0.9);
    expect(scored.microF1).toBeLessThan(0.95);
  });

  it('spans languages and layouts beyond a single template', () => {
    const languages = new Set(documents.map((doc) => doc.language));
    const styles = new Set(documents.map((doc) => doc.style));
    expect(languages.size).toBeGreaterThanOrEqual(2);
    expect(languages.has('en')).toBe(true);
    expect(languages.has('zh')).toBe(true);
    expect(styles.size).toBeGreaterThanOrEqual(8);
    expect(documents.some((doc) => doc.style.includes('resume'))).toBe(true);
    expect(documents.some((doc) => doc.style.includes('minutes'))).toBe(true);
  });
});
