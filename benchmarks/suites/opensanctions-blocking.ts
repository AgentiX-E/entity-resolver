/**
 * OpenSanctions Pairs — corpus-scale blocking board.
 *
 * The pinned release (`sanctions-er-anon/opensanctions_pairs`, commit `602a2203`,
 * 755,540 labelled pairs, 1,002,093 entities in 459,763 clusters over 293
 * sources) is the largest public ER corpus we measure. The pairwise boards
 * score a sample of its pairs; this board measures the other half of the
 * pipeline at full scale: the blocking keys the shipped engine emits and how
 * much of the corpus they cover and prune.
 *
 * Protocol:
 * - Corpus: every entity of the release with its names (primary name, aliases
 *   and caption joined) — the attributes the shipped blocking passes read.
 * - Key families: the shipped `buildBlockingKeys` for ten passes — word
 *   tokens over all names (raw key set), the same with the shipped corpus-wide
 *   frequency ceiling (`buildTokenVocabulary`, default ceiling
 *   max(32, 1% of records)), character tri-grams of the word tokens (the
 *   shipped `trigram` tokenisation), word tokens with a four-character minimum,
 *   three- and four-character prefixes of the primary name, the exact primary
 *   name, and word tokens after the shipped `transliterate` transform
 *   (Cyrillic, Greek, Arabic and Hebrew to Latin; the cross-script bridge),
 *   word tokens after the shipped `pinyin` transform (Hanzi runs expanded to
 *   pinyin syllables plus a concatenated syllable token; the Hanzi↔pinyin
 *   bridge) and word tokens after `compact_boundaries` (compact concatenations
 *   of digit-bearing two/three-word windows; the word-boundary bridge).
 *   No key is built by this board: every strategy calls the product's own key
 *   builders.
 * - Truth: the release's labelled pairs (positives and negatives) and the
 *   entity clusters (every pair of entities sharing a cluster is the same
 *   real-world entity, independent of the sampled pair labels).
 * - Generic-caption subset: the release also contains relationship entities
 *   (Occupancy, Succession, Ownership, Family, ...) whose caption is their
 *   schema label. Those entities share a placeholder caption, so pairs of
 *   them match on any name key by construction. The flag is evaluation
 *   metadata only (it never enters a blocking key) and the board reports the
 *   labelled-pair readings again with both endpoints restricted to entities
 *   whose caption is a name rather than a schema label.
 * - Readings per strategy: positive recall (share at least one key), negative
 *   prune rate (share none), cluster-pair recall, distinct keys, largest
 *   block and its key, raw block-pair sum and the reduction against the
 *   N*(N-1)/2 Cartesian space. Pairs sharing several keys are counted once per
 *   shared key in the raw sum, so it is an upper bound on the unique candidate
 *   count; it is reported as such rather than presented as a deduplicated
 *   count. The largest block's key and its share of the raw sum show whether
 *   one coarse key dominates the candidate set.
 * - Uncovered named positives: for every strategy the board counts the named
 *   positives that share no key and keeps a bounded sample of them (entity
 *   ids and primary names) so the residual gap can be inspected by hand.
 *
 * Zero labels: blocking keys never read a judgement. Zero tokens.
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import zlib from 'node:zlib';

/** One blocking strategy measured on the corpus. */
export interface OsBlockingStrategy {
  readonly name: string;
  readonly description: string;
  readonly pass: {
    readonly fields: readonly string[];
    readonly transforms: readonly string[];
    readonly strategy: 'token' | 'composite';
    readonly minTokenLength?: number;
    readonly tokenization?: 'word' | 'trigram';
  };
  /** Build the shipped token vocabulary over the corpus and keep its tokens. */
  readonly vocabulary?: boolean;
}

/** The ten key families evaluated on the corpus. */
export const OS_BLOCKING_STRATEGIES: readonly OsBlockingStrategy[] = [
  {
    name: 'name_tokens',
    description: 'word tokens of every name, alias and caption (the raw key set of the token pass)',
    pass: { fields: ['name'], transforms: ['lowercase'], strategy: 'token' },
  },
  {
    name: 'name_tokens_vocab',
    description:
      'the same tokens after the shipped corpus-wide frequency ceiling (max(32, 1% of records))',
    pass: { fields: ['name'], transforms: ['lowercase'], strategy: 'token' },
    vocabulary: true,
  },
  {
    name: 'name_trigrams',
    description: 'character tri-grams of every word token (absorbs spacing and spelling shifts)',
    pass: {
      fields: ['name'],
      transforms: ['lowercase'],
      strategy: 'token',
      tokenization: 'trigram',
    },
  },
  {
    name: 'name_tokens_min4',
    description: 'word tokens of all names with tokens shorter than four characters dropped',
    pass: { fields: ['name'], transforms: ['lowercase'], strategy: 'token', minTokenLength: 4 },
  },
  {
    name: 'primary_prefix3',
    description: 'three-character prefix of the primary name',
    pass: {
      fields: ['primary'],
      transforms: ['strip', 'lowercase', 'substring:0:3'],
      strategy: 'composite',
    },
  },
  {
    name: 'primary_prefix4',
    description: 'four-character prefix of the primary name',
    pass: {
      fields: ['primary'],
      transforms: ['strip', 'lowercase', 'substring:0:4'],
      strategy: 'composite',
    },
  },
  {
    name: 'primary_exact',
    description: 'exact normalised primary name',
    pass: { fields: ['primary'], transforms: ['strip', 'lowercase'], strategy: 'composite' },
  },
  {
    name: 'name_tokens_translit',
    description:
      'word tokens after transliterating Cyrillic, Greek, Arabic and Hebrew to Latin (cross-script bridge)',
    pass: { fields: ['name'], transforms: ['lowercase', 'transliterate'], strategy: 'token' },
  },
  {
    name: 'name_tokens_pinyin',
    description:
      'word tokens after expanding Hanzi runs to pinyin syllables and a concatenated syllable token (Hanzi to pinyin bridge)',
    pass: { fields: ['name'], transforms: ['lowercase', 'pinyin'], strategy: 'token' },
  },
  {
    name: 'name_tokens_boundary_free',
    description:
      'word tokens plus compact concatenations of digit-bearing two/three-word windows (word-boundary bridge)',
    pass: { fields: ['name'], transforms: ['lowercase', 'compact_boundaries'], strategy: 'token' },
  },
];

/** Release metadata written by `benchmarks/datasets/opensanctions-blocking/prepare.py`. */
export interface OsBlockingMeta {
  readonly repo: string;
  readonly revision: string;
  readonly pairsSha256: string;
  readonly clustersSha256: string;
  readonly pairs: number;
  readonly positives: number;
  readonly skippedPairs: number;
  readonly entities: number;
  readonly genericEntities?: number;
  readonly clusters: number;
  readonly clusterRows: number;
  readonly sources: number;
}

/** A named positive pair the strategy's keys do not connect. */
export interface OsBlockingUncoveredExample {
  readonly left: string;
  readonly right: string;
  readonly leftName: string;
  readonly rightName: string;
}

/** How many examples each strategy keeps in its report. */
export const OS_UNCOVERED_EXAMPLE_LIMIT = 8;

/** One strategy's reading on the whole corpus. */
export interface OsBlockingStrategyReading {
  readonly name: string;
  readonly description: string;
  readonly strategy: string;
  readonly fields: readonly string[];
  readonly transforms: readonly string[];
  readonly entities: number;
  readonly keyedEntities: number;
  readonly keys: number;
  readonly maxBlock: number;
  readonly meanBlock: number;
  readonly rawCandidatePairs: number;
  readonly cartesianPairs: number;
  readonly reductionRatio: number;
  readonly largestBlockKey: string;
  readonly largestBlockShare: number;
  readonly labelledPairs: number;
  readonly labelledPositives: number;
  readonly positiveRecall: number;
  readonly labelledNegatives: number;
  readonly negativePruneRate: number;
  readonly genericEntities: number;
  readonly namedPairs: number;
  readonly namedPositives: number;
  readonly namedNegatives: number;
  readonly namedPositiveRecall: number;
  readonly namedNegativePruneRate: number;
  /** Named positives the keys do not connect (count and a bounded sample). */
  readonly namedPositiveMisses: number;
  readonly uncoveredExamples: readonly OsBlockingUncoveredExample[];
  readonly clusterPairs: number;
  readonly clusterRecall: number;
  readonly missingEntities: number;
  readonly wallMs: number;
}

export interface OsBlockingBoardReport {
  readonly meta: OsBlockingMeta;
  readonly strategies: readonly OsBlockingStrategyReading[];
  readonly wallMs: number;
}

/**
 * True when two entities share at least one blocking key.
 *
 * Keys are integer ids in a flat array; the per-entity slices stay small, so
 * a direct nested scan over the two slices avoids allocating a set per pair.
 */
export function shareAnyKey(
  flatKeys: readonly number[],
  offsets: readonly number[],
  a: number,
  b: number,
): boolean {
  const aStart = offsets[a]!;
  const aEnd = offsets[a + 1]!;
  const bStart = offsets[b]!;
  const bEnd = offsets[b + 1]!;
  if (aStart === aEnd || bStart === bEnd) return false;
  for (let i = aStart; i < aEnd; i++) {
    const key = flatKeys[i]!;
    for (let j = bStart; j < bEnd; j++) {
      if (flatKeys[j] === key) return true;
    }
  }
  return false;
}

/** Aggregate block-size statistics for one strategy. */
export function summariseBlockSizes(
  df: readonly number[],
  entities: number,
): {
  keys: number;
  maxBlock: number;
  meanBlock: number;
  rawCandidatePairs: number;
  cartesianPairs: number;
  reductionRatio: number;
} {
  let maxBlock = 0;
  let total = 0;
  let rawCandidatePairs = 0;
  for (const count of df) {
    if (count > maxBlock) maxBlock = count;
    total += count;
    if (count > 1) rawCandidatePairs += (count * (count - 1)) / 2;
  }
  const cartesianPairs = entities === 0 ? 0 : (entities * (entities - 1)) / 2;
  const reductionRatio = cartesianPairs === 0 ? 0 : 1 - rawCandidatePairs / cartesianPairs;
  return {
    keys: df.length,
    maxBlock,
    meanBlock: df.length === 0 ? 0 : total / df.length,
    rawCandidatePairs,
    cartesianPairs,
    reductionRatio,
  };
}

/**
 * Locate the largest block and its key. Ties keep the first key in insertion
 * order, which is deterministic because keys are registered in corpus order.
 */
export function largestBlock(
  df: readonly number[],
  keyNames: readonly string[],
): { index: number; size: number; key: string } {
  let index = -1;
  let size = 0;
  for (let i = 0; i < df.length; i++) {
    const count = df[i]!;
    if (count > size) {
      size = count;
      index = i;
    }
  }
  return { index, size, key: index >= 0 ? (keyNames[index] ?? '') : '' };
}

/** Stream a gzip (or plain) JSON Lines file row by row. */
async function forEachJsonLine(
  filePath: string,
  onRow: (row: Record<string, unknown>) => void,
): Promise<number> {
  const source = fs.createReadStream(filePath);
  const stream = filePath.endsWith('.gz') ? source.pipe(zlib.createGunzip()) : source;
  const reader = readline.createInterface({ input: stream, crlfDelay: Infinity });
  let rows = 0;
  for await (const line of reader) {
    const trimmed = line.trim();
    if (trimmed.length === 0) continue;
    onRow(JSON.parse(trimmed) as Record<string, unknown>);
    rows++;
  }
  return rows;
}

interface EntityKeyIndex {
  readonly idToIndex: Map<string, number>;
  readonly ids: string[];
  readonly primaries: string[];
  readonly offsets: number[];
  readonly flatKeys: number[];
  readonly keyNames: string[];
  readonly generic: boolean[];
  readonly keyCount: number;
  readonly keyedEntities: number;
}

interface BlockingCore {
  buildBlockingKeys: (
    record: Record<string, unknown>,
    pass: unknown,
    vocabulary?: ReadonlySet<string>,
  ) => string[];
  buildTokenVocabulary: (
    records: readonly Record<string, unknown>[],
    pass: unknown,
  ) => ReadonlySet<string>;
}

async function buildEntityKeyIndex(
  entitiesPath: string,
  strategy: OsBlockingStrategy,
  core: BlockingCore,
  vocabulary?: ReadonlySet<string>,
): Promise<EntityKeyIndex> {
  const idToIndex = new Map<string, number>();
  const ids: string[] = [];
  const primaries: string[] = [];
  const offsets: number[] = [0];
  const flatKeys: number[] = [];
  const keyIds = new Map<string, number>();
  const keyNames: string[] = [];
  const generic: boolean[] = [];
  let keyedEntities = 0;
  await forEachJsonLine(entitiesPath, (row) => {
    const id = String(row['id'] ?? '');
    idToIndex.set(id, idToIndex.size);
    ids.push(id);
    primaries.push(String(row['primary'] ?? ''));
    generic.push(row['generic'] === true);
    const record = { name: row['name'], primary: row['primary'] };
    const keys = core.buildBlockingKeys(record, strategy.pass, vocabulary);
    const unique = new Set(keys);
    if (unique.size > 0) keyedEntities++;
    for (const key of unique) {
      let keyId = keyIds.get(key);
      if (keyId === undefined) {
        keyId = keyIds.size;
        keyIds.set(key, keyId);
        keyNames.push(key);
      }
      flatKeys.push(keyId);
    }
    offsets.push(flatKeys.length);
  });
  return {
    idToIndex,
    ids,
    primaries,
    offsets,
    flatKeys,
    keyNames,
    generic,
    keyCount: keyIds.size,
    keyedEntities,
  };
}

/** Read every entity record once so the shipped vocabulary builder can count. */
async function readAllEntityRecords(entitiesPath: string): Promise<Record<string, unknown>[]> {
  const records: Record<string, unknown>[] = [];
  await forEachJsonLine(entitiesPath, (row) => {
    records.push({ name: row['name'], primary: row['primary'] });
  });
  return records;
}

async function scoreStrategy(
  dir: string,
  strategy: OsBlockingStrategy,
  core: BlockingCore,
): Promise<OsBlockingStrategyReading> {
  const started = performance.now();
  const entitiesPath = path.join(dir, 'entities.jsonl.gz');
  let vocabulary: ReadonlySet<string> | undefined;
  if (strategy.vocabulary === true) {
    const records = await readAllEntityRecords(entitiesPath);
    vocabulary = core.buildTokenVocabulary(records, strategy.pass);
  }
  const index = await buildEntityKeyIndex(entitiesPath, strategy, core, vocabulary);

  const df = new Int32Array(index.keyCount);
  for (const keyId of index.flatKeys) df[keyId] = (df[keyId] ?? 0) + 1;
  const sizes = Array.from(df);
  const blocks = summariseBlockSizes(sizes, index.idToIndex.size);
  const top = largestBlock(sizes, index.keyNames);
  const topPairs = (top.size * (top.size - 1)) / 2;
  const largestBlockShare =
    blocks.rawCandidatePairs === 0 ? 0 : topPairs / blocks.rawCandidatePairs;

  let labelledPairs = 0;
  let labelledPositives = 0;
  let positiveHits = 0;
  let labelledNegatives = 0;
  let negativesPruned = 0;
  let namedPairs = 0;
  let namedPositives = 0;
  let namedPositiveHits = 0;
  let namedNegatives = 0;
  let namedNegativesPruned = 0;
  let namedPositiveMisses = 0;
  const uncoveredExamples: OsBlockingUncoveredExample[] = [];
  let missingEntities = 0;
  await forEachJsonLine(path.join(dir, 'pairs.jsonl.gz'), (row) => {
    const left = index.idToIndex.get(String(row['left'] ?? ''));
    const right = index.idToIndex.get(String(row['right'] ?? ''));
    if (left === undefined || right === undefined) {
      missingEntities++;
      return;
    }
    const share = shareAnyKey(index.flatKeys, index.offsets, left, right);
    const named = index.generic[left] !== true && index.generic[right] !== true;
    labelledPairs++;
    if (named) namedPairs++;
    if (row['judgement'] === 'positive') {
      labelledPositives++;
      if (share) positiveHits++;
      if (named) {
        namedPositives++;
        if (share) namedPositiveHits++;
        else {
          namedPositiveMisses++;
          if (uncoveredExamples.length < OS_UNCOVERED_EXAMPLE_LIMIT) {
            uncoveredExamples.push({
              left: index.ids[left] ?? '',
              right: index.ids[right] ?? '',
              leftName: index.primaries[left] ?? '',
              rightName: index.primaries[right] ?? '',
            });
          }
        }
      }
    } else {
      labelledNegatives++;
      if (!share) negativesPruned++;
      if (named) {
        namedNegatives++;
        if (!share) namedNegativesPruned++;
      }
    }
  });

  const membersByCluster = new Map<string, number[]>();
  await forEachJsonLine(path.join(dir, 'clusters.jsonl.gz'), (row) => {
    const indexValue = index.idToIndex.get(String(row['id'] ?? ''));
    if (indexValue === undefined) return;
    const cluster = String(row['cluster'] ?? '');
    const members = membersByCluster.get(cluster);
    if (members === undefined) membersByCluster.set(cluster, [indexValue]);
    else members.push(indexValue);
  });
  let clusterPairs = 0;
  let clusterHits = 0;
  for (const members of membersByCluster.values()) {
    for (let i = 0; i < members.length; i++) {
      for (let j = i + 1; j < members.length; j++) {
        clusterPairs++;
        if (shareAnyKey(index.flatKeys, index.offsets, members[i]!, members[j]!)) clusterHits++;
      }
    }
  }

  return {
    name: strategy.name,
    description: strategy.description,
    strategy: strategy.pass.strategy,
    fields: strategy.pass.fields,
    transforms: strategy.pass.transforms,
    entities: index.idToIndex.size,
    keyedEntities: index.keyedEntities,
    keys: blocks.keys,
    maxBlock: blocks.maxBlock,
    meanBlock: blocks.meanBlock,
    rawCandidatePairs: blocks.rawCandidatePairs,
    cartesianPairs: blocks.cartesianPairs,
    reductionRatio: blocks.reductionRatio,
    largestBlockKey: top.key,
    largestBlockShare,
    labelledPairs,
    labelledPositives,
    positiveRecall: labelledPositives === 0 ? 0 : positiveHits / labelledPositives,
    labelledNegatives,
    negativePruneRate: labelledNegatives === 0 ? 0 : negativesPruned / labelledNegatives,
    genericEntities: index.generic.filter(Boolean).length,
    namedPairs,
    namedPositives,
    namedNegatives,
    namedPositiveRecall: namedPositives === 0 ? 0 : namedPositiveHits / namedPositives,
    namedNegativePruneRate: namedNegatives === 0 ? 0 : namedNegativesPruned / namedNegatives,
    namedPositiveMisses,
    uncoveredExamples,
    clusterPairs,
    clusterRecall: clusterPairs === 0 ? 0 : clusterHits / clusterPairs,
    missingEntities,
    wallMs: Math.round(performance.now() - started),
  };
}

/** Run every key family over the prepared corpus directory. */
export async function runOpenSanctionsBlockingBoard(dir: string): Promise<OsBlockingBoardReport> {
  const started = performance.now();
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf-8')) as OsBlockingMeta;
  const core = (await import(
    new URL('../../packages/entity-resolver/dist/index.js', import.meta.url).href
  )) as BlockingCore;
  const strategies: OsBlockingStrategyReading[] = [];
  for (const strategy of OS_BLOCKING_STRATEGIES) {
    strategies.push(await scoreStrategy(dir, strategy, core));
  }
  return { meta, strategies, wallMs: Math.round(performance.now() - started) };
}

function thousands(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Render the board as Markdown. */
export function renderOpenSanctionsBlockingMarkdown(report: OsBlockingBoardReport): string {
  const { meta } = report;
  const lines = [
    '# OpenSanctions Pairs — corpus-scale blocking board',
    '',
    `Release: ${meta.repo} (revision ${meta.revision}). ` +
      `Entities ${thousands(meta.entities)}, clusters ${thousands(meta.clusters)}, ` +
      `labelled pairs ${thousands(meta.pairs)} (${thousands(meta.positives)} positive), ` +
      `sources ${meta.sources}.`,
    '',
    `Digests: pairs sha256 \`${meta.pairsSha256}\`, clusters sha256 \`${meta.clustersSha256}\`.`,
    '',
    `Placeholder-caption entities (caption equals the schema label, e.g. Occupancy): ` +
      `${thousands(meta.genericEntities ?? 0)} of ${thousands(meta.entities)}.`,
    '',
    '| Strategy | Keys | Keyed entities | Max block | Raw block-pair sum | Reduction vs Cartesian | Positive recall | Negative prune | Cluster-pair recall | Wall ms |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...report.strategies.map((s) => {
      return (
        `| ${s.name} | ${thousands(s.keys)} | ${thousands(s.keyedEntities)}/${thousands(s.entities)} | ` +
        `${thousands(s.maxBlock)} | ${thousands(s.rawCandidatePairs)} | ${s.reductionRatio.toFixed(6)} | ` +
        `${s.positiveRecall.toFixed(4)} (n=${thousands(s.labelledPositives)}) | ` +
        `${s.negativePruneRate.toFixed(4)} (n=${thousands(s.labelledNegatives)}) | ` +
        `${s.clusterRecall.toFixed(4)} (n=${thousands(s.clusterPairs)}) | ${thousands(s.wallMs)} |`
      );
    }),
    '',
    'Raw block-pair sum is `sum over keys of n*(n-1)/2`; a pair sharing several keys is',
    'counted once per shared key, so the sum is an upper bound on the unique candidate',
    'count. `Reduction vs Cartesian` compares it with `N*(N-1)/2`.',
    '',
    '## Named-entity subset (both endpoints have a name caption, not a schema label)',
    '',
    '| Strategy | Pairs | Positives | Positive recall | Negatives | Negative prune |',
    '| --- | ---: | ---: | ---: | ---: | ---: |',
    ...report.strategies.map((s) => {
      return (
        `| ${s.name} | ${thousands(s.namedPairs)} | ${thousands(s.namedPositives)} | ` +
        `${s.namedPositiveRecall.toFixed(4)} | ${thousands(s.namedNegatives)} | ` +
        `${s.namedNegativePruneRate.toFixed(4)} |`
      );
    }),
    '',
    '## Largest block',
    '',
    ...report.strategies.map((s) => {
      const key = s.largestBlockKey.replace(/`/g, "'");
      return (
        `- **${s.name}**: key \`${key}\` holds ${thousands(s.maxBlock)} entities — ` +
        `C(n,2) = ${thousands((s.maxBlock * (s.maxBlock - 1)) / 2)} pairs, ` +
        `${(s.largestBlockShare * 100).toFixed(1)}% of the strategy's raw block-pair sum.`
      );
    }),
    '',
    ...report.strategies.map((s) => `- **${s.name}**: ${s.description}.`),
    '',
    '## Uncovered named positives (bounded sample, in pair-file order)',
    '',
    ...report.strategies.flatMap((s) => [
      `- **${s.name}**: ${thousands(s.namedPositiveMisses)} of ${thousands(s.namedPositives)} named positives share no key.`,
      ...s.uncoveredExamples.map(
        (e) =>
          `  - \`${e.left}\` (${e.leftName.slice(0, 80).replace(/`/g, "'")}) vs \`${e.right}\` (${e.rightName.slice(0, 80).replace(/`/g, "'")})`,
      ),
    ]),
    '',
    `Total wall time ${thousands(report.wallMs)} ms.`,
    '',
  ];
  return lines.join('\n');
}

/** Resolve the default prepared directory. */
export function osBlockingDatasetRoot(): string {
  const url = new URL('../datasets/opensanctions-blocking', import.meta.url).href;
  return decodeURIComponent(url.replace(/^file:\/\//, ''));
}

/** Run the board and write both report files under `benchmarks/output/`. */
export async function runAndWriteOsBlockingSuite(
  dir: string,
  outPrefix: string = decodeURIComponent(
    new URL('../output/opensanctions-blocking-report', import.meta.url).pathname,
  ),
): Promise<OsBlockingBoardReport> {
  const report = await runOpenSanctionsBlockingBoard(dir);
  fs.mkdirSync(path.dirname(outPrefix), { recursive: true });
  fs.writeFileSync(`${outPrefix}.json`, `${JSON.stringify(report, null, 2)}\n`, 'utf-8');
  fs.writeFileSync(`${outPrefix}.md`, renderOpenSanctionsBlockingMarkdown(report), 'utf-8');
  return report;
}
