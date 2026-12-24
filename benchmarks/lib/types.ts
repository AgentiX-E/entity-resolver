/**
 * Core types for the unified entity-resolution benchmark system.
 *
 * All types are JSON-serializable so results can be written directly
 * to disk and consumed by the HTML reporter or CI pipeline.
 */

/** A single scored match pair produced by any ER engine. */
export interface MatchPair {
  leftId: number;
  rightId: number;
  score: number;
  probability?: number;
  /**
   * Posterior log-odds in bits, when the engine exposes it.
   *
   * Probabilities saturate at 1 once the evidence passes ~53 bits, which
   * collapses strong pairs onto a single value. Ranking on the weight keeps
   * the ordering intact, so the operating-point search prefers it.
   */
  weight?: number;
}

/** Classification metrics for a single benchmark run. */
export interface ClassificationMetrics {
  precision: number;
  recall: number;
  f1: number;
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  predictedPairs: number;
  truePairs: number;
}

/** Aggregated metrics across N repeated runs. */
export interface AggregatedMetrics extends ClassificationMetrics {
  /** Standard deviation of F1 across runs. */
  f1StdDev: number;
  /** Standard deviation of precision across runs. */
  precisionStdDev: number;
  /** Standard deviation of recall across runs. */
  recallStdDev: number;
  /** Number of repeated runs. */
  runs: number;
  /** Per-run F1 values for statistical tests. */
  f1Values: number[];
}

/** Timing statistics across repeated runs. */
export interface TimingStats {
  meanMs: number;
  stdDevMs: number;
  minMs: number;
  maxMs: number;
  runs: number;
  perRunMs: number[];
}

/** Comparison/scoring profile used to drive an external competitor fairly. */
export interface CompetitorProfile {
  /** Field the blocking keys are derived from. */
  primary: string;
  /** Fields to compare and the comparison type applied to each. */
  compare: readonly { field: string; kind: 'jaroWinkler' | 'exact' }[];
}

/** Dataset descriptor with standard metadata. */
export interface DatasetConfig {
  /** Unique identifier (e.g., "DBLP-ACM"). */
  name: string;
  /** "dedupe" | "linkage" */
  mode: 'dedupe' | 'linkage';
  /** Total record count (left + right for linkage). */
  recordCount: number;
  /** Number of true matching pairs in ground truth. */
  trueMatchCount: number;
  /** Source (e.g., "Leipzig Group", "FEBRL synthetic"). */
  source: string;
  /** File path to left-side CSV (or single CSV for dedupe). */
  leftPath: string;
  /** File path to right-side CSV (null for dedupe). */
  rightPath: string | null;
  /** File path to perfect mapping CSV. */
  mappingPath: string;
  /** CSV encoding for pandas loading. */
  encoding: string;
  /** Column renames for right-side CSV (e.g., {name: "title"}). */
  renameColumns?: Record<string, string>;
  /**
   * Optional CSV listing the labelled pair universe (`id_left,id_right,label`).
   *
   * Pair-wise benchmarks such as WDC Products publish a fixed set of labelled
   * pairs rather than a perfect mapping over two complete tables. Scoring every
   * candidate the blocker emits would count unlabelled pairs as negatives, so
   * when this file is present both the pipeline and the competitors are scored
   * only on the labelled universe, with the positives as ground truth.
   */
  labeledPairsPath?: string;
  /**
   * Optional CSV assigning each record to a ground-truth cluster (`id,cluster`).
   *
   * Multi-class (clustering) benchmarks label every record rather than a fixed
   * list of pairs, so the pairwise ground truth is the set of all within-cluster
   * record pairs. When present, the suite builds that truth from the labels
   * instead of the mapping file.
   */
  clusterLabelsPath?: string;
  /** Wall-clock ceiling for a competitor process on this dataset, in ms. */
  competitorTimeoutMs?: number;
  /** Fields a competitor should compare, so every tool sees the same signal. */
  competitorFields: CompetitorProfile;
}

/** Result for a single tool on a single dataset. */
/** Best B-cubed clustering reached by a tool's own score ranking. */
export interface ClusterSummary {
  /** B-cubed F1 at the ranking's best cut under connected-components closure. */
  readonly bCubedBest: number;
  readonly precision: number;
  readonly recall: number;
  /** Score threshold at the best B-cubed point (log-odds bits when available). */
  readonly threshold: number;
}

export interface DatasetResult {
  dataset: string;
  mode: string;
  tool: string;
  recordCount: number;
  trueMatchCount: number;
  metrics: AggregatedMetrics;
  timing: TimingStats;
  /** Present for record-labelled datasets, measured on the same protocol for every tool. */
  clusterMetrics?: ClusterSummary;
  /** Total candidate pairs produced. */
  candidatePairs: number;
  /** Configuration fingerprint for reproducibility. */
  configFingerprint: string;
  /** Version of the tool. */
  toolVersion: string;
}

/** Top-level benchmark report. */
export interface BenchmarkReport {
  timestamp: string;
  entityResolverVersion: string;
  competitorVersions: Record<string, string>;
  results: DatasetResult[];
  comparisonMatrix: ComparisonMatrix;
}

/** Head-to-head comparison across all tools for all datasets. */
export interface ComparisonMatrix {
  datasets: string[];
  tools: string[];
  /** rows[dataset][tool] = { f1, precision, recall, timeMeanMs } */
  rows: Record<string, Record<string, ComparisonCell>>;
}

export interface ComparisonCell {
  f1: number;
  f1StdDev: number;
  precision: number;
  recall: number;
  timeMeanMs: number;
}
