/**
 * Merge sharded ablation reports into the canonical `ablation-report.{json,md}`.
 *
 * The CI runs the module ablation as a matrix of shards (`--shard=i/n`); this
 * entry point reads the shard files (`ablation-report-<i>.json`), orders the
 * rows by `ABLATION_DATASETS`, refuses missing or duplicate datasets, duplicate
 * variants and any non-zero `spread`, then writes the canonical pair with the
 * suite's own markdown renderer. The serial `benchmarks/ablation.ts` run and a
 * merged shard run therefore produce the same row set in the same order.
 *
 * Usage:
 *   node --import tsx benchmarks/merge-ablation.ts --shards=0,1,2,3
 *   node --import tsx benchmarks/merge-ablation.ts --shards=0,1 --keep-shards
 *   node --import tsx benchmarks/merge-ablation.ts --shards=0,1 --out=/tmp/ablation
 */
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  mergeAblationShards,
  renderAblationMarkdown,
  type AblationRow,
} from './suites/ablation.js';

// `new URL('.', import.meta.url)` is this script's directory (`benchmarks/`),
// so the default output directory is `benchmarks/output` — the same place
// `benchmarks/run.ts` and the ablation suite write. Resolving one level up
// would put the merged report at the repository root where nothing reads it.
const DEFAULT_OUTPUT_DIR = resolve(new URL('.', import.meta.url).pathname, 'output');

const args = process.argv.slice(2);
const outArg = args.find((a) => a.startsWith('--out='));
const OUTPUT_DIR =
  outArg === undefined ? DEFAULT_OUTPUT_DIR : resolve(outArg.slice('--out='.length));
const shardsArg = args.find((a) => a.startsWith('--shards='));
if (shardsArg === undefined) {
  console.error('merge-ablation: --shards=<i,j,...> is required');
  process.exit(1);
}
const keepShards = args.includes('--keep-shards');
const shards = shardsArg
  .slice('--shards='.length)
  .split(',')
  .map((s) => s.trim())
  .filter((s) => s.length > 0);
if (shards.length === 0) {
  console.error('merge-ablation: --shards=<i,j,...> is required');
  process.exit(1);
}

try {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const payloads: AblationRow[][] = [];
  for (const shard of shards) {
    const file = resolve(OUTPUT_DIR, `ablation-report-${shard}.json`);
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as { rows?: AblationRow[] };
    if (!Array.isArray(parsed.rows)) {
      throw new Error(`${file} has no rows array`);
    }
    payloads.push(parsed.rows);
  }
  const rows = mergeAblationShards(payloads);
  const markdown = renderAblationMarkdown(rows);
  writeFileSync(
    resolve(OUTPUT_DIR, 'ablation-report.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), rows }, null, 2),
  );
  writeFileSync(resolve(OUTPUT_DIR, 'ablation-report.md'), `${markdown}\n`);
  if (!keepShards) {
    for (const shard of shards) {
      unlinkSync(resolve(OUTPUT_DIR, `ablation-report-${shard}.json`));
      unlinkSync(resolve(OUTPUT_DIR, `ablation-report-${shard}.md`));
    }
  }
  console.log(
    `merged ${String(rows.length)} rows over ${String(new Set(rows.map((r) => r.dataset)).size)} datasets from ${String(shards.length)} shards`,
  );
} catch (error) {
  console.error(
    `\nAblation merge failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
