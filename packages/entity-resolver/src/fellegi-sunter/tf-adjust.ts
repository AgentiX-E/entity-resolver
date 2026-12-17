// Term Frequency Adjustment — reduces match weights for high-frequency values.
// Prevents false positives from common values (e.g., surname "Smith").

import { getFieldString } from '../types/core.js';

/**
 * Term frequency statistics for a single field-value pair.
 */
export interface TermFrequency {
  /** The field name. */
  readonly field: string;
  /** The value being analyzed. */
  readonly value: string;
  /** How many times this value appears in the dataset. */
  readonly frequency: number;
  /** Total number of records in the dataset. */
  readonly totalRecords: number;
  /** Frequency ratio: frequency / totalRecords. */
  readonly ratio: number;
}

/**
 * Build term frequency statistics for a set of records.
 */
export function buildTermFrequencies(
  records: readonly Record<string, unknown>[],
  fields: readonly string[],
): Map<string, TermFrequency[]> {
  const result = new Map<string, TermFrequency[]>();

  for (const field of fields) {
    const freqMap = new Map<string, number>();
    const totalRecords = records.length;

    for (const record of records) {
      const value = getFieldString(record, field).trim().toLowerCase();
      if (value === '') continue;
      freqMap.set(value, (freqMap.get(value) ?? 0) + 1);
    }

    const frequencies: TermFrequency[] = [];
    for (const [value, frequency] of freqMap) {
      frequencies.push({
        field,
        value,
        frequency,
        totalRecords,
        ratio: frequency / totalRecords,
      });
    }

    result.set(field, frequencies);
  }

  return result;
}

/**
 * Term-frequency adjustment factor (legacy log-ratio form).
 *
 * Retained as the live formula behind {@link adjustWeightByTF},
 * {@link TFAdjustmentLookup} and the SQL runner's TF path, so it is not
 * deprecated. For new weighting work prefer
 * `computeTFAdjustmentSplink` from `diagnostics.ts`, which adjusts the
 * u-probability instead of the weight and is therefore composable with
 * per-level weights (see I42).
 */
export function computeTFAdjustment(frequency: number, totalRecords: number): number {
  if (frequency <= 0 || totalRecords <= 1) return 1;
  if (frequency >= totalRecords) return 0.1;

  const logFreq = Math.log10(frequency);
  const logTotal = Math.log10(totalRecords);

  if (logTotal === 0) return 1;

  const rawAdjustment = 1 - logFreq / logTotal;
  return Math.max(0.1, rawAdjustment);
}

/**
 * Adjust a match weight by term frequency.
 *
 * adjustedWeight = weight * tfAdjustment
 *
 * This reduces the contribution of high-frequency values to the total match weight.
 */
export function adjustWeightByTF(weight: number, frequency: number, totalRecords: number): number {
  const adjustment = computeTFAdjustment(frequency, totalRecords);
  return weight * adjustment;
}

/**
 * Evidence correction, in bits, for two records agreeing on the same value.
 *
 * Under independence two records agree on a value by chance with probability
 * `df_left * df_right / N²`. Under a match they agree almost always. Comparing
 * that chance against the *field's own average* chance — rather than against 1
 * — is what makes the correction well scaled:
 *
 *   correction = log2( mean_df² / (df_left * df_right) )
 *
 * An average value earns nothing, a value seen twice as often as average on
 * both sides costs about two bits, and a unique pair on both sides earns about
 * two bits. The absolute form (`-log2(df_left * df_right / N²)`) was tried
 * first and measured: it earned roughly `2 * log2 N` bits — 22 on these
 * corpora — which swamped the level weights themselves and cost 0.16 F1 on
 * Abt-Buy by inventing confidence for exact name agreements.
 *
 * The left and right frequencies are read separately rather than as one pooled
 * count: a value that fills one catalogue but appears once in the other still
 * says something, and pooling would erase that.
 */
export function computeTermFrequencyCorrection(
  leftFrequency: number,
  rightFrequency: number,
  meanFrequency: number,
): number {
  if (meanFrequency <= 0) return 0;
  const left = Math.max(1, leftFrequency);
  const right = Math.max(1, rightFrequency);
  return Math.log2((meanFrequency * meanFrequency) / (left * right));
}

/**
 * Pre-computed TF adjustment lookup for batch processing.
 *
 * Both the legacy multiplicative factor and the raw document frequency are
 * kept. The weight-space correction reads the frequencies; the older factor is
 * retained because the streaming SQL path still applies it and callers depend
 * on the accessor.
 */
export class TFAdjustmentLookup {
  private readonly lookup: Map<string, number>;
  private readonly frequency: Map<string, number>;
  private readonly meanFrequencyByField: Map<string, number>;
  private readonly total: number;

  constructor(frequencies: Map<string, TermFrequency[]>) {
    this.lookup = new Map();
    this.frequency = new Map();
    this.meanFrequencyByField = new Map();
    let total = 0;
    for (const [field, freqList] of frequencies) {
      let occurrences = 0;
      for (const tf of freqList) {
        const key = `${tf.field}:${tf.value}`;
        const adjustment = computeTFAdjustment(tf.frequency, tf.totalRecords);
        this.lookup.set(key, adjustment);
        this.frequency.set(key, tf.frequency);
        occurrences += tf.frequency;
        total = Math.max(total, tf.totalRecords);
      }
      // Mean document frequency: the corpus' habit for this field. A field with
      // one distinct value has a mean of N; one where every value is unique has
      // a mean of 1.
      this.meanFrequencyByField.set(
        field,
        freqList.length === 0 ? 0 : occurrences / freqList.length,
      );
    }
    this.total = total;
  }

  /** Average document frequency for a field, or 0 when it was never profiled. */
  meanFrequency(field: string): number {
    return this.meanFrequencyByField.get(field) ?? 0;
  }

  /** Document frequency of a value, or 0 when the value never occurred. */
  getFrequency(field: string, value: unknown): number {
    const normalized = getFieldString({ _v: value }, '_v').trim().toLowerCase();
    if (normalized === '') return 0;
    return this.frequency.get(`${field}:${normalized}`) ?? 0;
  }

  /** Size of the corpus the frequencies were built over. */
  get totalRecords(): number {
    return this.total;
  }

  /**
   * Get the TF adjustment factor for a field-value pair.
   * Returns 1.0 (no adjustment) if the value is not in the lookup.
   */
  getAdjustment(field: string, value: unknown): number {
    const normalized = getFieldString({ _v: value }, '_v').trim().toLowerCase();
    if (normalized === '') return 1;
    return this.lookup.get(`${field}:${normalized}`) ?? 1;
  }
}
