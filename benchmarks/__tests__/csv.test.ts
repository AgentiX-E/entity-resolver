// Tests for the pandas-backed CSV loader: quoting, embedded newlines and the
// stdout buffer that large boards need.
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CSV_MAX_BUFFER_BYTES, loadCsvViaPython } from '../lib/csv.js';

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('loadCsvViaPython', () => {
  it('reads quoted fields with embedded commas and newlines', () => {
    const dir = mkdtempSync(join(tmpdir(), 'csv-test-'));
    dirs.push(dir);
    const path = join(dir, 'sample.csv');
    writeFileSync(path, 'id,title,note\n1,"Alpha, Beta","line one\nline two"\n2,Gamma,\n', 'utf8');
    const rows = loadCsvViaPython(path, 'utf-8');
    expect(rows).toEqual([
      { id: '1', title: 'Alpha, Beta', note: 'line one\nline two' },
      { id: '2', title: 'Gamma', note: '' },
    ]);
  });

  it('allows a buffer large enough for the 200,000-row Block medium table', () => {
    expect(CSV_MAX_BUFFER_BYTES).toBeGreaterThanOrEqual(512 * 1024 * 1024);
  });
});
