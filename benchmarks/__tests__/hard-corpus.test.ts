/**
 * The hard extraction corpus is the board that replaces a saturated ruler.
 *
 * Three earlier corpora are exact on the weak tier, so they can no longer tell
 * a change from noise. This set is harder on purpose — several parties per
 * document, OCR and column debris, and documents long enough to span two
 * chunks — and the same integrity rules apply: every gold value is stated in
 * its document, the documents do not reuse an earlier exam, and absence is
 * represented so a system that always guesses still loses.
 */
import { describe, expect, it } from 'vitest';
import { canonicalize } from '../../packages/entity-resolver/dist/extract/document/evaluate.js';
import {
  chunkDocument,
  irFromText,
} from '../../packages/entity-resolver/dist/extract/document/chunker.js';
import { BENCHMARK_FIELDS, loadCorpus } from '../suites/extraction.js';

const HARD = new URL('../datasets/doc-extract/corpus-hard.jsonl', import.meta.url);
const OTHER_CORPORA = [
  new URL('../datasets/doc-extract/corpus.jsonl', import.meta.url),
  new URL('../datasets/doc-extract/corpus-heldout.jsonl', import.meta.url),
  new URL('../datasets/doc-extract/corpus-crosscheck.jsonl', import.meta.url),
  new URL('../datasets/doc-extract/corpus-adversarial.jsonl', import.meta.url),
];

/** Digits only, for numbers written with separators. */
function digits(text: string): string {
  return text.replace(/\D/g, '');
}

describe('hard extraction corpus', () => {
  const documents = loadCorpus(HARD.pathname);

  it('is large enough to say something about a change', () => {
    expect(documents.length).toBeGreaterThanOrEqual(20);
    const slots = documents.length * BENCHMARK_FIELDS.length;
    expect(slots).toBeGreaterThanOrEqual(120);
  });

  it('has unique ids and unique texts', () => {
    expect(new Set(documents.map((doc) => doc.id)).size).toBe(documents.length);
    expect(new Set(documents.map((doc) => doc.text)).size).toBe(documents.length);
  });

  it('does not reuse a document from any earlier corpus', () => {
    const earlierTexts = new Set<string>();
    const earlierIds = new Set<string>();
    for (const path of OTHER_CORPORA) {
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

  it('spans languages and layouts beyond the earlier corpora', () => {
    const languages = new Set(documents.map((doc) => doc.language));
    const styles = new Set(documents.map((doc) => doc.style));
    expect(languages.size).toBeGreaterThanOrEqual(3);
    expect(styles.size).toBeGreaterThanOrEqual(8);
    expect(documents.some((doc) => doc.language === 'en')).toBe(true);
    expect(documents.some((doc) => doc.language === 'zh')).toBe(true);
    expect(documents.filter((doc) => doc.style.startsWith('ocr-')).length).toBeGreaterThanOrEqual(
      6,
    );
  });

  it('includes documents with several contacts', () => {
    const multi = documents.filter(
      (doc) => (doc.gold.full_name ?? []).length >= 2 && (doc.gold.email ?? []).length >= 1,
    );
    expect(multi.length).toBeGreaterThanOrEqual(4);
  });

  it('includes documents that span more than one chunk', () => {
    const long = documents.filter((doc) => doc.text.length > 1200);
    expect(long.length).toBeGreaterThanOrEqual(6);
    for (const doc of long) {
      const chunks = chunkDocument(irFromText(doc.text));
      expect(chunks.length, doc.id).toBe(2);
    }
  });
});
