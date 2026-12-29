// @agentix-e/entity-resolver
// Stateless Entity Resolver computation engine.
// Pure functions — zero I/O, zero side effects.

// Types
export type {
  RecordId,
  EntityId,
  RawRecord,
  FieldMetadata,
  ScoredPair,
  Cluster,
  PipelineResult,
  PipelineStatistics,
  DiagnosticData,
  FieldMuParams,
  MatchWeightBin,
} from './types/core.js';

// Interfaces
export type { IScorer, ScorerFactory } from './interfaces/IScorer.js';
export type { IEntityStore, ICloseableStore, EntityRecord } from './interfaces/IEntityStore.js';
export type { IStorageProvider } from './interfaces/IStorageProvider.js';
export type { IConfigStore, StoredConfig } from './interfaces/IConfigStore.js';

// Persistence layer — registry and runtime-neutral resolution policy
export { StorageRegistry, resolveEntityStore } from './storage/storage-registry.js';
export type {
  StorageResolution,
  ResolveStorageOptions,
  StorageResolverDefaults,
} from './storage/storage-registry.js';
export type { ILogger, LogLevel, LogContext } from './interfaces/ILogger.js';
export { NoopLogger } from './interfaces/ILogger.js';
export type { IDataSource, ReadOptions } from './interfaces/IDataSource.js';
export type { IEmbeddingProvider } from './interfaces/IEmbeddingProvider.js';
export type {
  ISqlBackend,
  SqlRow,
  TempTableConfig,
  SqlBlockingConfig,
} from './interfaces/ISqlBackend.js';

// Error Hierarchy
export {
  EntityResolverError,
  ValidationError,
  ConfigurationError,
  IOError,
  ParseError,
  ResolutionError,
  BlockingError,
  ScoringError,
  ClusteringError,
  EvaluationError,
  ConvergenceError,
  LLMError,
  AuthError,
  RateLimitError,
  InternalError,
  reconstructError,
  wrapError,
} from './errors/hierarchy.js';
export type { ErrorCode, ErrorContext } from './errors/hierarchy.js';

// Scorers
export {
  exactScorer,
  levenshteinScorer,
  damerauLevenshteinScorer,
  jaroScorer,
  jaroWinklerScorer,
  diceScorer,
  jaccardScorer,
  overlapScorer,
  lcsScorer,
  soundexScorer,
  doubleMetaphoneScorer,
  tokenSortScorer,
  digitTokenSetScorer,
  aliasSetScorer,
  aliasSetSimilarity,
  aliasMembers,
  cjkPinyinScorer,
  tfidfCosineScorer,
  qgramJaccardScorer,
  ensembleScorer,
  orgEnsembleScorer,
  organizationEnsembleSimilarity,
  numericDiffScorer,
  dateDiffScorer,
  booleanMatchScorer,
  radialScorer,
  ALL_SCORERS,
  IMPLEMENTED_SCORER_COUNT,
} from './matching/scorers/js/scorers.js';

// Scorer Registry
export type { ScorerInitResult } from './matching/scorers/registry.js';
export {
  initScorers,
  getScorers,
  getScorer,
  scorerCount,
  resetScorerCache,
  validateScorerRegistry,
} from './matching/scorers/registry.js';

// Comparison System
export type { ComparisonLevel, ComparisonSpec, ComparisonVector } from './matching/comparison.js';

export {
  DEFAULT_LEVEL_THRESHOLD,
  resolveLevelThreshold,
  comparisonKey,
  generateComparisonVectors,
  MISSING_LEVEL,
  isMissingComparisonValue,
  classifyComparisonLevel,
  COMPARISON_LEVELS,
  nameComparisonSpec,
  emailComparisonSpec,
  dateComparisonSpec,
} from './matching/comparison.js';

// Corpus-fitted comparison (IDF-weighted cosine)
export type { CorpusStatistics, FieldTokenStatistics } from './matching/corpus-stats.js';
export {
  CORPUS_SCORERS,
  IDF_COSINE,
  IdfCosineScorer,
  buildCorpusStatistics,
  inverseDocumentFrequency,
  requiresCorpus,
} from './matching/corpus-stats.js';

// Embedding-fitted cosine comparison (provider-agnostic)
export type {
  EmbeddingRunOptions,
  EmbeddingVector,
  EmbeddingPreparationStats,
  PreparedEmbedding,
} from './matching/embedding-cosine.js';
export {
  EMBEDDING_COSINE,
  DEFAULT_EMBEDDING_MAX_TEXTS,
  DEFAULT_EMBEDDING_BATCH,
  EmbeddingCosineScorer,
  embeddingCacheKey,
  embeddingSourceText,
  embeddingTextFields,
  prepareEmbeddingScorer,
  requiresEmbedding,
  validateComparisonTextFields,
} from './matching/embedding-cosine.js';
export {
  TITLE_SEMANTIC_LEVELS,
  COMPOSED_SEMANTIC_LEVELS,
  semanticViewLevels,
  semanticComparisonSpec,
  withSemanticView,
  withCompositeSemanticView,
} from './matching/semantic-view.js';
export type {
  CalibratedSemanticLevel,
  SemanticViewOptions,
  CompositeSemanticViewOptions,
  SemanticViewHost,
} from './matching/semantic-view.js';

// Shared tokenisation rule
export { comparisonTokens } from './matching/tokenize.js';

// SQL Comparison
export type {
  SqlComparisonConfig,
  ScorerFn,
  PairComparisonVectors,
} from './matching/sql-comparison.js';
export {
  buildComparisonQuery,
  parseComparisonRows,
  parseComparisonRowsWithIds,
  pairKey,
  requiresUdf,
  isSqlNative,
  resolveScorerName,
  SQL_UDF_SCORERS,
  patchUdfVectors,
} from './matching/sql-comparison.js';

// WASM Loader
export { tryLoadWasmScorers } from './matching/scorers/wasm/loader.js';

// Preprocessing
export {
  decodeHtmlEntities,
  repairUnicode,
  normalize,
  normalizeCJK,
  normalizeEmail,
  normalizePhone,
  preprocessRecords,
} from './preprocessing/cleaner.js';

// CJK-Native preprocessing (I37)
export {
  isCJK,
  hasCJK,
  cjkTokenize,
  simplifiedToTraditional,
  traditionalToSimplified,
  areSTVariants,
  parseCJKName,
  stripCJKHonorifics,
} from './preprocessing/cjk.js';
export type { CJKNameParts } from './preprocessing/cjk.js';

// Pinyin transliteration matching
export {
  cjkOrganizationSimilarity,
  cjkPinyinSimilarity,
  pinyinReadings,
} from './preprocessing/pinyin.js';

// Japanese and Korean romanisation
export {
  hasKana,
  hasHangul,
  katakanaToHiragana,
  romanizeKana,
  romanizeHangul,
  canonicalizeKoreanLatin,
  foldJapaneseLongVowels,
  transliterateKanaHangul,
  transliterateKanaHangulFolded,
  cjkRomanizeKey,
} from './preprocessing/romanization.js';
export type { TransliterationFolds } from './preprocessing/romanization.js';

// Deterministic Cyrillic, Greek, Arabic and Hebrew transliteration
export { transliterateToLatin } from './preprocessing/transliteration.js';
export { compactBoundaryText, pinyinBlockingText } from './preprocessing/blocking-expansions.js';

// CJK glyph/stroke similarity and stroke blocking keys
export { cjkStrokeSimilarity, strokeBlockingText, strokeSequence } from './preprocessing/stroke.js';

// Fellegi-Sunter Probability Model
export type { FSParameters } from './fellegi-sunter/parameters.js';
export {
  createDefaultParameters,
  extractComparisonKeys,
  cloneParametersMutable,
  freezeParameters,
  validateParameters,
} from './fellegi-sunter/parameters.js';

export type { EMOptions, EMResult } from './fellegi-sunter/em.js';
export {
  estimateParameters,
  fieldFromKey,
  levelRanksFromSpecs,
  calibrateLinear,
  computePairWeights,
} from './fellegi-sunter/em.js';

export type { MatchWeightResult } from './fellegi-sunter/match-weight.js';
export {
  computeMatchWeight,
  computeAggregateMatchWeight,
  weightToProbability,
  probabilityToWeight,
  priorWeight,
  MATCH_WEIGHT_INTERPRETATION,
  passesEvidenceGate,
  blockingFieldWeights,
} from './fellegi-sunter/match-weight.js';

export type {
  ContinuousAggregationOptions,
  ResolvedContinuousAggregation,
  ContinuousTiltModel,
  ContinuousAggregationHost,
} from './fellegi-sunter/continuous-tilt.js';
export {
  DEFAULT_CONTINUOUS_PRIOR,
  DEFAULT_CONTINUOUS_RIDGE,
  DEFAULT_CONTINUOUS_ITERATIONS,
  DEFAULT_CONTINUOUS_SAMPLE_PER_SIDE,
  resolveContinuousAggregation,
  withContinuousAggregation,
  sampleRecordIndices,
  fitContinuousTilt,
  continuousTiltWeight,
} from './fellegi-sunter/continuous-tilt.js';

export type { TermFrequency } from './fellegi-sunter/tf-adjust.js';
export {
  buildTermFrequencies,
  computeTFAdjustment,
  computeTermFrequencyCorrection,
  adjustWeightByTF,
  TFAdjustmentLookup,
} from './fellegi-sunter/tf-adjust.js';

export type { CorrelationWarning, CorrelationReport } from './fellegi-sunter/field-independence.js';
export { analyzeFieldCorrelations } from './fellegi-sunter/field-independence.js';

export type {
  ConditionalDependenceOptions,
  ConditionalDependenceOption,
  ConditionalDependenceEstimateInput,
  FieldPairInteraction,
} from './fellegi-sunter/conditional-dependence.js';
export {
  DEFAULT_INTERACTION_PRIOR_STRENGTH,
  estimateConditionalInteractions,
  interactionWeightAt,
  resolveConditionalDependenceOption,
} from './fellegi-sunter/conditional-dependence.js';

// Interactive Diagnostics & Enhanced TF (I39)
export {
  buildWaterfallChart,
  computeROCCurve,
  extractMUParameters,
  computeTFAdjustmentSplink,
} from './fellegi-sunter/diagnostics.js';
export type {
  WaterfallChart,
  ROCCurve,
  CurvePoint,
  MUPoint,
  TFAdjustmentConfig,
} from './fellegi-sunter/diagnostics.js';

// Identity Graph (I40) — durable entity identity with provenance
export {
  generateUUIDv7,
  buildRecordId,
  computeContentHash,
  IdentityStore,
} from './identity/identity-store.js';
export type {
  EntityStatus,
  IdentityNode,
  SourceRecord,
  EvidenceEdge,
  IdentityEvent,
  EventKind,
  ClaimType,
} from './identity/identity-store.js';

// Privacy-Preserving Record Linkage (I45)
export {
  tokenizeForCLK,
  encodeBloomFilter,
  encodeBloomFilters,
  diceCoefficient,
  diceMatrix,
  estimateThreshold,
  autoTuneFilter,
  averageFieldLength,
} from './pprl/bloom.js';
export type { BloomFilterConfig } from './pprl/bloom.js';

// Model Serialization
export type { SerializedModel, DeserializedModel } from './fellegi-sunter/model-serialization.js';
export {
  MODEL_VERSION,
  serializeModel,
  serializeFSParamsToJSON,
  deserializeModel,
  deserializeFSParamsFromJSON,
} from './fellegi-sunter/model-serialization.js';

// SQL EM Estimation
export type { SqlEMOptions, SqlEMResult } from './fellegi-sunter/sql-em.js';
export { sqlEstimateParameters } from './fellegi-sunter/sql-em.js';

export type {
  ChanceLevelBound,
  ChanceVarianceBound,
  LevelRow,
  LevelTrainingResult,
} from './fellegi-sunter/level-training.js';
export {
  NORMAL_Z_95,
  chanceAgreementVariance,
  NO_LEVEL,
  MISSING_LEVEL_INDEX,
  levelLabel,
  levelWeight,
  levelRowsFromVectors,
  levelsToVectors,
  priorLogOdds,
  probabilityForLevelRow,
  scoreLevelRow,
  trainFromLevels,
} from './fellegi-sunter/level-training.js';

export type { SqlPipelineResult } from './pipeline/sql-pipeline.js';
export { runSqlPipeline, runSqlLinkage, resolveSqlScorerFn } from './pipeline/sql-pipeline.js';

// Parallel Processing
export type {
  IWorkerPool,
  WorkerPoolConfig,
  WorkerTask,
  TaskProcessor,
} from './pipeline/worker-pool.js';
export { SingleThreadPool } from './pipeline/worker-pool.js';
export { compareBlocks, groupByBlock } from './pipeline/parallel-scorer.js';
export type { BatchConfig } from './pipeline/parallel-scorer.js';

// Blocking
export type {
  CandidatePair,
  BlockingConfig,
  BlockingPass,
  BlockingStrategy,
  BlockingTransform,
  BlockingResult,
  BlockingTokenization,
  TokenVocabulary,
  TopKScoring,
} from './blocking/types.js';
export {
  computeReductionRatio,
  applyBlockingTransforms,
  defaultMaxTokenFrequency,
  DEFAULT_TOP_K,
  DEFAULT_BM25_K1,
  DEFAULT_BM25_B,
  DEFAULT_RRF_K,
  DIGIT_TOKEN_PREFIX,
  splitBlockingTokens,
} from './blocking/types.js';
export {
  standardBlocking,
  blockOn,
  blockOnSoundex,
  buildBlockingKey,
  buildBlockingKeys,
  buildTokenVocabulary,
  trigramTokens,
} from './blocking/standard.js';
export type { TopKRankingOptions, TopKRerankOptions } from './blocking/topk.js';
export { topKLinkagePairs, topKDedupePairs } from './blocking/topk.js';
export type { BlockingRerank } from './blocking/types.js';
export type { BlockingOptions } from './blocking/standard.js';
export { prepareBlockingRerank, resolveTopKRerank } from './blocking/rerank.js';
export type {
  BlockingRerankStats,
  PreparedBlockingRerank,
  RerankVectors,
} from './blocking/rerank.js';
export {
  tokenBlocking,
  sortedNeighborhood,
  multiPassBlocking,
  blockPurging,
  comparisonNeighborhoodPruning,
  metaBlocking,
  splitOversizedBlocks,
  estimateBlockingCoverage,
} from './blocking/strategies.js';
// Blocking (pyJedAI extensions)
export type {
  SuffixArraysConfig,
  ExtendedSuffixArraysConfig,
  ExtendedQGramsConfig,
} from './blocking/strategies-pyjedai.js';
export {
  suffixArraysBlocking,
  extendedSuffixArraysBlocking,
  extendedQGramsBlocking,
} from './blocking/strategies-pyjedai.js';

export type {
  WeightingScheme,
  PruningMethod,
  MetaBlockingConfig,
} from './blocking/meta-blocking.js';
export { metaBlockingFull } from './blocking/meta-blocking.js';

// Blocking Analysis
export type { BlockingAnalysisResult } from './blocking/analyzer.js';
export {
  analyzeBlockingRule,
  recommendBlockingRules,
  verifyBlockingRecall,
} from './blocking/analyzer.js';

// SQL Blocking
export { sqlBlocking } from './blocking/sql-blocking.js';

// TF-IDF Blocking
export type { TfIdfBlockingConfig } from './blocking/tfidf-blocking.js';
export { tfidfBlocking, bm25Score, computeAvgDocLen } from './blocking/tfidf-blocking.js';

// Clustering
export type { ClusteringResult, ClusteringMetadata, MergePolicy } from './clustering/algorithms.js';
export {
  connectedComponents,
  clusterScoredPairs,
  dbscanClustering,
  uniqueMapping,
} from './clustering/algorithms.js';

// Clustering (pyJedAI extensions)
export type {
  CenterClusteringOptions,
  BestMatchClusteringOptions,
  MergeCenterClusteringOptions,
  CorrelationClusteringOptions,
  CutClusteringOptions,
  MarkovClusteringOptions,
  KiralyMSMOptions,
  RicochetSROptions,
  RowColumnClusteringOptions,
} from './clustering/algorithms-pyjedai.js';
export {
  centerClustering,
  bestMatchClustering,
  mergeCenterClustering,
  correlationClustering,
  cutClustering,
  markovClustering,
  kiralyMSMClustering,
  ricochetSRClustering,
  rowColumnClustering,
} from './clustering/algorithms-pyjedai.js';

// Evaluation
export type { EvaluationMetrics } from './evaluation/metrics.js';
export { evaluateClustering } from './evaluation/metrics.js';

// Cross-Validation
export type {
  SplitConfig,
  TrainTestSplit,
  CrossValidateConfig,
  FoldResult,
  CrossValidateReport,
} from './evaluation/cross-validate.js';
export { trainTestSplit, crossValidate } from './evaluation/cross-validate.js';

// Pipeline
export type { PipelineConfig, PipelineOptions } from './pipeline/runner.js';
export {
  runBoundaryGate,
  selectBoundaryPairs,
  selectBelowBoundaryPairs,
  selectBeyondBoundaryPairs,
  applyGate,
  pairScore,
  GATE_THRESHOLD,
  DEFAULT_PAIRS_PER_RUN,
  DEFAULT_GATE_TOKEN_BUDGET,
  DEFAULT_MAX_TOKENS_PER_PAIR,
  DEFAULT_PROMOTION_THRESHOLD,
  DEFAULT_SECOND_OPINION_BASE_FLOOR,
  DEFAULT_REVIEWER_BASE_FLOOR,
  PROMOTED_WEIGHT_BITS,
  PROMOTED_PROBABILITY,
} from './pipeline/boundary-gate.js';
export type {
  BoundaryGateConfig,
  BoundaryGateReport,
  BoundaryGateOutcome,
  GateMode,
  GateSecondOpinion,
  GateReviewerOpinion,
  GateVerdict,
} from './pipeline/boundary-gate.js';
export {
  calibrateGatePolicy,
  clopperPearsonLowerBound,
  clopperPearsonUpperBound,
  rejectionPolicyOverrules,
  acceptancePolicyOverrules,
  DEFAULT_REJECTION_EDGES,
  DEFAULT_ACCEPTANCE_EDGES,
  DEFAULT_POLICY_CONFIDENCE,
  DEFAULT_POLICY_JOINT,
  DEFAULT_POLICY_CORRECTION,
  DEFAULT_POLICY_RISK_TOLERANCE,
  DEFAULT_POLICY_MIN_SUPPORT,
  DEFAULT_POLICY_ACCEPTANCE_RULE,
} from './pipeline/gate-policy.js';
export type {
  GatePolicy,
  GatePolicyAcceptanceRule,
  GatePolicyCorrection,
  GatePolicyBin,
  GatePolicyOptions,
  GatePolicyRow,
} from './pipeline/gate-policy.js';
export {
  Pseudonymizer,
  assertPseudonymizedLeakFree,
  pseudonymizeSample,
  projectRecord,
  buildRuleDistillationPrompt,
  parseRulePolicy,
  parseRulePolicyResponse,
  evaluateRulePolicy,
  distillRulePolicy,
  blockingKeyFor,
  blockingKeysFor,
  classifyRecord,
  typesCompatible,
  RULE_DISTILL_DEFAULT_RECORDS,
  RULE_DISTILL_DEFAULT_PAIRS,
  RULE_DISTILL_DEFAULT_MAX_TOKENS,
  RULE_DISTILL_DEFAULT_MAX_VALUE_CHARS,
  RULE_DISTILL_DEFAULT_MAX_ARRAY_ITEMS,
  RULE_DISTILL_DEFAULT_MAX_PAYLOAD_CHARS,
  RULE_DISTILL_MAX_RULES,
  RULE_DISTILL_MAX_CONDITIONS,
  RULE_DISTILL_MAX_CARD_CHARS,
  RULE_DISTILL_MAX_BLOCKING_KEYS,
  RULE_DISTILL_MAX_ENTITY_TYPES,
  RULE_DISTILL_MAX_TYPE_PATTERNS,
  RULE_DISTILL_MAX_PATTERN_CHARS,
  RULE_DISTILL_MAX_KEY_WIDTH,
} from './pipeline/rule-distill.js';
export type {
  RuleCondition,
  RuleConditionOperator,
  IdentityRule,
  IdentityVerdict,
  RuleDefaultVerdict,
  BlockingKeyMode,
  BlockingKeySpec,
  EntityTypeSpec,
  DistilledRulePolicy,
  IdentityCardStyle,
  PseudonymizedPair,
  PseudonymizedSample,
  RecordProjectionOptions,
  RuleDistillationProjectionReport,
  RuleDistillationOptions,
  RuleDistillationPromptOptions,
  RuleDistillationResult,
  RuleDistillationPrompt,
  RulePolicyEvaluation,
  RuleBlend,
  RulePolicyEvaluationOptions,
} from './pipeline/rule-distill.js';
export {
  SEMANTIC_ROUNDS_DEFAULT_K,
  SEMANTIC_ROUNDS_DEFAULT_CAP,
  SEMANTIC_ROUNDS_DEFAULT_SELECTIVITY,
  SEMANTIC_ROUNDS_DEFAULT_MAX_TOKENS,
  BLOCKING_KEY_DESIGN_DEFAULT_RECORDS,
  tokenizeForBlocking,
  buildNeighbourLists,
  mutualNeighbourLists,
  mergeRepresentative,
  buildAnchoredDecisionPrompt,
  resolveAnchoredCandidates,
  prepareBlockingKeyDesign,
  parseBlockingKeyResponse,
  designBlockingKeys,
  modelCodeTokens,
  ANCHORED_CODE_FIELDS,
} from './pipeline/semantic-rounds.js';
export type {
  NeighbourListOptions,
  NeighbourLists,
  AnchoredDecisionPrompt,
  AnchoredDecisionOptions,
  AnchoredDecisionResult,
  AnchoredPromptStyle,
  BlockingKeyDesignOptions,
  BlockingKeyDesignResult,
  BlockingKeyDesignPrompt,
  PreparedBlockingKeyDesign,
} from './pipeline/semantic-rounds.js';
export { toCanonicalResult } from './pipeline/canonical.js';
export type {
  CanonicalCluster,
  CanonicalDiagnostics,
  CanonicalFieldParameters,
  CanonicalParameter,
  CanonicalPipelineResult,
  CanonicalStatistics,
} from './pipeline/canonical.js';
export { runPipeline, runPipelineFromSource, buildCorpusScorer } from './pipeline/runner.js';
export type { SqlPipelineConfig } from './pipeline/sql-runner.js';
export { runPipelineFromSqlSource } from './pipeline/sql-runner.js';

// SettingsCreator (I38) — declarative config builder, Splink-inspired
export {
  SettingsCreator,
  dedupeSettings,
  linkageSettings,
  autoSettings,
  toPipelineConfig,
  fromPipelineConfig,
  settingsFromJSON,
} from './pipeline/settings.js';
export type { LinkType, PipelineSettings } from './pipeline/settings.js';

// Benchmarks
export type { BenchmarkDataset, BenchmarkResult } from './benchmarks/datasets.js';
export {
  loadFebrl,
  loadDblpAcm,
  loadAbtBuy,
  loadAmazonGoogle,
  loadWdcProducts,
  loadWdcOffers,
  loadItunesAmazon,
  loadCora,
  loadAllBenchmarks,
} from './benchmarks/datasets.js';
export { runBenchmark, runAllBenchmarks, formatBenchmarkReport } from './benchmarks/runner.js';

// Auto-Config
export type { SemanticType, DetectedField, AutoConfigResult } from './auto-config/detector.js';
export { detectFields, autoConfigure } from './auto-config/detector.js';

// Active Learning
export type {
  LabeledPair,
  ActiveLearningSession,
  LogisticClassifier,
} from './active-learning/learner.js';
export {
  selectUncertainPairs,
  selectDiverseUncertainPairs,
  trainLogisticClassifier,
  predictClassifier,
  createSession,
  nextLabelingBatch,
  applyLabels,
  simulateLabeling,
  detectLabelContradictions,
} from './active-learning/learner.js';

// Incremental Update
export { incrementalAdd, incrementalDelete, incrementalModify } from './pipeline/incremental.js';

// Record Linking & Gazetteer
export type { GazetteerConfig, RecordLinkConfig } from './pipeline/linking.js';
export { gazetteerMatch, linkRecords } from './pipeline/linking.js';

// Memory reference implementations
export { MemoryEntityStore } from './memory/entity-store.js';
export { MemoryConfigStore } from './memory/config-store.js';

// Privacy-Preserving Record Linkage (I45)

// LLM Scorer
export {
  scoreWithLLM,
  estimateLLMCost,
  resetCircuitBreaker,
  buildSchemaPrompt,
  fieldHintsFromDetectedFields,
  calibrateThreshold,
} from './llm/scorer.js';
export type {
  LLMProviderKind,
  LLMScorerProviderConfig,
  LLMScorerConfig,
  LLMScorerResult,
  NeutralCause,
  LLMCostEstimate,
  LLMCostBreakdown,
  FieldHint,
  SchemaPromptConfig,
  CalibrationPoint,
} from './llm/scorer.js';

// ─── Model provider contracts (vendor-neutral) ───────────────────────
export {
  createLLMProvider,
  createEmbeddingProvider,
  createHashingEmbeddingProvider,
  estimateCostUsd,
  estimateTokens,
  cosineSimilarity,
  LLMProviderError,
  PROVIDER_PRESETS,
  parseRetryAfterMs,
  providerRetryPolicy,
} from './llm/providers.js';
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
  RetryPolicy,
} from './llm/providers.js';

// Golden Record Survivorship
export type {
  SurvivorStrategy,
  FieldSurvivorRule,
  GoldenRecordConfig,
  GoldenRecordResult,
} from './golden-record.js';
export { buildGoldenRecord } from './golden-record.js';

// Utilities
export type { MemoryGuardConfig, MemorySnapshot } from './utils/memory-guard.js';
export { checkMemory, isMemoryHigh, estimateBlockingMemory } from './utils/memory-guard.js';

// Graph Metrics
export type {
  NodeMetrics,
  ClusterMetrics,
  ClusterGraphMetrics,
} from './clustering/graph-metrics.js';
export { computeGraphMetrics, detectBridges } from './clustering/graph-metrics.js';

// Composable Blocking
export {
  blockOnAll,
  andBlocking,
  orBlocking,
  intersectPairs,
  unionPairs,
  subtractPairs,
} from './blocking/composable.js';
export type { BlockingPredicate } from './blocking/composable.js';

// Embedding
export type {
  EmbedRequestBuilder,
  EmbedResponseParser,
  EmbeddingUsage,
  ApiEmbeddingConfig,
} from './embedding/adapters.js';
export {
  normalizeMaxInputChars,
  openAICompatibleAdapter,
  readEmbeddingUsage,
  truncateEmbeddingInput,
  vertexAIAdapter,
} from './embedding/adapters.js';

// LLM Adapter — model-agnostic review pipeline
export type {
  ILLMAdapter,
  LMPair,
  LMPairVerdict,
  LMParseResponse,
  LMPromptBuilder,
  LLMModelConfig,
} from './pipeline/llm-adapter.js';
export {
  simpleMatchPrompt,
  fewShotMatchPrompt,
  standardMatchParser,
  deepSeekV4FlashConfig,
  glm4Config,
  glm4FlashConfig,
} from './pipeline/llm-adapter.js';
