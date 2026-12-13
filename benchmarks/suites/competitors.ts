/**
 * Competitor benchmark bridge — compares entity-resolver against
 * Splink (Python) and GoldenMatch (Python) on standard ER datasets.
 *
 * Each competitor is invoked via Python subprocess with identical
 * preprocessing and ground truth to ensure fair comparison.
 *
 * Two rules keep this comparison honest:
 *  1. Competitor APIs are pinned. A benchmark is only reproducible when the
 *     library version is fixed, so the generated script refuses to run against
 *     a major version whose API it was not written for.
 *  2. A failed competitor run is reported as missing, never as zero. Emitting
 *     F1=0 for an import error would read as "we beat Splink 0.000" and turn a
 *     broken harness into a fake win.
 */
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatasetResult, AggregatedMetrics, TimingStats } from '../lib/types.js';
import { STANDARD_DATASETS } from '../configs/standard.js';

/** Splink major version {@link generateSplinkScript} targets. */
export const SUPPORTED_SPLINK_MAJOR = 4;
/** GoldenMatch major version {@link generateGoldenMatchScript} targets. */
export const SUPPORTED_GOLDENMATCH_MAJOR = 3;

interface CompetitorResult {
  dataset: string;
  records: number;
  trueMatches: number;
  precision: number;
  recall: number;
  f1: number;
  timeSec: number;
  pairs: number;
  /** Cutoff that produced these numbers (competitors pick their best). */
  threshold: number;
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
function runPythonScript(script: string, tag: string): string {
  const path = join(tmpdir(), `er-bench-${tag}.py`);
  writeFileSync(path, script, 'utf-8');
  return execSync(`python3 "${path}"`, {
    encoding: 'utf-8',
    maxBuffer: 50 * 1024 * 1024,
    timeout: 300_000,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

/** Run one competitor over every standard dataset, skipping failed runs. */
function runCompetitorSuites(
  tool: string,
  generate: (ds: (typeof STANDARD_DATASETS)[number]) => string,
): CompetitorResult[] {
  const results: CompetitorResult[] = [];
  const skipped: string[] = [];

  for (const ds of STANDARD_DATASETS) {
    console.log(`  ${ds.name}...`);
    try {
      const parsed = JSON.parse(
        runPythonScript(generate(ds), `${tool}-${ds.name}`),
      ) as CompetitorResult;
      results.push(parsed);
      console.log(
        `    F1=${parsed.f1.toFixed(4)} P=${parsed.precision.toFixed(4)} R=${parsed.recall.toFixed(4)}`,
      );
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

/**
 * Run Splink benchmarks on all standard datasets.
 * Returns results in DatasetResult format compatible with the report.
 */
export function runSplinkBenchmarks(): DatasetResult[] {
  console.log('\n=== Splink 4.x Benchmarks ===');
  return toDatasetResults(
    runCompetitorSuites('splink', generateSplinkScript),
    'splink',
    getSplinkVersion(),
  );
}

/**
 * Run GoldenMatch benchmarks on all standard datasets.
 * Uses the zero-config controller for fair comparison.
 */
export function runGoldenMatchBenchmarks(): DatasetResult[] {
  console.log('\n=== GoldenMatch 3.x Benchmarks (zero-config) ===');
  return toDatasetResults(
    runCompetitorSuites('goldenmatch', generateGoldenMatchScript),
    'goldenmatch',
    getGoldenMatchVersion(),
  );
}

/** Convert competitor raw results to standard DatasetResult format. */
function toDatasetResults(raw: CompetitorResult[], tool: string, version: string): DatasetResult[] {
  return raw.map((r) => {
    const singleMetrics: AggregatedMetrics = {
      precision: r.precision,
      recall: r.recall,
      f1: r.f1,
      truePositives: 0,
      falsePositives: 0,
      falseNegatives: 0,
      predictedPairs: r.pairs,
      truePairs: r.trueMatches,
      f1StdDev: 0,
      precisionStdDev: 0,
      recallStdDev: 0,
      runs: 1,
      f1Values: [r.f1],
    };

    const singleTiming: TimingStats = {
      meanMs: Math.round(r.timeSec * 1000),
      stdDevMs: 0,
      minMs: Math.round(r.timeSec * 1000),
      maxMs: Math.round(r.timeSec * 1000),
      runs: 1,
      perRunMs: [Math.round(r.timeSec * 1000)],
    };

    return {
      dataset: r.dataset,
      mode: 'linkage',
      tool,
      recordCount: r.records,
      trueMatchCount: r.trueMatches,
      metrics: singleMetrics,
      timing: singleTiming,
      candidatePairs: r.pairs,
      configFingerprint: `${tool}-shared-fields-oracle-threshold@${r.threshold}`,
      toolVersion: version,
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
 * Thresholds a competitor may pick from.
 *
 * Competitors are granted an oracle threshold sweep — each is scored at the
 * cutoff that maximises F1 on the ground truth — while entity-resolver runs at
 * its own fixed default cutoff. The asymmetry is deliberate: it hands the
 * competitor the best number it can produce, so a loss cannot be blamed on
 * cutoff choice.
 */
export const COMPETITOR_THRESHOLDS = [
  0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95,
] as const;

/** Shared Python helpers: metric scoring and the oracle threshold sweep. */
function pythonPrelude(thresholds: readonly number[]): string {
  return `
THRESHOLDS = [${thresholds.join(', ')}]


def score_pairs(pred_pairs, true_pairs):
    tp = len(pred_pairs & true_pairs)
    precision = tp / len(pred_pairs) if pred_pairs else 0.0
    recall = tp / len(true_pairs) if true_pairs else 0.0
    total = precision + recall
    f1 = 2 * precision * recall / total if total > 0 else 0.0
    return precision, recall, f1


def best_over_thresholds(run):
    best = None
    for cutoff in THRESHOLDS:
        pred_pairs, elapsed = run(cutoff)
        precision, recall, f1 = score_pairs(pred_pairs, true_pairs)
        row = {
            "threshold": cutoff,
            "precision": precision,
            "recall": recall,
            "f1": f1,
            "pairs": len(pred_pairs),
            "timeSec": elapsed,
        }
        if best is None or f1 > best["f1"]:
            best = row
    return best
`.trim();
}

/**
 * Generate a self-contained Python script for Splink benchmarking.
 *
 * Splink cannot estimate m/u parameters for a comparison that also appears in a
 * blocking rule, so blocking runs on derived keys and the compared fields stay
 * out of it. Blocking on the compared field made EM fail, which left the
 * weights empty and produced invalid SQL.
 */
export function generateSplinkScript(ds: (typeof STANDARD_DATASETS)[number]): string {
  const { primary, compare } = ds.competitorFields;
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

left_df = pd.read_csv("${ds.leftPath}", encoding="${ds.encoding}", dtype=str).fillna("")
right_df = pd.read_csv("${ds.rightPath}", encoding="${ds.encoding}", dtype=str).fillna("")
${renamePart}

mapping = pd.read_csv("${ds.mappingPath}")
true_pairs = set()
for _, row in mapping.iterrows():
    true_pairs.add((str(row.iloc[0]).strip(), str(row.iloc[1]).strip()))

left_df["unique_id"] = [str(i) for i in range(len(left_df))]
right_df["unique_id"] = [str(i) for i in range(len(left_df), len(left_df) + len(right_df))]

for frame in (left_df, right_df):
    value = (
        frame["${primary}"]
        .fillna("")
        .str.lower()
        .str.replace(r"[^a-z0-9 ]", " ", regex=True)
    )
    frame["bk_prefix"] = value.str[:4]
    frame["bk_first"] = value.str.split().str[0].fillna("").str[:6]
    frame["bk_last"] = value.str.split().str[-1].fillna("").str[:6]

prior = len(true_pairs) / float(len(left_df) * len(right_df))

settings = SettingsCreator(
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

linker = Linker(
    input_table_or_tables=[left_df, right_df],
    settings=settings,
    db_api=DuckDBAPI(),
    input_table_aliases=["__l", "__r"],
)

linker.training.estimate_u_using_random_sampling(1e6)
linker.training.estimate_parameters_using_expectation_maximisation(block_on("bk_prefix"))

left_ids = [str(value).strip() for value in left_df["id"].tolist()]
right_ids = [str(value).strip() for value in right_df["id"].tolist()]


def pairs_at(cutoff):
    start = time.time()
    predictions = linker.inference.predict(threshold_match_probability=cutoff)
    elapsed = time.time() - start
    pred_pairs = set()
    for row in predictions.as_record_dict():
        left_idx = int(row["unique_id_l"])
        right_idx = int(row["unique_id_r"]) - len(left_ids)
        if 0 <= left_idx < len(left_ids) and 0 <= right_idx < len(right_ids):
            pred_pairs.add((left_ids[left_idx], right_ids[right_idx]))
    return pred_pairs, elapsed


${pythonPrelude(COMPETITOR_THRESHOLDS)}

best = best_over_thresholds(pairs_at)
result = {
    "dataset": "${ds.name}",
    "records": len(left_ids) + len(right_ids),
    "trueMatches": len(true_pairs),
    "precision": round(best["precision"], 4),
    "recall": round(best["recall"], 4),
    "f1": round(best["f1"], 4),
    "timeSec": round(best["timeSec"], 3),
    "pairs": best["pairs"],
    "threshold": best["threshold"],
    "tool": "splink",
}
print(json.dumps(result))
`.trim();
}

/**
 * Generate a self-contained Python script for GoldenMatch benchmarking.
 *
 * GoldenMatch 3.x exposes `dedupe_df` over Polars frames and returns scored
 * pairs as row-index triples. The `ResolutionSpec`/`resolve` API that an
 * earlier version of this harness imported does not exist in the published
 * package, so every run failed at import and the report recorded a fabricated
 * F1 of 0.
 */
export function generateGoldenMatchScript(ds: (typeof STANDARD_DATASETS)[number]): string {
  const { primary } = ds.competitorFields;
  const renamePart = ds.renameColumns
    ? Object.entries(ds.renameColumns)
        .map(([k, v]) => `right_df = right_df.rename({"${k}": "${v}"})`)
        .join('; ')
    : 'pass';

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

left_df = pl.read_csv("${ds.leftPath}", encoding="${ds.encoding}", infer_schema_length=0)
right_df = pl.read_csv("${ds.rightPath}", encoding="${ds.encoding}", infer_schema_length=0)
${renamePart}

true_pairs = set()
with open("${ds.mappingPath}", newline="", encoding="${ds.encoding}") as handle:
    reader = csv.reader(handle)
    next(reader, None)  # header row is "idLeft,idRight"
    for row in reader:
        if len(row) >= 2:
            true_pairs.add((row[0].strip(), row[1].strip()))

ids = [str(value).strip() for value in left_df["id"].to_list()]
ids += [str(value).strip() for value in right_df["id"].to_list()]
n_left = left_df.height

combined = pl.concat([
    left_df.select(["${primary}"]).fill_null(""),
    right_df.select(["${primary}"]).fill_null(""),
])


def pairs_at(cutoff):
    # GoldenMatch decides its own operating point; the cutoff argument is
    # unused and the sweep runs at a single value so the reported numbers are
    # its native ones.
    start = time.time()
    result_obj = gm.dedupe_df(combined, fuzzy={"${primary}": 0.5})
    elapsed = time.time() - start
    pred_pairs = set()
    for pair in result_obj.scored_pairs or []:
        left_idx, right_idx = int(pair[0]), int(pair[1])
        if (left_idx < n_left) == (right_idx < n_left):
            continue  # same-side pair: linkage ground truth only covers cross pairs
        a, b = (left_idx, right_idx) if left_idx < n_left else (right_idx, left_idx)
        pred_pairs.add((ids[a], ids[b]))
    return pred_pairs, elapsed


${pythonPrelude([0])}

best = best_over_thresholds(pairs_at)
result = {
    "dataset": "${ds.name}",
    "records": len(ids),
    "trueMatches": len(true_pairs),
    "precision": round(best["precision"], 4),
    "recall": round(best["recall"], 4),
    "f1": round(best["f1"], 4),
    "timeSec": round(best["timeSec"], 3),
    "pairs": best["pairs"],
    "threshold": best["threshold"],
    "tool": "goldenmatch",
}
print(json.dumps(result))
`.trim();
}
