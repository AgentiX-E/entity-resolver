# FAQ / Troubleshooting

Common issues and solutions for `@agentix-e/entity-resolver`.

## 1. "No matches found" — My pipeline returns zero matches

**Symptoms:** `result.clusters.size` equals the number of input records. `result.scoredPairs` is empty or all pairs score below threshold.

**Root causes and fixes:**

**A) Blocking rules are too strict.** If your blocking passes exclude all true duplicates, no pairs are generated to compare.

```typescript
// Before: overly strict blocking
const config = {
  blocking: {
    passes: [{ fields: ['email', 'phone_number'], transforms: ['exact'] }],
  },
};

// After: looser blocking with multiple passes
const config = {
  blocking: {
    passes: [
      { fields: ['email'], transforms: ['lowercase', 'strip'] },
      { fields: ['last_name', 'first_name'], transforms: ['lowercase'] },
      { fields: ['zipcode'], transforms: ['strip'] },
    ],
  },
};
```

**B) Threshold is too high.** Lower from 0.5 to 0.3 and inspect the waterfall chart.

```typescript
const result = await runPipeline(records, {
  ...config,
  matchThreshold: 0.3, // Lower from default 0.5
});
```

**C) Debug with blocking analysis:**

```typescript
import { analyzeBlockingRule } from '@agentix-e/entity-resolver';

const analysis = analyzeBlockingRule(records, config.blocking);
console.log(`Generated ${analysis.totalPairs} candidate pairs`);
console.log(`Reduction ratio: ${analysis.reductionRatio}`);
// If totalPairs is 0, blocking is too restrictive
```

## 2. "Too many false positives" — Unrelated records are being matched

**Symptoms:** Precision is low. Many scored pairs above threshold are not true duplicates.

**Fixes:**

**A) Raise the threshold:**

```typescript
// From 0.5 to 0.8 for stricter matching
const result = await runPipeline(records, {
  ...config,
  matchThreshold: 0.8,
});
```

**B) Add more blocking fields to reduce the comparison space:**

```typescript
const config = {
  blocking: {
    passes: [
      { fields: ['email'], transforms: ['lowercase'] },
      { fields: ['last_name', 'zipcode'], transforms: ['lowercase'] }, // added zipcode
    ],
  },
};
```

**C) Add strong exact-match comparisons as gatekeepers:**

```typescript
const config = {
  comparisons: [
    {
      field: 'email',
      scorerName: 'exact',
      levels: [{ label: 'match', isExact: true }],
    },
    {
      field: 'phone',
      scorerName: 'exact',
      levels: [{ label: 'match', isExact: true }],
    },
    {
      field: 'first_name',
      scorerName: 'jaro_winkler',
      levels: [
        { label: 'strong_match', threshold: 0.9 },
        { label: 'weak_match', threshold: 0.6 },
      ],
    },
    {
      field: 'last_name',
      scorerName: 'jaro_winkler',
      levels: [
        { label: 'strong_match', threshold: 0.9 },
        { label: 'weak_match', threshold: 0.6 },
      ],
    },
  ],
};
```

## 3. "Out of memory" — Pipeline crashes with OOM error

**Symptoms:** Process exits with `malloc failed`, `JavaScript heap out of memory`, or container OOMKilled.

**Fix: Switch from in-memory to DuckDB SQL pushdown.**

```typescript
import { runPipeline } from '@agentix-e/entity-resolver';
import { NodeDuckDBBackend } from '@agentix-e/entity-resolver/node';

// BEFORE: in-memory pipeline — OOM on large datasets
// const result = await runPipeline(records, config);

// AFTER: DuckDB SQL pushdown — handles 1M+ records
const backend = new NodeDuckDBBackend(':memory:');
const result = await runPipeline(records, config, { sqlBackend: backend });
await backend.close();
```

**Additional mitigations:**
- Reduce `maxPairs` in EM estimation: `{ maxPairs: 50000 }`
- Increase Node.js heap: `node --max-old-space-size=4096`
- Use Docker memory limits with headroom: `--memory="1g"`

## 4. "Slow performance" — Pipeline takes too long

**Symptoms:** Processing > 10 seconds for datasets under 100K records.

**Diagnostic checklist:**

```typescript
import { runPipeline } from '@agentix-e/entity-resolver';
import { NodeDuckDBBackend } from '@agentix-e/entity-resolver/node';

// Check if DuckDB is being used
const backend = new NodeDuckDBBackend(':memory:');
const start = performance.now();
const result = await runPipeline(records, config, { sqlBackend: backend });
console.log(`Time: ${(performance.now() - start).toFixed(0)}ms`);
await backend.close();
```

**Performance tips:**
- Use `standardBlocking` instead of `tokenBlocking` for structured data
- Limit multi-pass blocking to 2-3 passes (not 5+)
- Use prefix filter for diverse datasets (enabled by default in SQL mode)
- Pre-filter records before the pipeline (remove exact duplicates, empty rows)
- Use the simplest scorers for your data (`exact` > `jaro_winkler` > `levenshtein` > `tfidf_cosine`)

## 5. "DuckDB errors" — SQL execution fails

**Symptoms:** `DuckDBError: Catalog Error`, `Binder Error`, or `version mismatch`.

**Native binding:** DuckDB runs through `@duckdb/node-api` (the Neo API). The legacy `duckdb` npm package is no longer a dependency:

```bash
npm ls @duckdb/node-api
# @agentix-e/entity-resolver/node
# └── @duckdb/node-api@1.5.5-r.3  ✓
```

**Function availability errors:** Some SQL scorers (CJK and ensemble) require a
backend that implements `createFunction`. `NodeDuckDBBackend` registers those
UDFs; `DuckDbSqlBackend` is the lighter path-config backend used by `DuckDBStore`.

```typescript
import { initScorers, getScorer } from '@agentix-e/entity-resolver';

await initScorers();
const scorer = getScorer('jaro_winkler');
if (!scorer) {
  throw new Error('Scorer not registered — run initScorers() first');
}
```

## 6. "WASM not loading in browser" — WASM module fails to initialize

**Symptoms:** Console error: `Failed to fetch WASM module`, `WebAssembly.instantiateStreaming failed`.

**Fix: CORS configuration.** WASM files must be served with correct MIME type and CORS headers.

```nginx
# nginx.conf — WASM serving configuration
location /wasm/ {
    types {
        application/wasm wasm;
    }
    add_header Cross-Origin-Resource-Policy cross-origin;
    add_header Cross-Origin-Opener-Policy same-origin;
    add_header Cross-Origin-Embedder-Policy require-corp;
}
```

**CDN fallback URLs:**

```typescript
import { tryLoadWasmScorers } from '@agentix-e/entity-resolver';

// Use a CDN fallback if the primary URL fails
await tryLoadWasmScorers({
  primaryUrl: '/wasm/scorers.wasm',
  fallbackUrls: [
    'https://cdn.jsdelivr.net/npm/@agentix-e/entity-resolver@latest/wasm/scorers.wasm',
    'https://unpkg.com/@agentix-e/entity-resolver@latest/wasm/scorers.wasm',
  ],
});
```

## 7. "PPRL in browser" — encoding fails or similarities do not match

**Symptoms:** wrong similarity scores, `encodeBloomFilter` is not a function, or
two parties disagree on matches.

**Root cause:** the PPRL API is synchronous and pure JavaScript (no Node.js
`crypto` dependency), so it works in browsers as-is. Mismatches come from
different configuration between parties (different `hmacKey`, `filterSize`,
`hashFunctions`, `ngramSize`, or field lists) or from using outdated API names.

**Fix: use the same configuration and the actual exported functions.**

```typescript
import { encodeBloomFilter, diceCoefficient } from '@agentix-e/entity-resolver';

const config = {
  filterSize: 1024,
  hashFunctions: 15,
  ngramSize: 2,
  hmacKey: 'shared-secret-key',
};

const bf1 = encodeBloomFilter({ name: 'John Smith' }, ['name'], config);
const bf2 = encodeBloomFilter({ name: 'Jon Smyth' }, ['name'], config);
const dice = diceCoefficient(bf1, bf2); // hex strings in, Dice similarity out
console.log(`PPRL similarity: ${dice.toFixed(3)}`);
```

## 8. "The gate never calls the model" — or it calls it and nothing changes

**Symptoms:** a run with `boundaryGate` configured reports `evaluated: 0`, or it
reads pairs but `rejected: 0`.

**Cause 1 — no key.** The library never reads the environment for you. Pass the
key in:

```typescript
import { runPipeline } from '@agentix-e/entity-resolver';

const result = await runPipeline(records, {
  ...config,
  boundaryGate: {
    apiKey: process.env['DEEPSEEK_API_KEY']!, // your choice where it comes from
    pairsPerRun: 400,
  },
});
console.log(result.boundaryGate);
```

**Cause 2 — no pairs.** `evaluated: 0` with pairs present means `pairsPerRun` is
0, or blocking produced no candidates.

**Cause 3 — the model is not answering.** Read the four neutral columns of the
report rather than the message text:

```typescript
const report = result.boundaryGate!;
if (report.neutral === report.evaluated && report.evaluated > 0) {
  if (report.unparseable > 0) {
    // Replies were truncated. A reasoning model needs room:
    console.warn('raise maxTokensPerPair');
  }
  if (report.circuitOpen > 0) {
    // The provider is failing; the breaker paused the run.
    console.warn('provider unavailable');
  }
}
```

**Unparseable replies** are the common one with a reasoning model: at
`maxTokensPerPair: 200`, 56% of `deepseek-reasoner` replies were cut off mid-JSON.
The default is 900.

**Circuit breaker.** After `circuitBreakerThreshold` consecutive failures (default
5) the breaker opens and verdicts come back neutral — which keeps the pair, so
recall is unaffected. Reset it if the provider recovered:

```typescript
import { resetCircuitBreaker } from '@agentix-e/entity-resolver';
resetCircuitBreaker();
```

## 9. "MCP server not connecting" — SSE transport issues

**Symptoms:** MCP client (Claude, Cursor, etc.) cannot connect to the MCP server. `Connection refused` or `405 Method Not Allowed`.

**Fix: Ensure MCP endpoint is configured correctly.**

The MCP server supports JSON-RPC 2.0 over HTTP POST at `/api/v1/mcp/execute`:

```bash
# Initialize MCP session
curl -X POST http://localhost:3000/api/v1/mcp/execute \
  -H "Content-Type: application/json" \
  -d '{
    "tool": "initialize",
    "params": {
      "protocolVersion": "2024-11-05",
      "clientInfo": { "name": "test-client", "version": "1.0" }
    }
  }'

# List tools
curl -X POST http://localhost:3000/api/v1/mcp/execute \
  -H "Content-Type: application/json" \
  -d '{"tool": "tools/list"}'

# Execute a tool
curl -X POST http://localhost:3000/api/v1/mcp/execute \
  -H "Content-Type: application/json" \
  -d '{
    "tool": "entity_resolver_deduplicate",
    "params": {
      "records": [
        {"name": "John Smith", "city": "NYC"},
        {"name": "Jon Smith", "city": "NYC"}
      ]
    }
  }'
```

**Authentication note:** MCP endpoints respect the same auth configuration as REST endpoints. Pass your API key or JWT:

```bash
curl -H "Authorization: Bearer sk-your-api-key" \
  http://localhost:3000/api/v1/mcp/execute \
  -d '{"tool": "tools/list"}'
```

## 10. "TypeScript type errors" — Import mismatches

**Symptoms:** `Property 'x' does not exist on type 'Y'`, `Cannot find module`, or `Type 'string' is not assignable to type...`.

**Common fixes:**

**A) Interface contract violations.** The core entry point defines DI interfaces; implementations must conform exactly:

```typescript
import type { IScorer, FieldMetadata } from '@agentix-e/entity-resolver';

// CORRECT: implements the interface contract
class MyScorer implements IScorer {
  readonly name = 'my_scorer';

  score(a: unknown, b: unknown, field: FieldMetadata): number {
    // implementation
    return String(a) === String(b) ? 1 : 0;
  }
}
```

**B) DI boundary issues.** Don't mix Node.js and browser entry points in the same context:

```typescript
// WRONG: importing browser adapter in Node.js
// import { DuckDBWasmStore } from '@agentix-e/entity-resolver/browser';

// CORRECT: use the appropriate entry point
import { NodeDuckDBBackend } from '@agentix-e/entity-resolver/node';

// CORRECT for universal code: use core interfaces
import type { ISqlBackend } from '@agentix-e/entity-resolver';
function processData(backend: ISqlBackend) {
  // works with any backend implementation
}
```

**C) Strict mode issues.** The project uses `exactOptionalPropertyTypes`. Optional fields must be explicitly checked:

```typescript
// CORRECT: handle optional properties
interface Config {
  timeout?: number;
}
const cfg: Config = {};
if (cfg.timeout !== undefined) {
  // safe to use cfg.timeout
}
// WRONG: direct access without check
// const t: number = cfg.timeout; // Type 'undefined' not assignable
```
