import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  ABLATION_DATASETS,
  mergeAblationShards,
  parseShardArg,
  renderAblationMarkdown,
  selectShard,
  type AblationRow,
} from '../suites/ablation.js';

function row(dataset: string, variant: string, spread = 0, f1 = 0.5): AblationRow {
  return {
    dataset,
    variant,
    description: `${dataset} ${variant}`,
    f1,
    precision: 0.5,
    recall: 0.5,
    candidatePairs: 10,
    ms: 1,
    deltaF1: variant === 'full' ? 0 : -0.01,
    spread,
  };
}

/** One dataset's two variants, in the order the suite emits them. */
function datasetRows(dataset: string): AblationRow[] {
  return [row(dataset, 'full', 0, 0.6), row(dataset, 'drop:title')];
}

describe('selectShard', () => {
  it('partitions the declared list into disjoint, exhaustive shards', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 4; i++) {
      for (const d of selectShard(ABLATION_DATASETS, i, 4)) {
        expect(seen.has(d)).toBe(false);
        seen.add(d);
      }
    }
    expect(seen.size).toBe(ABLATION_DATASETS.length);
  });

  it('keeps declared order inside a shard and handles every count', () => {
    expect(selectShard(['a', 'b', 'c', 'd', 'e'], 0, 2)).toEqual(['a', 'c', 'e']);
    expect(selectShard(['a', 'b', 'c', 'd', 'e'], 1, 2)).toEqual(['b', 'd']);
    expect(selectShard(['a', 'b'], 0, 1)).toEqual(['a', 'b']);
    expect(selectShard(['a'], 2, 3)).toEqual([]);
  });

  it('rejects an invalid index or count instead of silently returning nothing', () => {
    expect(() => selectShard(['a'], 1, 1)).toThrow(/shard index/);
    expect(() => selectShard(['a'], -1, 2)).toThrow(/shard index/);
    expect(() => selectShard(['a'], 0, 0)).toThrow(/shard count/);
    expect(() => selectShard(['a'], 0.5, 2)).toThrow(/shard index/);
  });
});

describe('parseShardArg', () => {
  it('parses index/count and returns undefined when absent', () => {
    expect(parseShardArg(undefined)).toBeUndefined();
    expect(parseShardArg('0/4')).toEqual({ index: 0, count: 4 });
    expect(parseShardArg(' 3/4 ')).toEqual({ index: 3, count: 4 });
  });

  it('rejects malformed or out-of-range specs', () => {
    expect(() => parseShardArg('0')).toThrow(/<index>\/<count>/);
    expect(() => parseShardArg('a/b')).toThrow(/<index>\/<count>/);
    expect(() => parseShardArg('-1/4')).toThrow(/<index>\/<count>/);
    expect(() => parseShardArg('4/4')).toThrow(/out of range/);
    expect(() => parseShardArg('0/0')).toThrow(/out of range/);
  });
});

describe('mergeAblationShards', () => {
  it('orders rows by ABLATION_DATASETS regardless of shard order', () => {
    const shards = [0, 1, 2, 3].map((i) =>
      selectShard(ABLATION_DATASETS, i, 4).flatMap((d) => datasetRows(d)),
    );
    // Feed the shards in reverse: the merged rows must still follow the board.
    const merged = mergeAblationShards([...shards].reverse());
    expect(merged.length).toBe(ABLATION_DATASETS.length * 2);
    expect(merged.map((r) => r.dataset)).toEqual(ABLATION_DATASETS.flatMap((d) => [d, d]));
    // Variant order inside a dataset is preserved (full first, then the drop).
    expect(merged[0]!.variant).toBe('full');
    expect(merged[1]!.variant).toBe('drop:title');
  });

  it('refuses missing or unexpected datasets and duplicate variants', () => {
    const full = ABLATION_DATASETS.flatMap((d) => datasetRows(d));
    expect(() => mergeAblationShards([full.slice(2)])).toThrow(/missing ablation datasets/);
    expect(() => mergeAblationShards([full, [row('Not-A-Dataset', 'full')]])).toThrow(
      /unexpected ablation dataset/,
    );
    expect(() => mergeAblationShards([[row(ABLATION_DATASETS[0]!, 'full')]])).toThrow(
      /missing ablation datasets/,
    );
    // A dataset may carry several variant rows inside its own shard, but it
    // may not appear in two shards, and one variant may not repeat.
    const dupDataset = [full, datasetRows(ABLATION_DATASETS[0]!)];
    expect(() => mergeAblationShards(dupDataset)).toThrow(/more than one shard/);
    const dupVariantAcrossShards = [full, [full[0]!]];
    expect(() => mergeAblationShards(dupVariantAcrossShards)).toThrow(/more than one shard/);
    const twiceInOneShard = [[...full, full[0]!]];
    expect(() => mergeAblationShards(twiceInOneShard)).toThrow(/duplicate ablation row/);
  });

  it('refuses a non-zero spread: an unreproducible row never merges', () => {
    const bad = ABLATION_DATASETS.flatMap((d) =>
      d === 'Abt-Buy' ? [row(d, 'full'), row(d, 'drop:title', 0.02)] : datasetRows(d),
    );
    expect(() => mergeAblationShards([bad])).toThrow(/not reproducible: Abt-Buy\/drop:title/);
  });
});

describe('merge-ablation CLI', () => {
  it('merges shard files into the canonical pair and removes the shards', () => {
    const dir = mkdtempSync(join(tmpdir(), 'merge-ablation-'));
    try {
      for (const shard of [0, 1]) {
        const rows = selectShard(ABLATION_DATASETS, shard, 2).flatMap((d) => datasetRows(d));
        // The suite emits the shard in the same order selectShard returns.
        writeFileSync(
          join(dir, `ablation-report-${shard}.json`),
          JSON.stringify({ generatedAt: '2026-01-01T00:00:00.000Z', rows }),
        );
        writeFileSync(join(dir, `ablation-report-${shard}.md`), 'shard\n');
      }
      const script = resolve('benchmarks/merge-ablation.ts');
      const out = execFileSync(
        'node',
        ['--import', 'tsx', script, '--shards=0,1', `--out=${dir}`],
        { encoding: 'utf8' },
      );
      expect(out).toContain(`merged ${ABLATION_DATASETS.length * 2} rows`);
      const merged = JSON.parse(readFileSync(join(dir, 'ablation-report.json'), 'utf8')) as {
        rows: AblationRow[];
      };
      expect(merged.rows.map((r) => r.dataset)).toEqual(ABLATION_DATASETS.flatMap((d) => [d, d]));
      expect(existsSync(join(dir, 'ablation-report-0.json'))).toBe(false);
      // The markdown is the suite's own renderer over the merged rows.
      expect(readFileSync(join(dir, 'ablation-report.md'), 'utf8')).toBe(
        `${renderAblationMarkdown(merged.rows)}\n`,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('defaults to benchmarks/output when --out is absent', () => {
    // The failure message names the file it tried to open, which pins the
    // default directory without writing to the repository's output folder.
    expect(() =>
      execFileSync(
        'node',
        ['--import', 'tsx', resolve('benchmarks/merge-ablation.ts'), '--shards=99'],
        {
          encoding: 'utf8',
          stdio: 'pipe',
        },
      ),
    ).toThrow(/benchmarks[\\/]output[\\/]ablation-report-99\.json/);
  });

  it('keeps the shard files with --keep-shards', () => {
    const dir = mkdtempSync(join(tmpdir(), 'merge-ablation-'));
    try {
      for (const shard of [0, 1]) {
        const rows = selectShard(ABLATION_DATASETS, shard, 2).flatMap((d) => datasetRows(d));
        writeFileSync(
          join(dir, `ablation-report-${shard}.json`),
          JSON.stringify({ generatedAt: '2026-01-01T00:00:00.000Z', rows }),
        );
        writeFileSync(join(dir, `ablation-report-${shard}.md`), 'shard\n');
      }
      execFileSync(
        'node',
        [
          '--import',
          'tsx',
          resolve('benchmarks/merge-ablation.ts'),
          '--shards=0,1',
          '--keep-shards',
          `--out=${dir}`,
        ],
        { encoding: 'utf8' },
      );
      expect(existsSync(join(dir, 'ablation-report-0.json'))).toBe(true);
      expect(existsSync(join(dir, 'ablation-report-1.json'))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('exits non-zero when a shard file is missing', () => {
    const dir = mkdtempSync(join(tmpdir(), 'merge-ablation-'));
    try {
      const script = resolve('benchmarks/merge-ablation.ts');
      expect(() =>
        execFileSync('node', ['--import', 'tsx', script, '--shards=7', `--out=${dir}`], {
          encoding: 'utf8',
          stdio: 'pipe',
        }),
      ).toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('builds the package in the merge job before the merge step', () => {
    // The merge renders through the suite's markdown renderer, which imports
    // the built package; a missing Build step fails the job at import time
    // (ERR_MODULE_NOT_FOUND on packages/entity-resolver/dist/index.js).
    const yml = readFileSync(resolve('.github/workflows/benchmark.yml'), 'utf8');
    const start = yml.indexOf('  ablation-merge:');
    expect(start).toBeGreaterThan(-1);
    const job = yml.slice(start);
    const build = job.indexOf('name: Build');
    const merge = job.indexOf('merge-ablation.ts');
    expect(build).toBeGreaterThan(-1);
    expect(merge).toBeGreaterThan(build);
  });
});
