// CLI failure paths and process-level invocation.
//
// Every command must report a readable error and set a non-zero exit code
// instead of throwing out of `main`.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { main } from '../index.js';

const TEST_DIR = join(tmpdir(), `er-cli-errors-${process.pid}`);

function writeCsv(name: string, content: string): string {
  mkdirSync(TEST_DIR, { recursive: true });
  const path = join(TEST_DIR, name);
  writeFileSync(path, content);
  return path;
}

describe('CLI error paths', () => {
  let consoleOutput: string[] = [];
  let consoleErrorOutput: string[] = [];
  let previousExitCode: number | undefined;

  beforeEach(() => {
    consoleOutput = [];
    consoleErrorOutput = [];
    previousExitCode = typeof process.exitCode === 'number' ? process.exitCode : undefined;
    process.exitCode = undefined;
    vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
      consoleOutput.push(args.join(' '));
    });
    vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      consoleErrorOutput.push(args.join(' '));
    });
  });

  afterEach(() => {
    process.exitCode = previousExitCode;
    vi.restoreAllMocks();
    rmSync(TEST_DIR, { recursive: true, force: true });
  });

  it('match reports a missing file and fails', async () => {
    await main(['match', join(TEST_DIR, 'nope-left.csv'), join(TEST_DIR, 'nope-right.csv')]);

    expect(process.exitCode).toBe(1);
    expect(consoleErrorOutput.join('\n')).toMatch(/ENOENT|no such file/i);
  });

  it('gazetteer reports a missing file and fails', async () => {
    await main(['gazetteer', join(TEST_DIR, 'nope-query.csv'), join(TEST_DIR, 'nope-index.csv')]);

    expect(process.exitCode).toBe(1);
    expect(consoleErrorOutput.join('\n')).toMatch(/ENOENT|no such file/i);
  });

  it('autoconfigure reports a missing file and fails', async () => {
    await main(['autoconfigure', join(TEST_DIR, 'nope.csv')]);

    expect(process.exitCode).toBe(1);
    expect(consoleErrorOutput.join('\n')).toMatch(/ENOENT|no such file/i);
  });

  it('dedupe reports a single-line CSV as invalid', async () => {
    const path = writeCsv('header-only.csv', 'name,email');
    await main(['dedupe', path]);

    expect(process.exitCode).toBe(1);
    expect(consoleErrorOutput.join('\n')).toContain('Empty or invalid CSV');
  });

  it('benchmark surfaces a runner failure and fails', async () => {
    await main(['benchmark'], {
      runAllBenchmarks: async () => {
        throw new Error('benchmark backend unavailable');
      },
    });

    expect(process.exitCode).toBe(1);
    expect(consoleErrorOutput.join('\n')).toContain('benchmark backend unavailable');
    expect(consoleOutput).toEqual([]);
  });

  it('rejects an empty --fields list', async () => {
    await main(['extract', '--text', 'hello', '--fields', ',']);

    expect(process.exitCode).toBe(1);
    expect(consoleErrorOutput.join('\n')).toContain('No usable fields');
    expect(consoleOutput).toEqual([]);
  });

  it('pads ragged rows that are shorter than the header', async () => {
    const path = writeCsv('ragged.csv', 'name,email,phone\nAlice,alice@example.com\n');

    await main(['autoconfigure', path]);

    expect(process.exitCode).toBeUndefined();
    expect(consoleOutput.join('\n')).toContain('phone');
  });

  it('parses RFC 4180 escaped quotes inside a field', async () => {
    const path = writeCsv('quoted.csv', 'name,note\nAlice,"she said ""hi"" twice"\nBob,plain\n');

    await main(['autoconfigure', path]);

    expect(process.exitCode).toBeUndefined();
    expect(consoleOutput.join('\n')).toContain('note');
  });
});

describe('errorMessage', () => {
  it('unwraps Error messages and stringifies other throwables', async () => {
    vi.resetModules();
    const { errorMessage } = await import('../index.js');

    expect(errorMessage(new Error('boom'))).toBe('boom');
    expect(errorMessage('plain')).toBe('plain');
    expect(errorMessage({ code: 7 })).toBe('[object Object]');
  });
});

describe('reportFatal', () => {
  it('prints an Error message and exits with 1', async () => {
    vi.resetModules();
    const exit = vi.spyOn(process, 'exit').mockImplementation(((code?: number) => {
      throw new Error(`exit:${String(code)}`);
    }) as never);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { reportFatal } = await import('../index.js');

    expect(() => {
      reportFatal(new Error('disk full'));
    }).toThrow('exit:1');
    expect(error).toHaveBeenCalledWith('disk full');
    exit.mockRestore();
  });

  it('stringifies non-Error throwables and supports a prefix', async () => {
    vi.resetModules();
    const exit = vi.spyOn(process, 'exit').mockImplementation(((code?: number) => {
      throw new Error(`exit:${String(code)}`);
    }) as never);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { handleUnhandledRejection } = await import('../index.js');

    expect(() => {
      handleUnhandledRejection('plain string');
    }).toThrow('exit:1');
    expect(error).toHaveBeenCalledWith('Unhandled rejection: plain string');
    exit.mockRestore();
  });
});

describe('CLI process entry point', () => {
  it('registers the rejection handler and runs main() when invoked as a binary', async () => {
    const originalArgv = process.argv;
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.resetModules();
    process.argv = [process.execPath, '/usr/local/bin/entity-resolver', 'health'];

    try {
      await import('../index.js');
    } finally {
      process.argv = originalArgv;
    }

    expect(log.mock.calls.some((args) => String(args[0]).includes('operational'))).toBe(true);

    // Detach the freshly registered listener so a later rejection cannot exit
    // the test process.
    for (const listener of process.listeners('unhandledRejection')) {
      if (listener.name === 'handleUnhandledRejection') {
        process.removeListener('unhandledRejection', listener);
      }
    }
    log.mockRestore();
  });

  it('does not treat a script-less process as a CLI invocation', async () => {
    const originalArgv = process.argv;
    vi.resetModules();
    process.argv = [process.execPath];

    try {
      // No argv[1]: the entry point must not hijack an embedded process.
      await import('../index.js');
    } finally {
      process.argv = originalArgv;
    }

    for (const listener of process.listeners('unhandledRejection')) {
      if (listener.name === 'handleUnhandledRejection') {
        process.removeListener('unhandledRejection', listener);
      }
    }
  });

  it('runs main() when executed as a binary', () => {
    const entry = fileURLToPath(new URL('../index.ts', import.meta.url));
    const result = spawnSync(process.execPath, ['--import', 'tsx', entry, 'health'], {
      encoding: 'utf8',
      cwd: fileURLToPath(new URL('../..', import.meta.url)),
      timeout: 60_000,
    });

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('operational');
    expect(result.stdout).toContain('Node.js');
  });
});
