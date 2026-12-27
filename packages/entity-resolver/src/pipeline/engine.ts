/**
 * U-Pipe Stage 1+2: Auto-Block + Auto-Score engine.
 * Bridges MatchingSOP → executable PipelineConfig.
 */
import type { MatchingSOP, BlockingStrategy } from '../pipeline/unified.js';
import { DEFAULT_GATE_TOKEN_BUDGET, DEFAULT_PAIRS_PER_RUN } from './boundary-gate.js';
import type { PipelineConfig } from '../pipeline/runner.js';
import { getFieldString } from '../types/core.js';

// ═══════════════════════ Stage 1: Auto-Block ══════════════════

export function selectBlockingStrategies(sop: MatchingSOP): BlockingStrategy[] {
  const s: BlockingStrategy[] = [];
  for (const f of sop.fieldHierarchy.critical.slice(0, 2)) {
    s.push({ name: `exact_${f}`, type: 'exact', fields: [f], transforms: ['lowercase'] });
  }
  for (const f of sop.fieldHierarchy.high.slice(0, 2)) {
    s.push({ name: `fuzzy_${f}`, type: 'token', fields: [f], transforms: ['lowercase'] });
    s.push({ name: `soundex_${f}`, type: 'soundex', fields: [f], transforms: ['soundex'] });
  }
  if (s.length === 0)
    s.push({ name: 'all', type: 'composite', fields: [], transforms: ['lowercase'] });
  return s;
}

// ═══════════════════════ Stage 2: Auto-Score ══════════════════

export interface AutoComparisonSpec {
  readonly field: string;
  readonly scorerName: string;
  readonly levels: readonly {
    readonly label: string;
    readonly threshold: number;
    readonly isExact?: boolean;
  }[];
}

export function selectComparisons(
  sop: MatchingSOP,
  fieldTypes: Readonly<Record<string, string>>,
): AutoComparisonSpec[] {
  const specs: AutoComparisonSpec[] = [];
  const all = new Set([
    ...sop.fieldHierarchy.critical,
    ...sop.fieldHierarchy.high,
    ...sop.fieldHierarchy.medium,
  ]);
  for (const f of all) {
    const ft = fieldTypes[f] ?? 'text';
    const tol = sop.tolerances[f] ?? [];
    const isCrt = sop.fieldHierarchy.critical.includes(f);
    if (ft === 'identifier' || ft === 'email' || ft === 'phone' || isCrt) {
      specs.push({
        field: f,
        scorerName: 'exact',
        levels: [{ label: 'match', threshold: 1.0, isExact: true }],
      });
    } else if (ft === 'price' || ft === 'numeric') {
      specs.push({
        field: f,
        scorerName: 'exact',
        levels: [{ label: 'match', threshold: 1.0, isExact: true }],
      });
    } else if (tol.includes('reorder') || tol.includes('abbreviation')) {
      specs.push({
        field: f,
        scorerName: 'jaro_winkler',
        levels: [
          { label: 'strong_match', threshold: 0.95 },
          { label: 'moderate_match', threshold: 0.8 },
          { label: 'weak_match', threshold: 0.6 },
        ],
      });
    } else {
      specs.push({
        field: f,
        scorerName: 'jaro_winkler',
        levels: [
          { label: 'strong_match', threshold: 0.9 },
          { label: 'moderate_match', threshold: 0.7 },
        ],
      });
    }
  }
  return specs;
}

// ═══════════════════════ Config Builder ═══════════════════════

export function buildPipelineConfig(
  sop: MatchingSOP,
  fieldTypes: Readonly<Record<string, string>>,
  options?: { readonly useLLM?: boolean; readonly llmApiKey?: string },
): PipelineConfig {
  const comps = selectComparisons(sop, fieldTypes);
  const strats = selectBlockingStrategies(sop);
  const config: Record<string, unknown> = {
    comparisons: comps,
    blocking: {
      passes: strats.slice(0, 3).map((s) => ({
        fields: s.fields.length > 0 ? s.fields : ['_all'],
        transforms: s.transforms,
      })),
    },
    matchThreshold: 0.5,
  };
  if (options?.useLLM && options?.llmApiKey) {
    // The gate reads the pairs nearest the threshold; the count is the budget.
    // 800 pairs with an 800,000-token ceiling is the width measured best on
    // the OpenSanctions Pairs analyst-judged split (0.9685 best F1, P 0.9677 /
    // R 0.9692, 632,668 realized tokens = $0.0957; 400 pairs / 400,000 tokens
    // stopped at 340 pairs and 0.9602, 400 pairs / 200,000 at 195 and 0.9484).
    // The ceiling bounds spend per run at the measured cost.
    config.boundaryGate = {
      apiKey: options.llmApiKey,
      provider: 'deepseek',
      pairsPerRun: DEFAULT_PAIRS_PER_RUN,
      tokenBudget: DEFAULT_GATE_TOKEN_BUDGET,
    };
  }
  return config as unknown as PipelineConfig;
}

export function detectCJK(
  records: readonly Record<string, unknown>[],
  fields: readonly string[],
): boolean {
  for (const r of records.slice(0, 50)) {
    for (const f of fields) {
      if (/[\u4e00-\u9fff]/.test(getFieldString(r, f))) return true;
    }
  }
  return false;
}
