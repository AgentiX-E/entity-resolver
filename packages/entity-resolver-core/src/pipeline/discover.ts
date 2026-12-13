/**
 * U-Pipe Stage 0: Discover — LLM-driven auto-SOP generation
 *
 * Automatically analyzes any dataset and generates a MatchingSOP
 * without manual configuration. Uses LLM for semantic field understanding
 * and pattern-based heuristics for statistical field properties.
 *
 * Input: raw records (first 100 rows for schema analysis)
 * Output: DiscoveredSchema with MatchingSOP
 */
import type { MatchingSOP, DiscoveredSchema } from '../pipeline/unified.js';
import { createLLMProvider, type LLMProvider } from '../llm/providers.js';
import { getFieldString } from '../types/core.js';

/** Configuration for auto-discovery. */
export interface DiscoverConfig {
  /** Injected provider. Preferred over the legacy key/endpoint options. */
  readonly llm?: LLMProvider;
  /** Legacy: API key for the default DeepSeek-compatible endpoint. */
  readonly apiKey?: string;
  readonly model?: string;
  readonly apiBaseUrl?: string;
  readonly sampleSize?: number;
}

/**
 * Auto-discover schema and generate MatchingSOP from raw records.
 * Combines LLM semantic analysis with statistical profiling.
 */
export async function autoDiscover(
  records: readonly Record<string, unknown>[],
  config: DiscoverConfig,
): Promise<DiscoveredSchema> {
  const sample = records.slice(0, config.sampleSize ?? 100);
  const fields = Object.keys(sample[0] ?? {});
  const fieldProfiles = buildFieldProfiles(sample, fields);

  // LLM-powered semantic classification
  let llmClassification: Record<string, string> = {};
  // An injected provider must be honoured on its own: requiring `apiKey` here
  // made every provider-based call silently skip the LLM stage.
  if (config.llm ?? config.apiKey) {
    try {
      llmClassification = await classifyFieldsWithLLM(fields, fieldProfiles, sample, config);
    } catch {
      // Graceful fallback to statistical profiling
    }
  }

  // Merge LLM + statistical results
  const types: Record<string, string> = {};
  for (const f of fields) {
    types[f] = llmClassification[f] ?? classifyFieldStatistically(f, fieldProfiles[f]!);
  }

  // Generate SOP from classified schema
  const sop = generateSOP(fields, types, fieldProfiles, sample.length);

  return { fields, types, sop };
}

/** Statistical field profile. */
interface FieldProfile {
  nullRatio: number;
  cardinality: number;
  avgLength: number;
  numericRatio: number;
  samples: string[];
}

function buildFieldProfiles(
  records: readonly Record<string, unknown>[],
  fields: readonly string[],
): Record<string, FieldProfile> {
  const result: Record<string, FieldProfile> = {};
  for (const f of fields) {
    const values = records.map((r) => getFieldString(r, f).trim());
    const nonEmpty = values.filter((v) => v.length > 0);
    result[f] = {
      nullRatio: (values.length - nonEmpty.length) / values.length,
      cardinality: new Set(nonEmpty).size,
      avgLength: nonEmpty.reduce((s, v) => s + v.length, 0) / Math.max(nonEmpty.length, 1),
      numericRatio:
        nonEmpty.filter((v) => /^\d+(\.\d+)?$/.test(v)).length / Math.max(nonEmpty.length, 1),
      samples: nonEmpty.slice(0, 5),
    };
  }
  return result;
}

/** Statistical field classification (fallback). */
function classifyFieldStatistically(name: string, profile: FieldProfile): string {
  // Treat snake_case, kebab-case and dotted names as word-separated: `\bname\b`
  // never matches `full_name`, which pushed ordinary name columns into the
  // identifier bucket.
  const n = name
    .toLowerCase()
    .replace(/[_\-.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (/\b(email|e.?mail)\b/.test(n) || profile.samples.some((s) => s.includes('@'))) return 'email';
  if (/\b(phone|tel|mobile|fax)\b/.test(n)) return 'phone';
  if (/\b(price|cost|amount|revenue|salary)\b/.test(n)) return 'price';
  if (/\b(date|time|created|updated|birth)\b/.test(n)) return 'date';
  if (/\b(id|key|uuid|guid)\b/.test(n)) return 'identifier';
  if (/\b(name|title|product|item|description|desc)\b/.test(n)) return 'name';
  if (/\b(address|street|city|state|zip|country|location)\b/.test(n)) return 'address';
  if (profile.numericRatio > 0.8) return 'numeric';
  if (profile.cardinality / profile.samples.length > 0.95) return 'identifier';
  return 'text';
}

/** LLM-powered field classification. */
async function classifyFieldsWithLLM(
  fields: readonly string[],
  profiles: Record<string, FieldProfile>,
  _sample: readonly Record<string, unknown>[],
  config: DiscoverConfig,
): Promise<Record<string, string>> {
  // Build context for the LLM
  let prompt =
    'Classify each field in this dataset. Choose from: email, phone, price, date, identifier, name, address, numeric, text.\n\n';
  prompt += 'Fields with sample values:\n';
  for (const f of fields) {
    prompt += `  ${f}: ${profiles[f]!.samples.slice(0, 3).join(' | ')}\n`;
  }
  prompt +=
    '\nOutput ONLY a JSON object mapping field name to type. Example: {"name":"name","price":"price"}';

  const provider =
    config.llm ??
    (config.apiKey
      ? createLLMProvider({
          kind: 'deepseek',
          model: config.model ?? 'deepseek-chat',
          apiKey: config.apiKey,
          ...(config.apiBaseUrl !== undefined ? { baseUrl: config.apiBaseUrl } : {}),
          maxRetries: 1,
        })
      : null);
  if (!provider) return {};

  try {
    const response = await provider.complete({
      system: 'Classify dataset fields. Return only a JSON object mapping field to type.',
      user: prompt,
      temperature: 0,
      maxTokens: 200,
    });
    const match = /\{[\s\S]*\}/.exec(response.content);
    if (!match) return {};
    const parsed: unknown = JSON.parse(match[0]);
    if (typeof parsed !== 'object' || parsed === null) return {};
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'string') out[key] = value;
    }
    return out;
  } catch {
    return {};
  }
}

/** Generate a MatchingSOP from classified schema. */
function generateSOP(
  fields: readonly string[],
  types: Record<string, string>,
  profiles: Record<string, FieldProfile>,
  totalRecords: number,
): MatchingSOP {
  const identityFields = fields.filter((f) => types[f] === 'email' || types[f] === 'identifier');
  const nameFields = fields.filter(
    (f) => types[f] === 'name' || types[f] === 'text' || types[f] === 'address',
  );
  const numericFields = fields.filter(
    (f) => types[f] === 'price' || types[f] === 'numeric' || types[f] === 'date',
  );

  const tolerances: Record<string, string[]> = {};
  for (const f of fields) {
    const t: string[] = [];
    if (types[f] === 'name' || types[f] === 'text') t.push('abbreviation', 'typo', 'reorder');
    if (profiles[f]!.avgLength > 20) t.push('truncation');
    tolerances[f] = t;
  }

  // Estimate density from cardinality against the real row count. Using the
  // five-value sample window here made every field look unique.
  const rows = Math.max(totalRecords, 1);
  let avgCard = 0;
  for (const f of fields) avgCard += Math.min(1, profiles[f]!.cardinality / rows);
  const estDensity = Math.max(0.001, Math.min(0.5, 1 - avgCard / fields.length));

  return {
    version: '1.0',
    domain:
      identityFields.length > 0
        ? 'person_matching'
        : nameFields.length > 2
          ? 'product_matching'
          : 'general',
    fieldHierarchy: {
      critical: identityFields.slice(0, 3),
      high: nameFields.slice(0, 2),
      medium: numericFields.slice(0, 2),
      low: fields.filter(
        (f) => !identityFields.includes(f) && !nameFields.includes(f) && !numericFields.includes(f),
      ),
    },
    tolerances,
    decisionRules: {
      match: '>=1 critical agree OR >=2 high agree with 0 critical conflict',
      review: '1 high agree + moderate + 0 conflict',
      nonMatch: '>=1 critical conflict',
    },
    estimatedDensity: estDensity,
  };
}
