/**
 * Competitor benchmark bridge — compares entity-resolver against
 * Splink (Python) and GoldenMatch (Python) on standard ER datasets.
 *
 * Each competitor is invoked via Python subprocess with identical
 * preprocessing and ground truth to ensure fair comparison.
 *
 * Three rules keep this comparison honest:
 *  1. Competitor APIs are pinned. A benchmark is only reproducible when the
 *     library version is fixed, so the generated script refuses to run against
 *     a major version whose API it was not written for.
 *  2. A failed competitor run is reported as missing, never as zero. Emitting
 *     F1=0 for an import error would read as "we beat Splink 0.000" and turn a
 *     broken harness into a fake win.
 *  3. Every engine is scored at *its own* F1-optimal cut, computed by the same
 *     exact PR-curve search that scores entity-resolver. The bridge therefore
 *     ships raw scored pairs back instead of a cutoff chosen inside the Python
 *     process, so one implementation of the protocol serves every tool.
 */
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatasetResult, DatasetConfig, AggregatedMetrics, TimingStats } from '../lib/types.js';
import { STANDARD_DATASETS } from '../configs/standard.js';
import {
  loadGroundTruth,
  loadLabeledPairs,
  loadClusterLabels,
  clusterGroundTruth,
  bestKeyedPoint,
  aggregateMetrics,
  pairKey,
} from '../lib/metrics.js';
import { bestClusterPoint } from '../lib/cluster-metrics.js';
import { loadCsvViaPython } from '../lib/csv.js';

/** Splink major version {@link generateSplinkScript} targets. */
export const SUPPORTED_SPLINK_MAJOR = 5;
/** GoldenMatch major version {@link generateGoldenMatchScript} targets. */
export const SUPPORTED_GOLDENMATCH_MAJOR = 3;

/**
 * Lowest probability a competitor is asked to report.
 *
 * The sweep needs the whole score distribution, not just the pairs above some
 * cut, or the reported F1 is the cutoff's F1. 1e-4 is far below any useful
 * operating point and keeps the pair list a few thousand rows.
 */
export const COMPETITOR_FLOOR = 0.0001;

interface CompetitorRun {
  dataset: string;
  records: number;
  trueMatches: number;
  /** `[leftId, rightId, score]` — raw scored pairs, one row per candidate. */
  pairs: Array<[string, string, number]>;
  /** Wall-clock seconds for the scoring call, excluding import and IO. */
  timeSec: number;
  tool: string;
}

/**
 * Execute a generated Python benchmark script from a temp file.
 *
 * A file is used instead of `python3 -c` because the scripts contain double
 * quotes, dictionaries and multi-line blocks; passing them through the shell
 * quoting rules silently corrupted earlier runs. Any failure propagates so the
 * caller can record the dataset as "not measured".
 */
function runPythonScript(script: string, tag: string, timeoutMs = 300_000): string {
  const path = join(tmpdir(), `er-bench-${tag}.py`);
  writeFileSync(path, script, 'utf-8');
  return execSync(`python3 "${path}"`, {
    encoding: 'utf-8',
    maxBuffer: 50 * 1024 * 1024,
    timeout: timeoutMs,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

/** Run one competitor over every standard dataset, skipping failed runs. */
function runCompetitorSuites(
  tool: string,
  generate: (ds: DatasetConfig, seed?: number) => string,
  seeds?: number[],
  only?: readonly string[],
): Array<{ ds: DatasetConfig; runs: CompetitorRun[] }> {
  const results: Array<{ ds: DatasetConfig; runs: CompetitorRun[] }> = [];
  const skipped: string[] = [];
  const keep = only === undefined ? null : new Set(only);

  for (const ds of STANDARD_DATASETS) {
    if (keep !== null && !keep.has(ds.name)) continue;
    console.log(`  ${ds.name}...`);
    const runs: CompetitorRun[] = [];
    try {
      for (const seed of seeds ?? [undefined]) {
        const raw = runPythonScript(
          generate(ds, seed),
          `${tool}-${ds.name}${seed === undefined ? '' : `-seed${seed}`}`,
          ds.competitorTimeoutMs ?? 300_000,
        );
        const parsed = JSON.parse(raw) as CompetitorRun;
        runs.push(parsed);
        console.log(
          `    seed=${seed ?? 'default'} scored pairs=${parsed.pairs.length} time=${parsed.timeSec.toFixed(2)}s`,
        );
      }
      results.push({ ds, runs });
    } catch (err: unknown) {
      skipped.push(ds.name);
      const message = err instanceof Error ? err.message : String(err);
      console.error(`    ${tool} failed for ${ds.name} — dataset not measured: ${message}`);
    }
  }

  if (skipped.length > 0) {
    console.warn(
      `  ${tool}: ${skipped.length}/${STANDARD_DATASETS.length} datasets not measured (${skipped.join(', ')})`,
    );
  }
  return results;
}

/** Seeds used for Splink's u-estimation sample; reported as mean ± stdDev. */
export const SPLINK_SEEDS = [42, 43, 44];

/** Run Splink benchmarks on all standard datasets. */
export function runSplinkBenchmarks(only?: readonly string[]): DatasetResult[] {
  console.log('\n=== Splink 5.x Benchmarks (3 seeds) ===');
  return toDatasetResults(
    runCompetitorSuites(
      'splink',
      (ds, seed) => generateSplinkScript(ds, seed ?? 42),
      SPLINK_SEEDS,
      only,
    ),
    getSplinkVersion(),
  );
}

/**
 * Run GoldenMatch benchmarks on all standard datasets.
 * Uses the zero-config weighted controller, the path its published accuracy
 * claim is measured on.
 */
export function runGoldenMatchBenchmarks(only?: readonly string[]): DatasetResult[] {
  console.log('\n=== GoldenMatch 3.x Benchmarks (zero-config) ===');
  return toDatasetResults(
    runCompetitorSuites('goldenmatch', (ds) => generateGoldenMatchScript(ds), undefined, only),
    getGoldenMatchVersion(),
  );
}

/**
 * Score each competitor's raw pairs at its own optimal cut and convert to the
 * report format.
 *
 * The ground truth comes from the same mapping file entity-resolver is scored
 * against, and the key normalisation matches the entity-resolver path, so both
 * sides of the table are computed by the same code.
 */
function toDatasetResults(
  groups: Array<{ ds: DatasetConfig; runs: CompetitorRun[] }>,
  version: string,
): DatasetResult[] {
  return groups.map(({ ds, runs }) => {
    const labeled = ds.labeledPairsPath ? loadLabeledPairs(ds.labeledPairsPath) : null;
    const clusterTruth = ds.clusterLabelsPath
      ? clusterGroundTruth(loadClusterLabels(ds.clusterLabelsPath))
      : null;
    const groundTruth =
      clusterTruth ?? (labeled ? labeled.positives : loadGroundTruth(ds.mappingPath));
    const points = runs.map((run) => {
      let keyed = run.pairs.map(([left, right, score]) => ({
        key: pairKey(left, right),
        score,
      }));
      if (labeled) keyed = keyed.filter((pair) => labeled.universe.has(pair.key));
      const empty: AggregatedMetrics = {
        precision: 0,
        recall: 0,
        f1: 0,
        truePositives: 0,
        falsePositives: 0,
        falseNegatives: groundTruth.size,
        predictedPairs: keyed.length,
        truePairs: groundTruth.size,
        f1StdDev: 0,
        precisionStdDev: 0,
        recallStdDev: 0,
        runs: 1,
        f1Values: [0],
      };
      return bestKeyedPoint(keyed, groundTruth, empty, COMPETITOR_FLOOR);
    });

    const metrics: AggregatedMetrics = aggregateMetrics(points.map((p) => p.metrics));
    const first = points[0]!;
    const lastRun = runs[runs.length - 1]!;

    // B-cubed on the same record-labelled datasets and the same protocol as
    // entity-resolver: the tool's own pair ranking clustered by closure.
    let clusterMetrics;
    if (ds.mode === 'dedupe' && ds.clusterLabelsPath !== undefined) {
      const labels = loadClusterLabels(ds.clusterLabelsPath);
      const records = loadCsvViaPython(ds.leftPath, ds.encoding);
      const ids = records.map((record) => String(record.id ?? ''));
      const indexById = new Map(ids.map((id, index) => [id, index]));
      const matchPairs = runs[0]!.pairs
        .map(([left, right, score]) => ({
          leftId: indexById.get(left) ?? -1,
          rightId: indexById.get(right) ?? -1,
          score,
        }))
        .filter((pair) => pair.leftId >= 0 && pair.rightId >= 0 && pair.leftId !== pair.rightId);
      const best = bestClusterPoint(matchPairs, records.length, labels, ids);
      if (best !== null) {
        clusterMetrics = {
          bCubedBest: best.f1,
          precision: best.precision,
          recall: best.recall,
          threshold: best.threshold,
        };
      }
    }

    console.log(
      `    F1=${metrics.f1.toFixed(4)}±${metrics.f1StdDev.toFixed(4)} ` +
        `P=${metrics.precision.toFixed(4)} R=${metrics.recall.toFixed(4)} ` +
        `cut=${first.threshold.toFixed(4)}`,
    );

    const times = runs.map((r) => Math.round(r.timeSec * 1000));
    const meanMs = Math.round(times.reduce((a, b) => a + b, 0) / times.length);
    const timing: TimingStats = {
      meanMs,
      stdDevMs:
        times.length > 1
          ? Math.round(
              Math.sqrt(times.reduce((s, t) => s + (t - meanMs) ** 2, 0) / (times.length - 1)),
            )
          : 0,
      minMs: Math.min(...times),
      maxMs: Math.max(...times),
      runs: times.length,
      perRunMs: times,
    };

    return {
      dataset: ds.name,
      mode: ds.mode,
      tool: lastRun.tool,
      recordCount: lastRun.records,
      trueMatchCount: lastRun.trueMatches,
      metrics,
      timing,
      candidatePairs: metrics.predictedPairs,
      configFingerprint: `${lastRun.tool}-shared-fields-exact-pr-curve@${first.threshold.toFixed(4)}`,
      toolVersion: version,
      ...(clusterMetrics === undefined ? {} : { clusterMetrics }),
    };
  });
}

function getSplinkVersion(): string {
  try {
    return execSync('python3 -c "import splink; print(splink.__version__)"', {
      encoding: 'utf-8',
    }).trim();
  } catch {
    return 'unknown';
  }
}

function getGoldenMatchVersion(): string {
  try {
    return execSync('python3 -c "import goldenmatch; print(goldenmatch.__version__)"', {
      encoding: 'utf-8',
    }).trim();
  } catch {
    return 'unknown';
  }
}
/**
 * Generate a self-contained Python script for Splink benchmarking.
 *
 * Splink cannot estimate m/u parameters for a comparison that also appears in a
 * blocking rule, so blocking runs on derived keys and the compared fields stay
 * out of it. Blocking on the compared field made EM fail, which left the
 * weights empty and produced invalid SQL.
 *
 * Linkage datasets use `link_only` over two registered frames; dedupe datasets
 * (the multi-class formulation) register one frame and use `dedupe_only`, with
 * the prior computed over unordered record pairs.
 */
export function generateSplinkScript(ds: DatasetConfig, seed = 42): string {
  const { primary, compare } = ds.competitorFields;
  const dedupe = ds.mode === 'dedupe';
  const renamePart = ds.renameColumns
    ? Object.entries(ds.renameColumns)
        .map(([k, v]) => `right_df = right_df.rename(columns={"${k}": "${v}"})`)
        .join('; ')
    : 'pass';
  const comparisonRows = compare
    .map(({ field, kind }) =>
      kind === 'exact'
        ? `        cl.ExactMatch("${field}"),`
        : `        cl.JaroWinklerAtThresholds("${field}", [0.9, 0.8]),`,
    )
    .join('\n');
  const readPart = dedupe
    ? `dedupe_df = pd.read_csv("${ds.leftPath}", encoding="${ds.encoding}", dtype=str).fillna("")`
    : `left_df = pd.read_csv("${ds.leftPath}", encoding="${ds.encoding}", dtype=str).fillna("")
right_df = pd.read_csv("${ds.rightPath}", encoding="${ds.encoding}", dtype=str).fillna("")
${renamePart}`;
  const idPart = dedupe
    ? `dedupe_df["unique_id"] = [str(i) for i in range(len(dedupe_df))]`
    : `left_df["unique_id"] = [str(i) for i in range(len(left_df))]
right_df["unique_id"] = [str(i) for i in range(len(left_df), len(left_df) + len(right_df))]`;
  const keyFrames = dedupe ? '(dedupe_df,)' : '(left_df, right_df)';
  const priorExpr = dedupe
    ? `len(true_pairs) / (len(dedupe_df) * (len(dedupe_df) - 1) / 2.0)`
    : `len(true_pairs) / float(len(left_df) * len(right_df))`;
  const settingsBlock = dedupe
    ? `settings = SettingsCreator(
    link_type="dedupe_only",
    comparisons=[
${comparisonRows}
    ],
    blocking_rules_to_generate_predictions=[
        block_on("bk_prefix"),
        block_on("bk_first"),
        block_on("bk_last"),
    ],
    probability_two_random_records_match=prior,
)

# Splink 5 registers the input with the backend before the Linker is built
# and no longer accepts db_api= in the constructor.
db_api = DuckDBAPI()
dedupe_sdf = db_api.register(dedupe_df, dataset_display_name="__dedupe", table_name="__dedupe")
linker = Linker(splink_dataframe_or_dataframes=[dedupe_sdf], settings=settings)`
    : `settings = SettingsCreator(
    link_type="link_only",
    comparisons=[
${comparisonRows}
    ],
    blocking_rules_to_generate_predictions=[
        block_on("bk_prefix"),
        block_on("bk_first"),
        block_on("bk_last"),
    ],
    probability_two_random_records_match=prior,
)

# Splink 5 registers the inputs with the backend before the Linker is built
# and no longer accepts db_api= in the constructor. dataset_display_name keeps
# the __l/__r side labels that the output columns expose.
db_api = DuckDBAPI()
left_sdf = db_api.register(left_df, dataset_display_name="__l", table_name="__l")
right_sdf = db_api.register(right_df, dataset_display_name="__r", table_name="__r")

linker = Linker(
    splink_dataframe_or_dataframes=[left_sdf, right_sdf],
    settings=settings,
)`;
  const scoreBlock = dedupe
    ? `ids = [str(value).strip() for value in dedupe_df["id"].tolist()]
scored = []
for row in predictions.as_record_list():
    a = int(row["unique_id_l"])
    b = int(row["unique_id_r"])
    if 0 <= a < len(ids) and 0 <= b < len(ids):
        scored.append([ids[a], ids[b], float(row["match_probability"])])`
    : `left_ids = [str(value).strip() for value in left_df["id"].tolist()]
right_ids = [str(value).strip() for value in right_df["id"].tolist()]

scored = []
for row in predictions.as_record_list():
    left_idx = int(row["unique_id_l"])
    right_idx = int(row["unique_id_r"]) - len(left_ids)
    if 0 <= left_idx < len(left_ids) and 0 <= right_idx < len(right_ids):
        scored.append([
            left_ids[left_idx],
            right_ids[right_idx],
            float(row["match_probability"]),
        ])`;
  const recordsExpr = dedupe ? `len(ids)` : `len(left_ids) + len(right_ids)`;

  return `
import json, time, pandas as pd
import splink

_major = int(str(splink.__version__).split(".")[0])
if _major != ${SUPPORTED_SPLINK_MAJOR}:
    raise SystemExit(
        f"splink {splink.__version__} is not supported by this benchmark; "
        f"install splink>=${SUPPORTED_SPLINK_MAJOR},<${SUPPORTED_SPLINK_MAJOR + 1}"
    )

from splink import DuckDBAPI, Linker, SettingsCreator, block_on
from splink import comparison_library as cl

${readPart}
${idPart}

mapping = pd.read_csv("${ds.mappingPath}")
true_pairs = set()
for _, row in mapping.iterrows():
    true_pairs.add((str(row.iloc[0]).strip(), str(row.iloc[1]).strip()))

for frame in ${keyFrames}:
    value = (
        frame["${primary}"]
        .fillna("")
        .str.lower()
        .str.replace(r"[^a-z0-9\\u4e00-\\u9fff ]", " ", regex=True)
    )
    frame["bk_prefix"] = value.str[:4]
    frame["bk_first"] = value.str.split().str[0].fillna("").str[:6]
    frame["bk_last"] = value.str.split().str[-1].fillna("").str[:6]

prior = ${priorExpr}

${settingsBlock}

linker.training.estimate_u_using_random_sampling(1e6, seed=${seed})
linker.training.estimate_parameters_using_expectation_maximisation(block_on("bk_prefix"))

# One predict at the floor of the score range: the caller sweeps this
# distribution itself, so predicting once per threshold would repeat the same
# work eleven times and time the repeat.
start = time.time()
predictions = linker.inference.predict(threshold_match_probability=${COMPETITOR_FLOOR})
elapsed = time.time() - start

${scoreBlock}

print(json.dumps({
    "dataset": "${ds.name}",
    "records": ${recordsExpr},
    "trueMatches": len(true_pairs),
    "pairs": scored,
    "timeSec": round(elapsed, 3),
    "tool": "splink",
}))
`.trim();
}

/**
 * Generate a self-contained Python script for GoldenMatch benchmarking.
 *
 * GoldenMatch 3.x exposes `dedupe_df` over Polars frames and returns scored
 * pairs as row-index triples. The published accuracy claim (DBLP-ACM 0.964) is
 * for the **zero-config weighted controller** path, where GoldenMatch profiles
 * the frame, builds a weighted matchkey and a blocking key itself; the earlier
 * bridge that passed `fuzzy={"title": 0.5}` measured a single-field
 * configuration instead and read 0.9332. Both arms ship every scored pair, so
 * the caller still owns the operating point.
 *
 * `dedupe_df` clusters one table. For a linkage dataset that table is the two
 * sides concatenated on their shared non-id columns and only cross-side pairs
 * are scored; for a dedupe dataset the table is the single list with its `id`
 * column removed, and every pair is scored. The `id` column is withheld from
 * the controller: an identifier is a unique key, not a match field.
 */
export function generateGoldenMatchScript(ds: DatasetConfig): string {
  const dedupe = ds.mode === 'dedupe';
  const renamePart = ds.renameColumns
    ? Object.entries(ds.renameColumns)
        .map(([k, v]) => `right_df = right_df.rename({"${k}": "${v}"})`)
        .join('; ')
    : 'pass';
  const readPart = dedupe
    ? `dedupe_df = pl.read_csv("${ds.leftPath}", encoding="${ds.encoding}", infer_schema_length=0)`
    : `left_df = pl.read_csv("${ds.leftPath}", encoding="${ds.encoding}", infer_schema_length=0)
right_df = pl.read_csv("${ds.rightPath}", encoding="${ds.encoding}", infer_schema_length=0)
${renamePart}`;
  const idAndFrame = dedupe
    ? `ids = [str(value).strip() for value in dedupe_df["id"].to_list()]
n_left = None
combined = dedupe_df.select([c for c in dedupe_df.columns if c != "id"]).fill_null("")`
    : `ids = [str(value).strip() for value in left_df["id"].to_list()]
ids += [str(value).strip() for value in right_df["id"].to_list()]
n_left = left_df.height
shared = [c for c in left_df.columns if c in right_df.columns and c != "id"]
combined = pl.concat([
    left_df.select(shared).fill_null(""),
    right_df.select(shared).fill_null(""),
])`;
  const collectBlock = dedupe
    ? `scored = []
for pair in result_obj.scored_pairs or []:
    a, b = int(pair[0]), int(pair[1])
    scored.append([ids[a], ids[b], float(pair[2])])`
    : `scored = []
for pair in result_obj.scored_pairs or []:
    left_idx, right_idx = int(pair[0]), int(pair[1])
    if (left_idx < n_left) == (right_idx < n_left):
        continue  # same-side pair: linkage ground truth only covers cross pairs
    a, b = (left_idx, right_idx) if left_idx < n_left else (right_idx, left_idx)
    scored.append([ids[a], ids[b], float(pair[2])])`;

  return `
import csv, json, time
import goldenmatch as gm
import polars as pl

_major = int(str(gm.__version__).split(".")[0])
if _major != ${SUPPORTED_GOLDENMATCH_MAJOR}:
    raise SystemExit(
        f"goldenmatch {gm.__version__} is not supported by this benchmark; "
        f"install goldenmatch>=${SUPPORTED_GOLDENMATCH_MAJOR},<${SUPPORTED_GOLDENMATCH_MAJOR + 1}"
    )

${readPart}

true_pairs = set()
with open("${ds.mappingPath}", newline="", encoding="${ds.encoding}") as handle:
    reader = csv.reader(handle)
    next(reader, None)  # header row is "idLeft,idRight"
    for row in reader:
        if len(row) >= 2:
            true_pairs.add((row[0].strip(), row[1].strip()))

${idAndFrame}

# One call: zero-config weighted controller. dedupe_df profiles the frame,
# builds a weighted matchkey and blocking key, returns every scored pair; the
# caller owns the operating point instead of inheriting GoldenMatch's cut.
start = time.time()
result_obj = gm.dedupe_df(combined)
elapsed = time.time() - start

${collectBlock}

print(json.dumps({
    "dataset": "${ds.name}",
    "records": len(ids),
    "trueMatches": len(true_pairs),
    "pairs": scored,
    "timeSec": round(elapsed, 3),
    "tool": "goldenmatch",
}))
`.trim();
}
