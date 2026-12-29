// Tests for the pandas-backed CSV loader. The loader shells out to python, so
// the tests stub the child process: they assert the exact command and stdout
// buffer the loader requests and how it decodes the reply, without depending
// on pandas being installed in the unit-test environment.
import { describe, expect, it, vi, beforeEach } from 'vitest';

const execSync = vi.fn();

vi.mock('node:child_process', () => ({
  execSync: (command: string, options: unknown) => execSync(command, options),
}));

const { CSV_MAX_BUFFER_BYTES, loadCsvViaPython } = await import('../lib/csv.js');

beforeEach(() => {
  execSync.mockReset();
});

describe('loadCsvViaPython', () => {
  it('requests a stdout buffer large enough for the Block medium table', () => {
    execSync.mockReturnValue('[{"id":"1","title":"Alpha"}]');
    const rows = loadCsvViaPython('/data/tableA.csv', 'utf-8');
    expect(rows).toEqual([{ id: '1', title: 'Alpha' }]);
    const options = execSync.mock.calls[0]![1] as { maxBuffer: number; encoding: string };
    expect(options.maxBuffer).toBe(CSV_MAX_BUFFER_BYTES);
    expect(CSV_MAX_BUFFER_BYTES).toBeGreaterThanOrEqual(512 * 1024 * 1024);
    expect(options.encoding).toBe('utf-8');
  });

  it('reads the file with the requested encoding and applies renames', () => {
    execSync.mockReturnValue('[]');
    loadCsvViaPython('/data/leipzig.csv', 'latin-1', { name: 'title' });
    const command = execSync.mock.calls[0]![0] as string;
    expect(command).toContain("encoding='latin-1'");
    expect(command).toContain("d=d.rename(columns={'name':'title'})");
  });

  it('returns an empty list for an empty table', () => {
    execSync.mockReturnValue('[]');
    expect(loadCsvViaPython('/data/empty.csv', 'utf-8')).toEqual([]);
  });
});
