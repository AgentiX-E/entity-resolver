/**
 * Standard ER dataset registry.
 *
 * Each entry maps a well-known dataset name to its files, ground-truth
 * mapping, and recommended entity-resolver pipeline configuration.
 *
 * All paths are relative to the repository root so benchmarks can be
 * executed from any CWD.
 */
import type { DatasetConfig } from '../lib/types.js';

/** Resolve a repo-relative path using import.meta.url. */
function repoPath(relative: string): string {
  // import.meta.url = 'file:///workspace/.../benchmarks/configs/standard.ts'
  // Strip 'file://' prefix to get a plain filesystem path
  const url = import.meta.url.startsWith('file://')
    ? import.meta.url.slice('file://'.length)
    : import.meta.url;
  const configsDir = url.substring(0, url.lastIndexOf('/'));
  const benchmarksDir = configsDir.substring(0, configsDir.lastIndexOf('/'));
  const repoRoot = benchmarksDir.substring(0, benchmarksDir.lastIndexOf('/'));
  return `${repoRoot}/${relative}`;
}

/**
 * Build a WDC Products pair-wise split entry. Every split is 4,500 labelled
 * pairs (500 matches) over ~1,000 offers per side; only the corner-case ratio,
 * the seen/unseen ratio and the distinct-offer count vary.
 */
function wdcPairDataset(
  name: string,
  dir: string,
  cell: string,
  recordCount: number,
): DatasetConfig {
  return {
    name,
    mode: 'linkage',
    recordCount,
    trueMatchCount: 500,
    source: `WDC Products (Web Data Commons, ${cell}, pair-wise)`,
    leftPath: repoPath(`benchmarks/datasets/${dir}/left.csv`),
    rightPath: repoPath(`benchmarks/datasets/${dir}/right.csv`),
    mappingPath: repoPath(`benchmarks/datasets/${dir}/positive_mapping.csv`),
    labeledPairsPath: repoPath(`benchmarks/datasets/${dir}/labeled_pairs.csv`),
    encoding: 'utf-8',
    competitorFields: {
      primary: 'title',
      compare: [
        { field: 'title', kind: 'jaroWinkler' },
        { field: 'brand', kind: 'exact' },
        { field: 'description', kind: 'jaroWinkler' },
      ],
    },
  };
}

/**
 * Build a WDC Products multi-class split entry. Every split is 1,000 offers
 * clustered into 500 products of two offers; only the corner-case ratio and
 * the seen/unseen ratio of the test offers vary.
 */
function wdcMultiDataset(name: string, dir: string, cell: string): DatasetConfig {
  return {
    name,
    mode: 'dedupe',
    recordCount: 1000,
    trueMatchCount: 500,
    source: `WDC Products (Web Data Commons, ${cell}, multi-class)`,
    leftPath: repoPath(`benchmarks/datasets/${dir}/offers.csv`),
    rightPath: null,
    mappingPath: repoPath(`benchmarks/datasets/${dir}/positive_mapping.csv`),
    clusterLabelsPath: repoPath(`benchmarks/datasets/${dir}/cluster_labels.csv`),
    encoding: 'utf-8',
    competitorFields: {
      primary: 'title',
      compare: [
        { field: 'title', kind: 'jaroWinkler' },
        { field: 'brand', kind: 'exact' },
        { field: 'description', kind: 'jaroWinkler' },
      ],
    },
  };
}

export const STANDARD_DATASETS: DatasetConfig[] = [
  {
    name: 'DBLP-ACM',
    mode: 'linkage',
    recordCount: 4910,
    trueMatchCount: 2224,
    source: 'Leipzig Group (real bibliographic)',
    leftPath: repoPath('benchmarks/datasets/DBLP-ACM/DBLP2.csv'),
    rightPath: repoPath('benchmarks/datasets/DBLP-ACM/ACM.csv'),
    mappingPath: repoPath('benchmarks/datasets/DBLP-ACM/DBLP-ACM_perfectMapping.csv'),
    encoding: 'latin1',
    competitorFields: {
      primary: 'title',
      compare: [
        { field: 'title', kind: 'jaroWinkler' },
        { field: 'authors', kind: 'jaroWinkler' },
        { field: 'venue', kind: 'exact' },
        { field: 'year', kind: 'exact' },
      ],
    },
  },
  {
    // DBLP-Scholar is the larger bibliographic pair of the Leipzig family:
    // 2,616 DBLP records against 64,263 Scholar records. It carries its own
    // configuration (the DBLP-ACM candidate model does not transfer to the
    // 25x larger catalogue) and exercises blocking at a scale an order of
    // magnitude above DBLP-ACM.
    name: 'DBLP-Scholar',
    mode: 'linkage',
    recordCount: 66879,
    trueMatchCount: 5347,
    source: 'Leipzig Group (real bibliographic)',
    leftPath: repoPath('benchmarks/datasets/DBLP-Scholar/dblp1.csv'),
    rightPath: repoPath('benchmarks/datasets/DBLP-Scholar/scholar.csv'),
    mappingPath: repoPath('benchmarks/datasets/DBLP-Scholar/DBLP-Scholar_perfectMapping.csv'),
    encoding: 'utf-8',
    competitorFields: {
      primary: 'title',
      compare: [
        { field: 'title', kind: 'jaroWinkler' },
        { field: 'authors', kind: 'jaroWinkler' },
        { field: 'venue', kind: 'exact' },
        { field: 'year', kind: 'exact' },
      ],
    },
    competitorTimeoutMs: 600_000,
  },
  // WDC Products pair-wise splits: 4,500 labelled pairs (500 matches) over
  // ~1,000 offers per side. The labelled pairs are the evaluation universe
  // (the harness restricts candidates to it so unlabelled pairs are never
  // counted as negatives), and the L/R side prefixes keep the two id spaces
  // disjoint because most offer ids appear on both sides. recordCount is the
  // number of distinct offers across both sides of the published split.
  wdcPairDataset('WDC-Products', 'wdc-products', '80% corner cases, seen', 1990),
  wdcPairDataset('WDC-Products-50cc', 'wdc-products-50cc', '50% corner cases, seen', 1990),
  wdcPairDataset('WDC-Products-20cc', 'wdc-products-20cc', '20% corner cases, seen', 1990),
  wdcPairDataset(
    'WDC-Products-HalfSeen',
    'wdc-products-80cc-halfseen',
    '80% corner cases, half-seen',
    1987,
  ),
  wdcPairDataset(
    'WDC-Products-Unseen',
    'wdc-products-80cc-unseen',
    '80% corner cases, unseen',
    1986,
  ),
  wdcPairDataset(
    'WDC-Products-50cc-HalfSeen',
    'wdc-products-50cc-halfseen',
    '50% corner cases, half-seen',
    1989,
  ),
  wdcPairDataset(
    'WDC-Products-50cc-Unseen',
    'wdc-products-50cc-unseen',
    '50% corner cases, unseen',
    1989,
  ),
  wdcPairDataset(
    'WDC-Products-20cc-HalfSeen',
    'wdc-products-20cc-halfseen',
    '20% corner cases, half-seen',
    1990,
  ),
  wdcPairDataset(
    'WDC-Products-20cc-Unseen',
    'wdc-products-20cc-unseen',
    '20% corner cases, unseen',
    1989,
  ),
  // WDC Products publishes every split in a multi-class formulation over the
  // same 1,000 offers: 500 products of two offers, the pair-wise split's own
  // offer set. Each row below is one cell of the 3 corner-case ratios x 3
  // seen/unseen ratios test grid; clusters are size 2, so the pairwise
  // decisions a clustering implies are 500 true pairs -- the same count as
  // the pair-wise split.
  wdcMultiDataset('WDC-Products-Multi', 'wdc-products-multi', '80% corner cases, seen'),
  wdcMultiDataset(
    'WDC-Products-Multi-HalfSeen',
    'wdc-products-multi-80cc-halfseen',
    '80% corner cases, half-seen',
  ),
  wdcMultiDataset(
    'WDC-Products-Multi-Unseen',
    'wdc-products-multi-80cc-unseen',
    '80% corner cases, unseen',
  ),
  wdcMultiDataset('WDC-Products-Multi-50cc', 'wdc-products-multi-50cc', '50% corner cases, seen'),
  wdcMultiDataset(
    'WDC-Products-Multi-50cc-HalfSeen',
    'wdc-products-multi-50cc-halfseen',
    '50% corner cases, half-seen',
  ),
  wdcMultiDataset(
    'WDC-Products-Multi-50cc-Unseen',
    'wdc-products-multi-50cc-unseen',
    '50% corner cases, unseen',
  ),
  wdcMultiDataset('WDC-Products-Multi-20cc', 'wdc-products-multi-20cc', '20% corner cases, seen'),
  wdcMultiDataset(
    'WDC-Products-Multi-20cc-HalfSeen',
    'wdc-products-multi-20cc-halfseen',
    '20% corner cases, half-seen',
  ),
  wdcMultiDataset(
    'WDC-Products-Multi-20cc-Unseen',
    'wdc-products-multi-20cc-unseen',
    '20% corner cases, unseen',
  ),
  {
    // Walmart-Amazon (Magellan/DeepMatcher), fixed test split. The 2,049 test
    // pairs (193 matches) are the evaluation universe, the same split the
    // DeepMatcher and Ditto papers report on; candidates are restricted to it
    // so unlabelled pairs never count as false positives.
    name: 'Walmart-Amazon',
    mode: 'linkage',
    recordCount: 24628,
    trueMatchCount: 193,
    source: 'Magellan/DeepMatcher (real cross-retailer, test split, pair-wise)',
    leftPath: repoPath('benchmarks/datasets/Walmart-Amazon/left.csv'),
    rightPath: repoPath('benchmarks/datasets/Walmart-Amazon/right.csv'),
    mappingPath: repoPath('benchmarks/datasets/Walmart-Amazon/positive_mapping.csv'),
    labeledPairsPath: repoPath('benchmarks/datasets/Walmart-Amazon/labeled_pairs.csv'),
    encoding: 'utf-8',
    competitorFields: {
      primary: 'title',
      compare: [
        { field: 'title', kind: 'jaroWinkler' },
        { field: 'brand', kind: 'exact' },
        { field: 'modelno', kind: 'exact' },
      ],
    },
    competitorTimeoutMs: 600_000,
  },
  {
    // Dn7 Walmart-Amazon variant (Papadakis, Zenodo 7252010, based on
    // DeepBlocker): 2,554 Walmart rows against 22,074 Amazon rows with a
    // different schema from the classic DeepMatcher board (title, modelno,
    // price, shipweight, brand, dimensions; no category) and a fixed split of
    // 8,684 test pairs (153 matches). The split is the labelled universe.
    name: 'Walmart-Amazon-Dn7',
    mode: 'linkage',
    recordCount: 24628,
    trueMatchCount: 153,
    source: 'Papadakis Dn7 / DeepBlocker (Walmart-Amazon variant, test split, pair-wise)',
    leftPath: repoPath('benchmarks/datasets/Walmart-Amazon-Dn7/left.csv'),
    rightPath: repoPath('benchmarks/datasets/Walmart-Amazon-Dn7/right.csv'),
    mappingPath: repoPath('benchmarks/datasets/Walmart-Amazon-Dn7/positive_mapping.csv'),
    labeledPairsPath: repoPath('benchmarks/datasets/Walmart-Amazon-Dn7/labeled_pairs.csv'),
    encoding: 'utf-8',
    competitorFields: {
      primary: 'title',
      compare: [
        { field: 'title', kind: 'jaroWinkler' },
        { field: 'brand', kind: 'exact' },
        { field: 'modelno', kind: 'exact' },
      ],
    },
    competitorTimeoutMs: 600_000,
  },
  {
    // iTunes-Amazon (Magellan/DeepMatcher), fixed test split: 109 test pairs
    // (27 matches) over 6,907 iTunes rows against 55,923 Amazon rows. The
    // split is small because it is the published held-out partition, not a
    // sample of the harness's choosing; it is reported at the same protocol
    // as the other pair-wise datasets.
    name: 'iTunes-Amazon',
    mode: 'linkage',
    recordCount: 62830,
    trueMatchCount: 27,
    source: 'Magellan/DeepMatcher (real music catalogue, test split, pair-wise)',
    leftPath: repoPath('benchmarks/datasets/iTunes-Amazon/left.csv'),
    rightPath: repoPath('benchmarks/datasets/iTunes-Amazon/right.csv'),
    mappingPath: repoPath('benchmarks/datasets/iTunes-Amazon/positive_mapping.csv'),
    labeledPairsPath: repoPath('benchmarks/datasets/iTunes-Amazon/labeled_pairs.csv'),
    encoding: 'utf-8',
    competitorFields: {
      primary: 'Song_Name',
      compare: [
        { field: 'Song_Name', kind: 'jaroWinkler' },
        { field: 'Artist_Name', kind: 'exact' },
      ],
    },
    competitorTimeoutMs: 900_000,
  },
  {
    name: 'Abt-Buy',
    mode: 'linkage',
    recordCount: 2173,
    trueMatchCount: 1097,
    source: 'Leipzig Group (real product)',
    leftPath: repoPath('benchmarks/datasets/Abt-Buy/Abt.csv'),
    rightPath: repoPath('benchmarks/datasets/Abt-Buy/Buy.csv'),
    mappingPath: repoPath('benchmarks/datasets/Abt-Buy/abt_buy_perfectMapping.csv'),
    encoding: 'latin1',
    competitorFields: {
      primary: 'name',
      compare: [
        { field: 'name', kind: 'jaroWinkler' },
        { field: 'description', kind: 'jaroWinkler' },
      ],
    },
  },
  {
    name: 'Amazon-Google',
    mode: 'linkage',
    recordCount: 4589,
    trueMatchCount: 1300,
    source: 'Leipzig Group (real cross-retailer)',
    leftPath: repoPath('benchmarks/datasets/Amazon-Google/Amazon.csv'),
    rightPath: repoPath('benchmarks/datasets/Amazon-Google/GoogleProducts.csv'),
    mappingPath: repoPath(
      'benchmarks/datasets/Amazon-Google/Amzon_GoogleProducts_perfectMapping.csv',
    ),
    encoding: 'latin1',
    renameColumns: { name: 'title' },
    competitorFields: {
      primary: 'title',
      compare: [
        { field: 'title', kind: 'jaroWinkler' },
        { field: 'description', kind: 'jaroWinkler' },
        { field: 'manufacturer', kind: 'exact' },
      ],
    },
  },
  {
    // Chinese-variants linkage corpus: one identity written in Simplified and
    // Traditional characters, pinyin in both name orders, homophones, company
    // abbreviations, and formatted contact fields (fullwidth digits, country
    // codes, uppercase and reversed email local parts). Built to exercise the
    // CJK tokenizer, `cjk_fold` blocking and the `cjk_pinyin` scorer.
    name: 'Chinese-Variants',
    mode: 'linkage',
    recordCount: 240,
    trueMatchCount: 90,
    source: 'Generated fixture (deterministic, seed 20261215)',
    leftPath: repoPath('benchmarks/datasets/chinese-variants/left.csv'),
    rightPath: repoPath('benchmarks/datasets/chinese-variants/right.csv'),
    mappingPath: repoPath('benchmarks/datasets/chinese-variants/perfect_mapping.csv'),
    encoding: 'utf-8',
    competitorFields: {
      primary: 'name',
      compare: [
        { field: 'name', kind: 'jaroWinkler' },
        { field: 'organization', kind: 'jaroWinkler' },
        { field: 'city', kind: 'jaroWinkler' },
      ],
    },
  },
  {
    // Real-world Chinese hospital aliases from pppfff/cn-hospital-aliases
    // v1.0.0 (CC BY 4.0): 749 Hanzi aliases for 346 registered institutions.
    // Exercises parallel names, parenthetical aliases, abbreviated short names,
    // historical renames, ordinal conflicts and sibling campuses.
    name: 'Chinese-Hospital-Aliases',
    mode: 'linkage',
    recordCount: 1095,
    trueMatchCount: 749,
    source: 'pppfff/cn-hospital-aliases v1.0.0 (CC BY 4.0; NMPA/CFDI registry)',
    leftPath: repoPath('benchmarks/datasets/chinese-hospital-aliases/left.csv'),
    rightPath: repoPath('benchmarks/datasets/chinese-hospital-aliases/right.csv'),
    mappingPath: repoPath('benchmarks/datasets/chinese-hospital-aliases/perfect_mapping.csv'),
    encoding: 'utf-8',
    competitorFields: {
      primary: 'organization',
      compare: [
        { field: 'organization', kind: 'jaroWinkler' },
        { field: 'city', kind: 'jaroWinkler' },
        { field: 'province', kind: 'jaroWinkler' },
      ],
    },
  },
  {
    // CJK glyph-variant linkage corpus: 240 left and 240 right records, 180
    // true pairs whose name and/or organisation carries one OCR-style glyph
    // error (a character replaced by a standard look-alike from 36 形近字
    // groups), plus 60 distractors including glyph twins. Exercises the
    // `cjk_stroke` scorer and the `stroke` blocking transform.
    name: 'Chinese-Glyph-Variants',
    mode: 'linkage',
    recordCount: 480,
    trueMatchCount: 180,
    source: 'Generated fixture (deterministic, 36 glyph-confusion groups)',
    leftPath: repoPath('benchmarks/datasets/chinese-glyph-variants/left.csv'),
    rightPath: repoPath('benchmarks/datasets/chinese-glyph-variants/right.csv'),
    mappingPath: repoPath('benchmarks/datasets/chinese-glyph-variants/perfect_mapping.csv'),
    encoding: 'utf-8',
    competitorFields: {
      primary: 'name',
      compare: [
        { field: 'name', kind: 'jaroWinkler' },
        { field: 'organization', kind: 'jaroWinkler' },
        { field: 'city', kind: 'jaroWinkler' },
      ],
    },
  },
  {
    // Chinese per-field-ambiguity corpus: 20 groups of five entities. Within a
    // group all entities share four fields and differ only in the fifth
    // (name, organization, email, phone or city). Dropping a comparison leaves
    // the 20 cross pairs indistinguishable from the five true pairs, so every
    // field gets a non-saturated ablation row.
    name: 'Chinese-Field-Ambiguity',
    mode: 'linkage',
    recordCount: 200,
    trueMatchCount: 100,
    source: 'Generated fixture (deterministic per-field ambiguity groups)',
    leftPath: repoPath('benchmarks/datasets/chinese-field-ambiguity/left.csv'),
    rightPath: repoPath('benchmarks/datasets/chinese-field-ambiguity/right.csv'),
    mappingPath: repoPath('benchmarks/datasets/chinese-field-ambiguity/perfect_mapping.csv'),
    encoding: 'utf-8',
    competitorFields: {
      primary: 'name',
      compare: [
        { field: 'name', kind: 'jaroWinkler' },
        { field: 'organization', kind: 'jaroWinkler' },
        { field: 'email', kind: 'exact' },
        { field: 'phone', kind: 'exact' },
        { field: 'city', kind: 'exact' },
      ],
    },
  },
  {
    // Japanese/Korean linkage corpus: one identity written in kana, romaji,
    // Hangul, Revised Romanization or a conventional passport spelling, with
    // halfwidth katakana, macron/wapuro long vowels, fullwidth digits and
    // reformatted contact fields. Exercises the kana/Hangul romanisation in
    // `cjk_pinyin` and the `cjk_romanize` blocking transform.
    name: 'Japanese-Korean-Variants',
    mode: 'linkage',
    recordCount: 240,
    trueMatchCount: 90,
    source: 'Generated fixture (deterministic, seed 20261215)',
    leftPath: repoPath('benchmarks/datasets/japanese-korean-variants/left.csv'),
    rightPath: repoPath('benchmarks/datasets/japanese-korean-variants/right.csv'),
    mappingPath: repoPath('benchmarks/datasets/japanese-korean-variants/perfect_mapping.csv'),
    encoding: 'utf-8',
    competitorFields: {
      primary: 'name',
      compare: [
        { field: 'name', kind: 'jaroWinkler' },
        { field: 'organization', kind: 'jaroWinkler' },
        { field: 'city', kind: 'jaroWinkler' },
      ],
    },
  },
  {
    // FEBRL dataset 3 (Christen and Churches 2004; the copy distributed in
    // splink_datasets, MIT): 5,000 Australian person records carrying 2,000
    // entities, so 1,165 of the records are duplicate variants of another
    // record (clusters up to six). Unlike the deterministic LCG fixture this
    // is the published generator's own output, with its typo, missing and
    // transposition rates. Single table: dedupe, evaluated as pair F1 over the
    // cluster closure and as best B-cubed over the same score ranking.
    name: 'FEBRL-3',
    mode: 'dedupe',
    recordCount: 5000,
    trueMatchCount: 6538,
    source: 'FEBRL dataset 3 (Christen and Churches 2004; via splink_datasets, MIT)',
    leftPath: repoPath('benchmarks/datasets/febrl-3/records.csv'),
    rightPath: null,
    mappingPath: repoPath('benchmarks/datasets/febrl-3/mapping.csv'),
    clusterLabelsPath: repoPath('benchmarks/datasets/febrl-3/cluster_labels.csv'),
    encoding: 'utf-8',
    competitorFields: {
      primary: 'name',
      compare: [
        { field: 'given_name', kind: 'jaroWinkler' },
        { field: 'surname', kind: 'jaroWinkler' },
        { field: 'address_1', kind: 'jaroWinkler' },
        { field: 'postcode', kind: 'exact' },
        { field: 'date_of_birth', kind: 'exact' },
        { field: 'soc_sec_id', kind: 'exact' },
      ],
    },
  },
  {
    // FEBRL dataset 4 (same source): two 5,000-record files of 5,000
    // identities each, one original and one variant per identity, so every
    // left record has exactly one true right partner (5,000 links). Linkage,
    // evaluated on the published perfect mapping.
    name: 'FEBRL-4',
    mode: 'linkage',
    recordCount: 10000,
    trueMatchCount: 5000,
    source: 'FEBRL dataset 4 (Christen and Churches 2004; via splink_datasets, MIT)',
    leftPath: repoPath('benchmarks/datasets/febrl-4/a.csv'),
    rightPath: repoPath('benchmarks/datasets/febrl-4/b.csv'),
    mappingPath: repoPath('benchmarks/datasets/febrl-4/mapping.csv'),
    encoding: 'utf-8',
    competitorFields: {
      primary: 'name',
      compare: [
        { field: 'given_name', kind: 'jaroWinkler' },
        { field: 'surname', kind: 'jaroWinkler' },
        { field: 'address_1', kind: 'jaroWinkler' },
        { field: 'postcode', kind: 'exact' },
        { field: 'date_of_birth', kind: 'exact' },
        { field: 'soc_sec_id', kind: 'exact' },
      ],
    },
  },
];
/**
 * FEBRL synthetic datasets are generated deterministically
 * with a fixed seed rather than loaded from files.
 * This mirrors the LCG-based generator in the original benchmark
 * but with proper documentation of the process.
 */
/**
 * One generated FEBRL record.
 *
 * Declared as a type alias, not an interface: only type aliases get an implicit
 * index signature, and the pipeline entry points accept `Record<string, unknown>`.
 */
export type FebrlRecord = {
  _er_id: number;
  first: string;
  last: string;
  city: string;
  email: string;
  dob: string;
};

export interface FebrlConfig {
  name: string;
  scale: number; // base record count
  dupRate: number; // fraction of records that have duplicates
  seed: number;
}

export const FEBRL_CONFIGS: FebrlConfig[] = [
  { name: 'FEBRL-1000', scale: 1000, dupRate: 0.2, seed: 42 },
  { name: 'FEBRL-5000', scale: 5000, dupRate: 0.2, seed: 42 },
];

/**
 * Generate deterministic FEBRL-style synthetic records.
 *
 * Uses a Lehmer random number generator (Park-Miller minimal standard)
 * for bit-exact reproducibility across runs and platforms.
 */
export function generateFebrlRecords(
  scale: number,
  seed: number,
): {
  records: FebrlRecord[];
  groundTruth: Set<string>;
} {
  let r = seed;
  const nf = (): number => {
    r = (r * 16807) % 2147483647;
    return (r - 1) / 2147483646;
  };

  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(nf() * arr.length)]!;

  const firstNames = [
    'James',
    'Mary',
    'John',
    'Patricia',
    'Robert',
    'Jennifer',
    'Michael',
    'Linda',
    'William',
    'Elizabeth',
    'David',
    'Barbara',
    'Richard',
    'Susan',
    'Joseph',
    'Jessica',
    'Thomas',
    'Sarah',
    'Charles',
    'Karen',
    'Christopher',
    'Nancy',
    'Daniel',
    'Lisa',
    'Matthew',
    'Betty',
    'Anthony',
    'Margaret',
    'Mark',
    'Sandra',
    'Donald',
    'Ashley',
    'Steven',
    'Dorothy',
    'Paul',
    'Kimberly',
    'Andrew',
    'Emily',
    'Joshua',
    'Donna',
    'Kenneth',
    'Michelle',
    'Kevin',
    'Carol',
    'Brian',
    'Amanda',
    'George',
    'Melissa',
  ];
  const lastNames = [
    'Smith',
    'Johnson',
    'Williams',
    'Brown',
    'Jones',
    'Garcia',
    'Miller',
    'Davis',
    'Rodriguez',
    'Martinez',
    'Hernandez',
    'Lopez',
    'Gonzalez',
    'Wilson',
    'Anderson',
    'Thomas',
    'Taylor',
    'Moore',
    'Jackson',
    'Martin',
    'Lee',
    'Perez',
    'Thompson',
    'White',
    'Harris',
    'Sanchez',
    'Clark',
    'Ramirez',
    'Lewis',
    'Robinson',
    'Walker',
    'Young',
    'Allen',
    'King',
    'Wright',
    'Scott',
    'Torres',
    'Nguyen',
    'Hill',
    'Flores',
    'Green',
    'Adams',
    'Nelson',
    'Baker',
    'Hall',
    'Rivera',
    'Campbell',
  ];
  const cities = [
    'New York',
    'Los Angeles',
    'Chicago',
    'Houston',
    'Phoenix',
    'Philadelphia',
    'San Antonio',
    'San Diego',
    'Dallas',
    'Austin',
    'Boston',
    'Seattle',
    'Denver',
    'Portland',
    'Atlanta',
    'Miami',
    'Detroit',
    'Minneapolis',
    'Tampa',
    'Orlando',
  ];

  // Build base records with unique IDs + unique-per-record email for blocking
  const records: FebrlRecord[] = [];
  for (let i = 0; i < scale; i++) {
    records.push({
      _er_id: i,
      first: pick(firstNames),
      last: pick(lastNames),
      city: pick(cities),
      email: `user${i}@example.com`,
      dob: `${String(1950 + Math.floor(nf() * 50)).padStart(4, '0')}-${String(1 + Math.floor(nf() * 12)).padStart(2, '0')}-${String(1 + Math.floor(nf() * 28)).padStart(2, '0')}`,
    });
  }

  // Generate duplicates — realistic variation types
  const dupCount = Math.floor(scale * 0.2);
  for (let i = 0; i < dupCount; i++) {
    const orig = records[i % scale]!;
    // Index-signature reads are `string | undefined` under
    // noUncheckedIndexedAccess; the generator only ever writes strings.
    const origFirst = orig.first;
    const origLast = orig.last;
    const vt = Math.floor(nf() * 5);
    let first: string;
    let last: string;

    switch (vt) {
      case 0: // Adjacent character transposition
        first =
          origFirst.length > 3
            ? origFirst.slice(0, 1) + origFirst.charAt(2) + origFirst.charAt(1) + origFirst.slice(3)
            : origFirst + 'x';
        last =
          origLast.length > 3
            ? origLast.slice(0, -2) +
              origLast.charAt(origLast.length - 1) +
              origLast.charAt(origLast.length - 2)
            : origLast;
        break;
      case 1: // Drop last character
        first = origFirst.length > 2 ? origFirst.slice(0, -1) : origFirst;
        last = origLast;
        break;
      case 2: // Insert extra char
        first = origFirst + 'abcdefghijklmnopqrstuvwxyz'[Math.floor(nf() * 26)];
        last = origLast;
        break;
      case 3: // Nickname (shortened)
        first = origFirst.slice(0, 3);
        last = origLast;
        break;
      default: // Truncated last name
        first = origFirst;
        last = origLast.slice(0, Math.max(3, origLast.length - 2));
    }

    // Duplicates share the same email and DOB (strong matching clues)
    records.push({
      _er_id: scale + i,
      first,
      last,
      city: orig.city,
      email: orig.email,
      dob: orig.dob,
    });
  }

  // Fisher-Yates shuffle
  for (let i = records.length - 1; i > 0; i--) {
    const j = Math.floor(nf() * (i + 1));
    [records[i], records[j]] = [records[j]!, records[i]!];
  }

  const groundTruth = new Set<string>();
  for (let i = 0; i < dupCount; i++) {
    groundTruth.add(`${i % scale}|${scale + i}`);
  }

  return { records, groundTruth };
}
