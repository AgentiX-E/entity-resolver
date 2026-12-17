// Tests for the MCP SSE transport and its heartbeat.
//
// The SSE endpoint is exercised end-to-end through Hono's request client: the
// response body is drained with a real ReadableStream reader, so the tests cover
// the actual enqueue path rather than a stand-in.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  createMcpApp,
  resetMcpState,
  sweepSseClients,
  getSseSessionCount,
  type SseClient,
} from '../mcp/server.js';

const decoder = new TextDecoder();

type McpApp = ReturnType<typeof createMcpApp>;

interface Session {
  readonly sessionId: string;
  readonly reader: ReadableStreamDefaultReader<Uint8Array>;
}

/** Open an SSE session and consume the initial `endpoint` event. */
async function openSession(app: McpApp): Promise<Session> {
  const res = await app.request('/mcp/sse');
  const body = res.body;
  if (!body) throw new Error('SSE response must expose a body stream');

  const reader = body.getReader();
  const first = await reader.read();
  const event = decoder.decode(first.value);
  const match = /sessionId=([0-9a-f-]{36})/.exec(event);
  const sessionId = match?.[1];
  if (!sessionId) throw new Error(`endpoint event carried no session id: ${event}`);

  return { sessionId, reader };
}

/** Read the next SSE frame from a session. */
async function nextFrame(session: Session): Promise<string> {
  const chunk = await session.reader.read();
  return decoder.decode(chunk.value);
}

function postMessage(app: McpApp, query: string, payload: unknown) {
  return app.request(`/mcp/message${query}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

describe('MCP SSE transport', () => {
  const app = createMcpApp();
  const openSessions: Session[] = [];

  beforeEach(() => {
    resetMcpState();
  });

  afterEach(async () => {
    // Always release readers so a failed assertion cannot leak live sessions
    // into the next test.
    for (const session of openSessions.splice(0)) {
      await session.reader.cancel();
    }
  });

  it('streams an endpoint event advertising the message URL', async () => {
    const res = await app.request('/mcp/sse');
    expect(res.headers.get('Content-Type')).toContain('text/event-stream');
    expect(res.headers.get('Cache-Control')).toBe('no-cache');

    const body = res.body;
    if (!body) throw new Error('SSE response must expose a body stream');
    const reader = body.getReader();
    const event = decoder.decode((await reader.read()).value);

    expect(event).toContain('event: endpoint');
    expect(event).toContain('/mcp/message?sessionId=');
    await reader.cancel();
  });

  it('registers a session while the stream stays open', async () => {
    const session = await openSession(app);
    openSessions.push(session);

    expect(getSseSessionCount()).toBe(1);
  });

  it('relays JSON-RPC responses to the session named in the query string', async () => {
    const session = await openSession(app);
    openSessions.push(session);

    const res = await postMessage(app, `?sessionId=${session.sessionId}`, {
      jsonrpc: '2.0',
      id: 7,
      method: 'tools/list',
    });
    expect(res.status).toBe(200);

    const frame = await nextFrame(session);
    expect(frame).toContain('event: message');
    expect(frame).toContain('"id":7');
    expect(frame).toContain('"tools"');
  });

  it('ignores unknown session ids without failing the request', async () => {
    const res = await postMessage(app, '?sessionId=00000000-0000-0000-0000-000000000000', {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/list',
    });

    expect(res.status).toBe(200);
    expect(getSseSessionCount()).toBe(0);
  });

  it('does not relay responses when no session is supplied', async () => {
    const res = await postMessage(app, '', { jsonrpc: '2.0', id: 1, method: 'tools/list' });
    expect(res.status).toBe(200);
    expect(getSseSessionCount()).toBe(0);
  });

  it('unregisters the session when the client cancels the stream', async () => {
    const session = await openSession(app);
    expect(getSseSessionCount()).toBe(1);

    await session.reader.cancel();
    expect(getSseSessionCount()).toBe(0);
  });
});

describe('MCP SSE heartbeat', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('pings live sessions and drops ones that stopped reading', async () => {
    vi.useFakeTimers();
    resetMcpState();

    const app = createMcpApp();
    const session = await openSession(app);
    expect(getSseSessionCount()).toBe(1);

    await vi.advanceTimersByTimeAsync(30_000);
    expect(await nextFrame(session)).toContain('event: ping');

    await vi.advanceTimersByTimeAsync(30_000);
    expect(await nextFrame(session)).toContain('event: ping');

    // No client reads the pings, so lastPing never refreshes: after 3x the
    // heartbeat interval the session is treated as gone and swept.
    await vi.advanceTimersByTimeAsync(60_000);
    expect(getSseSessionCount()).toBe(0);

    await session.reader.cancel();
  });

  it('only runs one heartbeat, however many sessions connect', async () => {
    vi.useFakeTimers();
    resetMcpState();

    const app = createMcpApp();
    const first = await openSession(app);
    const second = await openSession(app);
    expect(getSseSessionCount()).toBe(2);

    await vi.advanceTimersByTimeAsync(30_000);
    expect(await nextFrame(first)).toContain('event: ping');
    expect(await nextFrame(second)).toContain('event: ping');

    await first.reader.cancel();
    await second.reader.cancel();
    expect(getSseSessionCount()).toBe(0);
  });
});

describe('sweepSseClients', () => {
  it('drops clients that have been idle past the stale window', () => {
    const send = vi.fn();
    const clients = new Map<string, SseClient>([['stale', { send, lastPing: 0 }]]);

    sweepSseClients(clients, 100_000, 90_000);

    expect(clients.size).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });

  it('pings clients inside the stale window', () => {
    const send = vi.fn();
    const clients = new Map<string, SseClient>([['live', { send, lastPing: 50_000 }]]);

    sweepSseClients(clients, 100_000, 90_000);

    expect(clients.size).toBe(1);
    expect(send).toHaveBeenCalledWith('ping', '{}');
  });

  it('drops clients whose stream rejects the write', () => {
    const clients = new Map<string, SseClient>([
      [
        'broken',
        {
          send: () => {
            throw new Error('stream closed');
          },
          lastPing: 90_000,
        },
      ],
    ]);

    sweepSseClients(clients, 100_000, 90_000);

    expect(clients.size).toBe(0);
  });

  it('leaves an empty registry untouched', () => {
    const clients = new Map<string, SseClient>();
    sweepSseClients(clients, 100_000);
    expect(clients.size).toBe(0);
  });
});
