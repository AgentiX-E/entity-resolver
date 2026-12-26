// Conditional-dependence extension for the Fellegi-Sunter model.
//
// Fellegi-Sunter assumes the comparisons are independent given match status:
// m(γ) = Π_f m_f(γ_f) and u(γ) = Π_f u_f(γ_f). That fails wherever two
// comparisons carry the same evidence — two scorers reading one field, or
// coupled fields such as a city and its county. The delivered extension is a
// pairwise log-linear contrast fitted once, after EM, from the final
// posteriors (see Schürle 2005; Daggy et al. 2024 for log-linear interaction
// terms in record linkage):
//
//   δ_ab(x, y) = log2[ m_ab(x, y) / (m_a(x) m_b(y)) ]
//              − log2[ u_ab(x, y) / (u_a(x) u_b(y)) ]
//
// and the score becomes the additive FS log-odds plus Σ δ_ab over the coupled
// pairs. m_ab is the posterior-weighted empirical joint on the candidate pairs
// and u_ab the joint on the unblocked chance sample (or the anti-weighted
// candidate joint when the caller has no chance sample). Each side's
// association ratio (joint / independent product) is shrunk toward 1 as
// `(ratio + priorStrength) / (1 + priorStrength)`, so a cell with no
// observation lands at log2(priorStrength / (1 + priorStrength)) on both
// sides instead of producing an extreme contrast; under conditional
// independence δ estimates 0 and the score reduces to the FS weight. For two
// coupled comparisons the correction reproduces the exact joint; for three or
// more it is the pairwise log-linear (composite) contrast.
//
// The correction is an additive adjustment in log2 bits, so it composes with
// term-frequency scoring and with SQL pushdown exactly like a field weight. It
// is opt-in (`conditionalDependence` on the pipeline configs): measured on the
// published boards it is neutral on product titles and bars and negative on
// DBLP-ACM, so the default configuration leaves it off.

import { ValidationError } from '../errors/hierarchy.js';

/**
 * Log-linear interaction correction for one coupled comparison pair.
 *
 * `fieldA` and `fieldB` are comparison keys (`ComparisonSpec.name ?? field`)
 * with `fieldA < fieldB` in lexicographic order. `weights` maps
 * `levelA -> levelB -> δ` in log2 bits; cells absent from the table (or
 * pruned below `minWeightBits`) contribute zero.
 */
export interface FieldPairInteraction {
  readonly fieldA: string;
  readonly fieldB: string;
  readonly weights: ReadonlyMap<string, ReadonlyMap<string, number>>;
}

/** Options for the conditional-dependence extension. */
export interface ConditionalDependenceOptions {
  /**
   * Comparison-key pairs to couple; default every pair of comparisons.
   *
   * Restrict the list when a model has many comparisons and only a few are
   * suspected of conditional dependence; each pair adds |A| × |B| parameters.
   */
  readonly pairs?: readonly (readonly [string, string])[];
  /**
   * Shrinkage strength toward independence for each cell's association ratio:
   * the estimated ratio is `(observedRatio + priorStrength) / (1 + priorStrength)`.
   * A larger value pulls every contrast closer to zero regardless of the
   * sample size. Default 10. Must be positive and finite.
   */
  readonly priorStrength?: number;
  /**
   * Drop interaction cells whose absolute weight is below this many bits.
   * Default 0 (keep every non-zero contrast).
   */
  readonly minWeightBits?: number;
}

/** Enable flag or explicit options for the extension. */
export type ConditionalDependenceOption = boolean | ConditionalDependenceOptions;

/** Default Dirichlet pseudo-pair strength toward independence. */
export const DEFAULT_INTERACTION_PRIOR_STRENGTH = 10;

/** Normalised options with defaults filled in. */
export interface ResolvedConditionalDependence {
  readonly pairs?: readonly (readonly [string, string])[];
  readonly priorStrength: number;
  readonly minWeightBits: number;
}

/**
 * Resolve a conditional-dependence option into its validated form.
 *
 * `undefined` and `false` disable the extension; `true` enables every pair
 * with the default shrinkage. Throws {@link ValidationError} for a
 * non-positive shrinkage or malformed pair list, so a typo cannot silently
 * produce an uncorrected model.
 */
export function resolveConditionalDependenceOption(
  option: ConditionalDependenceOption | undefined,
): ResolvedConditionalDependence | undefined {
  if (option === undefined || option === false) return undefined;
  if (option === true) {
    return { priorStrength: DEFAULT_INTERACTION_PRIOR_STRENGTH, minWeightBits: 0 };
  }

  const priorStrength = option.priorStrength ?? DEFAULT_INTERACTION_PRIOR_STRENGTH;
  if (!Number.isFinite(priorStrength) || priorStrength <= 0) {
    throw new ValidationError(
      `conditionalDependence.priorStrength must be a positive finite number, got ${String(priorStrength)}`,
    );
  }
  const minWeightBits = option.minWeightBits ?? 0;
  if (!Number.isFinite(minWeightBits) || minWeightBits < 0) {
    throw new ValidationError(
      `conditionalDependence.minWeightBits must be a non-negative finite number, got ${String(minWeightBits)}`,
    );
  }

  let pairs: readonly (readonly [string, string])[] | undefined;
  if (option.pairs !== undefined) {
    if (!Array.isArray(option.pairs)) {
      throw new ValidationError(
        'conditionalDependence.pairs must be an array of [fieldA, fieldB] pairs',
      );
    }
    const seen = new Set<string>();
    const normalized: (readonly [string, string])[] = [];
    for (const pair of option.pairs) {
      if (
        !Array.isArray(pair) ||
        pair.length !== 2 ||
        typeof pair[0] !== 'string' ||
        typeof pair[1] !== 'string' ||
        pair[0].trim() === '' ||
        pair[1].trim() === '' ||
        pair[0] === pair[1]
      ) {
        throw new ValidationError(
          'conditionalDependence.pairs entries must be two distinct non-empty comparison keys',
        );
      }
      const canonical: readonly [string, string] =
        pair[0] < pair[1] ? [pair[0], pair[1]] : [pair[1], pair[0]];
      const key = `${canonical[0]}\u0000${canonical[1]}`;
      if (!seen.has(key)) {
        seen.add(key);
        normalized.push(canonical);
      }
    }
    pairs = normalized;
  }

  return {
    ...(pairs === undefined ? {} : { pairs }),
    priorStrength,
    minWeightBits,
  };
}

/** Input for {@link estimateConditionalInteractions}. */
export interface ConditionalDependenceEstimateInput {
  /** Comparison identity per position, aligned with each row. */
  readonly keys: readonly string[];
  /** Label rows from the candidate set, one row per pair. */
  readonly candidateRows: readonly (readonly string[])[];
  /** Final match posterior of each candidate pair (same length as rows). */
  readonly posteriors: readonly number[];
  /**
   * Label rows drawn without blocking (the chance sample). When present the
   * non-match joint comes from these rows with unit weight; otherwise it is
   * the anti-weighted candidate joint `1 − posterior`.
   */
  readonly chanceRows?: readonly (readonly string[])[];
  /** Full level vocabulary per comparison, when the caller owns the specs. */
  readonly categories?: readonly (readonly string[])[];
  /** Enabling option or explicit configuration. */
  readonly option?: ConditionalDependenceOption;
}

interface PairAxis {
  readonly posA: number;
  readonly posB: number;
  readonly fieldA: string;
  readonly fieldB: string;
}

interface CellStats {
  readonly sizeA: number;
  readonly sizeB: number;
  readonly total: number;
  readonly marginA: Float64Array;
  readonly marginB: Float64Array;
  readonly joint: Float64Array;
}

/**
 * Estimate pairwise log-linear interactions from level labels.
 *
 * Returns one table per coupled pair that has at least one cell above
 * `minWeightBits`, ordered by pair; empty when the option is disabled or
 * there is fewer than two comparisons. The computation is linear in
 * pairs × rows and allocates only per-category count arrays.
 */
export function estimateConditionalInteractions(
  input: ConditionalDependenceEstimateInput,
): readonly FieldPairInteraction[] {
  const resolved = resolveConditionalDependenceOption(input.option);
  if (resolved === undefined) return [];
  const { keys, candidateRows, posteriors, chanceRows, categories } = input;
  if (keys.length < 2 || candidateRows.length === 0) return [];

  const seenKeys = new Set<string>();
  for (const key of keys) {
    if (seenKeys.has(key)) {
      throw new ValidationError(
        `conditionalDependence requires distinct comparison keys, got duplicate "${key}"`,
      );
    }
    seenKeys.add(key);
  }

  const axes = resolveAxes(keys, resolved.pairs);

  // Category vocabulary per position: the caller's full list (so Laplace
  // smoothing knows unseen levels) extended with anything the rows carry.
  const observed = keys.map(() => new Set<string>());
  for (const row of candidateRows) {
    for (let p = 0; p < keys.length; p++) {
      const label = row[p];
      if (label !== undefined) observed[p]!.add(label);
    }
  }
  if (chanceRows !== undefined) {
    for (const row of chanceRows) {
      for (let p = 0; p < keys.length; p++) {
        const label = row[p];
        if (label !== undefined) observed[p]!.add(label);
      }
    }
  }
  const labelVocab = keys.map((_, p) => {
    const merged: string[] = [];
    const seen = new Set<string>();
    for (const label of categories?.[p] ?? []) {
      if (!seen.has(label)) {
        seen.add(label);
        merged.push(label);
      }
    }
    for (const label of observed[p]!) {
      if (!seen.has(label)) {
        seen.add(label);
        merged.push(label);
      }
    }
    return merged;
  });
  const labelIndex = labelVocab.map((labels) => new Map(labels.map((label, i) => [label, i])));

  const matchWeights = new Float64Array(candidateRows.length);
  const nonMatchWeights =
    chanceRows === undefined ? new Float64Array(candidateRows.length) : undefined;
  for (let i = 0; i < candidateRows.length; i++) {
    const posterior = Number.isFinite(posteriors[i]) ? Math.max(0, posteriors[i]!) : 0;
    matchWeights[i] = posterior;
    if (nonMatchWeights !== undefined) {
      nonMatchWeights[i] = Number.isFinite(posteriors[i]) ? Math.max(0, 1 - posterior) : 1;
    }
  }
  const nonMatchRows = chanceRows ?? candidateRows;

  const tables: FieldPairInteraction[] = [];
  for (const axis of axes) {
    const vocabA = labelVocab[axis.posA]!;
    const vocabB = labelVocab[axis.posB]!;
    const idxA = labelIndex[axis.posA]!;
    const idxB = labelIndex[axis.posB]!;
    const match = sampleCells(
      candidateRows,
      matchWeights,
      axis.posA,
      axis.posB,
      idxA,
      idxB,
      vocabA.length,
      vocabB.length,
    );
    const chance = sampleCells(
      nonMatchRows,
      chanceRows === undefined ? nonMatchWeights : undefined,
      axis.posA,
      axis.posB,
      idxA,
      idxB,
      vocabA.length,
      vocabB.length,
    );
    const logRelMatch = logRelativeJoint(match, resolved.priorStrength);
    const logRelChance = logRelativeJoint(chance, resolved.priorStrength);

    const weights = new Map<string, Map<string, number>>();
    for (let x = 0; x < vocabA.length; x++) {
      const levelA = vocabA[x]!;
      let row: Map<string, number> | undefined;
      for (let y = 0; y < vocabB.length; y++) {
        const delta = logRelMatch[x * vocabB.length + y]! - logRelChance[x * vocabB.length + y]!;
        if (!Number.isFinite(delta) || delta === 0 || Math.abs(delta) < resolved.minWeightBits)
          continue;
        if (row === undefined) {
          row = new Map();
          weights.set(levelA, row);
        }
        row.set(vocabB[y]!, delta);
      }
    }
    if (weights.size > 0) {
      tables.push({
        fieldA: axis.fieldA,
        fieldB: axis.fieldB,
        weights,
      });
    }
  }
  return tables;
}

function resolveAxes(
  keys: readonly string[],
  requested: readonly (readonly [string, string])[] | undefined,
): PairAxis[] {
  const position = new Map(keys.map((key, i) => [key, i]));
  const buildAxis = (keyA: string, keyB: string): PairAxis => {
    const posA = position.get(keyA);
    const posB = position.get(keyB);
    if (posA === undefined || posB === undefined) {
      const unknown = posA === undefined ? keyA : keyB;
      throw new ValidationError(
        `conditionalDependence pair references unknown comparison "${unknown}"`,
      );
    }
    if (keyA < keyB) {
      return { posA, posB, fieldA: keyA, fieldB: keyB };
    }
    return { posA: posB, posB: posA, fieldA: keyB, fieldB: keyA };
  };

  if (requested !== undefined) {
    return requested.map(([keyA, keyB]) => buildAxis(keyA, keyB));
  }
  const all: PairAxis[] = [];
  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      all.push(buildAxis(keys[i]!, keys[j]!));
    }
  }
  return all;
}

/** Accumulate one weighted sample's marginals and joint for a pair axis. */
function sampleCells(
  rows: readonly (readonly string[])[],
  weights: Float64Array | undefined,
  posA: number,
  posB: number,
  idxA: ReadonlyMap<string, number>,
  idxB: ReadonlyMap<string, number>,
  sizeA: number,
  sizeB: number,
): CellStats {
  const marginA = new Float64Array(sizeA);
  const marginB = new Float64Array(sizeB);
  const joint = new Float64Array(sizeA * sizeB);
  let total = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    const labelA = row[posA];
    const labelB = row[posB];
    if (labelA === undefined || labelB === undefined) continue;
    // The vocabulary is the union of every label the samples carry, so both
    // indices exist by construction.
    const a = idxA.get(labelA)!;
    const b = idxB.get(labelB)!;
    const weight = weights === undefined ? 1 : weights[i]!;
    if (weight <= 0) continue;
    total += weight;
    marginA[a] = marginA[a]! + weight;
    marginB[b] = marginB[b]! + weight;
    joint[a * sizeB + b] = joint[a * sizeB + b]! + weight;
  }
  return { sizeA, sizeB, total, marginA, marginB, joint };
}

/**
 * log2 of the shrunken association ratio for every cell of a pair sample.
 *
 * The empirical ratio is `joint × total / (rowTotal × colTotal)`, equal to 1
 * under independence. Shrinking on this ratio,
 * `(ratio + priorStrength) / (1 + priorStrength)`, makes the strength a pure
 * dimensionless pull toward 0 bits: an unobserved cell gives the same
 * `priorStrength / (1 + priorStrength)` under the match sample and the chance
 * sample and cancels in their difference, whereas a sample-size-based
 * pseudo-count would turn the smaller sample into a systematic positive
 * correction. A cell whose independence expectation is zero has ratio 1 and
 * contributes 0 bits; an empty sample returns all zeros.
 */
function logRelativeJoint(stats: CellStats, priorStrength: number): Float64Array {
  const { sizeA, sizeB, total, marginA, marginB, joint } = stats;
  const out = new Float64Array(sizeA * sizeB);
  if (total <= 0) return out;
  for (let x = 0; x < sizeA; x++) {
    for (let y = 0; y < sizeB; y++) {
      const expected = (marginA[x]! * marginB[y]!) / total;
      const ratio = expected > 0 ? joint[x * sizeB + y]! / expected : 1;
      out[x * sizeB + y] = Math.log2((ratio + priorStrength) / (1 + priorStrength));
    }
  }
  return out;
}

/**
 * Sum the interaction weights for one pair's levels.
 *
 * `levels` maps comparison key → observed level label. A missing table or
 * absent field/level contributes zero, matching the additive FS weight path
 * for a comparison the pair did not observe.
 */
export function interactionWeightAt(
  interactions: readonly FieldPairInteraction[] | undefined,
  levels: ReadonlyMap<string, string>,
): number {
  if (interactions === undefined || interactions.length === 0) return 0;
  let total = 0;
  for (const table of interactions) {
    const levelA = levels.get(table.fieldA);
    const levelB = levels.get(table.fieldB);
    if (levelA === undefined || levelB === undefined) continue;
    total += table.weights.get(levelA)?.get(levelB) ?? 0;
  }
  return total;
}
