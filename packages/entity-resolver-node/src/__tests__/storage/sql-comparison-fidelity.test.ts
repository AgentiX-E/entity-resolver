/**
 * The SQL comparison builder must score what the JavaScript scorer scores.
 *
 * `token_sort`, `jaccard` and `overlap` used to be rendered as `LENGTH(l) /
 * GREATEST(LENGTH(l), LENGTH(r))` — a length ratio wearing the name of a token
 * measure. Two *different* values of equal length scored 1.0, so the engine
 * assigned the top level to pairs that share nothing, and the scores travelled
 * through EM into confident wrong probabilities.
 *
 * These tests run the real DuckDB engine and compare the vectors it produces,
 * after patching, against `generateComparisonVectors` — the same code the
 * in-memory pipeline uses. Agreement is the contract; the length ratio is
 * asserted against explicitly so the old behaviour cannot creep back.
 */
import { describe, it, expect, afterEach } from 'vitest';
import {
  buildComparisonQuery,
  generateComparisonVectors,
  getScorer,
  parseComparisonRowsWithIds,
  patchUdfVectors,
  requiresUdf,
  type ComparisonSpec,
  type FieldMetadata,
  type ScorerFn,
} from '@agentix-e/entity-resolver-core';
import { NodeDuckDBBackend } from '../../duckdb-backend.js';

const backends: NodeDuckDBBackend[] = [];

function create(): NodeDuckDBBackend {
  const backend = new NodeDuckDBBackend(':memory:');
  backends.push(backend);
  return backend;
}

afterEach(async () => {
  for (const backend of backends.splice(0)) await backend.close();
});

/** Materialise two records and the single candidate pair that joins them. */
async function seed(backend: NodeDuckDBBackend, left: string, right: string): Promise<void> {
  await backend.exec('CREATE TABLE __er_records (__row_id__ INTEGER, name VARCHAR)');
  await backend.exec(`INSERT INTO __er_records VALUES (0, '${left}'), (1, '${right}')`);
  await backend.exec('CREATE TABLE __er_candidates (left_id INTEGER, right_id INTEGER)');
  await backend.exec('INSERT INTO __er_candidates VALUES (0, 1)');
}

/** Score one pair through the builder, the engine and the patch, in order. */
async function scoreThroughSql(
  backend: NodeDuckDBBackend,
  comparisons: readonly ComparisonSpec[],
  records: readonly Record<string, unknown>[],
): Promise<{ field: string; level: string; score: number }[]> {
  const rows = await backend.query(buildComparisonQuery({ comparisons }));
  const parsed = parseComparisonRowsWithIds(rows, comparisons);
  const vectors = parsed.map((row) => row.vectors);

  const scorers = new Map<string, ScorerFn>();
  for (const spec of comparisons) {
    if (!requiresUdf(spec.scorerName)) continue;
    const scorer = getScorer(spec.scorerName);
    scorers.set(spec.scorerName, (a, b) =>
      scorer.score(a, b, {
        name: spec.field,
        semanticType: 'string',
        cardinality: records.length,
        isNumeric: false,
      }),
    );
  }
  patchUdfVectors(vectors, [{ leftId: 0, rightId: 1 }], comparisons, records, scorers);

  return vectors[0]!.map((v) => ({ field: v.field, level: v.level, score: v.score }));
}

/** A spec whose single level sits high enough that only a real match reaches it. */
function highBar(scorerName: string, threshold = 0.9): ComparisonSpec[] {
  return [{ field: 'name', scorerName, levels: [{ label: 'match', threshold }] }];
}

/** The metadata the in-memory path passes to a scorer. */
function nameMetadata(records: readonly unknown[]): Map<string, FieldMetadata> {
  return new Map([
    [
      'name',
      { name: 'name', semanticType: 'string', cardinality: records.length, isNumeric: false },
    ],
  ]);
}

describe('SQL comparison fidelity', () => {
  it('scores a token sort the way the registry does, not by length', async () => {
    const backend = create();
    // Reordered tokens: a perfect token sort, and a length ratio of 9/13.
    const left = 'Acme Corp';
    const right = 'Corp Acme Ltd';
    await seed(backend, left, right);

    const records = [{ name: left }, { name: right }];
    const comparisons = highBar('token_sort', 0.9);
    const fromSql = await scoreThroughSql(backend, comparisons, records);
    const fromJs = generateComparisonVectors(
      records[0]!,
      records[1]!,
      comparisons,
      nameMetadata(records),
    );

    expect(fromSql[0]!.score).toBeCloseTo(fromJs[0]!.score, 10);
    expect(fromSql[0]!.score).not.toBeCloseTo(
      Math.min(left.length, right.length) / Math.max(left.length, right.length),
      3,
    );
  });

  it('does not read two different values of equal length as a match', async () => {
    const backend = create();
    // Equal length, nothing in common beyond two characters: the length ratio
    // is exactly 1.0, which is why this pair is the regression's witness.
    const left = 'ab cd ef';
    const right = 'ab xy zz';
    await seed(backend, left, right);

    const records = [{ name: left }, { name: right }];
    const comparisons = highBar('jaccard', 0.9);
    const fromSql = await scoreThroughSql(backend, comparisons, records);
    const fromJs = generateComparisonVectors(
      records[0]!,
      records[1]!,
      comparisons,
      nameMetadata(records),
    );

    expect(fromSql[0]!.score).toBeCloseTo(fromJs[0]!.score, 10);
    expect(fromSql[0]!.score).toBeLessThan(0.9);
    // The level follows the score, so the pair does not reach the bar.
    expect(fromSql[0]!.level).not.toBe('match');
  });

  it('scores overlap through the registry as well', async () => {
    const backend = create();
    const left = 'red green blue';
    const right = 'red green yellow';
    await seed(backend, left, right);

    const records = [{ name: left }, { name: right }];
    const comparisons = highBar('overlap', 0.5);
    const fromSql = await scoreThroughSql(backend, comparisons, records);
    const fromJs = generateComparisonVectors(
      records[0]!,
      records[1]!,
      comparisons,
      nameMetadata(records),
    );

    expect(fromSql[0]!.score).toBeCloseTo(fromJs[0]!.score, 10);
  });

  it('leaves a scorer it can express to the engine, with no patch', async () => {
    const backend = create();
    await seed(backend, '10', '12');

    const comparisons: ComparisonSpec[] = [
      { field: 'name', scorerName: 'numeric_diff', levels: [{ label: 'match', threshold: 0.5 }] },
    ];
    const fromSql = await scoreThroughSql(backend, comparisons, [{ name: 10 }, { name: 12 }]);

    // 1 - |10 - 12| / max(10, 12, 1) = 0.8333…, computed by DuckDB alone.
    expect(fromSql[0]!.score).toBeCloseTo(1 - 2 / 12, 10);
    expect(fromSql[0]!.level).toBe('match');
  });
});
