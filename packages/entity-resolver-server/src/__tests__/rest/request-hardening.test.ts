// Request hardening: JSON parse failures, the shared error boundary, and the
// graceful-shutdown drain loop.
import { describe, it, expect } from 'vitest';
import { createApp, drainConnections } from '../../rest/app.js';

const POST_ROUTES = [
  '/api/v1/dedupe',
  '/api/v1/autoconfigure',
  '/api/v1/diagnostics/waterfall',
  '/api/v1/gazetteer',
  '/api/v1/link',
  '/api/v1/benchmarks/run',
  '/api/v1/extract',
  '/api/v1/mcp/execute',
  '/api/v1/dashboard/data',
];

function post(app: ReturnType<typeof createApp>, path: string, body: string) {
  return app.request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
}

describe('malformed JSON bodies', () => {
  const app = createApp();

  for (const path of POST_ROUTES) {
    it(`rejects malformed JSON on ${path} with 400`, async () => {
      const res = await post(app, path, '{not: valid json');

      expect(res.status).toBe(400);
      const body = (await res.json()) as Record<string, unknown>;
      expect(body.error).toBe('Invalid JSON in request body');
    });
  }
});

describe('error boundary', () => {
  it('maps a tool failure to 500 without leaking a stack in production mode', async () => {
    const app = createApp();
    const res = await post(app, '/api/v1/mcp/execute', JSON.stringify({ tool: 'nope' }));

    expect(res.status).toBe(500);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.error).toBe('Unknown tool: nope');
    expect(body.detail).toBeUndefined();
  });

  it('attaches the stack when debug is enabled', async () => {
    const app = createApp({ debug: true });
    const res = await post(app, '/api/v1/mcp/execute', JSON.stringify({ tool: 'nope' }));

    expect(res.status).toBe(500);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.error).toBe('Unknown tool: nope');
    expect(body.detail).toBeTypeOf('string');
    expect(body.detail as string).toContain('Unknown tool');
  });

  it('keeps the status of an HTTPException raised by middleware', async () => {
    const app = createApp({ maxBodySize: 16 });
    const res = await post(
      app,
      '/api/v1/dedupe',
      JSON.stringify({ records: [{ a: 'x'.repeat(64) }] }),
    );

    expect(res.status).toBe(413);
  });

  it('propagates a pipeline failure as 500 with the domain message', async () => {
    const app = createApp();
    const res = await post(app, '/api/v1/dedupe', JSON.stringify({ records: [{ name: null }] }));

    expect(res.status).toBe(500);
    const body = (await res.json()) as Record<string, unknown>;
    expect(String(body.error)).toContain('Cannot estimate parameters');
  });
});

describe('endpoints that degrade instead of failing', () => {
  it('diagnostics returns 200 with no pairs when the pipeline cannot run', async () => {
    const app = createApp();
    const res = await post(
      app,
      '/api/v1/diagnostics/waterfall',
      JSON.stringify({ records: [{ name: null }] }),
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.pairs).toEqual([]);
    expect(body.totalPairs).toBe(0);
    expect(String(body.error)).toContain('Cannot estimate parameters');
  });

  it('dashboard returns partial data when the pipeline cannot run', async () => {
    const app = createApp();
    const res = await post(
      app,
      '/api/v1/dashboard/data',
      JSON.stringify({ records: [{ name: null }] }),
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    const stats = (body.pipelineResult as Record<string, unknown>).statistics as Record<
      string,
      unknown
    >;
    expect(stats.totalRecords).toBe(1);
    expect(stats.totalClusters).toBe(0);
    expect(String(body.error)).toContain('Cannot estimate parameters');
  });
});

describe('drainConnections', () => {
  it('returns immediately when nothing is in flight', async () => {
    await expect(drainConnections()).resolves.toBeUndefined();
  });

  it('polls until the pending count reaches zero', async () => {
    const remaining = [3, 2, 1, 0];
    const polls: number[] = [];
    let index = 0;

    await drainConnections({
      pending: () => remaining[index++] ?? 0,
      pollIntervalMs: 7,
      sleep: async (ms) => {
        polls.push(ms);
      },
    });

    expect(polls).toEqual([7, 7, 7]);
  });

  it('gives up as soon as the deadline has passed', async () => {
    const polls: number[] = [];

    await drainConnections({
      pending: () => 5,
      timeoutMs: 0,
      sleep: async (ms) => {
        polls.push(ms);
      },
    });

    expect(polls).toEqual([]);
  });

  it('waits on a real timer when no sleep is injected', async () => {
    let calls = 0;

    await drainConnections({
      pending: () => {
        calls += 1;
        return calls === 1 ? 1 : 0;
      },
      pollIntervalMs: 1,
    });

    expect(calls).toBe(2);
  });
});

describe('benchmark and extraction routes', () => {
  // The route drives a whole benchmark — dataset load, blocking, EM, scoring —
  // so the default 5s budget only holds on a warm local machine.
  it('runs the first benchmark when no dataset is named', { timeout: 60_000 }, async () => {
    const app = createApp();
    const res = await post(app, '/api/v1/benchmarks/run', JSON.stringify({}));

    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.dataset).toBeDefined();
  });

  it('rejects unknown keys on the benchmark route', async () => {
    const app = createApp();
    const res = await post(app, '/api/v1/benchmarks/run', JSON.stringify({ datasets: ['x'] }));

    expect(res.status).toBe(400);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.error).toBe('Validation failed');
  });

  it('forwards optional field metadata and the LLM opt-in to extraction', async () => {
    const app = createApp();
    const res = await post(
      app,
      '/api/v1/extract',
      JSON.stringify({
        text: 'Reach alice@example.com by 2024-03-01.',
        fields: [
          { name: 'email', type: 'email', description: 'primary contact', required: true },
          { name: 'date', type: 'date' },
        ],
        intent: 'contact',
        enableLlm: true,
      }),
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect((body.values as Record<string, unknown>).email).toBe('alice@example.com');
    expect(body.provenance).toBeDefined();
  });
});
