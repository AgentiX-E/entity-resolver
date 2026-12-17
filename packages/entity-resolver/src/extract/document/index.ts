/**
 * Document extraction layer public API.
 *
 * See `docs/guide/document-extraction.md` for the user-facing walkthrough.
 */

export {
  extractDocument,
  extractDocumentFromPages,
  buildExtractionPrompt,
} from './extract-document.js';
export { createBatchingProvider } from './batching.js';
export type { BatchProviderOptions, BatchingProvider } from './batching.js';
export type {
  DocumentExtractOptions,
  ModelResponseEvent,
  PromptStyle,
} from './extract-document.js';

export { irFromText, irFromPages, chunkDocument, chunkCoverage, pageAt } from './chunker.js';
export type { ChunkOptions, PageInput } from './chunker.js';

export { readingOrder, joinItems, unionBBox } from './reading-order.js';
export type { ReadingOrderOptions } from './reading-order.js';

export {
  buildExtractionSchema,
  parseJsonObject,
  validateExtractionPayload,
  readPayloadFields,
  jsonTypeOf,
} from './schema.js';
export type { ValidationIssue, ValidationResult, PayloadField } from './schema.js';

export { alignEvidence, evidenceSupportsValue } from './grounding.js';
export type { Alignment, AlignmentStatus } from './grounding.js';

export {
  createLLMProvider,
  createEmbeddingProvider,
  createHashingEmbeddingProvider,
  estimateCostUsd,
  estimateTokens,
  cosineSimilarity,
  LLMProviderError,
  PROVIDER_PRESETS,
} from './providers.js';
export type {
  LLMProvider,
  LLMProviderConfig,
  LLMRequest,
  LLMResponse,
  LLMUsage,
  EmbeddingProvider,
  EmbeddingProviderConfig,
  Pricing,
  ProviderKind,
} from './providers.js';

export {
  normalizeEmailValue,
  normalizePhoneValue,
  normalizePersonName,
  looksLikeMailDomain,
  normalizeOrganization,
  normalizeDateValue,
  isValidUscc,
  isValidCnId,
} from './normalize.js';
export type { NormalizedPhone, PhoneKind } from './normalize.js';

export {
  candidatesForField,
  findEmails,
  findPhones,
  findUrls,
  findIdentifiers,
  findPersonNames,
  findOrganizations,
} from './candidates.js';
export type { Candidate } from './candidates.js';

export {
  scoreFields,
  documentExactMatch,
  expectedCalibrationError,
  bootstrapCI,
  mcnemarExact,
  canonicalize,
  createRng,
} from './evaluate.js';
export type {
  FieldGold,
  FieldPrediction,
  FieldScore,
  ScoreSummary,
  ExtractionCalibrationPoint,
} from './evaluate.js';

export type {
  BBox,
  Chunk,
  CostReport,
  DocumentExtractionResult,
  DocumentIR,
  FieldResult,
  FieldSpec,
  FieldStatus,
  FieldType,
  Page,
  Provenance,
  TextBlock,
  TextItem,
} from './types.js';
