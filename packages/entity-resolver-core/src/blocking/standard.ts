// Standard Blocking — Splink-style multi-rule blocking.
// Supports `block_on("first_name", "surname")` syntax with UNION of multiple rules.

import type { BlockingConfig, BlockingPass, BlockingResult } from './types.js';
import { applyBlockingTransforms, computeReductionRatio, parseCandidatePairs } from './types.js';
import { getFieldString } from '../types/core.js';
import { BlockingError } from '../errors/hierarchy.js';

/**
 * Hard ceiling on materialised candidate pairs.
 *
 * A degenerate blocking key — one value shared by most of the corpus — expands
 * to n²/2 pairs. V8 rejects a Set past 16.7M entries with `RangeError: Set
 * maximum size exceeded`, a message that says nothing about the cause. Failing
 * at a lower bound with the offending pass named turns an opaque crash into a
 * configuration error the caller can act on.
 */
export const MAX_CANDIDATE_PAIRS = 12_000_000;

/**
 * Standard blocking: groups records by blocking key and produces
 * all pairwise combinations within each group.
 *
 * Multiple passes are combined via UNION (a pair is included if
 * it matches ANY pass).
 */
export function standardBlocking(
  records: readonly Record<string, unknown>[],
  config: BlockingConfig,
): BlockingResult {
  const pairSet = new Set<string>();
  const totalRecords = records.length;

  const passes = config.passes ?? [
    {
      fields: config.fields ?? ['id'],
      transforms: config.transforms ?? ['strip', 'lowercase'],
    },
  ];

  let totalBlockCount = 0;

  for (const pass of passes) {
    // Group records by blocking key
    const blocks = new Map<string, number[]>();

    for (let i = 0; i < records.length; i++) {
      const key = buildBlockingKey(records[i]!, pass);
      if (key === '') continue;
      const block = blocks.get(key) ?? [];
      block.push(i);
      blocks.set(key, block);
    }

    totalBlockCount += blocks.size;

    // Generate pairwise combinations within each block
    for (const [, indices] of blocks) {
      if (indices.length < 2) continue;
      const added = (indices.length * (indices.length - 1)) / 2;
      if (pairSet.size + added > MAX_CANDIDATE_PAIRS) {
        throw new BlockingError(
          `Blocking pass on [${pass.fields.join(', ')}] with transforms ` +
            `[${pass.transforms.join(', ')}] would exceed ${MAX_CANDIDATE_PAIRS} candidate ` +
            `pairs (largest block: ${indices.length} of ${totalRecords} records). ` +
            `The key is too coarse — add a more selective field or a substring transform.`,
        );
      }
      for (let i = 0; i < indices.length; i++) {
        for (let j = i + 1; j < indices.length; j++) {
          const a = indices[i]!;
          const b = indices[j]!;
          pairSet.add(`${Math.min(a, b)}:${Math.max(a, b)}`);
        }
      }
    }
  }

  const pairs = parseCandidatePairs(pairSet);
  const blockCount = totalBlockCount;
  const reductionRatio = computeReductionRatio(pairs.length, totalRecords);

  return { pairs, totalRecords, reductionRatio, blockCount };
}

/**
 * Build a blocking key from a record's field values.
 *
 * Exported so the SQL pipeline materialises exactly the keys the in-memory
 * pipeline would compute — a second implementation would drift, and a drifted
 * key silently changes the candidate set rather than failing.
 */
export function buildBlockingKey(record: Record<string, unknown>, pass: BlockingPass): string {
  const parts: string[] = [];
  for (const field of pass.fields) {
    const raw = getFieldString(record, field).trim();
    if (raw === '') return ''; // Skip records with empty blocking keys
    const transformed = applyBlockingTransforms(raw, pass.transforms);
    if (transformed === '') return '';
    parts.push(transformed);
  }
  return parts.join('::');
}

/**
 * Convenience function: create a blocking pass config.
 * Usage: blockOn("first_name", "surname") — Splink-style
 */
export function blockOn(...fields: readonly string[]): BlockingPass {
  return {
    fields,
    transforms: ['strip', 'lowercase'],
  };
}

/**
 * Convenience: block with soundex phonetic matching.
 */
export function blockOnSoundex(...fields: readonly string[]): BlockingPass {
  return {
    fields,
    transforms: ['strip', 'lowercase', 'soundex'],
  };
}
