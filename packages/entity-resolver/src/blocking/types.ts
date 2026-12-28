// Blocking strategy types and interfaces.
// Blocking reduces O(n²) pairwise comparisons to near O(n).

import type { RecordId } from '../types/core.js';
import { BlockingError } from '../errors/hierarchy.js';
import { traditionalToSimplified } from '../preprocessing/cjk.js';
import { cjkRomanizeKey } from '../preprocessing/romanization.js';
import { transliterateToLatin } from '../preprocessing/transliteration.js';
import { compactBoundaryText, pinyinBlockingText } from '../preprocessing/blocking-expansions.js';
import { strokeBlockingText } from '../preprocessing/stroke.js';
import { comparisonTokens } from '../matching/tokenize.js';

/** A candidate pair of record IDs to be compared in the matching phase. */
export interface CandidatePair {
  readonly leftId: RecordId;
  readonly rightId: RecordId;
}

/** Configuration for a blocking strategy. */
export interface BlockingConfig {
  /** Fields to block on. */
  readonly fields?: readonly string[];
  /** Number of passes for multi-pass strategies. */
  readonly passes?: readonly BlockingPass[];
  /** Window size for sorted neighborhood. */
  readonly windowSize?: number;
  /** Maximum block size for token-based strategies. Blocks exceeding
   *  this are skipped to prevent O(n²) explosions from common tokens.
   *  Default: 1000. */
  readonly maxBlockSize?: number;
  /** Transforms to apply to blocking keys. */
  readonly transforms?: readonly BlockingTransform[];
  /**
   * Hard ceiling on materialised candidate pairs, overriding
   * `MAX_CANDIDATE_PAIRS` (12,000,000). A caller that runs under a tighter
   * memory budget can lower it, and a test can lower it to exercise the guard
   * without allocating millions of pairs.
   */
  readonly maxCandidatePairs?: number;
}

/**
 * How a pass turns a record into blocking keys.
 *
 * - `composite` (default): the transformed field values are concatenated into
 *   one key, so two records block together only when every field agrees.
 * - `token`: the transformed values are split on non-alphanumerics and one key
 *   per token is emitted, so two records block together when they share any
 *   word. This is the classic token-blocking strategy: on product titles the
 *   leading brand diverges ("Canon PowerShot SD500" vs "SD500 Digital Camera")
 *   yet they still share `sd500`, and a composite key cannot express that.
 */
export type BlockingStrategy = 'composite' | 'token' | 'topk';

/**
 * Ranking function of a `topk` pass.
 *
 * - `cosine` (default): idf-weighted cosine over the record's distinct keys.
 * - `bm25`: Okapi BM25 over the same binary keys. A key is a set member, so
 *   the term frequency is one and the candidate side of the formula reduces
 *   to a length normalisation over the indexed record's key count.
 */
export type TopKScoring = 'cosine' | 'bm25';

/**
 * Tokenisation of the word tokens a pass emits.
 *
 * - `word` (default): each word is one blocking key (the Elasticsearch BM25
 *   baseline of the SC-Block paper).
 * - `trigram`: each word is replaced by its character tri-grams, deduplicated
 *   within the record (the paper's BM25-3 baseline). A misspelling shares
 *   most of its tri-grams with the correct spelling, where word tokenisation
 *   shares none. Words shorter than three characters emit no key, and
 *   `digitTokens` is ignored because numeric substrings are already part of
 *   the tri-grams of the word that carries them.
 */
export type BlockingTokenization = 'word' | 'trigram';

/** A single blocking pass in a multi-pass strategy. */
export interface BlockingPass {
  readonly fields: readonly string[];
  readonly transforms: readonly BlockingTransform[];
  /** Key construction strategy. Defaults to `composite`. */
  readonly strategy?: BlockingStrategy;
  /**
   * Tokens shorter than this are dropped in `token` mode. Single characters
   * ("a", "x") form the largest blocks and separate almost nothing, so they
   * cost pairs without adding recall.
   */
  readonly minTokenLength?: number;
  /**
   * Tokens occurring in more than this many records are dropped in `token`
   * mode — the token-blocking equivalent of a stop-word list. Without it the
   * ubiquitous words ("for", "and") expand to quadratic blocks.
   */
  readonly maxTokenFrequency?: number;
  /**
   * Neighbours kept per record in `topk` mode. Default: `DEFAULT_TOP_K`.
   *
   * A `topk` pass scores every pair of records that share at least one token
   * (idf-weighted cosine over the pass's token set) and keeps the best `topK`
   * neighbours of each record. The candidate count is therefore bounded by
   * `topK` times the pool size regardless of how common the tokens are, which
   * is what lets a product title keep a ubiquitous word such as "apple" or a
   * shared capacity ("16") that a document-frequency ceiling would drop.
   */
  readonly topK?: number;
  /**
   * In `topk` mode, add every run of digits (`#16`, `#500`) to the pass's token
   * set alongside the word tokens.
   *
   * Product titles share model numbers and capacities more reliably than words
   * ("WD 250GB ..." vs "Western Digital ... 250 GB"), and on WDC Block small
   * the digit runs lift top-50 recall from 0.9520 (words only) to 0.9740 at the
   * same candidate budget. Off by default so non-numeric corpora are unaffected.
   */
  readonly digitTokens?: boolean;
  /**
   * Tokenisation applied to each word token: `word` (default) or `trigram`
   * (character tri-grams, the BM25-3 key family). Ignored by `composite`.
   */
  readonly tokenization?: BlockingTokenization;
  /**
   * Ranking function for a `topk` pass. Default: `cosine`.
   *
   * `bm25` scores a shared-token neighbour as the shared smoothed idf mass
   * divided by the Okapi document-length normalisation
   * (`k1 * (1 - b + b * dl / avgdl) + 1`), where `dl` is the candidate's key
   * count and `avgdl` the mean key count of the indexed pool. On WDC Block
   * medium the k=100 pass lifts recall from 0.9660 (cosine) to 0.9760 at the
   * same 499,890 candidates, within one pair of the published BM25 baseline
   * (0.9776 at 500k). Ignored by non-`topk` passes.
   */
  readonly scoring?: TopKScoring;
  /** Okapi BM25 term-frequency saturation. Default: `DEFAULT_BM25_K1`. */
  readonly k1?: number;
  /** Okapi BM25 document-length normalisation in [0, 1]. Default: `DEFAULT_BM25_B`. */
  readonly b?: number;
  /**
   * Second-stage rerank of the neighbours a `topk` pass keeps.
   *
   * The pass first ranks neighbours with its lexical score (cosine or BM25)
   * and keeps a wider `pool` per record; a sentence-embedding cosine over the
   * pool's text is fused with that ranking by reciprocal rank fusion
   * (Cormack, Clarke and Büttcher, 2009) and the best `topK` survive. This
   * recovers a neighbour whose title is paraphrased enough that token overlap
   * alone ranks it just below the cut, at the same final candidate budget.
   *
   * Measured on WDC Block large (500 test positives): title BM25 top-50 recall
   * 0.8540; top-500 pool reranked by RRF (k=20) with the local ONNX title
   * cosine reads 0.8940 at the same 5M emitted pairs. Requires
   * `{ embedding: { provider } }` on the pipeline options; only `topk` passes
   * accept it.
   */
  readonly rerank?: BlockingRerank;
}

/**
 * Second-stage rerank configuration of a `topk` pass.
 *
 * Named as a type of its own so a pass can be composed programmatically, and
 * validated by `prepareBlockingRerank` before any text is embedded.
 */
export interface BlockingRerank {
  /** Record fields joined in order and embedded (see `embeddingSourceText`). */
  readonly textFields: readonly string[];
  /** First-stage neighbours kept per record before the rerank. */
  readonly pool: number;
  /** Reciprocal-rank-fusion constant. Default: `DEFAULT_RRF_K`. */
  readonly rrfK?: number;
}

/**
 * Document frequency of every token a pass would emit, keyed by blocking key.
 *
 * A vocabulary is computed once per pass over the whole corpus so that the
 * in-memory and SQL blockers prune exactly the same tokens — two independent
 * prunings would produce different candidate sets and a recall difference that
 * looks like a modelling effect but is really a plumbing bug.
 */
export type TokenVocabulary = ReadonlySet<string>;

/** Default token length floor and document-frequency policy for `token` passes. */
export const DEFAULT_MIN_TOKEN_LENGTH = 2;

/** Default neighbour count for a `topk` pass. */
export const DEFAULT_TOP_K = 50;

/** Default Okapi BM25 term-frequency saturation (`k1`). */
export const DEFAULT_BM25_K1 = 1.2;

/** Default Okapi BM25 document-length normalisation (`b`). */
export const DEFAULT_BM25_B = 0.75;

/**
 * Default reciprocal-rank-fusion constant for a `topk` rerank.
 *
 * `1 / (k + rank)` with ranks starting at 1. The WDC Block large study read
 * 0.8900 (k=20) against 0.8840 (k=60) and 0.8860 (k=100) on the top-200 pool,
 * so the smaller constant that weights the head of both rankings is the
 * default.
 */
export const DEFAULT_RRF_K = 20;

/**
 * Namespace for digit-run tokens inside a `topk` pass (`#16`).
 *
 * Word tokens are alphanumeric, so no word token can collide with a
 * digit-run token — including a word that itself starts with `#` is impossible
 * after the tokenizer folds non-alphanumerics away.
 */
export const DIGIT_TOKEN_PREFIX = '#';

/**
 * Adaptive document-frequency ceiling for token blocking.
 *
 * A token carried by a large share of the corpus separates nothing, while the
 * absolute size of "large" depends on the corpus: 40 records is half of an
 * 80-record corpus and a rounding error in a million-record one. One percent is
 * the stop-word threshold used by token-blocking implementations (PyJedAI's
 * block purging, Magellan's `max_block_size`): it keeps the pruned set at a
 * fixed relative selectivity, with a floor so small corpora do not lose every
 * token.
 */
export function defaultMaxTokenFrequency(recordCount: number): number {
  return Math.max(32, Math.ceil(recordCount * 0.01));
}

/** Transforms applied to blocking key values. */
export type BlockingTransform =
  | 'lowercase'
  | 'uppercase'
  | 'strip'
  | 'digits_only'
  /**
   * Digit runs separated by spaces (`FE20mm F1.8` -> `20 1 8`).
   *
   * `digits_only` concatenates every digit in the value, so `SD500 12MP`
   * becomes one token `50012` that only matches a record with the same digit
   * sequence. A token pass on this transform keeps each run a key of its own,
   * which is how model numbers and capacities are shared across two product
   * titles that spell the surrounding words differently.
   */
  | 'digit_runs'
  | 'alpha_only'
  | 'soundex'
  /**
   * `substring:<start>:<length>` — keep `<length>` characters from `<start>`.
   *
   * The literal type accepts any pair of offsets. Enumerating only `0:3` and
   * `0:1` meant every other length fell through the switch and was quietly
   * ignored, so `substring:0:6` blocked on the whole string: an exact match
   * where a prefix was asked for, with no diagnostic.
   */
  | `substring:${number}:${number}`
  | 'metaphone'
  /** Fold compatibility forms, case and Traditional Chinese to Simplified. */
  | 'cjk_fold'
  /**
   * Romanise kana and Hangul to a compact Latin key so `ミナトデンキ`,
   * `Minato Denki` and `MinatoDenki` — and `김민수`, `Kim Min-su` — block
   * together. Separators are removed; see `cjkRomanizeKey`.
   */
  | 'cjk_romanize'
  /**
   * Transliterate Cyrillic, Greek, Arabic and Hebrew to lower-case Latin so a
   * name written in two scripts (`Шперов` / `Shperov`, `Παπαδόπουλος` /
   * `Papadopoulos`) shares a token key. Deterministic per-character tables;
   * see `transliterateToLatin`. Other scripts pass through unchanged.
   */
  | 'transliterate'
  /**
   * Expand Hanzi runs to pinyin syllables plus one concatenated syllable token
   * so `杨慧`, `Yang Hui` and `YangHui` share a token key. Deterministic
   * primary readings; other scripts pass through. See `pinyinBlockingText`.
   */
  | 'pinyin'
  /**
   * Keep the lower-cased text and append compact concatenations of adjacent
   * two/three-word windows that contain a digit, so `RA NAM 3` also emits
   * `nam3` and `ranam3` and meets `Ranam 3`. See `compactBoundaryText`.
   */
  | 'compact_boundaries'
  /**
   * Append the stroke sequence of every Hanzi character and each of its
   * single-stroke deletions as `hz…` tokens, so characters that differ only
   * by a missing or extra stroke (`侯`/`候`), or share a stroke sequence
   * (`未`/`末`), emit a shared blocking token. See `strokeBlockingText`.
   */
  | 'stroke';

/** Result of a blocking operation. */
export interface BlockingResult {
  /** Candidate pairs generated. */
  readonly pairs: readonly CandidatePair[];
  /** Total records processed. */
  readonly totalRecords: number;
  /** Reduction ratio: 1 - (pairs / (n*(n-1)/2)). */
  readonly reductionRatio: number;
  /** This many clusters (blocks) were created. */
  readonly blockCount: number;
}

/**
 * Compute the blocking reduction ratio.
 * ratio = 1 - (pairs / totalPossiblePairs)
 * where totalPossiblePairs = n * (n - 1) / 2 for deduplication
 */
export function computeReductionRatio(pairCount: number, totalRecords: number): number {
  if (totalRecords <= 1) return 1;
  const totalPossiblePairs = (totalRecords * (totalRecords - 1)) / 2;
  if (totalPossiblePairs === 0) return 1;
  return 1 - pairCount / totalPossiblePairs;
}

/** Parse a set of "left:right" pair strings into CandidatePair array. */
export function parseCandidatePairs(pairSet: Set<string>): CandidatePair[] {
  const pairs: CandidatePair[] = [];
  for (const pair of pairSet) {
    const [left, right] = pair.split(':');
    if (left !== undefined && right !== undefined) {
      pairs.push({ leftId: parseInt(left, 10), rightId: parseInt(right, 10) });
    }
  }
  return pairs;
}

/** Apply transforms to a field value for blocking key generation. */
export function applyBlockingTransforms(
  value: string,
  transforms: readonly BlockingTransform[],
): string {
  let result = value;
  for (const transform of transforms) {
    switch (transform) {
      case 'lowercase':
        result = result.toLowerCase();
        break;
      case 'uppercase':
        result = result.toUpperCase();
        break;
      case 'strip':
        result = result.trim();
        break;
      case 'digits_only':
        result = result.replace(/\D/g, '');
        break;
      case 'digit_runs':
        result = (result.match(/\d+/g) ?? []).join(' ');
        break;
      case 'alpha_only':
        result = result.replace(/[^a-zA-Z]/g, '');
        break;
      case 'substring:0:3':
      case 'substring:0:1': {
        // Kept as explicit cases so the common prefixes stay readable; both are
        // handled by the same offset parser below.
        const [, start, length] = /^substring:(\d+):(\d+)$/.exec(transform)!;
        result = result.slice(Number(start), Number(start) + Number(length));
        break;
      }
      case 'soundex':
        result = computeSoundex(result);
        break;
      case 'metaphone':
        result = computeMetaphone(result);
        break;
      case 'cjk_fold':
        result = traditionalToSimplified(result.normalize('NFKC').toLowerCase());
        break;
      case 'cjk_romanize':
        result = cjkRomanizeKey(result);
        break;
      case 'transliterate':
        result = transliterateToLatin(result);
        break;
      case 'pinyin':
        result = pinyinBlockingText(result);
        break;
      case 'compact_boundaries':
        result = compactBoundaryText(result);
        break;
      case 'stroke':
        result = strokeBlockingText(result);
        break;
      default: {
        const match = /^substring:(\d+):(\d+)$/.exec(transform);
        if (match === null) {
          // Silently dropping an unknown transform changes the key without
          // saying so — the failure surfaces much later as missing matches.
          throw new BlockingError(
            `Unsupported blocking transform "${transform}". ` +
              `Supported: lowercase, uppercase, strip, digits_only, digit_runs, alpha_only, ` +
              `soundex, metaphone, cjk_fold, cjk_romanize, transliterate, pinyin, compact_boundaries, stroke, substring:<start>:<length>.`,
          );
        }
        const start = Number(match[1]);
        result = result.slice(start, start + Number(match[2]));
        break;
      }
    }
  }
  return result;
}

/**
 * Split a field value into blocking tokens.
 *
 * Transforms run first so `digits_only` or `substring` shapes the text before
 * tokenisation, then the result is case-folded and split on any run of
 * non-alphanumerics. Case folding happens here rather than being left to the
 * caller because a token is compared across records: `Sony` and `SONY` must
 * block together or the strategy is a silent no-op.
 */
export function splitBlockingTokens(
  value: string,
  transforms: readonly BlockingTransform[],
  minLength: number = DEFAULT_MIN_TOKEN_LENGTH,
): string[] {
  const transformed = applyBlockingTransforms(value, transforms);
  if (transformed === '') return [];
  const seen = new Set<string>();
  const tokens: string[] = [];
  // Delegate to the comparison tokenizer: a token-blocking key that splits
  // CJK differently from the comparison produces either missed candidates or
  // blocks that compare as unequal. This also makes Traditional and Simplified
  // spellings share blocking keys and folds diacritics as comparisons do.
  for (const token of comparisonTokens(transformed)) {
    if (token.length < minLength || seen.has(token)) continue;
    seen.add(token);
    tokens.push(token);
  }
  return tokens;
}

// ─── Soundex encoding ────────────────────────────────────────────
const SOUNDEX_MAP: Record<string, number> = {
  B: 1,
  F: 1,
  P: 1,
  V: 1,
  C: 2,
  G: 2,
  J: 2,
  K: 2,
  Q: 2,
  S: 2,
  X: 2,
  Z: 2,
  D: 3,
  T: 3,
  L: 4,
  M: 5,
  N: 5,
  R: 6,
};

function computeSoundex(value: string): string {
  const s = value.toUpperCase().replace(/[^A-Z]/g, '');
  if (s.length === 0) return '0000';
  const first = s[0]!;
  let code = first;
  let prev = SOUNDEX_MAP[first] ?? 0;
  for (let i = 1; i < s.length && code.length < 4; i++) {
    const digit = SOUNDEX_MAP[s[i]!] ?? 0;
    if (digit !== 0 && digit !== prev) {
      code += String(digit);
    }
    prev = digit;
  }
  return (code + '000').slice(0, 4);
}

// ─── Metaphone encoding (simplified) ──────────────────────────────
//
// NOTE: This is an APPROXIMATE Metaphone — not phonetically accurate.
// It performs basic consonant extraction (drop vowels, deduplicate
// adjacent consonants) but does NOT handle the full Metaphone rule set
// (PH→F, CH→K/X, SCH→SK, GH, etc.). For production phonetic matching,
// use the `double_metaphone` scorer instead, which delegates to a
// proper implementation, or consider an npm package like `metaphone`.

function computeMetaphone(value: string): string {
  const s = value.toUpperCase().replace(/[^A-Z]/g, '');
  if (s.length === 0) return '';
  // Simplified Metaphone: keep first char, drop vowels, dedupe
  let result = s[0]!;
  let prev = s[0]!;
  for (let i = 1; i < s.length; i++) {
    const ch = s[i]!;
    if ('AEIOU'.includes(ch)) continue;
    if (ch === prev) continue;
    result += ch;
    prev = ch;
  }
  return result.slice(0, 6);
}
