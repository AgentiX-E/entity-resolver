# Scenario: Privacy-Preserving Record Linkage (PPRL)

This guide covers matching records across organizations without sharing plaintext
personally identifiable information (PII).

## 1. What is PPRL and When to Use It

Privacy-Preserving Record Linkage (PPRL) allows two parties to identify matching
records without revealing the underlying data. Instead of sharing raw names,
emails, or addresses, each party encodes their records into Bloom filter hex
strings — compact bit vectors that preserve similarity while preventing
reverse-engineering.

### When to Use PPRL

| Scenario | Why PPRL |
|----------|----------|
| **Hospital networks sharing patient data** | HIPAA/GDPR compliance — match patients without sharing medical records |
| **Marketing agencies merging customer lists** | Avoid sharing customer PII with third parties |
| **Financial institutions detecting fraud** | Cross-reference accounts without exposing sensitive financial data |
| **Government agencies linking census data** | Match records across departments while maintaining citizen privacy |
| **Browser-based matching** | Match records client-side without sending PII to a server |

### How It Works

```
Organization A                Organization B
  │                               │
  ├─ Raw records                  ├─ Raw records
  │  {name: "John Smith", ...}    │  {name: "Jon Smyth", ...}
  │                               │
  ├─ encodeBloomFilter(record,    ├─ encodeBloomFilter(record,
  │    fields, config)            │    fields, config)
  │  → hex string                 │  → hex string
  │                               │
  └───────────┬───────────────────┘
              │
    Compare Bloom filter hex strings
    using diceCoefficient()
              │
    Result: similarity score without either party seeing the raw name
```

## 2. Configuration

The PPRL API is exported from `@agentix-e/entity-resolver-core`:

```typescript
import {
  encodeBloomFilter,
  encodeBloomFilters,
  diceCoefficient,
  diceMatrix,
  estimateThreshold,
  autoTuneFilter,
  averageFieldLength,
  tokenizeForCLK,
} from '@agentix-e/entity-resolver-core';
import type { BloomFilterConfig } from '@agentix-e/entity-resolver-core';

const config: BloomFilterConfig = {
  filterSize: 1024,     // Bloom filter bits (default: 1024)
  hashFunctions: 15,    // Hash functions per q-gram (default: 15)
  ngramSize: 2,         // Q-gram size (default: 2)
  hmacKey: 'organization-shared-secret-2025', // Identical for both parties
};
```

### Parameter Selection Guide

| Parameter | Small Value | Large Value |
|-----------|:----------:|:-----------:|
| `filterSize` | Faster, higher collision chance | Larger payload, lower collision chance |
| `hashFunctions` | Faster, higher collision chance | Better separation, more bits set per token |
| `ngramSize` | More tokens, better for short strings | Fewer tokens, better for long strings |
| `hmacKey` | — | Must match on both sides; omit only for internal tests |

`autoTuneFilter(avgLen)` returns a starting configuration for a field's average
length (`<8`: 512/15/hash, `<20`: 1024/20, otherwise 2048/25), and
`averageFieldLength(records, fields)` computes `avgLen` from a sample.

## 3. Encoding

Encoding is synchronous and pure JavaScript — it uses an FNV-1a-style hash with
an optional `hmacKey` prefix, so the same function works in Node.js, browsers,
and edge runtimes with no crypto module dependency.

```typescript
import { encodeBloomFilter, diceCoefficient } from '@agentix-e/entity-resolver-core';

const config = {
  filterSize: 1024,
  hashFunctions: 15,
  ngramSize: 2,
  hmacKey: 'shared-secret-abc',
};

// Encode records (one hex string per record covering all listed fields)
const bf1 = encodeBloomFilter({ name: 'John Smith' }, ['name'], config);
const bf2 = encodeBloomFilter({ name: 'Jon Smyth' }, ['name'], config);

// Each 1024-bit filter is 256 hex characters
console.log(bf1.length); // 256

const similarity = diceCoefficient(bf1, bf2);
console.log(`"John Smith" ≈ "Jon Smyth": ${similarity.toFixed(3)}`);
// → 0.647 (with the default config above)
```

`encodeBloomFilters(records, fields, config)` encodes a whole array in one call:

```typescript
import { encodeBloomFilters } from '@agentix-e/entity-resolver-core';

const filters = encodeBloomFilters(
  [
    { name: 'John Smith', city: 'New York' },
    { name: 'Jane Doe', city: 'Boston' },
  ],
  ['name', 'city'],
  config,
);
```

### Serialization for Transmission

Each encoded filter is already a hex string, so it can be sent over HTTP,
WebSocket, or stored as text without a separate serialization step:

```typescript
const hex = encodeBloomFilter({ name: 'Alice Johnson' }, ['name'], config);
// → "a3f01c8b2d..." (256 hex chars for a 1024-bit filter)

// The receiver compares against its own encoded value:
const other = encodeBloomFilter({ name: 'Alicia Johnson' }, ['name'], config);
const dice = diceCoefficient(hex, other);
```

## 4. Matching Two Records

Encode both records with the same `fields` list and configuration, then compare
with `diceCoefficient` (single filter) or `diceMatrix` (many-to-many):

```typescript
import { encodeBloomFilter, diceCoefficient, diceMatrix } from '@agentix-e/entity-resolver-core';

const recordA = { first_name: 'John', last_name: 'Smith', city: 'New York' };
const recordB = { first_name: 'Jon', last_name: 'Smyth', city: 'NYC' };

const config = {
  filterSize: 1024,
  hashFunctions: 15,
  ngramSize: 2,
  hmacKey: 'shared-key-for-matching',
};

// Combine fields into one filter by passing the field list:
const bfA = encodeBloomFilter(recordA, ['first_name', 'last_name', 'city'], config);
const bfB = encodeBloomFilter(recordB, ['first_name', 'last_name', 'city'], config);
const similarity = diceCoefficient(bfA, bfB);
console.log(`Combined similarity: ${(similarity * 100).toFixed(1)}%`);

// Or compute per-field scores by encoding one field at a time:
const fieldScores: Record<string, number> = {};
for (const field of ['first_name', 'last_name', 'city']) {
  const a = encodeBloomFilter(recordA, [field], config);
  const b = encodeBloomFilter(recordB, [field], config);
  fieldScores[field] = diceCoefficient(a, b);
}
console.log(fieldScores);

// Many-to-many matrix:
const matrix = diceMatrix([bfA], [bfB]);
```

## 5. Cross-Organization: Sharing Bloom Filters Instead of PII

### Protocol

1. **Setup**: Both organizations agree on `hmacKey`, `filterSize`, `hashFunctions`, `ngramSize`, and the field list
2. **Encode**: Each organization encodes records into Bloom filter hex strings
3. **Share**: Exchange only the hex strings — no plaintext PII
4. **Compare**: Compute Dice similarity on the received Bloom filters
5. **Match**: Pairs with similarity above a threshold are considered matches

### Implementation

```typescript
import { encodeBloomFilters, diceCoefficient } from '@agentix-e/entity-resolver-core';

// ── Organization A ──
const aRecords = [{ name: 'John Smith' }, { name: 'Jane Doe' }];

const pprlConfig = {
  filterSize: 1024,
  hashFunctions: 15,
  ngramSize: 2,
  hmacKey: 'org-a-org-b-agreed-secret-2025',
};

// Send only the encoded hex strings to Organization B (no PII transmitted)
const aEncoded = encodeBloomFilters(aRecords, ['name'], pprlConfig);

// ── Organization B ──
const bRecords = [{ name: 'Jon Smyth' }, { name: 'J. Doe' }];
const bEncoded = encodeBloomFilters(bRecords, ['name'], pprlConfig);

// ── Either Organization (after receiving the other's encoded list) ──
const matches: { aIdx: number; bIdx: number; score: number }[] = [];

for (let i = 0; i < aEncoded.length; i++) {
  for (let j = 0; j < bEncoded.length; j++) {
    const score = diceCoefficient(aEncoded[i]!, bEncoded[j]!);
    if (score > 0.6) matches.push({ aIdx: i, bIdx: j, score });
  }
}

console.log('Matches found:');
for (const m of matches) {
  console.log(`  A[${m.aIdx}] ↔ B[${m.bIdx}] — score: ${(m.score * 100).toFixed(1)}%`);
}
```

`estimateThreshold(filtersA, filtersB)` samples random cross-pairs and returns a
threshold between 0.75 and 0.95 — useful as a starting point before manual
calibration.

## 6. Security Analysis

### False Positive Rate

With `filterSize=1024` and `hashFunctions=15`, a random unrelated pair rarely
produces a high Dice similarity; the threshold from `estimateThreshold()`
(starting at 0.75) filters the bulk of chance collisions. Treat PPRL scores as
probabilistic evidence and validate thresholds on a sample.

### Brute Force Resistance

**Attack scenario**: An adversary has the Bloom filter hex strings and tries to recover the original values.

**Defense mechanisms:**

1. **Keyed hashing**: `hmacKey` is prefixed to every q-gram before hashing. Without the key, the adversary cannot reproduce which q-grams map to which bits.
2. **Information loss**: The Bloom filter only stores a compressed bit representation, not the original q-grams. Multiple different strings can map to the same bit positions.
3. **No raw comparison**: Only hex strings leave the organization.

### Best Practices

| Practice | Rationale |
|----------|-----------|
| Rotate `hmacKey` periodically | Limits exposure if the key is compromised |
| Use `filterSize >= 1024` | Larger filters reduce collision probability |
| Use `hashFunctions >= 10` | Better separation between unrelated values |
| Never transmit raw data | Only share encoded Bloom filters |
| Client-side encoding | Encode before data leaves the browser |
| Validate match results | Treat PPRL scores as probabilistic, not deterministic |
| Keep `hmacKey` out of source and logs | Pass it from configuration or a secret manager |

### Limitations

- **Short strings**: Names shorter than 3 characters generate few q-grams, reducing entropy
- **Identical values**: Two identical values produce identical Bloom filters (by design)
- **No ordering**: Q-gram encoding loses positional information (e.g., "ab cd" has the same q-grams as "cd ab")
- **Collision risk**: With very large datasets (> 1M records), consider increasing `filterSize`

## Complete Runnable Example

```typescript
import {
  encodeBloomFilter,
  diceCoefficient,
  autoTuneFilter,
  averageFieldLength,
  estimateThreshold,
} from '@agentix-e/entity-resolver-core';

const records = [{ name: 'Emmanuel Macron' }, { name: 'Emanuel Macrøn' }];

const avgLen = averageFieldLength(records, ['name']);
const config = { ...autoTuneFilter(avgLen), hmacKey: 'demo-shared-key' };

const bfA = encodeBloomFilter(records[0]!, ['name'], config);
const bfB = encodeBloomFilter(records[1]!, ['name'], config);

console.log('Encoded:', bfA.slice(0, 32) + '...');
console.log(`Similarity: ${(diceCoefficient(bfA, bfB) * 100).toFixed(1)}%`);

const threshold = estimateThreshold([bfA, bfB], [bfB, bfA]);
console.log(`Suggested threshold: ${threshold.toFixed(2)}`);
```
