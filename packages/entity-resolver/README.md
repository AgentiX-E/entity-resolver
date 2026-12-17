# @agentix-e/entity-resolver

**Entity Resolution for Node.js and Browser**

Stateless pure-computation engine with WASM acceleration. One import, all packages.

```typescript
import { runPipeline, autoConfigure } from '@agentix-e/entity-resolver';

const { config } = autoConfigure(records);
const result = await runPipeline(records, config);
```

## Packages Included

| Package | Weight |
|---------|--------|
| `entity-resolver-core` | Algorithm engine, types, DI contracts, memory stores |
| `entity-resolver-node` | DuckDB / PostgreSQL stores, storage resolver, SQL backends |
| `entity-resolver-browser` | IndexedDB + DuckDB WASM stores, storage resolver, worker pool |
| `entity-resolver-server` | REST + MCP API (stateless) |
| `entity-resolver-cli` | Command-line tool |
| `entity-resolver-visual` | Diagnostic components |

## License

MIT © Lambertyan
