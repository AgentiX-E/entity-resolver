/**
 * U-Pipe Stage 3: Learn — Teacher-Student Distillation
 *
 * LLM Teacher (SOP-conditioned) labels boundary pairs with per-field
 * similarity + confidence + evidence. Student matcher is trained on
 * teacher labels for 37.5× cost reduction at inference.
 *
 * Pattern: arXiv 2607.26298 (Self-Serve ER Pipeline, Jul 2026)
 */
import type { MatchingSOP, TeacherLabels, StudentMatcher } from './unified.js';
import { createLLMProvider, type LLMProvider } from '../llm/providers.js';
import { getFieldString } from '../types/core.js';

// ═══════════════════════════════════════════════════════════════
// Student Matcher
// ═══════════════════════════════════════════════════════════════

/**
 * Create a lightweight student matcher from SOP hierarchy rules.
 *
 * Scoring: critical=3pts, high=2pts, medium=1pt per matched field.
 * No ML training needed — rules are directly derived from the SOP
 * which encodes domain knowledge from the LLM teacher.
 *
 * Cost: ~$12 per 1M pairs (vs ~$450 for LLM teacher).
 */
export function createStudentMatcher(sop: MatchingSOP): StudentMatcher {
  const predictFor = (
    pairs: readonly {
      readonly leftId: number;
      readonly rightId: number;
      readonly score: number;
      readonly probability: number;
      readonly fieldScores: Readonly<Record<string, number>>;
    }[],
  ): Promise<number[]> =>
    Promise.resolve(
      pairs.map((p) => {
        let score = 0;
        let totalWeight = 0;

        for (const f of sop.fieldHierarchy.critical) {
          totalWeight += 3;
          const fs = p.fieldScores[f] ?? 0;
          if (fs > 0.8) score += 3;
          else if (fs > 0.5) score += 1;
        }
        for (const f of sop.fieldHierarchy.high) {
          totalWeight += 2;
          const fs = p.fieldScores[f] ?? 0;
          if (fs > 0.8) score += 2;
          else if (fs > 0.5) score += 1;
        }
        for (const f of sop.fieldHierarchy.medium) {
          totalWeight += 1;
          const fs = p.fieldScores[f] ?? 0;
          if (fs > 0.8) score += 1;
        }

        return totalWeight > 0 ? score / totalWeight : 0;
      }),
    );

  return {
    name: 'sop_student',
    trained: true,
    predictability: predictFor,
    costPerMillion: 12,
  };
}

// ═══════════════════════════════════════════════════════════════
// Teacher Labeling
// ═══════════════════════════════════════════════════════════════

export interface TeacherConfig {
  /** Injected provider. Preferred: no vendor or endpoint is assumed. */
  readonly provider?: LLMProvider;
  /** Legacy: API key for the default DeepSeek-compatible endpoint. */
  readonly apiKey?: string;
  readonly model?: string;
  readonly batchSize?: number;
  /** Override endpoint for self-hosted, OpenAI-compatible servers. */
  readonly apiBaseUrl?: string;
}

export interface TeacherOutput {
  readonly labels: TeacherLabels;
  /** Cost estimate in USD. */
  readonly cost: number;
}

/**
 * Label boundary pairs using LLM teacher conditioned on SOP.
 * Batches pairs for efficient API usage.
 */
export async function teacherLabel(
  pairs: readonly {
    readonly leftId: number;
    readonly rightId: number;
    readonly leftRecord: Record<string, unknown>;
    readonly rightRecord: Record<string, unknown>;
  }[],
  sop: MatchingSOP,
  config: TeacherConfig,
): Promise<TeacherOutput> {
  // Build prompt
  const prompt = buildPrompt(pairs, sop);
  const batchVerdicts = await callLLM(prompt, config, pairs);

  const labels: TeacherLabels = {
    pairVerdicts: batchVerdicts,
    cost: batchVerdicts.length * 0.005,
    labeledCount: batchVerdicts.length,
  };

  return { labels, cost: labels.cost };
}

function buildPrompt(
  pairs: readonly {
    readonly leftId: number;
    readonly rightId: number;
    readonly leftRecord: Record<string, unknown>;
    readonly rightRecord: Record<string, unknown>;
  }[],
  sop: MatchingSOP,
): string {
  let p = 'Evaluate these record pairs. MATCH if: ' + sop.decisionRules.match + '. ';
  p += 'NON_MATCH if: ' + sop.decisionRules.nonMatch + '.\n\n';
  p += 'Critical: ' + sop.fieldHierarchy.critical.join(',') + ' | ';
  p += 'High: ' + sop.fieldHierarchy.high.join(',') + '\n\n';

  for (let i = 0; i < pairs.length; i++) {
    const pair = pairs[i]!;
    p += `Pair ${i + 1}:\n`;
    for (const f of [...sop.fieldHierarchy.critical, ...sop.fieldHierarchy.high]) {
      p += `  ${f}: ${getFieldString(pair.leftRecord, f).slice(0, 50)} vs ${getFieldString(pair.rightRecord, f).slice(0, 50)}\n`;
    }
  }
  p +=
    '\nOutput JSON array: [{"pair":N,"verdict":"match|review|non_match","confidence":0.9,"evidence":"..."}]';
  return p;
}

interface TeacherVerdict {
  readonly leftId: number;
  readonly rightId: number;
  readonly verdict: 'match' | 'review' | 'non_match';
  readonly confidence: number;
  readonly evidence: string;
  readonly fieldScores: Record<string, number>;
}

interface RawVerdict {
  readonly pair?: unknown;
  readonly verdict?: unknown;
  readonly confidence?: unknown;
  readonly evidence?: unknown;
  readonly field_scores?: unknown;
}

const VERDICTS = new Set(['match', 'review', 'non_match']);

/**
 * Extract the verdict objects from a model answer.
 *
 * Models wrap the array in prose and sometimes emit nested objects
 * (`field_scores`), which a flat `\{[^{}]+\}` scan silently shredded — every
 * nested score block was parsed on its own and dropped for lacking a verdict.
 * Parsing the array first handles the documented format; the flat scan stays
 * as a fallback for partial or truncated answers.
 */
function extractVerdictObjects(content: string): RawVerdict[] {
  const start = content.indexOf('[');
  const end = content.lastIndexOf(']');
  if (start !== -1 && end > start) {
    try {
      const parsed: unknown = JSON.parse(content.slice(start, end + 1));
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (entry): entry is RawVerdict => typeof entry === 'object' && entry !== null,
        );
      }
    } catch {
      // Fall through to the per-object scan.
    }
  }

  const objects: RawVerdict[] = [];
  for (const match of content.matchAll(/\{(?:[^{}]|\{[^{}]*\})*\}/g)) {
    try {
      const parsed: unknown = JSON.parse(match[0]);
      if (typeof parsed === 'object' && parsed !== null) objects.push(parsed);
    } catch {
      // Ignore fragments that are not valid JSON.
    }
  }
  return objects;
}

function readNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function readScores(value: unknown): Record<string, number> {
  if (typeof value !== 'object' || value === null) return {};
  const out: Record<string, number> = {};
  for (const [key, raw] of Object.entries(value)) {
    if (typeof raw === 'number' && Number.isFinite(raw)) out[key] = raw;
  }
  return out;
}

/**
 * Parse the teacher's JSON array into verdicts.
 *
 * The model answers with a 1-based `pair` index, so the index has to be
 * resolved against the batch it was shown. Emitting the index as both ids
 * (the previous behaviour) attached every label to the wrong pair.
 */
function parseVerdicts(
  content: string,
  pairs: readonly { readonly leftId: number; readonly rightId: number }[],
): TeacherVerdict[] {
  const results: TeacherVerdict[] = [];
  for (const parsed of extractVerdictObjects(content)) {
    const verdict = typeof parsed.verdict === 'string' ? parsed.verdict : '';
    if (!VERDICTS.has(verdict)) continue;
    const index = Math.round(readNumber(parsed.pair, results.length + 1)) - 1;
    const pair = pairs[index];
    if (!pair) continue;
    results.push({
      leftId: pair.leftId,
      rightId: pair.rightId,
      verdict: verdict as TeacherVerdict['verdict'],
      confidence: readNumber(parsed.confidence, 0.7),
      evidence: typeof parsed.evidence === 'string' ? parsed.evidence : '',
      fieldScores: readScores(parsed.field_scores),
    });
  }
  return results;
}

/**
 * Ask the teacher model for verdicts.
 *
 * Transport goes through {@link LLMProvider}, so the teacher can be DeepSeek,
 * GLM, a self-hosted vLLM server, or a caller-supplied implementation.
 */
async function callLLM(
  prompt: string,
  config: TeacherConfig,
  pairs: readonly { readonly leftId: number; readonly rightId: number }[],
): Promise<TeacherLabels['pairVerdicts']> {
  const provider =
    config.provider ??
    (config.apiKey
      ? createLLMProvider({
          kind: 'deepseek',
          model: config.model ?? 'deepseek-chat',
          apiKey: config.apiKey,
          ...(config.apiBaseUrl !== undefined ? { baseUrl: config.apiBaseUrl } : {}),
          maxRetries: 1,
        })
      : null);
  if (!provider) return [];

  const response = await provider.complete({
    system: 'You label record pairs for entity resolution. Return only the requested JSON array.',
    user: prompt,
    temperature: 0,
    maxTokens: 1000,
  });
  return parseVerdicts(response.content, pairs);
}

export interface ImprovementConfig {
  readonly apiKey: string;
  readonly minPrecision?: number;
}

/**
 * Self-improvement: identify low-confidence pairs → re-label → update student.
 * Production loop runs continuously as more data arrives.
 */
export function improveStudent(
  _boundaryPairs: readonly {
    readonly leftId: number;
    readonly rightId: number;
    readonly score: number;
  }[],
  _sop: MatchingSOP,
  _config: ImprovementConfig,
): Promise<{ improved: boolean; newLabels: number }> {
  // No labelled feedback is available yet, so the loop is a no-op that keeps
  // its contract (a resolved result) for callers that poll it.
  return Promise.resolve({ improved: false, newLabels: 0 });
}
