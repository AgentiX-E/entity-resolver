# @agentix-e/entity-resolver-node

**Node.js adapters** for entity-resolver-core. Provides persistent entity
stores, pluggable storage resolution, SQL backends, embedding providers, and the
LLM adapter.

## Persistence

| Export | Purpose |
|--------|---------|
| `resolveStorage(options?, logger?)` | Select/initialize a store; default `'auto'` → `duckdb` |
| `createNodeStorageRegistry()` | Fresh `StorageRegistry` with `memory`, `duckdb`, `postgres` |
| `DuckDBStore` | Embedded DuckDB entity store (`DuckDBStore.create({ path })`) |
| `PgEntityStore` | PostgreSQL entity store with mTLS (`PgEntityStore.create(config)`) |
| `MemoryEntityStore` | Pure JS Map (import from `@agentix-e/entity-resolver-core`) |

`resolveStorage` also accepts host injection: a ready `IEntityStore` via `store`,
an `IStorageProvider` via `provider`, extra providers via `providers`, or a full
`StorageRegistry` via `registry`. Results report `{ backend, store, persistent,
degraded }`; creation failures fall back to memory unless
`fallbackToMemory: false`.

```typescript
import { resolveStorage } from '@agentix-e/entity-resolver-node';

// Node default: embedded DuckDB (in-memory unless duckdbPath is set)
const { store, persistent, degraded } = await resolveStorage();

// Durable embedded file
const durable = await resolveStorage({ backend: 'duckdb', duckdbPath: './er.duckdb' });

// PostgreSQL with mTLS
const pg = await resolveStorage({
  backend: 'postgres',
  pgConfig: { host: 'pg.internal', port: 5432, database: 'er', user: 'er', password: '…' },
});

// Host-provided engine (no coupling to a built-in database)
const injected = await resolveStorage({ store: myEntityStore, backend: 'my-engine', persistent: true });
```

## SQL Backends

| Backend | Purpose |
|---------|---------|
| `DuckDbSqlBackend` | DuckDB SQL execution (`ISqlBackend`), configured with `{ path?: string }` |
| `NodeDuckDBBackend` | DuckDB SQL execution with `createFunction` support (CJK/ensemble UDFs) |
| `PgSqlBackend` | PostgreSQL SQL execution (`ISqlBackend`) |

```typescript
import { DuckDbSqlBackend, NodeDuckDBBackend } from '@agentix-e/entity-resolver-node';
import { runSqlLinkage } from '@agentix-e/entity-resolver-core';

const backend = new DuckDbSqlBackend({ path: ':memory:' });
const result = await runSqlLinkage(left, right, config, backend);
await backend.close();
```

## Other Exports

`TransformersEmbeddingProvider`, `ApiEmbeddingProvider`, `LLMAdapter`, and the
core LLM prompt helpers (`simpleMatchPrompt`, `fewShotMatchPrompt`,
`standardMatchParser`, `deepSeekV4FlashConfig`, `glm4Config`, `glm4FlashConfig`).

## License

MIT © Lambertyan
