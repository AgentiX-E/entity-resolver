## Interfaces

### ComponentStatus

Defined in: [logging/health.ts:4](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/logging/health.ts#L4)

Status of an individual component.

#### Properties

##### status

```ts
readonly status: "degraded" | "ok" | "unavailable";
```

Defined in: [logging/health.ts:5](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/logging/health.ts#L5)

##### message?

```ts
readonly message?: string;
```

Defined in: [logging/health.ts:6](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/logging/health.ts#L6)

***

### HealthCheckResult

Defined in: [logging/health.ts:10](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/logging/health.ts#L10)

Full health check response.

#### Properties

##### status

```ts
readonly status: "degraded" | "ok" | "unavailable";
```

Defined in: [logging/health.ts:11](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/logging/health.ts#L11)

##### uptime

```ts
readonly uptime: number;
```

Defined in: [logging/health.ts:12](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/logging/health.ts#L12)

##### memory

```ts
readonly memory: MemoryUsage;
```

Defined in: [logging/health.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/logging/health.ts#L13)

##### components

```ts
readonly components: Record<string, ComponentStatus>;
```

Defined in: [logging/health.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/logging/health.ts#L14)

##### version

```ts
readonly version: string;
```

Defined in: [logging/health.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/logging/health.ts#L15)

##### timestamp

```ts
readonly timestamp: string;
```

Defined in: [logging/health.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/logging/health.ts#L16)

***

### JsonRpcRequest

Defined in: [mcp/jsonrpc.ts:9](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L9)

JSON-RPC 2.0 request object.

#### Properties

##### jsonrpc

```ts
readonly jsonrpc: "2.0";
```

Defined in: [mcp/jsonrpc.ts:10](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L10)

##### id

```ts
readonly id: string | number;
```

Defined in: [mcp/jsonrpc.ts:11](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L11)

##### method

```ts
readonly method: string;
```

Defined in: [mcp/jsonrpc.ts:12](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L12)

##### params?

```ts
readonly params?: Record<string, unknown>;
```

Defined in: [mcp/jsonrpc.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L13)

***

### JsonRpcNotification

Defined in: [mcp/jsonrpc.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L17)

JSON-RPC 2.0 notification (no response expected).

#### Properties

##### jsonrpc

```ts
readonly jsonrpc: "2.0";
```

Defined in: [mcp/jsonrpc.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L18)

##### method

```ts
readonly method: string;
```

Defined in: [mcp/jsonrpc.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L19)

##### params?

```ts
readonly params?: Record<string, unknown>;
```

Defined in: [mcp/jsonrpc.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L20)

***

### JsonRpcResponse

Defined in: [mcp/jsonrpc.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L24)

JSON-RPC 2.0 successful response.

#### Properties

##### jsonrpc

```ts
readonly jsonrpc: "2.0";
```

Defined in: [mcp/jsonrpc.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L25)

##### id

```ts
readonly id: string | number;
```

Defined in: [mcp/jsonrpc.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L26)

##### result

```ts
readonly result: unknown;
```

Defined in: [mcp/jsonrpc.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L27)

***

### JsonRpcError

Defined in: [mcp/jsonrpc.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L31)

JSON-RPC 2.0 error object.

#### Properties

##### code

```ts
readonly code: number;
```

Defined in: [mcp/jsonrpc.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L32)

##### message

```ts
readonly message: string;
```

Defined in: [mcp/jsonrpc.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L33)

##### data?

```ts
readonly data?: unknown;
```

Defined in: [mcp/jsonrpc.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L34)

***

### JsonRpcErrorResponse

Defined in: [mcp/jsonrpc.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L38)

JSON-RPC 2.0 error response.

#### Properties

##### jsonrpc

```ts
readonly jsonrpc: "2.0";
```

Defined in: [mcp/jsonrpc.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L39)

##### id

```ts
readonly id: string | number | null;
```

Defined in: [mcp/jsonrpc.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L40)

##### error

```ts
readonly error: JsonRpcError;
```

Defined in: [mcp/jsonrpc.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L41)

***

### McpServerInfo

Defined in: [mcp/jsonrpc.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L59)

MCP server information (returned by initialize).

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [mcp/jsonrpc.ts:60](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L60)

##### version

```ts
readonly version: string;
```

Defined in: [mcp/jsonrpc.ts:61](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L61)

***

### McpCapabilities

Defined in: [mcp/jsonrpc.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L65)

MCP server capabilities.

#### Properties

##### tools

```ts
readonly tools: McpToolsCapability;
```

Defined in: [mcp/jsonrpc.ts:66](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L66)

***

### McpInitializeResult

Defined in: [mcp/jsonrpc.ts:85](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L85)

MCP initialize result.

#### Properties

##### protocolVersion

```ts
readonly protocolVersion: string;
```

Defined in: [mcp/jsonrpc.ts:86](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L86)

##### capabilities

```ts
readonly capabilities: McpCapabilities;
```

Defined in: [mcp/jsonrpc.ts:87](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L87)

##### serverInfo

```ts
readonly serverInfo: McpServerInfo;
```

Defined in: [mcp/jsonrpc.ts:88](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L88)

***

### McpToolsListResult

Defined in: [mcp/jsonrpc.ts:92](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L92)

MCP tools/list result.

#### Properties

##### tools

```ts
readonly tools: McpToolDefinition[];
```

Defined in: [mcp/jsonrpc.ts:93](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L93)

***

### McpToolDefinition

Defined in: [mcp/jsonrpc.ts:97](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L97)

MCP tool definition.

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [mcp/jsonrpc.ts:98](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L98)

##### description

```ts
readonly description: string;
```

Defined in: [mcp/jsonrpc.ts:99](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L99)

##### inputSchema

```ts
readonly inputSchema: {
  type: "object";
  properties: Record<string, unknown>;
  required?: string[];
};
```

Defined in: [mcp/jsonrpc.ts:100](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L100)

###### type

```ts
readonly type: "object";
```

###### properties

```ts
readonly properties: Record<string, unknown>;
```

###### required?

```ts
readonly required?: string[];
```

***

### McpToolsCallResult

Defined in: [mcp/jsonrpc.ts:114](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L114)

MCP tools/call result.

#### Properties

##### content

```ts
readonly content: McpContent[];
```

Defined in: [mcp/jsonrpc.ts:115](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L115)

##### isError?

```ts
readonly isError?: boolean;
```

Defined in: [mcp/jsonrpc.ts:116](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L116)

***

### McpContent

Defined in: [mcp/jsonrpc.ts:120](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L120)

Content block within a tool result.

#### Properties

##### type

```ts
readonly type: "text" | "image" | "resource";
```

Defined in: [mcp/jsonrpc.ts:121](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L121)

##### text?

```ts
readonly text?: string;
```

Defined in: [mcp/jsonrpc.ts:122](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L122)

##### data?

```ts
readonly data?: string;
```

Defined in: [mcp/jsonrpc.ts:123](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L123)

##### mimeType?

```ts
readonly mimeType?: string;
```

Defined in: [mcp/jsonrpc.ts:124](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L124)

***

### SseClient

Defined in: [mcp/server.ts:160](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/server.ts#L160)

A live SSE client.

#### Properties

##### send

```ts
readonly send: (event, data) => void;
```

Defined in: [mcp/server.ts:167](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/server.ts#L167)

Push one SSE frame to the client. Throws if the stream is closed.

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `event` | `string` | SSE event name (`message`, `ping`, …) |
| `data` | `string` | Payload, serialised as the `data:` line |

###### Returns

`void`

##### lastPing

```ts
lastPing: number;
```

Defined in: [mcp/server.ts:169](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/server.ts#L169)

Timestamp of the last successful write, used for staleness sweeps.

***

### McpTool

Defined in: [mcp/tools.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/tools.ts#L16)

MCP tool definition.

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [mcp/tools.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/tools.ts#L17)

##### description

```ts
readonly description: string;
```

Defined in: [mcp/tools.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/tools.ts#L18)

##### parameters

```ts
readonly parameters: Record<string, unknown>;
```

Defined in: [mcp/tools.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/tools.ts#L19)

***

### AuthConfig

Defined in: [middleware/auth.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/auth.ts#L13)

Auth configuration.

#### Properties

##### apiKeys?

```ts
readonly apiKeys?: readonly string[];
```

Defined in: [middleware/auth.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/auth.ts#L15)

Valid API keys. If set, `Authorization: Bearer <key>` is accepted.

##### jwtSecret?

```ts
readonly jwtSecret?: string;
```

Defined in: [middleware/auth.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/auth.ts#L17)

JWT secret for token validation. If set, JWT tokens are accepted.

##### jwtAlgorithm?

```ts
readonly jwtAlgorithm?: string;
```

Defined in: [middleware/auth.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/auth.ts#L19)

JWT algorithm to accept. Default: 'HS256'.

##### jwtIssuer?

```ts
readonly jwtIssuer?: string;
```

Defined in: [middleware/auth.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/auth.ts#L21)

Expected JWT issuer claim.

##### jwtAudience?

```ts
readonly jwtAudience?: string;
```

Defined in: [middleware/auth.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/auth.ts#L23)

Expected JWT audience claim.

##### allowUnauthenticated?

```ts
readonly allowUnauthenticated?: boolean;
```

Defined in: [middleware/auth.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/auth.ts#L25)

Whether to allow unauthenticated requests (dev mode). Default: false.

***

### RateLimitConfig

Defined in: [middleware/rate-limit.ts:7](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/rate-limit.ts#L7)

Rate limit configuration.

#### Properties

##### maxRequests?

```ts
readonly maxRequests?: number;
```

Defined in: [middleware/rate-limit.ts:9](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/rate-limit.ts#L9)

Maximum requests allowed in the window. Default: 100.

##### windowMs?

```ts
readonly windowMs?: number;
```

Defined in: [middleware/rate-limit.ts:11](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/rate-limit.ts#L11)

Time window in milliseconds. Default: 60000 (1 minute).

##### keyGenerator?

```ts
readonly keyGenerator?: (c) => string;
```

Defined in: [middleware/rate-limit.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/rate-limit.ts#L13)

Custom key generator (default: IP-based with trusted proxy support).

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `c` | `Context` |

###### Returns

`string`

##### trustedProxies?

```ts
readonly trustedProxies?: readonly string[];
```

Defined in: [middleware/rate-limit.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/rate-limit.ts#L21)

List of trusted proxy IPs or CIDR ranges.
When configured, only these proxies' X-Forwarded-For headers are trusted.
Without this, the X-Forwarded-For header is ignored and the direct
connection IP is used to prevent IP spoofing.
Default: empty (no proxies trusted — use direct connection IP).

***

### TraceContext

Defined in: [middleware/trace.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/trace.ts#L15)

Trace context carried through a single request.

#### Properties

##### traceId

```ts
readonly traceId: string;
```

Defined in: [middleware/trace.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/trace.ts#L16)

##### spanId

```ts
readonly spanId: string;
```

Defined in: [middleware/trace.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/trace.ts#L17)

##### sampled

```ts
readonly sampled: boolean;
```

Defined in: [middleware/trace.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/trace.ts#L18)

***

### ServerConfig

Defined in: [rest/app.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/rest/app.ts#L38)

Server configuration.

#### Properties

##### auth?

```ts
readonly auth?: AuthConfig;
```

Defined in: [rest/app.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/rest/app.ts#L39)

##### rateLimit?

```ts
readonly rateLimit?: RateLimitConfig;
```

Defined in: [rest/app.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/rest/app.ts#L40)

##### corsOrigins?

```ts
readonly corsOrigins?: readonly string[];
```

Defined in: [rest/app.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/rest/app.ts#L42)

Allowed CORS origins. Default: ['*'] (all origins).

##### maxBodySize?

```ts
readonly maxBodySize?: number;
```

Defined in: [rest/app.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/rest/app.ts#L44)

Maximum request body size in bytes. Default: 10MB.

##### debug?

```ts
readonly debug?: boolean;
```

Defined in: [rest/app.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/rest/app.ts#L46)

Whether to include stack traces in error responses. Default: false.

##### skipSecurityHeaders?

```ts
readonly skipSecurityHeaders?: boolean;
```

Defined in: [rest/app.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/rest/app.ts#L48)

Whether to skip security headers (not recommended). Default: false.

***

### DrainOptions

Defined in: [rest/app.ts:98](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/rest/app.ts#L98)

Wait for pending requests to drain, then resolve.
Used by process.on('SIGTERM') handlers.

The pending counter, clock and sleep are injectable so the drain loop can be
exercised deterministically instead of racing real in-flight requests.

#### Properties

##### timeoutMs?

```ts
readonly timeoutMs?: number;
```

Defined in: [rest/app.ts:100](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/rest/app.ts#L100)

Upper bound on the wait. Default: 15 000 ms.

##### pollIntervalMs?

```ts
readonly pollIntervalMs?: number;
```

Defined in: [rest/app.ts:102](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/rest/app.ts#L102)

Delay between pending-count polls. Default: 100 ms.

##### pending?

```ts
readonly pending?: () => number;
```

Defined in: [rest/app.ts:104](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/rest/app.ts#L104)

Pending-request reader. Default: the live in-flight counter.

###### Returns

`number`

##### sleep?

```ts
readonly sleep?: (ms) => Promise<void>;
```

Defined in: [rest/app.ts:106](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/rest/app.ts#L106)

Sleep implementation. Default: `setTimeout` based.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `ms` | `number` |

###### Returns

`Promise`\<`void`\>

***

### FormattedError

Defined in: [rest/format-error.ts:7](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/rest/format-error.ts#L7)

Error body returned to API clients.

#### Properties

##### error

```ts
readonly error: string;
```

Defined in: [rest/format-error.ts:8](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/rest/format-error.ts#L8)

##### detail?

```ts
readonly detail?: string;
```

Defined in: [rest/format-error.ts:9](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/rest/format-error.ts#L9)

## Type Aliases

### JwtValidationResult

```ts
type JwtValidationResult = 
  | {
  valid: true;
  payload: Record<string, unknown>;
}
  | {
  valid: false;
  error: string;
};
```

Defined in: [middleware/auth.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/auth.ts#L34)

Result of JWT validation.

A discriminated union so callers cannot read `payload` on a failure or
`error` on a success — the `undefined`-checked variant is unrepresentable.

## Variables

### logger

```ts
const logger: Logger<never, boolean>;
```

Defined in: [logging/logger.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/logging/logger.ts#L14)

Default server-wide logger.

***

### JSONRPC\_ERRORS

```ts
const JSONRPC_ERRORS: {
  PARSE_ERROR: {
     code: -32700;
     message: "Parse error";
  };
  INVALID_REQUEST: {
     code: -32600;
     message: "Invalid Request";
  };
  METHOD_NOT_FOUND: {
     code: -32601;
     message: "Method not found";
  };
  INVALID_PARAMS: {
     code: -32602;
     message: "Invalid params";
  };
  INTERNAL_ERROR: {
     code: -32603;
     message: "Internal error";
  };
  TOOL_EXECUTION_ERROR: {
     code: -32000;
     message: "Tool execution error";
  };
};
```

Defined in: [mcp/jsonrpc.ts:45](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L45)

Standard JSON-RPC error codes.

#### Type Declaration

| Name | Type | Default value | Defined in |
| ------ | ------ | ------ | ------ |
| <a id="property-parse_error"></a> `PARSE_ERROR` | \{ `code`: `-32700`; `message`: `"Parse error"`; \} | - | [mcp/jsonrpc.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L46) |
| `PARSE_ERROR.code` | `-32700` | `-32700` | [mcp/jsonrpc.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L46) |
| `PARSE_ERROR.message` | `"Parse error"` | `'Parse error'` | [mcp/jsonrpc.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L46) |
| <a id="property-invalid_request"></a> `INVALID_REQUEST` | \{ `code`: `-32600`; `message`: `"Invalid Request"`; \} | - | [mcp/jsonrpc.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L47) |
| `INVALID_REQUEST.code` | `-32600` | `-32600` | [mcp/jsonrpc.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L47) |
| `INVALID_REQUEST.message` | `"Invalid Request"` | `'Invalid Request'` | [mcp/jsonrpc.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L47) |
| <a id="property-method_not_found"></a> `METHOD_NOT_FOUND` | \{ `code`: `-32601`; `message`: `"Method not found"`; \} | - | [mcp/jsonrpc.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L48) |
| `METHOD_NOT_FOUND.code` | `-32601` | `-32601` | [mcp/jsonrpc.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L48) |
| `METHOD_NOT_FOUND.message` | `"Method not found"` | `'Method not found'` | [mcp/jsonrpc.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L48) |
| <a id="property-invalid_params"></a> `INVALID_PARAMS` | \{ `code`: `-32602`; `message`: `"Invalid params"`; \} | - | [mcp/jsonrpc.ts:49](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L49) |
| `INVALID_PARAMS.code` | `-32602` | `-32602` | [mcp/jsonrpc.ts:49](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L49) |
| `INVALID_PARAMS.message` | `"Invalid params"` | `'Invalid params'` | [mcp/jsonrpc.ts:49](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L49) |
| <a id="property-internal_error"></a> `INTERNAL_ERROR` | \{ `code`: `-32603`; `message`: `"Internal error"`; \} | - | [mcp/jsonrpc.ts:50](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L50) |
| `INTERNAL_ERROR.code` | `-32603` | `-32603` | [mcp/jsonrpc.ts:50](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L50) |
| `INTERNAL_ERROR.message` | `"Internal error"` | `'Internal error'` | [mcp/jsonrpc.ts:50](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L50) |
| <a id="property-tool_execution_error"></a> `TOOL_EXECUTION_ERROR` | \{ `code`: `-32000`; `message`: `"Tool execution error"`; \} | - | [mcp/jsonrpc.ts:51](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L51) |
| `TOOL_EXECUTION_ERROR.code` | `-32000` | `-32000` | [mcp/jsonrpc.ts:51](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L51) |
| `TOOL_EXECUTION_ERROR.message` | `"Tool execution error"` | `'Tool execution error'` | [mcp/jsonrpc.ts:51](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L51) |

***

### requestCounter

```ts
const requestCounter: Counter;
```

Defined in: [metrics/prometheus.ts:194](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/metrics/prometheus.ts#L194)

Request counter: er_requests_total{method, route, status}

***

### requestDuration

```ts
const requestDuration: Histogram;
```

Defined in: [metrics/prometheus.ts:201](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/metrics/prometheus.ts#L201)

Request duration: er_request_duration_seconds{method, route}

***

### pipelineDuration

```ts
const pipelineDuration: Histogram;
```

Defined in: [metrics/prometheus.ts:208](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/metrics/prometheus.ts#L208)

Pipeline duration: er_pipeline_duration_seconds

***

### pipelineRecordsTotal

```ts
const pipelineRecordsTotal: Counter;
```

Defined in: [metrics/prometheus.ts:215](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/metrics/prometheus.ts#L215)

Pipeline records processed: er_pipeline_records_total

***

### pipelineClustersTotal

```ts
const pipelineClustersTotal: Counter;
```

Defined in: [metrics/prometheus.ts:221](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/metrics/prometheus.ts#L221)

Pipeline clusters generated: er_pipeline_clusters_total

## Functions

### initHealthComponents()

```ts
function initHealthComponents(readMemory?): void;
```

Defined in: [logging/health.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/logging/health.ts#L36)

Initialize built-in health checks (memory, uptime).

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `readMemory?` | `MemoryReader` | Memory reader. Defaults to `process.memoryUsage`; tests inject a fixed reading to exercise the degradation thresholds. |

#### Returns

`void`

***

### clearHealthComponents()

```ts
function clearHealthComponents(): void;
```

Defined in: [logging/health.ts:53](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/logging/health.ts#L53)

Remove every registered component. Intended for test isolation.

#### Returns

`void`

***

### registerHealthComponent()

```ts
function registerHealthComponent(name, checker): void;
```

Defined in: [logging/health.ts:58](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/logging/health.ts#L58)

Register a component for health checking.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |
| `checker` | () => [`ComponentStatus`](#componentstatus) |

#### Returns

`void`

***

### getHealth()

```ts
function getHealth(): HealthCheckResult;
```

Defined in: [logging/health.ts:63](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/logging/health.ts#L63)

Collect and return the full health check result.

#### Returns

[`HealthCheckResult`](#healthcheckresult)

***

### createLogger()

```ts
function createLogger(name, level?): Logger;
```

Defined in: [logging/logger.ts:6](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/logging/logger.ts#L6)

Create a logger instance with the given configuration.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |
| `level?` | `string` |

#### Returns

`Logger`

***

### isJsonRpcRequest()

```ts
function isJsonRpcRequest(value): value is JsonRpcRequest;
```

Defined in: [mcp/jsonrpc.ts:132](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L132)

Check if a value looks like a valid JSON-RPC 2.0 request.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `value` | `unknown` |

#### Returns

`value is JsonRpcRequest`

***

### isJsonRpcNotification()

```ts
function isJsonRpcNotification(value): value is JsonRpcNotification;
```

Defined in: [mcp/jsonrpc.ts:143](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L143)

Check if a value looks like a valid JSON-RPC 2.0 notification.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `value` | `unknown` |

#### Returns

`value is JsonRpcNotification`

***

### buildResponse()

```ts
function buildResponse(id, result): JsonRpcResponse;
```

Defined in: [mcp/jsonrpc.ts:150](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L150)

Build a success response.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `id` | `string` \| `number` |
| `result` | `unknown` |

#### Returns

[`JsonRpcResponse`](#jsonrpcresponse)

***

### buildErrorResponse()

```ts
function buildErrorResponse(id, error): JsonRpcErrorResponse;
```

Defined in: [mcp/jsonrpc.ts:155](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/jsonrpc.ts#L155)

Build an error response.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `id` | `string` \| `number` \| `null` |
| `error` | `Readonly`\<[`JsonRpcError`](#jsonrpcerror)\> |

#### Returns

[`JsonRpcErrorResponse`](#jsonrpcerrorresponse)

***

### resetMcpState()

```ts
function resetMcpState(): void;
```

Defined in: [mcp/server.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/server.ts#L36)

Reset server state (for testing).

#### Returns

`void`

***

### sweepSseClients()

```ts
function sweepSseClients(
   clients, 
   now, 
   staleAfterMs?
): void;
```

Defined in: [mcp/server.ts:194](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/server.ts#L194)

Drop stale or broken clients and ping the healthy ones.

Exported so the heartbeat sweep can be exercised deterministically without
waiting on a real 30 s timer.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `clients` | `Map`\<`string`, [`SseClient`](#sseclient)\> | `undefined` |
| `now` | `number` | `undefined` |
| `staleAfterMs?` | `number` | `SSE_STALE_MS` |

#### Returns

`void`

***

### getSseSessionCount()

```ts
function getSseSessionCount(): number;
```

Defined in: [mcp/server.ts:231](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/server.ts#L231)

Number of live SSE sessions.

#### Returns

`number`

***

### createMcpApp()

```ts
function createMcpApp(): Hono;
```

Defined in: [mcp/server.ts:291](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/server.ts#L291)

Create the MCP server Hono app.

Endpoints:
- GET  /mcp/sse    — SSE connection endpoint
- POST /mcp/message — JSON-RPC message endpoint

#### Returns

`Hono`

***

### getMcpTools()

```ts
function getMcpTools(): McpTool[];
```

Defined in: [mcp/tools.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/tools.ts#L23)

All available MCP tools with metadata.

#### Returns

[`McpTool`](#mcptool)[]

***

### executeMcpTool()

```ts
function executeMcpTool(toolName, params): Promise<unknown>;
```

Defined in: [mcp/tools.ts:148](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/mcp/tools.ts#L148)

Execute a named MCP tool with the given parameters.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `toolName` | `string` |
| `params` | `Record`\<`string`, `unknown`\> |

#### Returns

`Promise`\<`unknown`\>

***

### metricsMiddleware()

```ts
function metricsMiddleware(): (c, next) => Promise<void>;
```

Defined in: [metrics/prometheus.ts:239](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/metrics/prometheus.ts#L239)

Hono middleware: track request count and duration for every route.

#### Returns

(`c`, `next`) => `Promise`\<`void`\>

***

### metricsEndpoint()

```ts
function metricsEndpoint(c): Response;
```

Defined in: [metrics/prometheus.ts:257](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/metrics/prometheus.ts#L257)

GET /metrics endpoint — returns all metrics in Prometheus text format.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `c` | `Context` |

#### Returns

`Response`

***

### recordPipeline()

```ts
function recordPipeline(
   recordCount, 
   clusterCount, 
   durationMs
): void;
```

Defined in: [metrics/prometheus.ts:266](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/metrics/prometheus.ts#L266)

Record a pipeline completion for metrics.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `recordCount` | `number` |
| `clusterCount` | `number` |
| `durationMs` | `number` |

#### Returns

`void`

***

### createAuthMiddleware()

```ts
function createAuthMiddleware(config): (c, next) => Promise<
  | void
  | JSONRespondReturn<{
  error: string;
}, 401>
  | JSONRespondReturn<{
  error: string;
}, 403>>;
```

Defined in: [middleware/auth.ts:49](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/auth.ts#L49)

Create an auth middleware.

Supports three modes:
- API Key: `Authorization: Bearer sk-xxx` validated against apiKeys list
- JWT: `Authorization: Bearer <jwt>` validated against jwtSecret (HMAC-SHA256 via jose)
- None: allowUnauthenticated=true (dev/test only)

API Key takes priority over JWT: if apiKeys is configured, API key is checked first.
If API key fails and jwtSecret is configured, falls through to JWT verification.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `config` | [`AuthConfig`](#authconfig) |

#### Returns

(`c`, `next`) => `Promise`\<
  \| `void`
  \| `JSONRespondReturn`\<\{
  `error`: `string`;
\}, `401`\>
  \| `JSONRespondReturn`\<\{
  `error`: `string`;
\}, `403`\>\>

***

### createRateLimitMiddleware()

```ts
function createRateLimitMiddleware(config?): RateLimiter;
```

Defined in: [middleware/rate-limit.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/rate-limit.ts#L47)

Create a rate limiting middleware using token bucket algorithm.

Each client (identified by IP or custom key) gets a bucket
that refills at maxRequests/windowMs rate. Requests exceeding
the bucket return 429 Too Many Requests.

Returns a RateLimiter with middleware and dispose functions.
Call `dispose()` during graceful shutdown to prevent memory leaks.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `config?` | [`RateLimitConfig`](#ratelimitconfig) |

#### Returns

`RateLimiter`

***

### ~~startBucketCleanup()~~

```ts
function startBucketCleanup(_intervalMs?): () => void;
```

Defined in: [middleware/rate-limit.ts:165](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/rate-limit.ts#L165)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `_intervalMs?` | `number` |

#### Returns

() => `void`

#### Deprecated

Use the `dispose()` method on the RateLimiter returned by
  `createRateLimitMiddleware()` instead. This function is a no-op
  and will be removed in a future version.

***

### traceContextMiddleware()

```ts
function traceContextMiddleware(): (c, next) => Promise<void>;
```

Defined in: [middleware/trace.ts:88](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/trace.ts#L88)

Hono middleware that extracts or creates trace context.

1. Reads incoming `traceparent` header (W3C standard)
2. If absent, generates a new trace context
3. Generates a new span-id for this service
4. Stores trace context in Hono context for downstream use
5. Attaches `traceresponse` header to the response

This enables:
- End-to-end request tracing across services
- Correlating logs from different pipeline stages
- Distributed debugging in production environments

#### Returns

(`c`, `next`) => `Promise`\<`void`\>

***

### getTraceContext()

```ts
function getTraceContext(c): TraceContext | null;
```

Defined in: [middleware/trace.ts:124](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/middleware/trace.ts#L124)

Extract trace context from a Hono context.
Returns null if the trace middleware hasn't executed.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `c` | `Context` |

#### Returns

[`TraceContext`](#tracecontext) \| `null`

***

### initiateShutdown()

```ts
function initiateShutdown(): void;
```

Defined in: [rest/app.ts:60](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/rest/app.ts#L60)

Mark the server as shutting down. New requests will be rejected.

#### Returns

`void`

***

### drainConnections()

```ts
function drainConnections(options?): Promise<void>;
```

Defined in: [rest/app.ts:109](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/rest/app.ts#L109)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `options?` | [`DrainOptions`](#drainoptions) |

#### Returns

`Promise`\<`void`\>

***

### createApp()

```ts
function createApp(config?): Hono;
```

Defined in: [rest/app.ts:224](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/rest/app.ts#L224)

Create the entity-resolver Hono app with production security middleware.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `config?` | [`ServerConfig`](#serverconfig) |

#### Returns

`Hono`

***

### formatError()

```ts
function formatError(err, debug): FormattedError;
```

Defined in: [rest/format-error.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/5b31005b2426612257028c83585d58b53998e8a1/packages/entity-resolver/src/server/rest/format-error.ts#L20)

Format an arbitrary thrown value for an API response.

With `debug` enabled an `Error`'s stack is attached so failures can be
reproduced locally; otherwise only the message is exposed. Non-`Error`
throwables never reach the client verbatim — they are indistinguishable from
an internal failure and would leak implementation details.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `err` | `unknown` |
| `debug` | `boolean` |

#### Returns

[`FormattedError`](#formattederror)
