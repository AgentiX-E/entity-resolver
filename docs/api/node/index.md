# @agentix-e/entity-resolver/node

**Node.js runtime adapter — storage backends with mTLS and DuckDB.**

## Installation

```bash
npm install @agentix-e/entity-resolver

# import from the subpath
import { /* … */ } from '@agentix-e/entity-resolver/node';
```

## Key Modules

| Module | Description |
|--------|-------------|
| DuckDB Store | Embedded DuckDB store (`DuckDBStore.create({ path })`) |
| PostgreSQL Store | PostgreSQL store with mTLS support and connection pooling |
| Storage Resolver | `resolveStorage()` — environment default (`duckdb`) with provider injection, memory fallback, and `persistent`/`degraded` metadata |
| SQL Backends | `DuckDbSqlBackend`, `NodeDuckDBBackend` (UDF support), `PgSqlBackend` |

## Quick Example

```typescript
import { resolveStorage } from '@agentix-e/entity-resolver/node';

const { store, backend, persistent, degraded } = await resolveStorage({
  duckdbPath: './er.duckdb',
});
await store.upsertEntity({ clusterId: '1', memberIds: [10, 11], cohesion: 0.9 });
const entity = await store.getEntity('1');
```

## Complete API Reference

→ [Full API reference](/api/node/reference)
