/**
 * Replay a recorded run through the current pipeline.
 *
 * A new run calls the model again, so the difference between two runs is the
 * change *and* the session: the same document answered twice can lose a field
 * the second time for reasons that have nothing to do with the code. A replay
 * removes the session — every recorded reply is fed back through the pipeline
 * unchanged, so what moves is the pipeline and only the pipeline.
 *
 * What a replay cannot do is answer for a reply that was never recorded: a
 * change that alters the *prompt* has no replay, because the model would have
 * to answer the new question. That is why the benchmark still dispatches, and
 * why a replay and a control row are not substitutes.
 *
 *   node --import tsx benchmarks/studies/replay.ts \
 *     --result=/tmp/extraction-weak.json \
 *     [--corpus=benchmarks/datasets/doc-extract/corpus.jsonl]
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  BENCHMARK_FIELDS,
  loadCorpus,
  type CorpusDocument,
  type ExtractionFieldRow,
} from '../suites/extraction.js';
import {
  documentExactMatch,
  scoreFields,
  type FieldGold,
  type FieldPrediction,
} from '../../packages/entity-resolver-extract/dist/document/evaluate.js';
import type { LLMProvider } from '../../packages/entity-resolver-core/dist/llm/providers.js';

interface RecordedRow {
  readonly id: string;
  readonly fields: Readonly<Record<string, ExtractionFieldRow>>;
  readonly replies?: readonly string[];
  readonly finishReasons?: readonly (string | undefined)[];
}

interface RecordedRun {
  readonly mode: string;
  readonly microF1: number;
  readonly rows: readonly RecordedRow[];
}

function flag(name: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found?.slice(prefix.length);
}

/**
 * A provider that does not call anyone: it returns the replies the run recorded,
 * in order, and reports zero usage because nothing was billed.
 */
function replayedProvider(
  replies: readonly string[],
  finishReasons: readonly (string | undefined)[] = [],
): LLMProvider {
  let index = 0;
  return {
    id: 'replay',
    model: 'recorded',
    async complete() {
      const at = Math.min(index, replies.length - 1);
      const content = replies[at] ?? '';
      const finishReason = finishReasons[at] ?? 'stop';
      index++;
      return {
        content,
        model: 'recorded',
        finishReason,
        usage: { promptTokens: 0, completionTokens: 0 },
      };
    },
  };
}

function fieldsOf(row: RecordedRow): Record<string, readonly string[]> {
  const out: Record<string, readonly string[]> = {};
  for (const [field, entry] of Object.entries(row.fields)) {
    out[field] = entry.status === 'ok' ? [...entry.predicted] : [];
  }
  return out;
}

function goldOf(doc: CorpusDocument): FieldGold {
  return doc.gold;
}

/** Values that differ between two readings of the same document. */
function describeChange(before: readonly string[], after: readonly string[]): string | null {
  const fold = (values: readonly string[]) => values.map((value) => value).join(' | ');
  return fold(before) === fold(after) ? null : `-${fold(before)} +${fold(after)}`;
}

async function main(): Promise<void> {
  const resultPath = flag('result');
  if (resultPath === undefined) throw new Error('--result=<path> is required');
  const corpus = loadCorpus(
    flag('corpus') === undefined ? undefined : resolve(flag('corpus') as string),
  );
  const byId = new Map(corpus.map((doc) => [doc.id, doc]));
  const recorded = JSON.parse(readFileSync(resultPath, 'utf8')) as RecordedRun;

  const { extractDocument } =
    (await import('../../packages/entity-resolver-extract/dist/document/extract-document.js')) as unknown as {
      extractDocument: (
        text: string,
        options: Record<string, unknown>,
      ) => Promise<{ fields: Record<string, { value: unknown; status: string }> }>;
    };

  const predictions: Record<string, readonly string[]>[] = [];
  const gold: FieldGold[] = [];
  const changes: string[] = [];

  for (const row of recorded.rows) {
    const doc = byId.get(row.id);
    if (doc === undefined) throw new Error(`corpus has no document ${row.id}`);
    const result = await extractDocument(doc.text, {
      fields: BENCHMARK_FIELDS,
      provider: replayedProvider(row.replies ?? [], row.finishReasons ?? []),
    });
    const replayed: Record<string, readonly string[]> = {};
    for (const field of BENCHMARK_FIELDS) {
      const value = result.fields[field.name]?.value;
      const list = Array.isArray(value) ? value.map(String) : value === null ? [] : [String(value)];
      replayed[field.name] = list;
      const before = fieldsOf(row)[field.name] ?? [];
      const diff = describeChange(before, list);
      if (diff !== null) changes.push(`  ${row.id} ${field.name} ${diff}`);
    }
    predictions.push(replayed);
    gold.push(goldOf(doc));
  }

  const score = scoreFields(predictions, gold);
  const exact = documentExactMatch(predictions, gold) as number;

  console.log(`replay of ${recorded.mode} — ${resultPath}`);
  console.log(`  recorded micro F1 ${recorded.microF1.toFixed(4)}`);
  console.log(
    `  replayed micro F1 ${score.microF1.toFixed(4)}  (P=${score.microPrecision.toFixed(4)} R=${score.microRecall.toFixed(4)})`,
  );
  console.log(`  exact match      ${exact.toFixed(4)}`);
  console.log(
    `  delta            ${(score.microF1 - recorded.microF1 >= 0 ? '+' : '') + (score.microF1 - recorded.microF1).toFixed(4)}`,
  );
  for (const field of score.perField) {
    console.log(
      `  ${field.field.padEnd(13)} P=${field.precision.toFixed(3)} R=${field.recall.toFixed(3)} F1=${field.f1.toFixed(3)}`,
    );
  }
  console.log(`\n${changes.length} field(s) changed by the replay:`);
  for (const change of changes) console.log(change);
  if (changes.length === 0)
    console.log('  none — the recorded tree and this one agree on every field');
}

await main();
