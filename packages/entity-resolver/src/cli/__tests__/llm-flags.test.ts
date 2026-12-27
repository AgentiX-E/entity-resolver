/**
 * CLI control of the bounded LLM gate.
 *
 * The product must let a user switch the model on and off from the command
 * line, with the same defaults the benchmark measured, and must fail loudly
 * when the switch is on without a key or with a malformed limit.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { writeFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { main } from '../index.js';
import { resetCircuitBreaker } from '../../llm/scorer.js';

const TEST_DIR = join(tmpdir(), `er-cli-llm-${Date.now()}`);

function writeTempCsv(name: string, content: string): string {
  if (!existsSync(TEST_DIR)) mkdirSync(TEST_DIR, { recursive: true });
  const path = join(TEST_DIR, name);
  writeFileSync(path, content);
  return path;
}

const DUPLICATES_CSV = `name,email,city
John Smith,john@example.com,New York
John Smith,john@example.com,New York
Mary Jones,mary@example.com,Austin
Mary Jones,mary@example.com,Austin`;

const LEFT_CSV = `name,email,city
John Smith,john@example.com,New York`;

const RIGHT_CSV = `name,email,city
John Smith,john@example.com,New York`;

function verdictResponse(score: number): Response {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ score, reasoning: 'stub' }) } }],
      usage: { prompt_tokens: 10, completion_tokens: 3 },
    }),
    { status: 200 },
  );
}

describe('CLI LLM gate flags', () => {
  let logs: string[];
  let errors: string[];
  let originalKey: string | undefined;
  let originalReviewerKey: string | undefined;
  let bodies: string[];

  beforeEach(() => {
    originalKey = process.env.DEEPSEEK_API_KEY;
    originalReviewerKey = process.env.ZHIPU_API_KEY;
    delete process.env.DEEPSEEK_API_KEY;
    delete process.env.ZHIPU_API_KEY;
    logs = [];
    errors = [];
    bodies = [];
    process.exitCode = 0;
    resetCircuitBreaker();
    vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
      logs.push(args.map(String).join(' '));
    });
    vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      errors.push(args.map(String).join(' '));
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    if (originalKey === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = originalKey;
    if (originalReviewerKey === undefined) delete process.env.ZHIPU_API_KEY;
    else process.env.ZHIPU_API_KEY = originalReviewerKey;
    process.exitCode = 0;
    try {
      if (existsSync(TEST_DIR)) rmSync(TEST_DIR, { recursive: true, force: true });
    } catch {
      /* ignore cleanup errors */
    }
  });

  it('requires DEEPSEEK_API_KEY when --use-llm is on', async () => {
    const csv = writeTempCsv('dup.csv', DUPLICATES_CSV);
    await main(['dedupe', csv, '--use-llm']);
    expect(process.exitCode).toBe(1);
    expect(errors.join('\n')).toContain('DEEPSEEK_API_KEY');
  });

  it('keeps the model off when --use-llm is absent or explicitly false', async () => {
    const csv = writeTempCsv('dup.csv', DUPLICATES_CSV);
    vi.stubGlobal('fetch', () => {
      throw new Error('the model must not be called');
    });
    await main(['dedupe', csv]);
    expect(process.exitCode).toBe(0);
    await main(['dedupe', csv, '--use-llm=false']);
    expect(process.exitCode).toBe(0);
    expect(logs.join('\n')).not.toContain('Boundary gate');
  });

  it('rejects a non-boolean --use-llm value', async () => {
    const csv = writeTempCsv('dup.csv', DUPLICATES_CSV);
    await main(['dedupe', csv, '--use-llm=maybe']);
    expect(process.exitCode).toBe(1);
    expect(errors.join('\n')).toContain('--use-llm must be true/false');
  });

  it('runs the gate on dedupe with the measured defaults and reports its spend', async () => {
    process.env.DEEPSEEK_API_KEY = 'test-key';
    const csv = writeTempCsv('dup.csv', DUPLICATES_CSV);
    vi.stubGlobal('fetch', (_url: string, init?: RequestInit) => {
      bodies.push(String(init?.body ?? ''));
      return Promise.resolve(verdictResponse(0.9));
    });

    await main(['dedupe', csv, '--use-llm', '--gate-below', '4']);

    expect(process.exitCode).toBe(0);
    expect(bodies.length).toBeGreaterThan(0);
    const request = JSON.parse(bodies[0]!) as { model: string; max_tokens: number };
    expect(request.model).toBe('deepseek-chat');
    expect(request.max_tokens).toBe(900);
    expect(logs.join('\n')).toContain('Boundary gate:');
    expect(logs.join('\n')).toContain('pairs read');
  });

  it('forwards model, batch size and per-pair completion cap', async () => {
    process.env.DEEPSEEK_API_KEY = 'test-key';
    const csv = writeTempCsv('dup.csv', DUPLICATES_CSV);
    vi.stubGlobal('fetch', (_url: string, init?: RequestInit) => {
      bodies.push(String(init?.body ?? ''));
      return Promise.resolve(verdictResponse(0.9));
    });

    await main([
      'dedupe',
      csv,
      '--use-llm',
      '--llm-model',
      'custom-model',
      '--gate-pairs',
      '4',
      '--gate-below',
      '4',
      '--gate-budget',
      '50000',
      '--gate-max-tokens',
      '400',
      '--gate-batch',
      '2',
    ]);

    expect(process.exitCode).toBe(0);
    const request = JSON.parse(bodies[0]!) as {
      model: string;
      max_tokens: number;
      messages: { content: string }[];
    };
    expect(request.model).toBe('custom-model');
    expect(request.max_tokens).toBe(800);
    expect(request.messages[1]!.content).toContain('Pair 2:');
  });

  it('refuses to promote a below-cut pair whose verdict is under --gate-promotion-threshold', async () => {
    process.env.DEEPSEEK_API_KEY = 'test-key';
    const csv = writeTempCsv('dup.csv', DUPLICATES_CSV);
    vi.stubGlobal('fetch', () => Promise.resolve(verdictResponse(0.7)));

    await main([
      'dedupe',
      csv,
      '--use-llm',
      '--gate-below',
      '4',
      '--gate-promotion-threshold',
      '0.9',
    ]);

    expect(process.exitCode).toBe(0);
    expect(logs.join('\n')).toContain('0 promoted');
  });

  it('re-asks rejected above-cut pairs with the conflict prompt when --gate-second-opinion is on', async () => {
    process.env.DEEPSEEK_API_KEY = 'test-key';
    const csv = writeTempCsv('dup.csv', DUPLICATES_CSV);
    const prompts: string[] = [];
    vi.stubGlobal('fetch', (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        messages: { content: string }[];
      };
      const content = body.messages.map((m) => m.content).join('\n');
      prompts.push(content);
      // The first pass rejects everything; the conflict-framed re-ask confirms.
      return Promise.resolve(
        verdictResponse(content.includes('CONFLICTS, not similarities') ? 0.95 : 0.1),
      );
    });

    await main([
      'dedupe',
      csv,
      '--use-llm',
      '--gate-second-opinion',
      '--gate-second-opinion-threshold',
      '0.9',
      '--gate-second-opinion-floor',
      '0',
    ]);

    expect(process.exitCode).toBe(0);
    expect(prompts.some((p) => p.includes('CONFLICTS, not similarities'))).toBe(true);
    expect(logs.join('\n')).toContain('Boundary gate:');
    expect(logs.join('\n')).toMatch(/re-asked, \d+ recovered/);
  });

  it('requires ZHIPU_API_KEY when --gate-reviewer is on', async () => {
    process.env.DEEPSEEK_API_KEY = 'test-key';
    const csv = writeTempCsv('dup.csv', DUPLICATES_CSV);
    await main(['dedupe', csv, '--use-llm', '--gate-reviewer']);
    expect(process.exitCode).toBe(1);
    expect(errors.join('\n')).toContain('ZHIPU_API_KEY');
  });

  it('reviews rejected above-cut pairs with the independent Zhipu model and reports its recovery', async () => {
    process.env.DEEPSEEK_API_KEY = 'test-key';
    process.env.ZHIPU_API_KEY = 'zhipu-key';
    const csv = writeTempCsv('dup.csv', DUPLICATES_CSV);
    const calls: { url: string; body: string }[] = [];
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
      const body = String(init?.body ?? '{}');
      calls.push({ url: url, body });
      // The first pass rejects everything; the reviewer confirms no conflict.
      return Promise.resolve(
        verdictResponse(body.includes('CONFLICTS, not similarities') ? 0.95 : 0.1),
      );
    });

    await main([
      'dedupe',
      csv,
      '--use-llm',
      '--gate-reviewer',
      '--gate-reviewer-model',
      'glm-4.7-flashx',
      '--gate-reviewer-threshold',
      '0.9',
      '--gate-reviewer-floor',
      '0',
    ]);

    expect(process.exitCode).toBe(0);
    const reviews = calls.filter((call) => call.url.includes('bigmodel.cn'));
    expect(reviews.length).toBeGreaterThan(0);
    const review = JSON.parse(reviews[0]!.body) as {
      model: string;
      thinking?: { type: string };
      messages: { content: string }[];
    };
    expect(review.model).toBe('glm-4.7-flashx');
    expect(review.thinking).toStrictEqual({ type: 'disabled' });
    expect(review.messages[1]!.content).toContain('CONFLICTS, not similarities');
    expect(logs.join('\n')).toContain('Boundary gate:');
    expect(logs.join('\n')).toContain('reviewed');
    expect(logs.join('\n')).toContain('recovered');
  });

  it('defaults the reviewer to the free GLM model when no model flag is given', async () => {
    process.env.DEEPSEEK_API_KEY = 'test-key';
    process.env.ZHIPU_API_KEY = 'zhipu-key';
    const csv = writeTempCsv('dup.csv', DUPLICATES_CSV);
    const models: string[] = [];
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
      const body = String(init?.body ?? '{}');
      if (url.includes('bigmodel.cn')) {
        models.push((JSON.parse(body) as { model: string }).model);
        return Promise.resolve(verdictResponse(0.95));
      }
      return Promise.resolve(verdictResponse(0.1));
    });
    await main(['dedupe', csv, '--use-llm', '--gate-reviewer', '--gate-reviewer-floor', '0']);
    expect(process.exitCode).toBe(0);
    expect(models.length).toBeGreaterThan(0);
    expect(new Set(models)).toStrictEqual(new Set(['glm-4.7-flash']));
  });

  it('reports why a neutral reviewer abstained in the gate summary', async () => {
    process.env.DEEPSEEK_API_KEY = 'test-key';
    process.env.ZHIPU_API_KEY = 'zhipu-key';
    const csv = writeTempCsv('dup.csv', DUPLICATES_CSV);
    vi.stubGlobal('fetch', (url: string) => {
      if (url.includes('bigmodel.cn')) return Promise.resolve(verdictResponse(0.5));
      return Promise.resolve(verdictResponse(0.1));
    });
    await main(['dedupe', csv, '--use-llm', '--gate-reviewer', '--gate-reviewer-floor', '0']);
    expect(process.exitCode).toBe(0);
    expect(logs.join('\n')).toMatch(/reviewed, 0 recovered \(\d+ declined neutral\)/);
  });

  it('runs the gate on match (link) and reports its spend', async () => {
    process.env.DEEPSEEK_API_KEY = 'test-key';
    const left = writeTempCsv('left.csv', LEFT_CSV);
    const right = writeTempCsv('right.csv', RIGHT_CSV);
    vi.stubGlobal('fetch', (_url: string, init?: RequestInit) => {
      bodies.push(String(init?.body ?? ''));
      return Promise.resolve(verdictResponse(0.9));
    });

    await main(['match', left, right, '--use-llm', '--gate-below', '2']);

    expect(process.exitCode).toBe(0);
    expect(bodies.length).toBeGreaterThan(0);
    expect(logs.join('\n')).toContain('Boundary gate:');
  });

  it('rejects malformed numeric gate limits before any request', async () => {
    process.env.DEEPSEEK_API_KEY = 'test-key';
    const csv = writeTempCsv('dup.csv', DUPLICATES_CSV);
    vi.stubGlobal('fetch', () => {
      throw new Error('the model must not be called');
    });

    for (const [flag, value, message] of [
      ['--gate-pairs', '0', '--gate-pairs must be a positive integer'],
      ['--gate-budget', '0', '--gate-budget must be a positive integer'],
      ['--gate-max-tokens', '1.5', '--gate-max-tokens must be a positive integer'],
      ['--gate-batch', '-1', '--gate-batch must be a positive integer'],
      ['--gate-below', '-1', '--gate-below must be a non-negative integer'],
      [
        '--gate-promotion-threshold',
        '1.5',
        '--gate-promotion-threshold must be a number between 0 and 1',
      ],
      [
        '--gate-promotion-threshold',
        'abc',
        '--gate-promotion-threshold must be a number between 0 and 1',
      ],
      [
        '--gate-second-opinion-threshold',
        '1.5',
        '--gate-second-opinion-threshold must be a number between 0 and 1',
      ],
      [
        '--gate-second-opinion-threshold',
        'abc',
        '--gate-second-opinion-threshold must be a number between 0 and 1',
      ],
      [
        '--gate-second-opinion-floor',
        '1.5',
        '--gate-second-opinion-floor must be a number between 0 and 1',
      ],
      [
        '--gate-second-opinion-floor',
        'abc',
        '--gate-second-opinion-floor must be a number between 0 and 1',
      ],
      [
        '--gate-reviewer-threshold',
        '1.5',
        '--gate-reviewer-threshold must be a number between 0 and 1',
      ],
      ['--gate-reviewer-floor', 'abc', '--gate-reviewer-floor must be a number between 0 and 1'],
    ] as const) {
      process.exitCode = 0;
      errors = [];
      await main(['dedupe', csv, '--use-llm', flag, value]);
      expect(process.exitCode).toBe(1);
      expect(errors.join('\n')).toContain(message);
    }
  });

  it('documents the LLM switches in help', async () => {
    await main(['--help']);
    const help = logs.join('\n');
    expect(help).toContain('--use-llm');
    expect(help).toContain('--gate-pairs');
    expect(help).toContain('--gate-below');
    expect(help).toContain('--gate-budget');
    expect(help).toContain('--gate-promotion-threshold');
    expect(help).toContain('--gate-second-opinion');
    expect(help).toContain('--gate-second-opinion-threshold');
    expect(help).toContain('--gate-second-opinion-floor');
    expect(help).toContain('--gate-reviewer');
    expect(help).toContain('--gate-reviewer-model');
    expect(help).toContain('--gate-reviewer-threshold');
    expect(help).toContain('--gate-reviewer-floor');
    expect(help).toContain('ZHIPU_API_KEY');
    expect(help).toContain('DEEPSEEK_API_KEY');
  });
});
