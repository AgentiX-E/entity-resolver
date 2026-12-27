/**
 * Embedding comparator entry point.
 *
 * Writes `benchmarks/output/embedding-report<SUFFIX>.{json,md}` and exits
 * non-zero on a failed run, so the workflow can gate on a study that actually
 * completed. The default is the offline local ONNX model; `--provider=zhipu`
 * opts into the provider-agnostic Zhipu Embedding-3 arm, which reads
 * `ZHIPU_API_KEY` from the environment and defaults its artifact suffix to
 * `-zhipu` so a paid run never overwrites the committed local reading.
 *
 * Usage:
 *   node --import tsx benchmarks/embedding.ts [--datasets=A,B] [--suffix=-a]
 *   node --import tsx benchmarks/embedding.ts --provider=zhipu [--model=embedding-3]
 *     [--dimensions=2048] [--base-url=https://open.bigmodel.cn/api/paas/v4]
 */
import {
  runAndWriteEmbeddingStudy,
  ALL_EMBEDDING_DATASETS,
  type EmbeddingStudyOptions,
  type EmbeddingStudyProviderKind,
} from './suites/embedding.js';

function valueOf(name: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.find((value) => value.startsWith(prefix));
  return found?.slice(prefix.length);
}

const datasetsArg = valueOf('datasets');
const suffixArg = valueOf('suffix');
const providerArg = valueOf('provider') ?? 'local';
const modelArg = valueOf('model');
const dimensionsArg = valueOf('dimensions');
const baseUrlArg = valueOf('base-url');
const datasets =
  datasetsArg === undefined ? ALL_EMBEDDING_DATASETS : datasetsArg.split(',').filter(Boolean);
const options: EmbeddingStudyOptions = {
  provider: providerArg as EmbeddingStudyProviderKind,
  ...(modelArg === undefined ? {} : { model: modelArg }),
  ...(dimensionsArg === undefined ? {} : { dimensions: Number(dimensionsArg) }),
  ...(baseUrlArg === undefined ? {} : { baseUrl: baseUrlArg }),
};
const suffix = suffixArg ?? (providerArg === 'zhipu' ? '-zhipu' : '');

try {
  await runAndWriteEmbeddingStudy(datasets, suffix, options);
} catch (error) {
  console.error(
    `\nEmbedding study failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
