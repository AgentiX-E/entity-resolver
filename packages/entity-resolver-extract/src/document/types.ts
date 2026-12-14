/**
 * Document extraction contracts.
 *
 * These types are the public contract of the document-oriented extraction
 * pipeline. They are intentionally independent of any model vendor, file
 * format, or transport: a document is first reduced to {@link DocumentIR},
 * then chunked, then annotated. Every field carries an explicit status so
 * failures can never be silently reported as successes.
 */

/** Terminal state of a single field extraction. */
export type FieldStatus =
  'ok' | 'unaligned' | 'invalid' | 'invalid_schema' | 'abstained' | 'missing';

/** Semantic field type. Drives candidate generation and normalization. */
export type FieldType =
  'string' | 'person_name' | 'organization' | 'email' | 'phone' | 'url' | 'date' | 'number' | 'id';

/** Axis-aligned bounding box in page coordinates (origin: top-left). */
export interface BBox {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** A single positioned text run produced by a parser or OCR engine. */
export interface TextItem {
  readonly text: string;
  readonly bbox: BBox;
}

/** One page of a parsed document. Plain text inputs use a synthetic page. */
export interface Page {
  readonly page: number;
  readonly width: number;
  readonly height: number;
  readonly items: readonly TextItem[];
}

/** A layout block in reading order, with global character offsets. */
export interface TextBlock {
  readonly id: string;
  readonly page: number;
  readonly text: string;
  readonly charStart: number;
  readonly charEnd: number;
  readonly order: number;
}

/** Format-neutral intermediate representation of a document. */
export interface DocumentIR {
  /** Concatenated document text. All block/chunk offsets index into this. */
  readonly text: string;
  readonly pages: readonly Page[];
  readonly blocks: readonly TextBlock[];
  readonly source: 'plain' | 'pages' | 'pdf';
}

/** A contiguous window over {@link DocumentIR.text}. */
export interface Chunk {
  readonly id: string;
  readonly text: string;
  readonly charStart: number;
  readonly charEnd: number;
  /** Page number the chunk starts on, or null when unknown. */
  readonly page: number | null;
}

/** Declarative description of one field to extract. */
export interface FieldSpec {
  readonly name: string;
  readonly type: FieldType;
  /** Model-facing definition. Be specific: it is the only schema the LLM sees. */
  readonly description: string;
  /** Optional short label used in compact prompts to save tokens. */
  readonly label?: string;
  readonly required?: boolean;
  /** True when several values may legitimately occur (e.g. multiple phones). */
  readonly multi?: boolean;
  readonly examples?: readonly string[];
  readonly enumValues?: readonly string[];
  /** Minimum accepted confidence before the field is reported as abstained. */
  readonly threshold?: number;
}

/** Where a value came from, at character granularity. */
export interface Provenance {
  readonly page?: number;
  readonly bbox?: BBox;
  readonly charStart?: number;
  readonly charEnd?: number;
  readonly chunkId?: string;
}

/** Result for one field. */
export interface FieldResult {
  readonly value: unknown;
  /** Calibrated confidence in [0, 1]. */
  readonly confidence: number;
  readonly status: FieldStatus;
  /** Extractor that produced the accepted value ("pattern:email", "llm", ...). */
  readonly extractor: string;
  readonly provenance: Provenance;
  readonly schemaVersion: string;
  /** Verbatim source text that supports the value. */
  readonly evidence?: string;
  /** Normalized form of the value (phone -> E.164, date -> ISO 8601). */
  readonly normalized?: unknown;
  /** Populated for non-ok statuses. Never used to mask a failure. */
  readonly missingReason?: string;
}

/** Token and cost accounting for one document. */
export interface CostReport {
  readonly calls: number;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly totalTokens: number;
  /**
   * Prompt tokens the provider served from its prefix cache.
   *
   * The contract is the same for every document in a run, so this is where a
   * document's prompt mostly goes after the first call. Reported separately
   * because the two halves are billed at different rates: a total without the
   * split cannot be priced.
   */
  readonly cacheHitTokens: number;
  /** Prompt tokens billed at the full input rate. */
  readonly cacheMissTokens: number;
  /** USD estimate from the provider pricing table; 0 for deterministic runs. */
  readonly estimatedUsd: number;
}

/** Aggregate result of a document extraction. */
export interface DocumentExtractionResult {
  readonly fields: Readonly<Record<string, FieldResult>>;
  readonly text: string;
  readonly schemaVersion: string;
  readonly chunks: number;
  readonly cost: CostReport;
}

/** Numeric field value for evaluation. */
export interface FieldValue {
  readonly field: string;
  readonly value: string;
}
