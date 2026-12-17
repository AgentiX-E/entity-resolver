# @agentix-e/entity-resolver-browser

**Browser adapters** for entity-resolver-core. Entity resolution in the browser
with IndexedDB and DuckDB WASM storage, a Web Worker pool, and pluggable
storage resolution.

## Backends

| Export | Purpose |
|--------|---------|
| `IndexedDbEntityStore` | Durable IndexedDB store (`create({ databaseName?, storeName?, factory? })`) |
| `DuckDBWasmStore` | DuckDB WASM in-page store (worker memory by default; OPFS-backed with `persistence: 'opfs'`) |
| `resolveBrowserStorage(options?, logger?)` | Select/initialize a store; default `'auto'` → `indexeddb` |
| `createBrowserStorageRegistry()` | Fresh `StorageRegistry` with `memory`, `indexeddb`, `duckdb-wasm` |
| `BrowserWorkerPool` | Parallel scoring worker pool |
| `BrowserApiEmbeddingProvider` | Embedding provider over an HTTP API |

`resolveBrowserStorage` accepts the same host injection options as the Node
resolver (`store`, `provider`, `providers`, `registry`, `fallbackToMemory`), so
a host can plug in remote sync or another engine by implementing
`IStorageProvider` from `@agentix-e/entity-resolver-core`.

```typescript
import {
  IndexedDbEntityStore,
  DuckDBWasmStore,
  resolveBrowserStorage,
} from '@agentix-e/entity-resolver-browser';

// Environment default: durable IndexedDB (survives reloads)
const { store, backend, persistent, degraded } = await resolveBrowserStorage();

// Explicit DuckDB WASM, worker memory (non-durable)
const wasmMemory = await resolveBrowserStorage({
  backend: 'duckdb-wasm',
  duckdbWasm: { wasmUrl: '/assets/duckdb-eh.wasm' },
});

// DuckDB WASM with OPFS persistence (survives reloads in browsers with OPFS)
const wasmDurable = await resolveBrowserStorage({
  backend: 'duckdb-wasm',
  duckdbWasm: { wasmUrl: '/assets/duckdb-eh.wasm', persistence: 'opfs' },
});

// Low-level construction
const idb = await IndexedDbEntityStore.create({ databaseName: 'my-app' });
const wasm = new DuckDBWasmStore({ wasmUrl: '/assets/duckdb-eh.wasm' });
await wasm.init();
```

> `DuckDBWasmStore` defaults to worker-scoped memory (`persistent: false`). Set
> `persistence: 'opfs'` (optional `opfsPath`, default `entity-resolver.duckdb`)
> for a durable OPFS database; if OPFS is unavailable the store degrades to its
> memory fallback and reports `degraded: true`, `persistent: false`. IndexedDB
> is the browser default because it is durable, broadly available, and needs no
> WASM download.

## License

MIT © Lambertyan
