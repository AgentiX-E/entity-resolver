# Storage Backends

Choose, configure, or inject the persistence layer for your entity resolver deployment.

## Persistence Layer Architecture

Persistence is contract-first. `entity-resolver-core` defines the interfaces and the
runtime-neutral resolution policy, and performs **no database I/O**:

```typescript
import type { IEntityStore, IStorageProvider, StorageRegistry } from '@agentix-e/entity-resolver-core';

interface IEntityStore {
  readonly degraded?: boolean;
  getEntity(id: EntityId): Promise<EntityRecord | null>;
  queryNeighbors(id: EntityId, hops?: number): Promise<EntityRecord[]>;
  upsertEntity(entity: EntityRecord): Promise<void>;
  deleteEntity(id: EntityId): Promise<void>;
  applyMerge(from: EntityId, into: EntityId): Promise<void>;
  applySplit(entityId: EntityId, memberGroups: EntityId[][]): Promise<void>;
}

interface IStorageProvider<TConfig = unknown> {
  readonly name: string;
  readonly persistent: boolean;
  isPersistent?(config?: TConfig): boolean;
  create(config?: TConfig): Promise<IEntityStore>;
}
```

`StorageRegistry` maps provider names to `IStorageProvider` entries, and
`resolveEntityStore()` implements the shared resolution policy. Platform packages
ship built-in providers and a thin resolver around that policy:

| Package | Resolver | Built-in providers |
|---------|----------|--------------------|
| `@agentix-e/entity-resolver-node` | `resolveStorage()` | `memory`, `duckdb`, `postgres` |
| `@agentix-e/entity-resolver-browser` | `resolveBrowserStorage()` | `memory`, `indexeddb`, `duckdb-wasm` |
| `@agentix-e/entity-resolver-core` | `resolveEntityStore()` (host supplies a registry) | — (`MemoryEntityStore` is always available) |

The computation engine never imports a database driver. A host can therefore:

1. Use the environment default (selected by the runtime resolver),
2. Choose a built-in engine by name and configure it, or
3. Inject its own `IEntityStore`, `IStorageProvider`, or `StorageRegistry` with no
   changes to the pipeline.

### Environment Defaults

| Runtime | Call | Default (`backend` omitted or `'auto'`) | On engine failure |
|---------|------|----------------------------------------|-------------------|
| Node.js 22+ | `resolveStorage()` | `duckdb` (in-memory unless `duckdbPath` is set) | memory fallback, `degraded: true` |
| Browser | `resolveBrowserStorage()` | `indexeddb` (durable) | memory fallback, `degraded: true` |
| Host-defined | `resolveEntityStore(options, defaults)` | `defaults.autoBackend` | `defaults.fallbackProvider`, `degraded: true` |

Every resolver returns the same metadata shape:

```typescript
interface StorageResolution {
  readonly backend: string;    // provider that produced `store`
  readonly store: IEntityStore;
  readonly persistent: boolean; // durable AND not degraded
  readonly degraded: boolean;   // running on fallback or self-reported degradation
}
```

`degraded` and `persistent` always describe the store that is actually serving —
never just the requested engine. Pass `fallbackToMemory: false` to fail closed
instead of degrading to memory.

## Backend Comparison

| Backend | Provider name | Package | Environment | Persistence | Scale | Dependencies |
|---------|---------------|---------|-------------|-------------|-------|--------------|
| **In-Memory** | `memory` | `core` | Universal | ❌ None | < 100K entities | None |
| **IndexedDB** | `indexeddb` | `browser` | Browser / Worker | ✅ Durable database | < 1M entities | None (Web API) |
| **DuckDB Embedded** | `duckdb` | `node` | Node.js 22+ | ✅ File when `duckdbPath` is set (default `:memory:`) | < 10M entities | `@duckdb/node-api` |
| **PostgreSQL** | `postgres` | `node` | Node.js 22+ | ✅ Durable database | > 100M entities | `pg` |
| **DuckDB WASM** | `duckdb-wasm` | `browser` | Browser | ⚙️ Opt-in: OPFS file when `persistence: 'opfs'`; otherwise worker-scoped memory | < 1M entities | `@duckdb/duckdb-wasm` |

## Decision Tree

```
Start Here
  │
  ├─ Need durability across restarts?
  │   ├─ No → In-Memory (zero deps, instant setup) or DuckDB in-memory
  │   └─ Yes →
  │       ├─ Browser environment?
  │       │   ├─ Default → IndexedDB (`backend` omitted; durable, no WASM download)
  │       │   ├─ SQL / analytics in-page → DuckDB WASM with `persistence: 'opfs'`
  │       │   └─ Remote sync / other engine → inject a host provider (see Custom Providers)
  │       └─ Node.js environment?
  │           ├─ < 10M entities, single process?
  │           │   └─ DuckDB Embedded with `duckdbPath`
  │           └─ > 10M entities, multi-tenant, HA?
  │               └─ PostgreSQL (connection pooling, mTLS, replication)
```

## In-Memory Store

**Best for**: prototyping, testing, serverless functions, small datasets.

```typescript
import { resolveStorage } from '@agentix-e/entity-resolver-node';

const { store } = await resolveStorage({ backend: 'memory' });
await store.upsertEntity({ clusterId: '1', memberIds: [10, 11], cohesion: 0.8 });
const entity = await store.getEntity('1');
```

| Pro | Con |
|-----|-----|
| Zero dependencies | No persistence |
| Instant setup | Memory-bound |
| Works everywhere | Lost on process restart |

## DuckDB Embedded (Node.js)

**Best for**: single-machine deployments, analytics workloads, offline-first apps.
This is the Node environment default when no backend is named.

```typescript
import { resolveStorage } from '@agentix-e/entity-resolver-node';

// Embedded engine with an explicit durable file:
const { store, persistent, degraded } = await resolveStorage({
  duckdbPath: './er.duckdb',
});

await store.upsertEntity({ clusterId: '1', memberIds: [10, 11], cohesion: 0.8 });
await store.applyMerge('2', '1');

// Lower-level construction (equivalent):
import { DuckDBStore } from '@agentix-e/entity-resolver-node';
const direct = await DuckDBStore.create({ path: './er.duckdb' });
```

Without `duckdbPath`, the engine uses `:memory:` (`persistent: false`). If the
path cannot be opened, the store serves from an internal memory fallback and the
resolver reports `degraded: true`, `persistent: false`.

| Pro | Con |
|-----|-----|
| Single-file database | Single-writer (OLAP design) |
| Zero infrastructure | Not multi-tenant |
| SQL queryable | < 10M entities practical limit |
| Columnar storage | |

Table layout (also used by the DuckDB WASM store, with members stored as JSON text):

```sql
CREATE TABLE IF NOT EXISTS er_entities (
  cluster_id   VARCHAR PRIMARY KEY,
  members_json VARCHAR DEFAULT '[]',
  cohesion     DOUBLE DEFAULT 0
);
```

## PostgreSQL with mTLS

**Best for**: production multi-tenant deployments, high availability, large scale.

```typescript
import { resolveStorage, PgEntityStore, buildPoolConfig } from '@agentix-e/entity-resolver-node';

const tls = {
  ca: '/etc/ssl/ca.pem',
  cert: '/etc/ssl/client-cert.pem',
  key: '/etc/ssl/client-key.pem',
};

const { store } = await resolveStorage({
  backend: 'postgres',
  pgConfig: {
    host: 'pg.example.com',
    port: 5432,
    database: 'er_production',
    user: 'er_service',
    password: process.env.PG_PASSWORD,
    tls,
    poolSize: 10,
    connectTimeoutMs: 5000,
  },
});

// Or construct the store directly:
const direct = await PgEntityStore.create(
  buildPoolConfig({ database: 'er_production', host: 'pg.example.com' }),
);
```

| Pro | Con |
|-----|-----|
| Horizontal scalability | Requires PostgreSQL infrastructure |
| Connection pooling | ~5ms latency per query |
| mTLS encryption | Setup complexity |
| > 100M entities | |
| Built-in replication | |

### Schema

The PostgreSQL schema (`ER_SCHEMA_SQL`) is:

```sql
CREATE TABLE IF NOT EXISTS er_entities (
  cluster_id   TEXT PRIMARY KEY,
  member_ids   INTEGER[] NOT NULL DEFAULT '{}',
  cohesion     DOUBLE PRECISION DEFAULT 0,
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  updated_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_er_entities_updated
  ON er_entities (updated_at DESC);
```

## IndexedDB (Browser default)

**Best for**: durable client-side ER in browsers and workers, offline-capable web
apps, and the browser environment default (`resolveBrowserStorage()` with no
backend named). IndexedDB is broadly available, transactional, and requires no
WASM download.

```typescript
import {
  IndexedDbEntityStore,
  resolveBrowserStorage,
} from '@agentix-e/entity-resolver-browser';

// Environment default (durable IndexedDB):
const resolved = await resolveBrowserStorage();
console.log(resolved.backend, resolved.persistent, resolved.degraded);

// Configure the database/store names:
const configured = await resolveBrowserStorage({
  indexedDb: { databaseName: 'my-app', storeName: 'entities' },
});

// Lower-level construction:
const store = await IndexedDbEntityStore.create({ databaseName: 'my-app' });
await store.upsertEntity({ clusterId: '1', memberIds: [10, 11], cohesion: 0.8 });
await store.close();
```

Records use the `clusterId` key path; merge and split run in a single read-write
transaction, and member IDs are cloned on read/write. `IndexedDbEntityStore.create`
rejects with `IOError` when IndexedDB is unavailable or the open request fails;
the resolver turns that into a memory fallback with `degraded: true`,
`persistent: false` unless `fallbackToMemory: false`.

| Pro | Con |
|-----|-----|
| Durable across reloads, no WASM download | Browser-only storage quota/eviction policy |
| Transactional merge/split | No SQL engine |
| Works in window and worker scopes | Larger datasets need DuckDB + OPFS |

## DuckDB WASM (Browser)

**Best for**: SQL/analytical in-page ER, offline-capable web apps, and in-page
matching on uploaded files. By default the database is worker-scoped memory;
set `persistence: 'opfs'` to open a durable file in the origin-private
filesystem.

```typescript
import { resolveBrowserStorage, DuckDBWasmStore } from '@agentix-e/entity-resolver-browser';

// Explicit DuckDB WASM (worker memory):
const resolved = await resolveBrowserStorage({ backend: 'duckdb-wasm' });
console.log(resolved.backend, resolved.persistent, resolved.degraded);

// Durable OPFS-backed database (survives reloads where OPFS is available):
const durable = await resolveBrowserStorage({
  backend: 'duckdb-wasm',
  duckdbWasm: { wasmUrl: '/assets/duckdb-eh.wasm', persistence: 'opfs' },
});

// Offline/air-gapped: skip WASM download and use the memory fallback.
const offline = await resolveBrowserStorage({
  backend: 'duckdb-wasm',
  duckdbWasm: { offline: true },
});

// Lower-level construction:
const store = new DuckDBWasmStore({
  wasmUrl: 'https://cdn.example.com/duckdb-eh.wasm',
  wasmFallbackUrls: ['https://cdn2.example.com/duckdb-eh.wasm'],
  persistence: 'opfs', // optional; default is 'memory'
  opfsPath: 'er.duckdb', // optional; default 'entity-resolver.duckdb'
});
const init = await store.init();
const state = store.getInitResult(); // tier, wasmActive, status
const durableReady = store.persistent; // true only when OPFS is active
const degraded = store.degraded; // true while serving from the memory fallback
```

> **Durability note:** with the default `persistence: 'memory'` the database is
> scoped to the page's worker and data is lost on reload (`persistent: false`).
> With `persistence: 'opfs'` the store opens `opfs://<opfsPath>` before
> connecting; `opfsPath` must be a single filename (no separators/traversal) or
> construction throws `ConfigurationError`. If OPFS open fails, the store
> releases the failed database, tries the remaining bundle tiers, and finally
> degrades to memory with `degraded: true`, `persistent: false`.

### 5-Tier Enterprise Distribution

The DuckDB WASM store resolves its bundle through five tiers before giving up:

| Tier | Source | Use Case |
|------|--------|----------|
| 1. Custom URL | `wasmUrl` option | Enterprise self-hosting, air-gapped artifact server |
| 2. Bundled | npm package bundle | Default, works offline |
| 3. Fallback URLs | `wasmFallbackUrls` option | Secondary CDNs |
| 4. GitHub Assets | github.com/AgentiX-E/entity-resolver releases | Last-resort CDN |
| 5. Memory | `MemoryEntityStore` | Transparent degradation when WASM is unavailable |

```typescript
const store = new DuckDBWasmStore({
  wasmUrl: 'https://cdn.corp.internal/duckdb/1.29.0/duckdb-eh.wasm',
  wasmFallbackUrls: ['https://cdn2.corp.internal/duckdb/duckdb-eh.wasm'],
});
await store.init();
const state = store.getInitResult(); // tier, wasmActive, status
```

| Pro | Con |
|-----|-----|
| Client-side, zero server cost | ~5ms latency |
| Optional OPFS durability across reloads | WASM bundle ~30MB |
| 5-tier enterprise distribution | OPFS needs a supported dedicated worker/secure context |
| Never crashes on missing WASM | < 1M entities practical limit |

## Custom Providers — Host Injection

The resolver is designed so a host can plug in any database engine without the
pipeline or core knowing about it. There are three injection levels.

### 1. Inject a ready store

```typescript
import { resolveStorage } from '@agentix-e/entity-resolver-node';
import { MemoryEntityStore } from '@agentix-e/entity-resolver-core';

const store = new MemoryEntityStore();
const resolved = await resolveStorage({
  store,                 // returned as-is; no engine is initialized
  backend: 'host-store',
  persistent: true,      // durability hint (defaults to false)
});
```

### 2. Inject an `IStorageProvider`

```typescript
import type { IStorageProvider } from '@agentix-e/entity-resolver-core';
import { resolveStorage } from '@agentix-e/entity-resolver-node';

const hostProvider: IStorageProvider<{ url: string }> = {
  name: 'host-ledger',
  persistent: true,
  async create(config) {
    const store = await openHostStore(config?.url ?? 'memory://'); // returns IEntityStore
    return store;
  },
};

const { store, backend, persistent, degraded } = await resolveStorage({
  provider: hostProvider,
  config: { url: 'ledger://primary' },
  fallbackToMemory: false, // fail closed instead of degrading to memory
});
```

When `backend` is omitted, the singular `provider` is selected. To keep an
engine selectable by name, register it with the built-in registry:

```typescript
import { createNodeStorageRegistry, resolveStorage } from '@agentix-e/entity-resolver-node';

const registry = createNodeStorageRegistry().extend([hostProvider]);
const resolved = await resolveStorage({ backend: 'host-ledger', registry });
```

`createBrowserStorageRegistry()` offers the same entry point in the browser
package (`resolveBrowserStorage` + `memory` / `indexeddb` / `duckdb-wasm`
built-ins).

### 3. Replace or extend the registry

`StorageRegistry` is exported from `@agentix-e/entity-resolver-core` for hosts
that need to own the full provider list:

```typescript
import { StorageRegistry } from '@agentix-e/entity-resolver-core';

const registry = new StorageRegistry([memoryProvider, hostProvider]);
const resolved = await resolveStorage({ backend: 'host-ledger', registry });
```

Registration rules (fail-closed):

- A provider name must be non-empty.
- Duplicate names throw `ConfigurationError`; built-ins are never silently shadowed.
- Unknown backend names throw `ConfigurationError` with the registered list.
- `registry.extend(...)` returns a new registry and never mutates the default.

### Metadata Contract

```typescript
import { resolveStorage } from '@agentix-e/entity-resolver-node';

const resolved = await resolveStorage({ backend: 'duckdb', duckdbPath: '/data/er.duckdb' });
if (resolved.degraded || !resolved.persistent) {
  // engine unavailable or running on the memory fallback — decide policy here
}
```

| Situation | `backend` | `persistent` | `degraded` |
|-----------|-----------|--------------|------------|
| Headless `memory` provider | `memory` | `false` | `false` |
| Browser default, IndexedDB ready | `indexeddb` | `true` | `false` |
| Browser default, IndexedDB unavailable | `memory` | `false` | `true` |
| DuckDB WASM, memory mode (or offline) | `duckdb-wasm` | `false` | `false` (WASM active) / `true` (fallback) |
| DuckDB WASM, `persistence: 'opfs'`, OPFS open succeeded | `duckdb-wasm` | `true` | `false` |
| DuckDB WASM, OPFS open failed on every tier | `duckdb-wasm` | `false` | `true` |
| DuckDB `:memory:` (default) | `duckdb` | `false` | `false` |
| DuckDB file path, engine ready | `duckdb` | `true` | `false` |
| DuckDB path unusable | `duckdb` | `false` | `true` |
| PostgreSQL ready | `postgres` | `true` | `false` |
| Engine creation throws + fallback | `memory` | `false` | `true` |
| Injected store, `persistent` omitted | `custom` (or given name) | `false` | store's flag |
