// @agentix-e/entity-resolver/server
// Deployable HTTP/gRPC/MCP API. Stateless by default.
// Production-ready with auth, rate limiting, and health monitoring.

export { createApp, initiateShutdown, drainConnections } from './rest/app.js';
export type { ServerConfig, DrainOptions } from './rest/app.js';
export { formatError } from './rest/format-error.js';
export type { FormattedError } from './rest/format-error.js';

// Middleware
export type { AuthConfig, JwtValidationResult } from './middleware/auth.js';
export { createAuthMiddleware } from './middleware/auth.js';
export type { RateLimitConfig } from './middleware/rate-limit.js';
// eslint-disable-next-line @typescript-eslint/no-deprecated
export { createRateLimitMiddleware, startBucketCleanup } from './middleware/rate-limit.js';

// MCP Tools
export type { McpTool } from './mcp/tools.js';
export { getMcpTools, executeMcpTool } from './mcp/tools.js';

// MCP JSON-RPC 2.0 Server
export { createMcpApp, resetMcpState, sweepSseClients, getSseSessionCount } from './mcp/server.js';
export type { SseClient } from './mcp/server.js';
export type {
  JsonRpcRequest,
  JsonRpcResponse,
  JsonRpcErrorResponse,
  JsonRpcError,
  JsonRpcNotification,
  McpServerInfo,
  McpCapabilities,
  McpInitializeResult,
  McpToolsListResult,
  McpToolsCallResult,
  McpToolDefinition,
  McpContent,
} from './mcp/jsonrpc.js';
export {
  isJsonRpcRequest,
  isJsonRpcNotification,
  buildResponse,
  buildErrorResponse,
  JSONRPC_ERRORS,
} from './mcp/jsonrpc.js';

// Logging, Metrics & Health
export { createLogger, logger } from './logging/logger.js';
export type { ComponentStatus, HealthCheckResult } from './logging/health.js';
export {
  registerHealthComponent,
  clearHealthComponents,
  getHealth,
  initHealthComponents,
} from './logging/health.js';

// Metrics
export {
  requestCounter,
  requestDuration,
  pipelineDuration,
  pipelineRecordsTotal,
  pipelineClustersTotal,
  metricsMiddleware,
  metricsEndpoint,
  recordPipeline,
} from './metrics/prometheus.js';

// Trace Context (W3C traceparent)
export type { TraceContext } from './middleware/trace.js';
export { traceContextMiddleware, getTraceContext } from './middleware/trace.js';
