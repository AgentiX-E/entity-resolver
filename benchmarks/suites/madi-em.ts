/**
 * MaDI-Bench entity-matching stage board.
 *
 * MaDI-Bench (Steiner, Peeters and Bizer, University of Mannheim, 2026,
 * arXiv:2606.30371) is an end-to-end data integration benchmark: schema
 * matching, value normalization, blocking, entity matching and data fusion over
 * 20 tasks in five domains (companies, games, music, papers, products). This
 * board measures the entity-matching stage of the four domains whose base
 * source tables are small enough to ship a reproducible download recipe for
 * (companies, games, music, products; papers is 100 MB of JSONL and stays out
 * of the committed recipe).
 *
 * Protocol:
 * - Inputs are the base task's source tables projected onto the target schema
 *   with the task's gold schema mapping (`sm_mapping_gold.json`) — schema
 *   matching is not measured here, and values are raw (the paper's pipelines
 *   normalize first; this board reports the raw zero-config stage and, for
 *   products, a second arm over unit/text-normalised records).
 * - The pair universe is the task's held-out test split (`*_test.csv`), one or
 *   more source pairs per domain; as in our other pair-wise boards candidate
 *   pairs outside the labelled universe are neither predictions nor false
 *   positives.
 * - Two figures are reported per source pair: `bestF1` is the best operating
 *   point on the test universe (the same protocol as our classic boards);
 *   `valCalibrated` chooses the cut on the task's validation split and applies
 *   that cut to the test split, which is what the paper's validation-tuned
 *   pipelines report. The domain score is the unweighted mean over its source
 *   pairs, matching `EntityMatchingEvaluator.evaluate_matching` averaged over
 *   pairs.
 * - Zero labels, zero tokens: `autoConfigure` produces the whole configuration
 *   and the Fellegi-Sunter EM fit is unsupervised.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { bestOperatingPoint, keyedAtThreshold, pairKey, rankScore } from '../lib/metrics.js';
import type { ClassificationMetrics } from '../lib/types.js';
import { loadCsvViaPython } from '../lib/csv.js';
import { normalizeProductRecord } from '../lib/products-normalization.js';

/** Pinned MaDI-Bench commit the board's dataset recipe downloads from. */
export const MADI_COMMIT = '062058d09c8abd97026e6d4e9908b433753f58d3';

export interface MadiPairSpec {
  readonly name: string;
  readonly leftSource: string;
  readonly rightSource: string;
  readonly leftAlias: string;
  readonly rightAlias: string;
  readonly testFile: string;
  readonly valFile: string;
}

export interface MadiDomainSpec {
  readonly name: string;
  readonly pairs: readonly MadiPairSpec[];
}

/** Base tasks of the four domains carried on this board. */
export const MADI_DOMAINS: readonly MadiDomainSpec[] = [
  {
    name: 'companies',
    pairs: [
      {
        name: 'forbes_dbpedia',
        leftSource: 'forbes',
        rightSource: 'dbpedia',
        leftAlias: 'forbes',
        rightAlias: 'dbpedia',
        testFile: 'forbes_2_dbpedia_test.csv',
        valFile: 'forbes_2_dbpedia_val.csv',
      },
      {
        name: 'forbes_fullcontact',
        leftSource: 'forbes',
        rightSource: 'fullcontact',
        leftAlias: 'forbes',
        rightAlias: 'fullcontact',
        testFile: 'forbes_2_fullcontact_test.csv',
        valFile: 'forbes_2_fullcontact_val.csv',
      },
    ],
  },
  {
    name: 'games',
    pairs: [
      {
        name: 'dbpedia_metacritic',
        leftSource: 'dbpedia',
        rightSource: 'metacritic',
        leftAlias: 'dbpedia',
        rightAlias: 'metacritic',
        testFile: 'dbpedia_2_metacritic_test.csv',
        valFile: 'metacritic_2_dbpedia_val.csv',
      },
      {
        name: 'dbpedia_sales',
        leftSource: 'dbpedia',
        rightSource: 'sales',
        leftAlias: 'dbpedia',
        rightAlias: 'sales',
        testFile: 'dbpedia_2_sales_test.csv',
        valFile: 'dbpedia_2_sales_val.csv',
      },
    ],
  },
  {
    name: 'music',
    pairs: [
      {
        name: 'musicbrainz_discogs',
        leftSource: 'musicbrainz',
        rightSource: 'discogs',
        leftAlias: 'mbrainz',
        rightAlias: 'discogs',
        testFile: 'musicbrainz_2_discogs_test.csv',
        valFile: 'musicbrainz_2_discogs_val.csv',
      },
      {
        name: 'musicbrainz_lastfm',
        leftSource: 'musicbrainz',
        rightSource: 'lastfm',
        leftAlias: 'mbrainz',
        rightAlias: 'lastFM',
        testFile: 'musicbrainz_2_lastfm_test.csv',
        valFile: 'musicbrainz_2_lastfm_val.csv',
      },
    ],
  },
  {
    name: 'products',
    pairs: [
      {
        name: 'prod1_prod2',
        leftSource: 'dataset_1',
        rightSource: 'dataset_2',
        leftAlias: 'dataset_1',
        rightAlias: 'dataset_2',
        testFile: 'prod1_to_prod2_test.csv',
        valFile: 'prod1_to_prod2_val.csv',
      },
      {
        name: 'prod1_prod3',
        leftSource: 'dataset_1',
        rightSource: 'dataset_3',
        leftAlias: 'dataset_1',
        rightAlias: 'dataset_3',
        testFile: 'prod1_to_prod3_test.csv',
        valFile: 'prod1_to_prod3_val.csv',
      },
      {
        name: 'prod1_prod4',
        leftSource: 'dataset_1',
        rightSource: 'dataset_4',
        leftAlias: 'dataset_1',
        rightAlias: 'dataset_4',
        testFile: 'prod1_to_prod4_test.csv',
        valFile: 'prod1_to_prod4_val.csv',
      },
    ],
  },
];

/**
 * Published MaDI-Bench entity-matching stage F1 for the base tasks, from
 * `results/scores_v2.json` of the same commit. P2 is the best-of-breed
 * committee pipeline; P3 is the LLM workflow. Both normalize values before
 * matching.
 */
export const MADI_PUBLISHED_EM_F1: Readonly<Record<string, { p2: number; p3: number }>> = {
  companies: { p2: 0.8928571428571428, p3: 0.9068253255500673 },
  games: { p2: 0.6729661133214433, p3: 0.6315126050420168 },
  music: { p2: 0.9483985986030724, p3: 0.9810318974918211 },
  products: { p2: 0.8548248048248048, p3: 0.659992 },
};

/** A schema mapping entry as stored in `sm_mapping_gold.json`. */
export interface MadiMappingRow {
  readonly source_dataset: string;
  readonly source_column: string;
  readonly target_column: string | null;
}

/**
 * Project a source table onto the target schema using the gold mapping.
 *
 * Every record gets an `id` that carries the source alias so that distinct
 * sources never collide even when they number their rows from zero (the
 * products domain does). Columns mapped to `id` are folded into that key;
 * unmapped source columns and mappings with a null target are dropped.
 */
export function projectToTargetSchema(
  rows: readonly Record<string, unknown>[],
  sourceDataset: string,
  mapping: readonly MadiMappingRow[],
  alias: string,
): Array<Record<string, string>> {
  const columns = mapping
    .filter((m) => m.source_dataset === sourceDataset && m.target_column !== null)
    .map((m) => ({ from: m.source_column, to: m.target_column as string }));
  return rows.map((row, index) => {
    const first = Object.keys(row)[0];
    const idValue = (first === undefined ? undefined : row[first]) ?? index;
    const out: Record<string, string> = { id: `${alias}_${String(idValue)}` };
    for (const { from, to } of columns) {
      if (to === 'id') continue;
      const value = row[from];
      out[to] = value === undefined || value === null ? '' : String(value);
    }
    return out;
  });
}

/** One labelled pair file row after parsing. */
export interface PairRow {
  readonly a: string;
  readonly b: string;
  readonly label: boolean;
}

/** Parse a MaDI pair CSV into labelled rows (header-less or `id1,id2,label`). */
export function parsePairCsv(content: string): PairRow[] {
  const lines = content
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/);
  const rows: PairRow[] = [];
  for (let i = 0; i < lines.length; i++) {
    const fields = lines[i]!.split(',').map((f) => f.trim().replace(/^"|"$/g, ''));
    if (fields.length < 3) continue;
    if (i === 0 && fields[0]!.toLowerCase() === 'id1') continue;
    const label = fields[2]!.toLowerCase();
    rows.push({ a: fields[0]!, b: fields[1]!, label: label === 'true' || label === '1' });
  }
  return rows;
}

/**
 * Build the canonical pair key for a MaDI pair row.
 *
 * Source ids can already carry a source prefix (`dbpedia_4865`, `mbrainz_1`)
 * and the validation file of a source pair may list the two sides in the
 * reverse order of its test file. The key uses the alias that matches the id's
 * prefix and falls back to the positional alias, and is unordered, so both
 * orientations resolve to the same key as the projected records.
 */
export function madiPairKey(row: PairRow, leftAlias: string, rightAlias: string): string {
  const aIsRight = !row.a.startsWith(leftAlias) && row.a.startsWith(rightAlias);
  const aliasA = aIsRight ? rightAlias : leftAlias;
  const aliasB = aIsRight ? leftAlias : rightAlias;
  return pairKey(`${aliasA}_${row.a}`, `${aliasB}_${row.b}`);
}

export interface PairOutcome {
  readonly name: string;
  readonly leftRows: number;
  readonly rightRows: number;
  readonly positives: number;
  readonly candidates: number;
  readonly positivesInCandidates: number;
  readonly bestF1: number;
  readonly bestPrecision: number;
  readonly bestRecall: number;
  readonly bestThreshold: number;
  readonly valThreshold: number | null;
  readonly valF1: number | null;
  readonly testAtValF1: number | null;
  readonly testAtValPrecision: number | null;
  readonly testAtValRecall: number | null;
  readonly wallMs: number;
}

/** Normalised-products arm of one domain (products only). */
export interface NormalizedDomainOutcome {
  readonly pairs: readonly PairOutcome[];
  readonly macroBestF1: number;
  readonly macroTestAtValF1: number | null;
}

export interface DomainOutcome {
  readonly name: string;
  readonly pairs: readonly PairOutcome[];
  readonly macroBestF1: number;
  readonly macroTestAtValF1: number | null;
  readonly publishedP2: number;
  readonly publishedP3: number;
  /** Present for products: the same zero-config pipeline after unit/text normalisation. */
  readonly normalized?: NormalizedDomainOutcome;
}

export interface MadiEmReport {
  readonly commit: string;
  readonly domains: readonly DomainOutcome[];
}

function loadSourceRows(domainDir: string, source: string): Array<Record<string, unknown>> {
  const csvPath = path.join(domainDir, 'data', `${source}.csv`);
  if (fs.existsSync(csvPath)) return loadCsvViaPython(csvPath, 'utf-8');
  const jsonPath = path.join(domainDir, 'data', `${source}.json`);
  const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf-8')) as Array<Record<string, unknown>>;
  return raw;
}

function loadMapping(mappingPath: string): MadiMappingRow[] {
  const gold = JSON.parse(fs.readFileSync(mappingPath, 'utf-8')) as {
    mappings: MadiMappingRow[];
  };
  return gold.mappings;
}

function readLabeledSets(
  dir: string,
  spec: MadiPairSpec,
): {
  testUniverse: Set<string>;
  testPositives: Set<string>;
  valUniverse: Set<string>;
  valPositives: Set<string>;
} {
  const build = (file: string) => {
    const full = path.join(dir, file);
    const universe = new Set<string>();
    const positives = new Set<string>();
    if (!fs.existsSync(full)) return { universe, positives };
    for (const row of parsePairCsv(fs.readFileSync(full, 'utf-8'))) {
      const key = madiPairKey(row, spec.leftAlias, spec.rightAlias);
      universe.add(key);
      if (row.label) positives.add(key);
    }
    return { universe, positives };
  };
  const test = build(spec.testFile);
  const val = build(spec.valFile);
  return {
    testUniverse: test.universe,
    testPositives: test.positives,
    valUniverse: val.universe,
    valPositives: val.positives,
  };
}

/**
 * Score one candidate split at a cut produced by {@link bestOperatingPoint}.
 *
 * The operating-point sweep ranks on `rankScore` — the un-saturated weight in
 * bits whenever the engine emits it — and returns its cut in those units.
 * `computeMetrics` compares probabilities instead, which saturate at 1.0 and
 * sit on a completely different scale, so feeding the sweep's cut to it
 * predicts nothing at all. Re-ranking the split on the same keyed weight and
 * cutting there keeps the validation cut transferable.
 */
export function scoreSplitAtCut(
  pairs: readonly {
    leftId: number;
    rightId: number;
    score: number;
    probability?: number;
    weight?: number;
  }[],
  positives: Set<string>,
  leftIds: string[],
  rightIds: string[],
  cut: number,
): ClassificationMetrics {
  return keyedAtThreshold(
    pairs.map((p) => ({
      key: pairKey(leftIds[p.leftId] ?? String(p.leftId), rightIds[p.rightId] ?? String(p.rightId)),
      score: rankScore(p),
    })),
    positives,
    cut,
  );
}

/** Run the zero-config pipeline on the entity-matching stage of every domain. */
export async function runMadiEntityMatchingBoard(datasetRoot: string): Promise<MadiEmReport> {
  const core = (await import(
    new URL('../../packages/entity-resolver/dist/index.js', import.meta.url).href
  )) as any;
  const domains: DomainOutcome[] = [];
  const mean = (values: number[]) =>
    values.length === 0 ? 0 : values.reduce((s, v) => s + v, 0) / values.length;

  for (const domain of MADI_DOMAINS) {
    const domainDir = path.join(datasetRoot, domain.name);
    const mapping = loadMapping(path.join(domainDir, 'schemamatching', 'sm_mapping_gold.json'));
    const outcomes: PairOutcome[] = [];
    const normalizedOutcomes: PairOutcome[] = [];

    const scorePair = async (
      name: string,
      left: Array<Record<string, string>>,
      right: Array<Record<string, string>>,
      testUniverse: Set<string>,
      testPositives: Set<string>,
      valUniverse: Set<string>,
      valPositives: Set<string>,
    ): Promise<PairOutcome> => {
      const t0 = performance.now();
      // Fields are detected over both sides: a target attribute that only one
      // side carries (a rare field in a sparse schema) must still be compared.
      const { config } = core.autoConfigure([...left, ...right]);
      // Score the whole candidate set. `linkRecords` returns only pairs at or
      // above `config.matchThreshold` (0.5 by default), and a best-operating-
      // point sweep over a list truncated at an arbitrary default cut cannot
      // recover a true match scoring below it: the pair is silently dropped
      // from the ranked list and counted as a false negative. Every cut the
      // engine can produce belongs in the sweep, so the board asks for all
      // candidate pairs and lets `bestOperatingPoint` choose the threshold.
      config.matchThreshold = 0;
      const result = await core.linkRecords(
        left.map((r) => ({ ...r })),
        right.map((r) => ({ ...r })),
        config,
      );
      const wallMs = Math.round(performance.now() - t0);

      type RawPair = {
        readonly leftId: number;
        readonly rightId: number;
        readonly score: number;
        readonly probability?: number;
        readonly weight?: number;
      };
      const rawPairs = result.scoredPairs as readonly RawPair[];
      const scored: Array<{
        leftId: number;
        rightId: number;
        score: number;
        probability: number | undefined;
        weight?: number;
      }> = rawPairs
        .filter((p) => p.leftId < left.length && p.rightId >= left.length)
        .map((p) => ({
          leftId: p.leftId,
          rightId: p.rightId - left.length,
          score: p.score,
          probability: p.probability,
          ...(p.weight === undefined ? {} : { weight: p.weight }),
        }));
      const leftIds = left.map((r) => r.id ?? '');
      const rightIds = right.map((r) => r.id ?? '');
      const keyOfPair = (p: { leftId: number; rightId: number }) =>
        pairKey(leftIds[p.leftId]!, rightIds[p.rightId]!);
      const positivesInCandidates = scored.filter((p) => testPositives.has(keyOfPair(p))).length;
      const testPairs = scored.filter((p) => testUniverse.has(keyOfPair(p)));
      const best = bestOperatingPoint(testPairs, testPositives, leftIds, rightIds, 0.5);

      let valThreshold: number | null = null;
      let valF1: number | null = null;
      let testAtValF1: number | null = null;
      let testAtValPrecision: number | null = null;
      let testAtValRecall: number | null = null;
      if (valUniverse.size > 0) {
        const valPairs = scored.filter((p) => valUniverse.has(keyOfPair(p)));
        const valBest = bestOperatingPoint(valPairs, valPositives, leftIds, rightIds, 0.5);
        valThreshold = valBest.threshold;
        valF1 = valBest.metrics.f1;
        // The sweep ranks on the un-saturated weight in bits, so its cut is in
        // bits as well; applying that cut to probabilities compares two
        // different scales and predicts nothing.
        const testAtVal = scoreSplitAtCut(
          testPairs,
          testPositives,
          leftIds,
          rightIds,
          valBest.threshold,
        );
        testAtValF1 = testAtVal.f1;
        testAtValPrecision = testAtVal.precision;
        testAtValRecall = testAtVal.recall;
      }

      return {
        name,
        leftRows: left.length,
        rightRows: right.length,
        positives: testPositives.size,
        candidates: scored.length,
        positivesInCandidates,
        bestF1: best.metrics.f1,
        bestPrecision: best.metrics.precision,
        bestRecall: best.metrics.recall,
        bestThreshold: best.threshold,
        valThreshold,
        valF1,
        testAtValF1,
        testAtValPrecision,
        testAtValRecall,
        wallMs,
      };
    };

    for (const spec of domain.pairs) {
      const leftRows = loadSourceRows(domainDir, spec.leftSource);
      const rightRows = loadSourceRows(domainDir, spec.rightSource);
      // Products gold mappings name their sources `products_N` while the task
      // files are `dataset_N.json`; every other domain uses the file stem.
      const mappingKey = (source: string) => source.replace(/^dataset_/, 'products_');
      const left = projectToTargetSchema(
        leftRows,
        mappingKey(spec.leftSource),
        mapping,
        spec.leftAlias,
      );
      const right = projectToTargetSchema(
        rightRows,
        mappingKey(spec.rightSource),
        mapping,
        spec.rightAlias,
      );
      const { testUniverse, testPositives, valUniverse, valPositives } = readLabeledSets(
        path.join(domainDir, 'entitymatching'),
        spec,
      );

      outcomes.push(
        await scorePair(
          spec.name,
          left,
          right,
          testUniverse,
          testPositives,
          valUniverse,
          valPositives,
        ),
      );
      if (domain.name === 'products') {
        // The normalisation arm runs the identical pipeline over records
        // cleaned by the bench-side products rules; nothing enters the engine.
        normalizedOutcomes.push(
          await scorePair(
            spec.name,
            left.map(normalizeProductRecord),
            right.map(normalizeProductRecord),
            testUniverse,
            testPositives,
            valUniverse,
            valPositives,
          ),
        );
      }
    }

    const published = MADI_PUBLISHED_EM_F1[domain.name]!;
    domains.push({
      name: domain.name,
      pairs: outcomes,
      macroBestF1: mean(outcomes.map((o) => o.bestF1)),
      macroTestAtValF1: outcomes.every((o) => o.testAtValF1 !== null)
        ? mean(outcomes.map((o) => o.testAtValF1 as number))
        : null,
      publishedP2: published.p2,
      publishedP3: published.p3,
      ...(domain.name === 'products'
        ? {
            normalized: {
              pairs: normalizedOutcomes,
              macroBestF1: mean(normalizedOutcomes.map((o) => o.bestF1)),
              macroTestAtValF1: normalizedOutcomes.every((o) => o.testAtValF1 !== null)
                ? mean(normalizedOutcomes.map((o) => o.testAtValF1 as number))
                : null,
            },
          }
        : {}),
    });
  }

  return { commit: MADI_COMMIT, domains };
}

/** Render the board as a markdown table for the iteration report. */
export function renderMadiEmMarkdown(report: MadiEmReport): string {
  const lines = [
    '| Domain | Source pair | Positives | Candidates | Best F1 | Val-calibrated test F1 | P2 (paper) | P3 (LLM, paper) |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];
  for (const domain of report.domains) {
    for (const pair of domain.pairs) {
      lines.push(
        `| ${domain.name} | ${pair.name} | ${pair.positives} | ${pair.candidates} | ` +
          `${pair.bestF1.toFixed(4)} | ` +
          `${pair.testAtValF1 === null ? '—' : pair.testAtValF1.toFixed(4)} | ` +
          `${domain.publishedP2.toFixed(4)} | ${domain.publishedP3.toFixed(4)} |`,
      );
    }
  }
  const normalizedDomains = report.domains.filter((d) => d.normalized !== undefined);
  if (normalizedDomains.length > 0) {
    lines.push(
      '',
      '## Products normalised arm (bench-side unit/text canonicalisation)',
      '',
      '| Source pair | Baseline best F1 | Normalised best F1 | Δ | Normalised val-calibrated F1 |',
      '| --- | ---: | ---: | ---: | ---: |',
    );
    for (const domain of normalizedDomains) {
      const baseline = new Map(domain.pairs.map((p) => [p.name, p]));
      for (const pair of domain.normalized!.pairs) {
        const base = baseline.get(pair.name);
        const delta = base === undefined ? 0 : pair.bestF1 - base.bestF1;
        lines.push(
          `| ${pair.name} | ${base === undefined ? '—' : base.bestF1.toFixed(4)} | ` +
            `${pair.bestF1.toFixed(4)} | ${delta >= 0 ? '+' : ''}${delta.toFixed(4)} | ` +
            `${pair.testAtValF1 === null ? '—' : pair.testAtValF1.toFixed(4)} |`,
        );
      }
      lines.push(
        `| **macro** | ${domain.macroBestF1.toFixed(4)} | ${domain.normalized!.macroBestF1.toFixed(4)} | ` +
          `${domain.normalized!.macroBestF1 - domain.macroBestF1 >= 0 ? '+' : ''}${(
            domain.normalized!.macroBestF1 - domain.macroBestF1
          ).toFixed(4)} | ` +
          `${domain.normalized!.macroTestAtValF1 === null ? '—' : domain.normalized!.macroTestAtValF1.toFixed(4)} |`,
      );
    }
  }
  return `${lines.join('\n')}\n`;
}

/** Resolve the committed dataset directory for the board. */
export function madiDatasetRoot(): string {
  const url = new URL('../datasets/madi-em', import.meta.url).href;
  return decodeURIComponent(url.replace(/^file:\/\//, ''));
}

/** Write the JSON and markdown report next to the other benchmark outputs. */
export async function runAndWriteMadiEmSuite(
  datasetRoot: string = madiDatasetRoot(),
): Promise<MadiEmReport> {
  const report = await runMadiEntityMatchingBoard(datasetRoot);
  const outDir = decodeURIComponent(new URL('../output/', import.meta.url).pathname);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(
    path.join(outDir, 'madi-em-report.json'),
    `${JSON.stringify(report, null, 2)}\n`,
    'utf-8',
  );
  fs.writeFileSync(
    path.join(outDir, 'madi-em-report.md'),
    `# MaDI-Bench entity-matching stage (base tasks, zero-config; products normalisation arm)\n\n` +
      `Pinned commit: \`${report.commit}\`.\n\n` +
      renderMadiEmMarkdown(report),
    'utf-8',
  );
  return report;
}
