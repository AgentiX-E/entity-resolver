/**
 * Ablation entry point.
 *
 * Writes `benchmarks/output/ablation-report.{json,md}` and exits non-zero when
 * a variant is not reproducible, so the workflow can gate on it.
 *
 * Usage:
 *   node --import tsx benchmarks/ablation.ts
 *   node --import tsx benchmarks/ablation.ts --only=DBLP-ACM,WDC-Products --suffix=-a
 *   node --import tsx benchmarks/ablation.ts --shard=0/4 --suffix=-0
 */
import {
  ABLATION_DATASETS,
  parseShardArg,
  runAndWriteAblation,
  selectShard,
} from './suites/ablation.js';

const onlyArg = process.argv.find((a) => a.startsWith('--only='));
const shardArg = process.argv.find((a) => a.startsWith('--shard='));
const suffixArg = process.argv.find((a) => a.startsWith('--suffix='));

try {
  const shard = parseShardArg(shardArg?.slice('--shard='.length));
  if (shard !== undefined && onlyArg !== undefined) {
    throw new Error('--only and --shard are mutually exclusive');
  }
  const only =
    shard !== undefined
      ? selectShard(ABLATION_DATASETS, shard.index, shard.count)
      : onlyArg === undefined
        ? undefined
        : onlyArg.slice('--only='.length).split(',');
  await runAndWriteAblation({
    only,
    suffix: suffixArg === undefined ? '' : suffixArg.slice('--suffix='.length),
  });
} catch (error) {
  console.error(`\nAblation failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
