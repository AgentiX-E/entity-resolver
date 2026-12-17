# @agentix-e/entity-resolver/browser

**Browser adapters — durable IndexedDB default, DuckDB WASM with optional OPFS persistence, and pluggable storage resolution.**

## Installation

```bash
npm install @agentix-e/entity-resolver

# import from the subpath
import { /* … */ } from '@agentix-e/entity-resolver/browser';
```

## Key Modules

| Module | Description |
|--------|-------------|
| IndexedDB Store | `IndexedDbEntityStore` — durable default store, survives reloads |
| DuckDB WASM Store | In-page DuckDB WASM store with 5-tier bundle resolution, memory fallback, and opt-in OPFS persistence |
| Storage Resolver | `resolveBrowserStorage()` — environment default (`indexeddb`) with provider injection |
| Worker Pool | `BrowserWorkerPool` for parallel scoring |
| Embedding | `BrowserApiEmbeddingProvider` over an HTTP API |

## Quick Example

```typescript
import { resolveBrowserStorage } from '@agentix-e/entity-resolver/browser';

const { store, persistent, degraded } = await resolveBrowserStorage();
await store.upsertEntity({ clusterId: '1', memberIds: [10, 11], cohesion: 0.9 });
const entity = await store.getEntity('1');
```

## Complete API Reference

→ [Full API reference](/api/browser/reference)
