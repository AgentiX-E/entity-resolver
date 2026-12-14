/**
 * The scope rule against the labels themselves.
 *
 * A rule that removes values is only worth having if it never removes one the
 * corpus keeps. The three corpora carry 104 documents and every gold value
 * occurs in its own text, so the rule can be asked the question directly:
 * handed the gold list for a field, does it hand the same list back?
 *
 * The check is per field and per document, which is stricter than a scored run:
 * a run measures what a model happened to answer, this measures the rule on the
 * answer that is right by construction.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { retainSubjectScope } from '../../packages/entity-resolver-extract/dist/document/scope.js';

interface CorpusDocument {
  readonly id: string;
  readonly text: string;
  readonly gold: Readonly<Record<string, readonly string[]>>;
}

const CORPORA = ['corpus.jsonl', 'corpus-heldout.jsonl', 'corpus-crosscheck.jsonl'] as const;

function load(name: string): CorpusDocument[] {
  const path = resolve(import.meta.dirname, '../datasets/doc-extract', name);
  return readFileSync(path, 'utf-8')
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as CorpusDocument);
}

/**
 * The rule removes nothing the corpus keeps.
 *
 * There is no exception list. The one document that looked like it needed one —
 * `doc-015`, a manifest whose gold organization is the consignee while its gold
 * email and phone belong to the carrier — does not: the field has a single
 * labelled value, so the rule has nothing to choose between and leaves it. The
 * inconsistency is real and is written up in BENCHMARKS.md as an open labelling
 * question; it is not a case this rule has to be excused from.
 */
describe('scope rule against gold', () => {
  for (const name of CORPORA) {
    it(`keeps every labelled value in ${name}`, () => {
      const removals: string[] = [];
      let checked = 0;
      for (const document of load(name)) {
        for (const [field, gold] of Object.entries(document.gold)) {
          if (gold.length === 0) continue;
          checked += gold.length;
          const kept = retainSubjectScope(document.text, gold);
          if (kept.length !== gold.length) {
            removals.push(
              `${document.id}/${field}: ${JSON.stringify(gold)} -> ${JSON.stringify(kept)}`,
            );
          }
        }
      }
      expect(removals).toEqual([]);
      expect(checked).toBeGreaterThan(0);
    });
  }
});
