// MCP Server — JSON-RPC 2.0 over SSE transport.
// Compliant with Model Context Protocol specification.
// Supports: initialize, tools/list, tools/call, notifications/initialized.

import { Hono } from 'hono';
import type { Context } from 'hono';
import {
  isJsonRpcRequest,
  isJsonRpcNotification,
  buildResponse,
  buildErrorResponse,
  JSONRPC_ERRORS,
  type JsonRpcRequest,
  type JsonRpcNotification,
  type JsonRpcResponse,
  type JsonRpcErrorResponse,
  type McpInitializeResult,
  type McpToolsListResult,
  type McpToolsCallResult,
} from './jsonrpc.js';
import { getMcpTools, executeMcpTool, type McpTool } from './tools.js';
import { getHealth } from '../logging/health.js';
import { PACKAGE_VERSION } from '../../version.js';

// ═══════════════════════════════════════════════════════════
// MCP Server State
// ═══════════════════════════════════════════════════════════

/** Server version, reported in the MCP initialize handshake. */
const SERVER_VERSION = PACKAGE_VERSION;
const SERVER_NAME = '@agentix-e/entity-resolver';

/** Track initialization state for MCP lifecycle. */
let initialized = false;

/** Reset server state (for testing). */
export function resetMcpState(): void {
  initialized = false;
}

// ═��═════════════════════════════════════════════════════════
// Method Handlers
// ═══════════════════════════════════════════════════════════

/** Handle the MCP initialize method. */
function handleInitialize(_req: JsonRpcRequest): McpInitializeResult {
  if (initialized) {
    throw Object.assign(new Error('Server already initialized'), { code: -32001 });
  }
  initialized = true;
  return {
    protocolVersion: '2024-11-05',
    capabilities: {
      tools: { listChanged: false },
    },
    serverInfo: {
      name: SERVER_NAME,
      version: SERVER_VERSION,
    },
  };
}

/** Handle the MCP tools/list method. */
function handleToolsList(_req: JsonRpcRequest): McpToolsListResult {
  const tools = getMcpTools();
  return {
    tools: tools.map(toMcpToolDefinition),
  };
}

/** Handle the MCP tools/call method. */
async function handleToolsCall(req: JsonRpcRequest): Promise<McpToolsCallResult> {
  const params = req.params as { name?: string; arguments?: Record<string, unknown> } | undefined;
  if (!params?.name || typeof params.name !== 'string') {
    throw Object.assign(new Error('Missing tool name'), { code: -32602 });
  }

  try {
    const result = await executeMcpTool(params.name, params.arguments ?? {});
    return {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      content: [{ type: 'text', text: `Error executing tool: ${message}` }],
      isError: true,
    };
  }
}

/** Convert an internal McpTool to the MCP protocol tool definition shape. */
function toMcpToolDefinition(tool: McpTool) {
  const params = tool.parameters;
  return {
    name: tool.name,
    description: tool.description,
    inputSchema: {
      type: 'object' as const,
      properties: (params.properties ?? {}) as Record<string, unknown>,
      required: (params.required ?? []) as string[],
    },
  };
}

// ═══════════════════════════════════════════════════════════
// Request Router
// ═══════════════════════════════════════════════════════════

/**
 * Dispatch a JSON-RPC request to the appropriate MCP handler.
 * Returns a JSON-serializable response object.
 */
async function dispatchMethod(
  req: JsonRpcRequest,
): Promise<JsonRpcResponse | JsonRpcErrorResponse> {
  switch (req.method) {
    case 'initialize': {
      const result = handleInitialize(req);
      return buildResponse(req.id, result);
    }

    case 'tools/list': {
      const result = handleToolsList(req);
      return buildResponse(req.id, result);
    }

    case 'tools/call': {
      const result = await handleToolsCall(req);
      return buildResponse(req.id, result);
    }

    default:
      return buildErrorResponse(req.id, JSONRPC_ERRORS.METHOD_NOT_FOUND);
  }
}

/**
 * Handle a JSON-RPC 2.0 notification.
 *
 * Notifications never produce a response, so unknown methods are ignored
 * silently rather than answered with METHOD_NOT_FOUND.
 */
function dispatchNotification(req: JsonRpcNotification): void {
  switch (req.method) {
    case 'notifications/initialised':
    case 'notifications/initialized': {
      initialized = true;
      break;
    }
    default:
      break;
  }
}

// ═══════════════════════════════════════════════════════════
// SSE Transport
// ═══════════════════════════════════════════════════════════

/** A live SSE client. */
export interface SseClient {
  /**
   * Push one SSE frame to the client. Throws if the stream is closed.
   *
   * @param event SSE event name (`message`, `ping`, …)
   * @param data  Payload, serialised as the `data:` line
   */
  readonly send: (event: string, data: string) => void;
  /** Timestamp of the last successful write, used for staleness sweeps. */
  lastPing: number;
}

/** SSE wire format: one event name plus one data line, terminated by a blank line. */
const sseEncoder = new TextEncoder();
function encodeSseFrame(event: string, data: string): Uint8Array {
  return sseEncoder.encode(`event: ${event}\ndata: ${data}\n\n`);
}

/** Heartbeat period. Clients idle for 3x this are considered gone. */
const SSE_HEARTBEAT_MS = 30_000;
const SSE_STALE_MS = SSE_HEARTBEAT_MS * 3;

/** Map of active SSE connections by session ID. */
const sseClients = new Map<string, SseClient>();

/** Heartbeat interval handle, or null when no client is connected. */
let _heartbeatId: ReturnType<typeof setInterval> | null = null;

/**
 * Drop stale or broken clients and ping the healthy ones.
 *
 * Exported so the heartbeat sweep can be exercised deterministically without
 * waiting on a real 30 s timer.
 */
export function sweepSseClients(
  clients: Map<string, SseClient>,
  now: number,
  staleAfterMs: number = SSE_STALE_MS,
): void {
  for (const [sessionId, client] of clients) {
    if (now - client.lastPing > staleAfterMs) {
      clients.delete(sessionId);
      continue;
    }
    try {
      client.send('ping', '{}');
    } catch {
      // Stream already closed — drop the client instead of retrying forever.
      clients.delete(sessionId);
    }
  }
}

/** Start the heartbeat if it is not already running. */
function ensureHeartbeat(): void {
  if (_heartbeatId !== null) return;
  _heartbeatId = setInterval(() => {
    sweepSseClients(sseClients, Date.now());
    stopHeartbeatIfIdle();
  }, SSE_HEARTBEAT_MS);
  _heartbeatId.unref(); // Don't keep the process alive
}

/** Stop the heartbeat once the last client disconnects. */
function stopHeartbeatIfIdle(): void {
  if (_heartbeatId === null || sseClients.size > 0) return;
  clearInterval(_heartbeatId);
  _heartbeatId = null;
}

/** Number of live SSE sessions. */
export function getSseSessionCount(): number {
  return sseClients.size;
}

/**
 * Send a Server-Sent Event to a client.
 * Format: `event: message\ndata: <json>\n\n`
 */
function sendSSE(sessionId: string, data: string): void {
  const client = sseClients.get(sessionId);
  if (client) {
    client.lastPing = Date.now();
    client.send('message', data);
  }
}

/** Create an SSE endpoint that streams responses to the client. */
function sseEndpoint(_c: Context): Response {
  const sessionId = crypto.randomUUID();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      // Register client for server-initiated events
      sseClients.set(sessionId, {
        send: (event, data) => {
          controller.enqueue(encodeSseFrame(event, data));
        },
        lastPing: Date.now(),
      });
      ensureHeartbeat();

      // Send initial connection event
      controller.enqueue(encodeSseFrame('endpoint', `/mcp/message?sessionId=${sessionId}`));
    },
    cancel() {
      sseClients.delete(sessionId);
      stopHeartbeatIfIdle();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}

// ═══════════════════════════════════════════════════════════
// Hono App
// ═══════════════════════════════════════════════════════════

/**
 * Create the MCP server Hono app.
 *
 * Endpoints:
 * - GET  /mcp/sse    — SSE connection endpoint
 * - POST /mcp/message — JSON-RPC message endpoint
 */
export function createMcpApp(): Hono {
  const app = new Hono();

  // Health check with component status
  app.get('/health', (c) => c.json(getHealth()));

  // SSE endpoint for MCP streaming transport
  app.get('/mcp/sse', sseEndpoint);

  // JSON-RPC message endpoint
  app.post('/mcp/message', async (c) => {
    const sessionId = c.req.query('sessionId');
    let body: unknown;

    try {
      body = await c.req.json();
    } catch {
      // SAFE: intentional graceful degradation — return a proper JSON-RPC
      // parse error (400) instead of crashing or leaking internal details
      return c.json(buildErrorResponse(null, JSONRPC_ERRORS.PARSE_ERROR), 400);
    }

    if (isJsonRpcNotification(body)) {
      // JSON-RPC 2.0: notifications are executed but never answered. MCP
      // clients send `notifications/initialized` this way during the handshake,
      // so replying with an error here would break the protocol handshake.
      dispatchNotification(body);
      return c.body(null, 204);
    }

    if (!isJsonRpcRequest(body)) {
      return c.json(buildErrorResponse(null, JSONRPC_ERRORS.INVALID_REQUEST), 400);
    }

    try {
      const response = await dispatchMethod(body);

      // If there's an active SSE session, send the response there too
      if (sessionId) {
        sendSSE(sessionId, JSON.stringify(response));
      }

      return c.json(response);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      const code = (err as { code?: number }).code;
      const errorResponse = buildErrorResponse(body.id, {
        code: code ?? JSONRPC_ERRORS.INTERNAL_ERROR.code,
        message,
      });
      return c.json(errorResponse, 500);
    }
  });

  return app;
}
