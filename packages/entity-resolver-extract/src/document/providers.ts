/**
 * Provider abstraction re-export.
 *
 * The contracts live in `@agentix-e/entity-resolver-core` so every pipeline in
 * the monorepo (document extraction, text extraction, learned matchers) shares
 * one model boundary. This module keeps the original import path working.
 */

export {
  createLLMProvider,
  createEmbeddingProvider,
  createHashingEmbeddingProvider,
  estimateCostUsd,
  estimateTokens,
  cosineSimilarity,
  LLMProviderError,
  PROVIDER_PRESETS,
} from '@agentix-e/entity-resolver-core';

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
} from '@agentix-e/entity-resolver-core';
