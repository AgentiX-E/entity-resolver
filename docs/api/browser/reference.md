# @agentix-e/entity-resolver-browser

**Browser adapters** for entity-resolver-core. Entity resolution in the browser
with IndexedDB and DuckDB WASM storage, a Web Worker pool, and pluggable
storage resolution.

## Backends

| Export | Purpose |
|--------|---------|
| `IndexedDbEntityStore` | Durable IndexedDB store (`create({ databaseName?, storeName?, factory? })`) |
| `DuckDBWasmStore` | DuckDB WASM in-page store (worker memory by default; OPFS-backed with `persistence: 'opfs'`, 5-tier bundle resolution) |
| `resolveBrowserStorage(options?, logger?)` | Select/initialize a store; default `'auto'` → `indexeddb` |
| `createBrowserStorageRegistry()` | Fresh `StorageRegistry` with `memory`, `indexeddb`, `duckdb-wasm` |
| `BrowserWorkerPool` | Parallel scoring worker pool |
| `BrowserApiEmbeddingProvider` | Embedding provider over an HTTP API |

`resolveBrowserStorage` accepts the same host injection options as the Node
resolver (`store`, `provider`, `providers`, `registry`, `fallbackToMemory`), plus
provider-specific `indexedDb` and `duckdbWasm` options. A host can plug in
remote sync or another engine by implementing `IStorageProvider` from
`@agentix-e/entity-resolver-core`.

```typescript
import { resolveBrowserStorage } from '@agentix-e/entity-resolver-browser';

// Environment default: durable IndexedDB (falls back to memory, degraded: true,
// when IndexedDB is unavailable)
const { store, backend, persistent, degraded } = await resolveBrowserStorage();

// Explicit DuckDB WASM in worker memory (non-durable)
const offline = await resolveBrowserStorage({
  backend: 'duckdb-wasm',
  duckdbWasm: { offline: true },
});

// DuckDB WASM with OPFS persistence (durable across reloads)
const durable = await resolveBrowserStorage({
  backend: 'duckdb-wasm',
  duckdbWasm: { wasmUrl: '/assets/duckdb-eh.wasm', persistence: 'opfs' },
});

// Low-level construction
import { IndexedDbEntityStore, DuckDBWasmStore } from '@agentix-e/entity-resolver-browser';
const idb = await IndexedDbEntityStore.create({ databaseName: 'my-app' });
const wasm = new DuckDBWasmStore({ wasmUrl: '/assets/duckdb-eh.wasm' });
await wasm.init();
```

> `DuckDBWasmStore` defaults to worker-scoped memory (`persistent: false`). Set
> `persistence: 'opfs'` (optional `opfsPath`, default `entity-resolver.duckdb`)
> to open an OPFS database before connecting; the store then exposes
> `persistent: true` and `degraded: false`. If OPFS is unavailable it degrades
> to the memory fallback (`degraded: true`, `persistent: false`).

## License

MIT © Lambertyan
