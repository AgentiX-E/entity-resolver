// Standard Blocking — Splink-style multi-rule blocking.
// Supports `block_on("first_name", "surname")` syntax with UNION of multiple rules.

import type { BlockingConfig, BlockingPass, BlockingResult, TokenVocabulary } from './types.js';
import {
  applyBlockingTransforms,
  computeReductionRatio,
  defaultMaxTokenFrequency,
  DEFAULT_TOP_K,
  DIGIT_TOKEN_PREFIX,
  parseCandidatePairs,
  splitBlockingTokens,
} from './types.js';
import { topKDedupePairs } from './topk.js';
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
  const pairCap = config.maxCandidatePairs ?? MAX_CANDIDATE_PAIRS;

  for (const pass of passes) {
    if (pass.strategy === 'topk') {
      // A topk pass bounds its own candidate count by construction, so it does
      // not enumerate pairs inside blocks; the keys are still built by the
      // shared key builder so the SQL backend sees the same tokens.
      const keysByRecord = records.map((record) => buildBlockingKeys(record, pass));
      const pairs = topKDedupePairs(keysByRecord, pass.topK ?? DEFAULT_TOP_K, {
        scoring: pass.scoring,
        k1: pass.k1,
        b: pass.b,
      });
      if (pairSet.size + pairs.length > pairCap) {
        throw new BlockingError(
          `Blocking pass on [${pass.fields.join(', ')}] with transforms ` +
            `[${pass.transforms.join(', ')}] would exceed ${pairCap} candidate ` +
            `pairs (topK: ${pass.topK ?? DEFAULT_TOP_K} over ${totalRecords} records).`,
        );
      }
      for (const pair of pairs) pairSet.add(`${pair.leftId}:${pair.rightId}`);
      totalBlockCount += new Set(keysByRecord.flat()).size;
      continue;
    }

    // Group records by blocking key. A token pass emits several keys per
    // record, so the inner loop is over keys rather than a single key.
    const blocks = new Map<string, number[]>();
    const vocabulary = pass.strategy === 'token' ? buildTokenVocabulary(records, pass) : undefined;

    for (let i = 0; i < records.length; i++) {
      for (const key of buildBlockingKeys(records[i]!, pass, vocabulary)) {
        const block = blocks.get(key) ?? [];
        block.push(i);
        blocks.set(key, block);
      }
    }

    totalBlockCount += blocks.size;

    // Generate pairwise combinations within each block
    for (const [, indices] of blocks) {
      if (indices.length < 2) continue;
      const added = (indices.length * (indices.length - 1)) / 2;
      if (pairSet.size + added > pairCap) {
        throw new BlockingError(
          `Blocking pass on [${pass.fields.join(', ')}] with transforms ` +
            `[${pass.transforms.join(', ')}] would exceed ${pairCap} candidate ` +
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
 *
 * Composite passes only. A token pass has no single key, so calling this for
 * one throws instead of returning its first token: a first-token key looks like
 * working blocking while quietly discarding every other token.
 */
export function buildBlockingKey(record: Record<string, unknown>, pass: BlockingPass): string {
  if (pass.strategy === 'token' || pass.strategy === 'topk') {
    throw new BlockingError(
      `Pass on [${pass.fields.join(', ')}] uses ${pass.strategy} blocking, which has no single key. ` +
        `Use buildBlockingKeys() to obtain every key it emits.`,
    );
  }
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
 * Build every blocking key a record contributes to a pass.
 *
 * Composite passes contribute at most one key; token passes contribute one per
 * surviving token, each namespaced by field so that a token shared by a title
 * and a manufacturer does not create a cross-field block.
 */
export function buildBlockingKeys(
  record: Record<string, unknown>,
  pass: BlockingPass,
  vocabulary?: TokenVocabulary,
): string[] {
  if (pass.strategy === 'topk')
    return tokenKeys(record, pass, undefined, pass.digitTokens === true);
  if (pass.strategy !== 'token') {
    const key = buildBlockingKey(record, pass);
    return key === '' ? [] : [key];
  }
  return tokenKeys(record, pass, vocabulary, false);
}

/**
 * Token keys a record contributes to a `token` or `topk` pass.
 *
 * Each key is namespaced by field so that a token shared by a title and a
 * manufacturer does not form a cross-field block; `topk` scoring works over
 * the same namespaced keys, which keeps `#16` from a title distinct from a
 * manufacturer code. Digit runs are extracted after the transforms run so
 * `digit_runs` and `lowercase` shape the text first, and a run is only kept
 * once per record because cosine over sets counts a repeated code once.
 */
function tokenKeys(
  record: Record<string, unknown>,
  pass: BlockingPass,
  vocabulary: TokenVocabulary | undefined,
  digitTokens: boolean,
): string[] {
  const keys: string[] = [];
  const minLength = pass.minTokenLength ?? undefined;
  for (const field of pass.fields) {
    const raw = getFieldString(record, field).trim();
    if (raw === '') continue;
    const words = splitBlockingTokens(raw, pass.transforms, minLength);
    for (const token of words) {
      if (vocabulary !== undefined && !vocabulary.has(token)) continue;
      keys.push(`${field}:${token}`);
    }
    if (digitTokens) {
      const floor = minLength ?? 2;
      // A bare number is already a word token; namespacing a second copy of it
      // would weight the same evidence twice. Only a run embedded in a word
      // ("20mm" -> "20", "250gb" -> "250") adds a key the tokenizer did not.
      const wordSet = new Set(words);
      const seen = new Set<string>();
      for (const run of applyBlockingTransforms(raw, pass.transforms).match(/\d+/g) ?? []) {
        if (run.length < floor || wordSet.has(run) || seen.has(run)) continue;
        seen.add(run);
        keys.push(`${field}:${DIGIT_TOKEN_PREFIX}${run}`);
      }
    }
  }
  return keys;
}

/**
 * Collect the tokens a token pass may keep across a corpus.
 *
 * Pruning is corpus-wide rather than per-record: whether a token is a stop word
 * depends on how many records carry it, and both blocking backends must prune
 * the same set or their candidate sets diverge.
 */
export function buildTokenVocabulary(
  records: readonly Record<string, unknown>[],
  pass: BlockingPass,
): TokenVocabulary {
  const ceiling = pass.maxTokenFrequency ?? defaultMaxTokenFrequency(records.length);
  const counts = new Map<string, number>();
  for (const record of records) {
    const seen = new Set<string>();
    for (const field of pass.fields) {
      const raw = getFieldString(record, field).trim();
      if (raw === '') continue;
      for (const token of splitBlockingTokens(
        raw,
        pass.transforms,
        pass.minTokenLength ?? undefined,
      )) {
        if (seen.has(token)) continue;
        seen.add(token);
        counts.set(token, (counts.get(token) ?? 0) + 1);
      }
    }
  }
  const vocabulary = new Set<string>();
  for (const [token, count] of counts) {
    if (count <= ceiling) vocabulary.add(token);
  }
  return vocabulary;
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
