# @agentix-e/entity-resolver-browser

**Browser adapters — DuckDB WASM store with 5-tier bundle distribution and pluggable storage resolution.**

## Installation

```bash
npm install @agentix-e/entity-resolver-browser
```

## Key Modules

| Module | Description |
|--------|-------------|
| DuckDB WASM Store | In-page DuckDB WASM store with 5-tier bundle resolution and memory fallback |
| Storage Resolver | `resolveBrowserStorage()` — environment default (`duckdb-wasm`) with provider injection |
| Worker Pool | `BrowserWorkerPool` for parallel scoring |
| Embedding | `BrowserApiEmbeddingProvider` over an HTTP API |

## Quick Example

```typescript
import { resolveBrowserStorage } from '@agentix-e/entity-resolver-browser';

const { store, degraded } = await resolveBrowserStorage();
await store.upsertEntity({ clusterId: '1', memberIds: [10, 11], cohesion: 0.9 });
const entity = await store.getEntity('1');
```

## Complete API Reference

→ [Full API reference](/api/browser/reference)
