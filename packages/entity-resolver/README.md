# @agentix-e/entity-resolver

**Entity resolution for Node.js and the browser — one package, subpath entry points.**

Stateless pure-computation engine with WASM acceleration. Install once, import only
what your runtime needs.

```bash
npm install @agentix-e/entity-resolver
```

```typescript
import { runPipeline, autoConfigure } from '@agentix-e/entity-resolver';
import { resolveStorage } from '@agentix-e/entity-resolver/node';

const { config } = autoConfigure(records);
const result = await runPipeline(records, config);
const { store } = await resolveStorage();
```

## Entry Points

| Import                               | Role                                                                                                                |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `@agentix-e/entity-resolver`         | Engine: pipeline, comparators, blocking, clustering, evaluation, PPRL, active learning, DI contracts, memory stores |
| `@agentix-e/entity-resolver/node`    | DuckDB / PostgreSQL stores, `resolveStorage`, SQL backends                                                          |
| `@agentix-e/entity-resolver/browser` | IndexedDB + DuckDB WASM stores, `resolveBrowserStorage`, worker pool                                                |
| `@agentix-e/entity-resolver/extract` | Document and text entity extraction (patterns + ONNX + LLM)                                                         |
| `@agentix-e/entity-resolver/visual`  | Diagnostic data API, headless state machines, Web Components                                                        |
| `@agentix-e/entity-resolver/studio`  | Interactive pair-review session for human-in-the-loop labeling                                                      |
| `@agentix-e/entity-resolver/server`  | Stateless REST + MCP service                                                                                        |
| `@agentix-e/entity-resolver/cli`     | Command-line tool (`entity-resolver` bin)                                                                           |

Optional model runtimes (`@xenova/transformers`, `@huggingface/transformers`,
`gliner`, `@duckdb/duckdb-wasm`) are optional peer dependencies and are loaded
lazily only by the features that need them.

## License

MIT © Lambertyan
