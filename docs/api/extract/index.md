# @agentix-e/entity-resolver/extract

**Schema-driven entity extraction from unstructured text — pattern first, LLM last.**

The extract entry point turns free text (an email, a résumé, an OCR'd invoice) into
typed values keyed by the fields you declare. It runs a cascade so that most
fields cost nothing: deterministic patterns answer first, an optional NER model
answers second, and an optional LLM answers last — always against the same field
schema, so results are comparable no matter which layer produced them.

## Installation

```bash
npm install @agentix-e/entity-resolver

# import from the subpath
import { /* … */ } from '@agentix-e/entity-resolver/extract';
```

## Key Modules

| Module | Description |
|--------|-------------|
| Extraction | `extract()` — synchronous cascade, `extractAsync()` — cascade with NER/LLM layers |
| Patterns | `PatternRegistry`, `registerBuiltins()`, `extractPatterns()` for custom matchers |
| Document | `extractDocument()` — field specs, evidence anchoring, per-value confidence |
| Normalization | `normalizePhoneValue()`, `normalizeEmailValue()`, `normalizeDateValue()`, USCC and CN-ID checksums |
| Type Coercion | `coerce()`, `coerceAll()` — typed conversion with a reason when it fails |
| Temporal | `parseTemporal()` — relative and absolute date expressions |
| Context | `ExtractionContext`, `inheritSlots()` — carry values across turns |
| Providers | `LLMProvider`, `EmbeddingProvider` — bring your own model |
| ONNX | `onnxExtract()`, `isOnnxAvailable()` — offline NER adapter |
| LLM | `llmExtract()` — circuit-breaker guarded fallback |
| Evaluation | `evaluateExtraction()` — precision, recall, F1 per field |

## Quick Example

```typescript
import { extractDocument } from '@agentix-e/entity-resolver/extract';

const result = await extractDocument(text, {
  fields: [
    { name: 'contact_name', type: 'person_name', description: 'Full name of the sender' },
    { name: 'phones', type: 'phone', description: 'Every telephone number', multi: true },
  ],
  provider, // optional: omit for a fully offline, deterministic run
});
```

## Guides

- [Entity Extraction](/guide/extract) — the cascade and its layers
- [Document Extraction](/guide/document-extraction) — field specs, grounding, cost

## Complete API Reference

→ [Full auto-generated API reference](/api/extract/reference) (all exports, types, and signatures)
