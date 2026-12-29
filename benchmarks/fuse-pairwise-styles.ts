// CLI: combine the stored scores of two per-pair prompt styles, pair by pair.
//
// Usage:
//   node --import tsx benchmarks/fuse-pairwise-styles.ts \
//     --pair=<label>=<anchoredReport.json>:<ruleGuidedReport.json> \
//     [--pair=...] \
//     [--out=benchmarks/output/pairwise-fusion-report]
//
// Both reports must come from the per-pair arm on the same board and seed, so
// their stored `scores` arrays describe the same pairs in the same order. No
// API call is made: the combiners read the stored scores only.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import {
  FUSION_STRATEGIES,
  alignStyleScores,
  disagreementStats,
  evaluateFusion,
  type FusionStrategy,
} from './lib/pairwise-fusion.js';
import type { PairwiseScoreRow } from './lib/pairwise-decision-arm.js';

const HERE = new URL('.', import.meta.url).pathname;
const OUTPUT_DIR = resolve(HERE, 'output');

interface ScoreReport {
  readonly promptStyle: string;
  readonly scores: readonly PairwiseScoreRow[];
}

interface FusionPairReading {
  readonly label: string;
  readonly anchoredFile: string;
  readonly ruleGuidedFile: string;
  readonly pairs: number;
  readonly positives: number;
  readonly disagreement: ReturnType<typeof disagreementStats>;
  readonly strategies: readonly {
    readonly strategy: FusionStrategy;
    readonly precision: number;
    readonly recall: number;
    readonly f1: number;
  }[];
  readonly bestStrategy: FusionStrategy;
  readonly bestF1: number;
}

interface FusionReport {
  readonly generatedAt: string;
  readonly pairs: readonly FusionPairReading[];
}

/** Parse every `--pair=label=anchored:rule` flag in order. */
export function parsePairFlags(
  argv: readonly string[],
): { label: string; anchored: string; rule: string }[] {
  const pairs: { label: string; anchored: string; rule: string }[] = [];
  for (const arg of argv) {
    if (!arg.startsWith('--pair=')) continue;
    const body = arg.slice('--pair='.length);
    const equals = body.indexOf('=');
    const colon = body.lastIndexOf(':');
    if (equals <= 0 || colon <= equals) {
      throw new Error(`pairwise fusion: malformed --pair flag "${arg}"`);
    }
    pairs.push({
      label: body.slice(0, equals),
      anchored: body.slice(equals + 1, colon),
      rule: body.slice(colon + 1),
    });
  }
  return pairs;
}

function readScores(path: string): ScoreReport {
  return JSON.parse(readFileSync(path, 'utf8')) as ScoreReport;
}

function main(): void {
  const pairs = parsePairFlags(process.argv.slice(2));
  if (pairs.length === 0) {
    throw new Error('pairwise fusion: at least one --pair=<label>=<anchored>:<rule> is required');
  }
  const outFlag = process.argv.find((arg) => arg.startsWith('--out='));
  const out =
    outFlag === undefined
      ? resolve(OUTPUT_DIR, 'pairwise-fusion-report')
      : outFlag.slice('--out='.length);

  const readings: FusionPairReading[] = pairs.map((pair) => {
    const anchored = readScores(pair.anchored);
    const ruleGuided = readScores(pair.rule);
    if (anchored.promptStyle !== 'anchored') {
      throw new Error(`pairwise fusion: ${pair.anchored} is not an anchored report`);
    }
    if (ruleGuided.promptStyle !== 'rule-guided') {
      throw new Error(`pairwise fusion: ${pair.rule} is not a rule-guided report`);
    }
    const aligned = alignStyleScores(anchored.scores, ruleGuided.scores);
    const strategies = FUSION_STRATEGIES.map((strategy) => {
      const confusion = evaluateFusion(aligned, strategy);
      return {
        strategy,
        precision: confusion.precision,
        recall: confusion.recall,
        f1: confusion.f1,
      };
    });
    const best = strategies.reduce((a, b) => (b.f1 > a.f1 ? b : a));
    return {
      label: pair.label,
      anchoredFile: basename(pair.anchored),
      ruleGuidedFile: basename(pair.rule),
      pairs: aligned.anchored.length,
      positives: aligned.anchored.filter((row) => row.positive).length,
      disagreement: disagreementStats(aligned),
      strategies,
      bestStrategy: best.strategy,
      bestF1: best.f1,
    };
  });

  const report: FusionReport = { generatedAt: new Date().toISOString(), pairs: readings };
  mkdirSync(resolve(out, '..'), { recursive: true });
  writeFileSync(`${out}.json`, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  const markdown = renderFusionMarkdown(report);
  writeFileSync(`${out}.md`, markdown, 'utf8');
  console.log(markdown);
}

function renderFusionMarkdown(report: FusionReport): string {
  const pct = (value: number): string => (value * 100).toFixed(2);
  const lines: string[] = [
    '# Per-pair score fusion — anchored × rule-guided (stored scores, no API call)',
    '',
    '| Cell | Pairs | Pos | rule-only (true) | anchored-only (true) | both (true) | anchored F1 | rule-guided F1 | max F1 | min F1 | mean F1 | best |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
  ];
  for (const pair of report.pairs) {
    const f1 = (strategy: FusionStrategy): string =>
      pct(pair.strategies.find((row) => row.strategy === strategy)!.f1);
    const d = pair.disagreement;
    lines.push(
      `| ${pair.label} | ${pair.pairs} | ${pair.positives} | ${d.ruleOnly} (${d.ruleOnlyTrue}) | ${d.anchoredOnly} (${d.anchoredOnlyTrue}) | ${d.both} (${d.bothTrue}) | ${f1('anchored')} | ${f1('rule-guided')} | ${f1('max')} | ${f1('min')} | ${f1('mean')} | ${pair.bestStrategy} ${pct(pair.bestF1)} |`,
    );
  }
  lines.push('');
  for (const pair of report.pairs) {
    lines.push(`## ${pair.label}`);
    lines.push('');
    lines.push('| Strategy | Precision | Recall | F1 |');
    lines.push('| --- | ---: | ---: | ---: |');
    for (const row of pair.strategies) {
      lines.push(
        `| ${row.strategy} | ${pct(row.precision)} | ${pct(row.recall)} | ${pct(row.f1)} |`,
      );
    }
    lines.push('');
  }
  lines.push(`Generated ${report.generatedAt}.`);
  lines.push('');
  return lines.join('\n');
}

if (process.argv[1]?.endsWith('fuse-pairwise-styles.ts')) {
  main();
}
