# @agentix-e/entity-resolver-browser

**Browser adapters** for entity-resolver-core. Entity resolution in the browser
with DuckDB WASM, a Web Worker pool, and pluggable storage resolution.

## Backends

| Export | Purpose |
|--------|---------|
| `DuckDBWasmStore` | DuckDB WASM in-page store (worker-scoped memory, 5-tier bundle resolution) |
| `resolveBrowserStorage(options?, logger?)` | Select/initialize a store; default `'auto'` → `duckdb-wasm` |
| `createBrowserStorageRegistry()` | Fresh `StorageRegistry` with `memory`, `duckdb-wasm` |
| `BrowserWorkerPool` | Parallel scoring worker pool |
| `BrowserApiEmbeddingProvider` | Embedding provider over an HTTP API |

`resolveBrowserStorage` accepts the same host injection options as the Node
resolver (`store`, `provider`, `providers`, `registry`, `fallbackToMemory`), so
a host can plug in durable browser storage (IndexedDB, OPFS, remote sync) by
implementing `IStorageProvider` from `@agentix-e/entity-resolver-core`.

```typescript
import { resolveBrowserStorage } from '@agentix-e/entity-resolver-browser';

// Environment default: DuckDB WASM
const { store, degraded } = await resolveBrowserStorage();

// Air-gapped / offline: skip the WASM download and use the memory fallback
const offline = await resolveBrowserStorage({ duckdbWasm: { offline: true } });

// Low-level construction
import { DuckDBWasmStore } from '@agentix-e/entity-resolver-browser';
const wasm = new DuckDBWasmStore({ wasmUrl: '/assets/duckdb-eh.wasm' });
await wasm.init();
```

> `DuckDBWasmStore` keeps its database in worker memory: data is not persisted
> across page reloads (`persistent: false`). For durability, inject a provider
> backed by durable browser storage.

## License

MIT © Lambertyan
