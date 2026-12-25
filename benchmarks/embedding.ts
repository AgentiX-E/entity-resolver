/**
 * Embedding comparator entry point.
 *
 * Writes `benchmarks/output/embedding-report.{json,md}` and exits non-zero on a
 * failed run, so the workflow can gate on a study that actually completed.
 *
 * Usage:
 *   node --import tsx benchmarks/embedding.ts [--datasets=A,B] [--suffix=-a]
 */
import { runAndWriteEmbeddingStudy, ALL_EMBEDDING_DATASETS } from './suites/embedding.js';

const arg = process.argv.find((value) => value.startsWith('--datasets='));
const suffixArg = process.argv.find((value) => value.startsWith('--suffix='));
const datasets =
  arg === undefined
    ? ALL_EMBEDDING_DATASETS
    : arg.slice('--datasets='.length).split(',').filter(Boolean);

try {
  await runAndWriteEmbeddingStudy(
    datasets,
    suffixArg === undefined ? '' : suffixArg.slice('--suffix='.length),
  );
} catch (error) {
  console.error(
    `\nEmbedding study failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
