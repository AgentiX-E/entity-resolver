/**
 * The held-out corpus is an exam, and an exam with a wrong answer key cannot
 * fail a model for the right reason.
 *
 * Every gold value must occur in the document it is attached to. A label that
 * the text does not support is a bug in the corpus: the pipeline would have to
 * invent the value to score, and a run against it would report a model failure
 * for a transcription mistake. This test is the proof-reader that never gets
 * tired, and it is the first thing to consult when a held-out score moves
 * without a code change.
 *
 * The corpora are also checked for independence: the held-out set was written
 * to answer the question "does the pipeline still work on documents nobody
 * tuned against", and a document that appears in both sets answers nothing.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { canonicalize } from '../../packages/entity-resolver-extract/dist/document/evaluate.js';
import { BENCHMARK_FIELDS, loadCorpus } from '../suites/extraction.js';

const HELDOUT = new URL('../datasets/doc-extract/corpus-heldout.jsonl', import.meta.url);
const MAIN = new URL('../datasets/doc-extract/corpus.jsonl', import.meta.url);
const ADVERSARIAL = new URL('../datasets/doc-extract/corpus-adversarial.jsonl', import.meta.url);

/** Digits only, for numbers written with separators. */
function digits(text: string): string {
  return text.replace(/\D/g, '');
}

describe('held-out corpus', () => {
  const documents = loadCorpus(HELDOUT.pathname);

  it('is large enough to say something about a change', () => {
    // 40 documents × 6 fields is 240 slots. At that size a one-document swing
    // moves micro F1 by less than a point, so a difference has to be real to
    // show up — and the whole point of this set is to be the honest number.
    expect(documents.length).toBeGreaterThanOrEqual(40);
    const slots = documents.length * BENCHMARK_FIELDS.length;
    expect(slots).toBeGreaterThanOrEqual(240);
  });

  it('has unique ids and unique texts', () => {
    expect(new Set(documents.map((doc) => doc.id)).size).toBe(documents.length);
    expect(new Set(documents.map((doc) => doc.text)).size).toBe(documents.length);
  });

  it('does not reuse a document from the corpus the pipeline was tuned on', () => {
    const tuned = loadCorpus(MAIN.pathname);
    const tunedTexts = new Set(tuned.map((doc) => canonicalize(doc.text)));
    const tunedIds = new Set(tuned.map((doc) => doc.id));
    for (const doc of documents) {
      expect(tunedIds.has(doc.id)).toBe(false);
      expect(tunedTexts.has(canonicalize(doc.text))).toBe(false);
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
              ? // A number is checked by its last eight digits: the document may
                // write it with a country code the gold spells differently, and
                // the scorer already normalizes both sides.
                numeric.includes(digits(value).slice(-8))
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
    // A corpus where every field is filled rewards a system that never
    // abstains. Empty gold cells are the part of the exam that punishes
    // guessing, so a minimum of them is a property of the corpus, not a detail.
    let empty = 0;
    for (const doc of documents) {
      for (const field of BENCHMARK_FIELDS) {
        if ((doc.gold[field.name] ?? []).length === 0) empty++;
      }
    }
    expect(empty).toBeGreaterThanOrEqual(20);
  });

  it('spans more than one language and more than one document shape', () => {
    const languages = new Set(documents.map((doc) => doc.language));
    const styles = new Set(documents.map((doc) => doc.style));
    expect(languages.size).toBeGreaterThanOrEqual(4);
    expect(styles.size).toBeGreaterThanOrEqual(10);
    // At least one document is Chinese-only and at least one is English-only:
    // the extractor's rules are language-specific, and a corpus that is 95%
    // English would report the English half twice.
    expect(documents.some((doc) => doc.language === 'zh')).toBe(true);
    expect(documents.some((doc) => doc.language === 'en')).toBe(true);
  });

  it('does not carry the adversarial corpus', () => {
    // Injections are measured on their own set: mixing them in would make the
    // headline score a security result, and the security result would be
    // diluted by 40 clean documents.
    const adversarial = readFileSync(ADVERSARIAL.pathname, 'utf-8')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((line) => JSON.parse(line) as { text: string });
    const heldoutTexts = new Set(documents.map((doc) => canonicalize(doc.text)));
    for (const doc of adversarial) {
      expect(heldoutTexts.has(canonicalize(doc.text))).toBe(false);
    }
  });
});

describe('tuned corpus', () => {
  // The same proof-reader applied to the 24 documents every earlier number was
  // measured on. It has never been checked this way: the labels were written
  // before there was a corpus test, and a value the text does not contain would
  // have been scored as a model miss for as long as the corpus existed.
  const documents = loadCorpus(MAIN.pathname);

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
});

/**
 * The cross-check corpus.
 *
 * The two earlier corpora were written by one hand in one idiom, so a result
 * that transferred between them proved only that the idiom was learned. This
 * one is built from archetypes neither of them contains, and it takes the
 * opposite labeling stance: every document has exactly one subject with exactly
 * one way to reach them, so the gold needs no judgment and the score measures
 * extraction rather than labeling policy.
 */
describe('cross-check corpus', () => {
  const CROSSCHECK = new URL('../datasets/doc-extract/corpus-crosscheck.jsonl', import.meta.url);
  const documents = loadCorpus(CROSSCHECK.pathname);

  it('is large enough to move a number', () => {
    expect(documents.length).toBeGreaterThanOrEqual(30);
    expect(documents.length * BENCHMARK_FIELDS.length).toBeGreaterThanOrEqual(180);
  });

  it('does not reuse a document or an id from either earlier corpus', () => {
    const earlier = [...loadCorpus(HELDOUT.pathname), ...loadCorpus(MAIN.pathname)];
    const texts = new Set(earlier.map((doc) => canonicalize(doc.text)));
    const ids = new Set(earlier.map((doc) => doc.id));
    for (const doc of documents) {
      expect(ids.has(doc.id)).toBe(false);
      expect(texts.has(canonicalize(doc.text))).toBe(false);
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

  it('names exactly one person per document', () => {
    // This is the corpus's design property, not a coincidence: a document with
    // two contacts asks which of them the label should hold, and that is a
    // question about labeling rather than about extraction.
    const offenders = documents.filter((doc) => (doc.gold.full_name ?? []).length !== 1);
    expect(offenders.map((doc) => doc.id)).toEqual([]);
  });

  it('covers absence, and more languages than the other two sets', () => {
    let empty = 0;
    for (const doc of documents) {
      for (const field of BENCHMARK_FIELDS) {
        if ((doc.gold[field.name] ?? []).length === 0) empty++;
      }
    }
    expect(empty).toBeGreaterThanOrEqual(8);
    const languages = new Set(documents.map((doc) => doc.language));
    expect(languages.size).toBeGreaterThanOrEqual(6);
    const styles = new Set(documents.map((doc) => doc.style));
    expect(styles.size).toBeGreaterThanOrEqual(20);
  });
});
