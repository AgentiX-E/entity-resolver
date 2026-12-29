// Tests for the cost ledger: day grouping, report scanning and rendering.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, expect, afterEach } from 'vitest';
import {
  readLedgerEntries,
  renderLedger,
  runLedgerCli,
  summariseLedger,
  type LedgerEntry,
} from '../cost-ledger.js';

const directories: string[] = [];

afterEach(() => {
  while (directories.length > 0) rmSync(directories.pop()!, { recursive: true, force: true });
});

function tempDir(): string {
  const directory = mkdtempSync(join(tmpdir(), 'ledger-'));
  directories.push(directory);
  return directory;
}

describe('summariseLedger', () => {
  it('groups runs by UTC day and sums cost and tokens', () => {
    const entries: LedgerEntry[] = [
      {
        file: 'a.json',
        at: '2026-12-29T00:20:00.000Z',
        costUSD: 2.5,
        promptTokens: 1000,
        completionTokens: 100,
      },
      {
        file: 'b.json',
        at: '2026-12-29T07:48:00.000Z',
        costUSD: 1.25,
        promptTokens: 2000,
        completionTokens: 200,
      },
      {
        file: 'c.json',
        at: '2026-12-30T01:00:00.000Z',
        costUSD: 0.5,
        promptTokens: 500,
        completionTokens: 50,
      },
    ];
    const ledger = summariseLedger(entries);
    expect(ledger.days).toEqual([
      { day: '2026-12-29', runs: 2, costUSD: 3.75, promptTokens: 3000, completionTokens: 300 },
      { day: '2026-12-30', runs: 1, costUSD: 0.5, promptTokens: 500, completionTokens: 50 },
    ]);
    expect(ledger.runs).toBe(3);
    expect(ledger.costUSD).toBeCloseTo(4.25, 6);
    expect(ledger.promptTokens).toBe(3500);
    expect(ledger.completionTokens).toBe(350);
  });

  it('returns an empty ledger for no entries', () => {
    expect(summariseLedger([])).toEqual({
      days: [],
      runs: 0,
      costUSD: 0,
      promptTokens: 0,
      completionTokens: 0,
    });
  });
});

describe('readLedgerEntries', () => {
  it('reads report-shaped files and skips everything else', () => {
    const directory = tempDir();
    writeFileSync(
      join(directory, 'with-time.json'),
      JSON.stringify({
        costUSD: 2,
        promptTokens: 10,
        completionTokens: 2,
        generatedAt: '2026-12-29T01:00:00.000Z',
      }),
    );
    writeFileSync(
      join(directory, 'no-time.json'),
      JSON.stringify({ costUSD: 1.5, promptTokens: 5, completionTokens: 1 }),
    );
    writeFileSync(join(directory, 'no-cost.json'), JSON.stringify({ f1: 0.8 }));
    writeFileSync(join(directory, 'broken.json'), '{not json');
    writeFileSync(join(directory, 'notes.md'), 'ignore me');

    const entries = readLedgerEntries(directory);
    expect(entries.map((entry) => entry.file)).toEqual(['no-time.json', 'with-time.json']);
    const withTime = entries.find((entry) => entry.file === 'with-time.json')!;
    expect(withTime.costUSD).toBe(2);
    expect(withTime.promptTokens).toBe(10);
    expect(withTime.completionTokens).toBe(2);
    expect(withTime.at).toBe('2026-12-29T01:00:00.000Z');
    const noTime = entries.find((entry) => entry.file === 'no-time.json')!;
    expect(Number.isNaN(Date.parse(noTime.at))).toBe(false);
  });

  it('defaults token counts to zero when a report omits them', () => {
    const directory = tempDir();
    writeFileSync(join(directory, 'cost-only.json'), JSON.stringify({ costUSD: 0.25 }));
    const [entry] = readLedgerEntries(directory);
    expect(entry).toMatchObject({
      file: 'cost-only.json',
      costUSD: 0.25,
      promptTokens: 0,
      completionTokens: 0,
    });
  });
});

describe('renderLedger', () => {
  it('renders every day, filters from a date and prints a total', () => {
    const ledger = summariseLedger([
      {
        file: 'a.json',
        at: '2026-12-28T23:00:00.000Z',
        costUSD: 1,
        promptTokens: 100,
        completionTokens: 10,
      },
      {
        file: 'b.json',
        at: '2026-12-29T01:00:00.000Z',
        costUSD: 2,
        promptTokens: 200,
        completionTokens: 20,
      },
    ]);
    const full = renderLedger(ledger);
    expect(full).toContain('2026-12-28');
    expect(full).toContain('2026-12-29');
    expect(full).toContain('total         2    3.000000');
    const filtered = renderLedger(ledger, '2026-12-29');
    expect(filtered).not.toContain('2026-12-28');
    expect(filtered).toContain('2026-12-29');
    expect(filtered).toContain('total         1    2.000000');
  });

  it('renders a zero total when the filter matches no day', () => {
    const ledger = summariseLedger([
      {
        file: 'a.json',
        at: '2026-12-28T23:00:00.000Z',
        costUSD: 1,
        promptTokens: 1,
        completionTokens: 1,
      },
    ]);
    expect(renderLedger(ledger, '2027-01-01')).toContain('total         0    0.000000');
  });
});

describe('runLedgerCli', () => {
  it('renders a directory given on the command line and filters from --since', () => {
    const directory = tempDir();
    writeFileSync(
      join(directory, 'a.json'),
      JSON.stringify({
        costUSD: 2,
        promptTokens: 10,
        completionTokens: 2,
        generatedAt: '2026-12-29T01:00:00.000Z',
      }),
    );
    writeFileSync(
      join(directory, 'b.json'),
      JSON.stringify({
        costUSD: 3,
        promptTokens: 20,
        completionTokens: 4,
        generatedAt: '2026-12-30T01:00:00.000Z',
      }),
    );
    const full = runLedgerCli([`--dir=${directory}`]);
    expect(full).toContain('total         2    5.000000');
    const filtered = runLedgerCli([`--dir=${directory}`, '--since=2026-12-30']);
    expect(filtered).not.toContain('2026-12-29');
    expect(filtered).toContain('total         1    3.000000');
  });

  it('reads the default output directory when --dir is absent', () => {
    expect(runLedgerCli([])).toContain('total');
  });
});
