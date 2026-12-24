/**
 * Anti-leakage synthetic entity-matching board.
 *
 * A benchmark is only evidence if its records cannot have been memorised by a
 * model or copied from a published table. This generator implements the EMBench
 * idea — a scenario is a ground-truth entity modified by a chain of modifiers,
 * and the matcher must recover the original entity — on product offers whose
 * identities are minted at generation time:
 *
 *   1. **Fresh identities.** Every offer carries a model code built from a
 *      nonce derived from the seed (`<NONCE>-<serial>`). The nonce does not
 *      exist in any corpus before this file was written, so no pretrained model
 *      can hold a matching string and no published label can leak in.
 *   2. **Seeded scenarios.** A deterministic PRNG derives entities, modifier
 *      choices, distractors and the labelled universe from one integer seed:
 *      the same seed produces the same bytes on every machine.
 *   3. **Modifier tiers.** `clean` offers are exact copies, `light` applies one
 *      typographic mutation plus an optional token permutation and a small
 *      price drift, `heavy` applies two mutations, drops the description on
 *      part of the offers, and drifts the price further.
 *   4. **Hard negatives.** Every entity has a distractor with the same brand
 *      and product type but a different model code, so a matcher that only
 *      learns "same brand and category means same product" fails on the
 *      labelled universe instead of passing by accident.
 *
 * The audit (`auditAntiLeak`) is part of the board: it re-checks the nonce
 * binding, the model-code bijection, and universe/positivity consistency so a
 * generator bug cannot silently produce an unlabelled or leaky board.
 */
import { createHash } from 'node:crypto';

/** Difficulty tiers of the board, in increasing order of corruption. */
export type AntiLeakTier = 'clean' | 'light' | 'heavy' | 'twin';

/** Tiers in report order. */
export const ANTI_LEAK_TIERS: readonly AntiLeakTier[] = ['clean', 'light', 'heavy', 'twin'];

/**
 * Cluster label of a board record, derived from its id.
 *
 * The board's ground truth is a clustering: the canonical offer (`L…`) and its
 * matching offer (`R…`) belong to one entity, and a distractor (`C…`) is a
 * singleton of its own. Deriving the label from the id keeps the generator's
 * digest stable for the tiers that existed before the cluster metric and gives
 * the B-cubed sweep one assignment to score.
 */
export function antiLeakClusterLabel(id: string): string {
  if (id.length < 2 || !/^[LRC]/.test(id) || !/^\d+$/.test(id.slice(1))) {
    throw new Error(`Malformed anti-leak record id: ${id}`);
  }
  return `${id[0] === 'C' ? 'C' : 'E'}${String(Number(id.slice(1)))}`;
}

/** Version string pinned in every manifest and digest. */
export const ANTI_LEAK_GENERATOR_VERSION = 'antileak-v1';

/** Configuration of one board generation. */
export interface AntiLeakConfig {
  /** Integer seed; every choice is derived from it. */
  readonly seed: number;
  /** Number of ground-truth entities (and matching offers). */
  readonly entities: number;
  /** Corruption tier applied to the matching offers. */
  readonly tier: AntiLeakTier;
  /**
   * Negative pairs in the labelled universe. Defaults to four per entity,
   * which matches the 500-positive / 4,500-pair scale of the WDC grid.
   */
  readonly negatives?: number;
}

/** One generated board plus its manifest. */
export interface AntiLeakDataset {
  readonly left: Record<string, unknown>[];
  readonly right: Record<string, unknown>[];
  /** Pair keys (`leftId|rightId`) of every true match. */
  readonly positives: ReadonlySet<string>;
  /** Every labelled pair: positives plus sampled negatives. */
  readonly universe: ReadonlySet<string>;
  readonly manifest: AntiLeakManifest;
}

/** Provenance of one generated board; written next to the metrics. */
export interface AntiLeakManifest {
  readonly generatorVersion: string;
  readonly seed: number;
  readonly tier: AntiLeakTier;
  readonly entities: number;
  readonly positives: number;
  readonly negatives: number;
  readonly universe: number;
  /** Nonce token every model code on the board contains. */
  readonly nonce: string;
  /** SHA-256 over the canonical record, positivity and universe payload. */
  readonly digest: string;
}

/** Result of re-deriving the board's invariants from the data itself. */
export interface AntiLeakAudit {
  readonly ok: boolean;
  readonly issues: readonly string[];
}

/** Deterministic 32-bit PRNG (Mulberry32). */
class Rng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Inclusive integer in [min, max]. */
  int(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  pick<T>(items: readonly T[]): T {
    return items[this.int(0, items.length - 1)]!;
  }

  chance(probability: number): boolean {
    return this.next() < probability;
  }
}

/**
 * Invented brand names. They are deliberately not real trademarks: the point
 * of the board is that no external catalogue can contain these offers.
 */
const BRANDS = [
  'Vantrix',
  'Korvane',
  'Zentaro',
  'Mirelix',
  'Tavrek',
  'Qualome',
  'Norvane',
  'Dravex',
  'Peloran',
  'Sovira',
  'Brenwik',
  'Halcyn',
] as const;

const TYPES = [
  'wireless router',
  'coffee maker',
  'cordless drill',
  'bluetooth speaker',
  'desk lamp',
  'air purifier',
  'running shoes',
  'yoga mat',
  'electric kettle',
  'mechanical keyboard',
  'gaming mouse',
  'monitor stand',
] as const;

const ADJECTIVES = [
  'compact',
  'premium',
  'classic',
  'mini',
  'smart',
  'rugged',
  'ultra',
  'studio',
] as const;

const FEATURES = [
  'fast charging',
  'noise cancellation',
  'water resistance',
  'two year warranty',
  'eco mode',
  'aluminium body',
  'app control',
  'long battery life',
] as const;

const NONCE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Widened views for index arithmetic; the literal unions stay on the lists. */
const ADJECTIVE_LIST: readonly string[] = ADJECTIVES;
const FEATURE_LIST: readonly string[] = FEATURES;

/** Pair key matching the benchmark protocol (`left|right`). */
function pairKey(left: string, right: string): string {
  return `${left}|${right}`;
}

/** Zero-padded serial used in ids and model codes. */
function pad(value: number, width: number): string {
  return String(value).padStart(width, '0');
}

/** Deterministic nonce minted from the seed. */
function deriveNonce(seed: number): string {
  const rng = new Rng((seed ^ 0x9e3779b9) >>> 0);
  let nonce = '';
  for (let i = 0; i < 4; i++) nonce += NONCE_ALPHABET[rng.int(0, NONCE_ALPHABET.length - 1)]!;
  return nonce;
}

/**
 * Apply one typographic mutation to a single word.
 *
 * The mutation keeps the first and last characters intact where possible so
 * the word remains recognisable to a fuzzy scorer; deleting a middle character,
 * transposing two neighbours and substituting one character are the three
 * classical edit operations.
 */
function mutateWord(word: string, rng: Rng): string {
  if (word.length < 4) return word;
  const mode = rng.int(0, 2);
  const middle = rng.int(1, word.length - 2);
  const chars = [...word];
  if (mode === 0) {
    chars.splice(middle, 1);
    return chars.join('');
  }
  if (mode === 1) {
    const swap = chars[middle]!;
    chars[middle] = chars[middle + 1]!;
    chars[middle + 1] = swap;
    return chars.join('');
  }
  const replacement = String.fromCharCode(97 + rng.int(0, 25));
  chars[middle] = replacement;
  return chars.join('');
}

/**
 * Mutate the alphabetic words of a text, leaving tokens that contain digits
 * (the model code) untouched so the identity signal stays intact.
 */
function mutateText(text: string, mutations: number, rng: Rng): string {
  const words = text.split(' ');
  const indexable = words
    .map((word, index) => ({ word, index }))
    .filter((entry) => /^[a-z]+$/i.test(entry.word) && entry.word.length >= 4);
  if (indexable.length === 0) return text;
  for (let i = 0; i < mutations; i++) {
    const entry = rng.pick(indexable);
    words[entry.index] = mutateWord(entry.word, rng);
  }
  return words.join(' ');
}

/** Swap the last two words of a title (adjective and product type). */
function permuteTail(title: string): string {
  const words = title.split(' ');
  if (words.length < 2) return title;
  const last = words.length - 1;
  const swap = words[last]!;
  words[last] = words[last - 1]!;
  words[last - 1] = swap;
  return words.join(' ');
}

/** Features joined into a description sentence. */
function describe(adjective: string, type: string, features: readonly string[]): string {
  return `${adjective} ${type} with ${features[0]}, ${features[1]} and ${features[2]}`;
}

/** Round to cents and render with two decimals. */
function price(value: number): string {
  return value.toFixed(2);
}

/** SHA-256 over the board payload. */
function boardDigest(
  config: AntiLeakConfig,
  nonce: string,
  left: readonly Record<string, unknown>[],
  right: readonly Record<string, unknown>[],
  positives: readonly string[],
  universe: readonly string[],
): string {
  const payload = JSON.stringify({
    generatorVersion: ANTI_LEAK_GENERATOR_VERSION,
    seed: config.seed,
    tier: config.tier,
    entities: config.entities,
    nonce,
    left,
    right,
    positives: [...positives].sort(),
    universe: [...universe].sort(),
  });
  return createHash('sha256').update(payload).digest('hex');
}

/**
 * Generate one deterministic anti-leakage board.
 *
 * The left pool holds one canonical offer per entity. The right pool holds the
 * matching offer (modified according to the tier) followed by one hard
 * negative per entity: same brand and product type, a different model code and
 * different features. Ids are stable and readable (`L0000`, `R0000`, `C0000`),
 * so the labelled universe and the metrics share one key space.
 */
export function generateAntiLeakDataset(config: AntiLeakConfig): AntiLeakDataset {
  if (!Number.isInteger(config.seed)) {
    throw new Error(`Anti-leak seed must be an integer, got ${String(config.seed)}`);
  }
  if (!Number.isInteger(config.entities) || config.entities < 2) {
    throw new Error(`Anti-leak entities must be an integer >= 2, got ${String(config.entities)}`);
  }
  if (!ANTI_LEAK_TIERS.includes(config.tier)) {
    throw new Error(`Unknown anti-leak tier: ${String(config.tier)}`);
  }
  const negativesTarget = config.negatives ?? config.entities * 4;
  if (!Number.isInteger(negativesTarget) || negativesTarget < config.entities) {
    throw new Error(
      `Anti-leak negatives must be an integer >= entities (${config.entities}), got ${String(negativesTarget)}`,
    );
  }

  const rng = new Rng(config.seed);
  const nonce = deriveNonce(config.seed);
  const width = String(config.entities - 1).length;

  const left: Record<string, unknown>[] = [];
  const right: Record<string, unknown>[] = [];
  const positives: string[] = [];

  const entities: {
    brand: string;
    type: string;
    adjective: string;
    series: string;
    mpn: string;
    features: string[];
    price: number;
    title: string;
    description: string;
  }[] = [];

  // Two entities share one series token, so a left offer and the distractor of
  // its sibling series member land in the same blocking block. Without a shared
  // rare token the blocking pass would hand every candidate a unique model code
  // and the board would measure blocking, not matching.
  for (let i = 0; i < config.entities; i++) {
    // The twin tier makes entity 2k+1 indistinguishable from 2k on every field
    // but the model code, so only the code can keep their clusters apart.
    const twin = config.tier === 'twin' && i % 2 === 1 ? entities[i - 1] : undefined;
    const brand = twin === undefined ? rng.pick(BRANDS) : twin.brand;
    const type = twin === undefined ? rng.pick(TYPES) : twin.type;
    const adjective = twin === undefined ? rng.pick(ADJECTIVES) : twin.adjective;
    const series = `${nonce}S${pad(Math.floor(i / 2) + 1, width)}`;
    const mpn =
      config.tier === 'twin'
        ? `${nonce}-${pad(Math.floor(i / 2) + 1, width)}${i % 2 === 0 ? 'A' : 'B'}`
        : `${nonce}-${pad(i + 1, width + 1)}`;
    const features =
      twin === undefined
        ? [rng.pick(FEATURES), rng.pick(FEATURES), rng.pick(FEATURES)]
        : [...twin.features];
    const basePrice = twin === undefined ? 19.99 + rng.int(0, 48000) / 100 : twin.price;
    const title = `${brand} ${series} ${mpn} ${adjective} ${type}`;
    const description = describe(adjective, type, features);
    entities.push({
      brand,
      type,
      adjective,
      series,
      mpn,
      features,
      price: basePrice,
      title,
      description,
    });
    left.push({
      id: `L${pad(i, width)}`,
      title,
      description,
      brand,
      price: price(basePrice),
      mpn,
    });
    positives.push(pairKey(`L${pad(i, width)}`, `R${pad(i, width)}`));
  }

  for (let i = 0; i < config.entities; i++) {
    const entity = entities[i]!;
    let title = entity.title;
    let description = entity.description;
    let offerPrice = entity.price;
    if (config.tier === 'light') {
      title = mutateText(title, 1, rng);
      if (rng.chance(0.3)) title = permuteTail(title);
      description = mutateText(description, 1, rng);
      offerPrice = entity.price * (1 + rng.int(-3, 3) / 100);
    } else if (config.tier === 'heavy') {
      title = mutateText(title, 2, rng);
      title = permuteTail(title);
      if (rng.chance(0.25)) description = '';
      else description = mutateText(description, 2, rng);
      offerPrice = entity.price * (1 + rng.int(-6, 6) / 100);
    }
    right.push({
      id: `R${pad(i, width)}`,
      title,
      description,
      brand: entity.brand,
      price: price(offerPrice),
      mpn: entity.mpn,
    });
  }

  // Hard negatives: same brand and product type, different model code and
  // different features, so brand/type agreement alone cannot decide them.
  for (let i = 0; i < config.entities; i++) {
    const entity = entities[i]!;
    const otherAdjective =
      ADJECTIVES[(ADJECTIVE_LIST.indexOf(entity.adjective) + 1) % ADJECTIVES.length]!;
    const confusableMpn = `${nonce}-X${pad(i + 1, width + 1)}`;
    const features = [
      FEATURES[(FEATURE_LIST.indexOf(entity.features[0]!) + 2) % FEATURES.length]!,
      FEATURES[(FEATURE_LIST.indexOf(entity.features[1]!) + 3) % FEATURES.length]!,
      FEATURES[(FEATURE_LIST.indexOf(entity.features[2]!) + 5) % FEATURES.length]!,
    ];
    right.push({
      id: `C${pad(i, width)}`,
      title: `${entity.brand} ${entity.series} ${confusableMpn} ${otherAdjective} ${entity.type}`,
      description: describe(otherAdjective, entity.type, features),
      brand: entity.brand,
      price: price(entity.price * 0.94),
      mpn: confusableMpn,
    });
  }

  // Labelled universe: every positive, every matching-entity distractor pair,
  // then deterministic cross pairs until the negative budget is met.
  const universe = new Set<string>(positives);
  for (let i = 0; i < config.entities; i++) {
    universe.add(pairKey(`L${pad(i, width)}`, `C${pad(i, width)}`));
  }
  // The twin tier puts every cross-twin pair in the universe: same brand,
  // title, description and price, a different model code — the pair a matcher
  // must refuse for the clustering to stay split.
  if (config.tier === 'twin') {
    for (let i = 0; i + 1 < config.entities; i += 2) {
      universe.add(pairKey(`L${pad(i, width)}`, `R${pad(i + 1, width)}`));
      universe.add(pairKey(`L${pad(i + 1, width)}`, `R${pad(i, width)}`));
    }
  }
  const negativeTarget = positives.length + negativesTarget;
  let guard = 0;
  while (universe.size < negativeTarget && guard < negativesTarget * 20) {
    guard++;
    const li = rng.int(0, config.entities - 1);
    const ri = rng.int(0, config.entities - 1);
    universe.add(pairKey(`L${pad(li, width)}`, `R${pad(ri, width)}`));
  }
  if (universe.size < negativeTarget) {
    throw new Error(
      `Anti-leak generator could not reach ${negativesTarget} negatives with ${config.entities} entities`,
    );
  }

  const digest = boardDigest(config, nonce, left, right, positives, [...universe]);
  const manifest: AntiLeakManifest = {
    generatorVersion: ANTI_LEAK_GENERATOR_VERSION,
    seed: config.seed,
    tier: config.tier,
    entities: config.entities,
    positives: positives.length,
    negatives: universe.size - positives.length,
    universe: universe.size,
    nonce,
    digest,
  };
  return { left, right, positives: new Set(positives), universe, manifest };
}

/**
 * Re-derive the board invariants from the generated data.
 *
 * Checks, in order: manifest consistency, nonce binding on every model code,
 * model-code embedding in every title, the left/right model-code bijection on
 * true matches, distinct distractor codes, and that the labelled universe is
 * exactly the positives plus its declared negatives with no positive outside
 * the pools. Returns every observed issue instead of stopping at the first, so
 * one run reports the whole audit trail.
 */
export function auditAntiLeak(dataset: AntiLeakDataset): AntiLeakAudit {
  const issues: string[] = [];
  const { left, right, positives, universe, manifest } = dataset;

  if (manifest.generatorVersion !== ANTI_LEAK_GENERATOR_VERSION) {
    issues.push(`manifest version ${manifest.generatorVersion} != ${ANTI_LEAK_GENERATOR_VERSION}`);
  }
  if (manifest.positives !== positives.size) {
    issues.push(`manifest positives ${manifest.positives} != ${positives.size}`);
  }
  if (manifest.universe !== universe.size) {
    issues.push(`manifest universe ${manifest.universe} != ${universe.size}`);
  }

  const nonce = manifest.nonce;
  const leftById = new Map<string, Record<string, unknown>>();
  const rightById = new Map<string, Record<string, unknown>>();
  for (const record of left) {
    const id = String(record.id ?? '');
    if (leftById.has(id)) issues.push(`duplicate left id ${id}`);
    leftById.set(id, record);
  }
  for (const record of right) {
    const id = String(record.id ?? '');
    if (rightById.has(id)) issues.push(`duplicate right id ${id}`);
    rightById.set(id, record);
  }

  const leftMpns = new Set<string>();
  for (const record of left) {
    const id = String(record.id ?? '');
    const mpn = String(record.mpn ?? '');
    const title = String(record.title ?? '');
    if (!mpn.includes(nonce)) issues.push(`left ${id} model code misses the nonce`);
    if (!title.includes(mpn)) issues.push(`left ${id} title misses its model code`);
    if (leftMpns.has(mpn)) issues.push(`left ${id} reuses model code ${mpn}`);
    leftMpns.add(mpn);
  }
  for (const record of right) {
    const id = String(record.id ?? '');
    const mpn = String(record.mpn ?? '');
    const title = String(record.title ?? '');
    if (!mpn.includes(nonce)) issues.push(`right ${id} model code misses the nonce`);
    if (!title.includes(mpn)) issues.push(`right ${id} title misses its model code`);
    if (!title.includes(nonce)) issues.push(`right ${id} title misses the nonce`);
    if (id.startsWith('C')) {
      if (leftMpns.has(mpn)) issues.push(`distractor ${id} reuses a left model code`);
    } else if (!leftMpns.has(mpn)) {
      issues.push(`offer ${id} carries a model code with no left entity`);
    }
  }

  for (const key of positives) {
    if (!universe.has(key)) issues.push(`positive ${key} missing from the universe`);
    const [leftId, rightId] = key.split('|');
    const l = leftId === undefined ? undefined : leftById.get(leftId);
    const r = rightId === undefined ? undefined : rightById.get(rightId);
    if (l === undefined || r === undefined) {
      issues.push(`positive ${key} names a missing record`);
      continue;
    }
    if (String(l.mpn ?? '') !== String(r.mpn ?? '')) {
      issues.push(`positive ${key} does not share a model code`);
    }
  }

  // Twin invariant: the pair (2k, 2k+1) agrees on every field except the final
  // character of the model code, so the code is the only evidence that can
  // keep the two clusters apart.
  if (manifest.tier === 'twin') {
    const width = String(Math.max(1, left.length - 1)).length;
    for (let i = 0; i + 1 < left.length; i += 2) {
      const a = left[i];
      const b = left[i + 1];
      if (a === undefined || b === undefined) continue;
      const aMpn = String(a.mpn ?? '');
      const bMpn = String(b.mpn ?? '');
      const aWords = String(a.title ?? '')
        .split(' ')
        .filter((token) => token !== aMpn);
      const bWords = String(b.title ?? '')
        .split(' ')
        .filter((token) => token !== bMpn);
      if (
        String(a.brand ?? '') !== String(b.brand ?? '') ||
        String(a.description ?? '') !== String(b.description ?? '') ||
        String(a.price ?? '') !== String(b.price ?? '') ||
        aWords.join(' ') !== bWords.join(' ')
      ) {
        issues.push(
          `twin pair L${pad(i, width)}/L${pad(i + 1, width)} differs outside the model code`,
        );
      }
      if (aMpn.slice(0, -1) !== bMpn.slice(0, -1) || aMpn.slice(-1) === bMpn.slice(-1)) {
        issues.push(
          `twin pair L${pad(i, width)}/L${pad(i + 1, width)} codes ${aMpn}/${bMpn} do not differ only in the last character`,
        );
      }
    }
  }

  for (const key of universe) {
    const [leftId, rightId] = key.split('|');
    if (leftId === undefined || rightId === undefined) {
      issues.push(`malformed universe key ${key}`);
      continue;
    }
    if (!leftById.has(leftId)) issues.push(`universe ${key} names a missing left record`);
    if (!rightById.has(rightId)) issues.push(`universe ${key} names a missing right record`);
  }

  if (universe.size !== positives.size + manifest.negatives) {
    issues.push(
      `universe size ${universe.size} != positives ${positives.size} + negatives ${manifest.negatives}`,
    );
  }

  return { ok: issues.length === 0, issues };
}
