/**
 * Labelled audit of one bounded-gate run.
 *
 * The gate report tallies decisions; this records where the errors live: for
 * every population (accepted margin pairs, rejected margin pairs, promoted
 * below-cut pairs, untouched pairs) how many are true matches, how the
 * verdicts are calibrated per side, and the per-pair rows needed to replay the
 * run offline against another decision policy without paying for the tokens
 * again. The audit is a benchmark artefact — the product gate and the product
 * pipeline never see labels.
 */

/** Every population a pair can land in after a gate-mode run, in report order. */
export const GATE_AUDIT_POPULATIONS = [
  'above-accepted',
  'above-rejected',
  'above-recovered',
  'above-neutral',
  'above-unread',
  'below-promoted',
  'below-unpromoted',
  'below-rejected',
  'below-neutral',
  'below-unread',
  'beyond-accepted',
  'beyond-uncertain',
  'beyond-rejected',
  'beyond-neutral',
] as const;

export type GateAuditPopulationName = (typeof GATE_AUDIT_POPULATIONS)[number];

/** The parts of a gate verdict the audit reads. */
export interface GateAuditVerdict {
  readonly key: string;
  readonly score: number;
  readonly side?: 'above' | 'below' | 'beyond';
  readonly cause?: string;
}

export interface GateAuditInput {
  /** Base posterior score per pair, indexed by pair id. */
  readonly base: readonly number[];
  /** Gold label per pair, indexed by pair id. */
  readonly positives: readonly boolean[];
  /** Cut the boundary is drawn around. */
  readonly threshold: number;
  /** Verdict at or above which a pair is confirmed. */
  readonly gateThreshold: number;
  /** Verdict below which a beyond-margin pair is rejected. */
  readonly beyondRejectBelow: number;
  /** Verdict at or above which a below-threshold pair is lifted (default: gateThreshold). */
  readonly promotionThreshold?: number;
  /** Conflict-framed re-asks of above-margin rejections (see `runBoundaryGate`). */
  readonly secondOpinions?: readonly GateAuditSecondOpinion[];
  /** Score a second opinion needed to overrule a rejection (default: gateThreshold). */
  readonly secondOpinionThreshold?: number;
  /** Independent reviewer answers about above-margin rejections (see `runBoundaryGate`). */
  readonly reviewerOpinions?: readonly GateAuditSecondOpinion[];
  /** Score the independent reviewer needed to overrule a rejection (default: gateThreshold). */
  readonly reviewerThreshold?: number;
  /** Verdicts returned by `runBoundaryGate`. */
  readonly verdicts: readonly GateAuditVerdict[];
}

/** The parts of a second opinion the audit reads. */
export interface GateAuditSecondOpinion {
  readonly key: string;
  readonly score: number;
  readonly recovered: boolean;
  /** Present only on a neutral answer — why the model did not answer. */
  readonly cause?: string;
}

export interface GateAuditPopulation {
  readonly population: GateAuditPopulationName;
  readonly pairs: number;
  readonly positives: number;
}

export interface GateAuditBin {
  readonly side: 'above' | 'below' | 'beyond';
  readonly lo: number;
  readonly hi: number;
  readonly pairs: number;
  readonly positives: number;
}

export interface GateAuditRow {
  readonly index: number;
  readonly base: number;
  readonly verdict: number | null;
  readonly side: 'above' | 'below' | 'beyond' | 'unread';
  readonly cause?: string;
  /** Conflict-framed re-ask score, present only when the run asked for one. */
  readonly secondOpinion?: number;
  /** Why a neutral re-ask did not answer, present only on a neutral score. */
  readonly secondOpinionCause?: string;
  /** Independent reviewer score, present only when the run enabled the reviewer. */
  readonly reviewer?: number;
  /** Why a neutral review did not answer, present only on a neutral score. */
  readonly reviewerCause?: string;
  readonly positive: boolean;
}

export interface GateAudit {
  readonly threshold: number;
  readonly gateThreshold: number;
  readonly beyondRejectBelow: number;
  readonly promotionThreshold: number;
  readonly secondOpinionThreshold: number;
  readonly reviewerThreshold: number;
  readonly populations: readonly GateAuditPopulation[];
  readonly bins: readonly GateAuditBin[];
  readonly rows: readonly GateAuditRow[];
}

/** Which population a pair lands in, mirroring `applyGate`'s gate mode. */
function populationOf(
  base: number,
  verdict: number | null,
  side: 'above' | 'below' | 'beyond',
  threshold: number,
  gateThreshold: number,
  beyondRejectBelow: number,
  promotionThreshold: number,
  recovered: boolean,
): GateAuditPopulationName {
  if (verdict === null) return base >= threshold ? 'above-unread' : 'below-unread';
  if (verdict === gateThreshold) return `${side}-neutral`;
  if (side === 'above') {
    if (verdict >= gateThreshold) return 'above-accepted';
    return recovered ? 'above-recovered' : 'above-rejected';
  }
  if (side === 'below') {
    if (verdict >= promotionThreshold) return 'below-promoted';
    return verdict >= gateThreshold ? 'below-unpromoted' : 'below-rejected';
  }
  if (verdict >= gateThreshold) return 'beyond-accepted';
  return verdict >= beyondRejectBelow ? 'beyond-uncertain' : 'beyond-rejected';
}

/**
 * Pair index behind a verdict key.
 *
 * The gate keys verdicts as `${leftId}:${rightId}`; the pair boards score one
 * row per index on both sides, so the left id is the index. A key that does
 * not parse is a caller bug and fails loudly instead of dropping a row.
 */
function indexOfKey(key: string): number {
  const colon = key.indexOf(':');
  const head = colon <= 0 ? '' : key.slice(0, colon);
  const index = Number(head);
  if (head.length === 0 || !Number.isInteger(index) || index < 0) {
    throw new Error(`gate audit: verdict key "${key}" is not an indexed board pair`);
  }
  return index;
}

/** Build the labelled audit for one gate-mode run. */
export function buildGateAudit(input: GateAuditInput): GateAudit {
  const count = input.base.length;
  if (input.positives.length !== count) {
    throw new Error(
      `gate audit: base (${count}) and positives (${input.positives.length}) differ in length`,
    );
  }
  const sides = new Map<
    number,
    { score: number; side: 'above' | 'below' | 'beyond'; cause?: string }
  >();
  for (const verdict of input.verdicts) {
    const index = indexOfKey(verdict.key);
    if (index < 0 || index >= count) {
      throw new Error(`gate audit: verdict key "${verdict.key}" is outside ${count} pairs`);
    }
    if (sides.has(index)) {
      throw new Error(`gate audit: duplicate verdict for pair ${index}`);
    }
    sides.set(index, {
      score: verdict.score,
      side: verdict.side ?? 'above',
      ...(verdict.cause === undefined ? {} : { cause: verdict.cause }),
    });
  }

  const secondOpinionThreshold = input.secondOpinionThreshold ?? input.gateThreshold;
  const opinions = new Map<number, GateAuditSecondOpinion>();
  for (const opinion of input.secondOpinions ?? []) {
    const index = indexOfKey(opinion.key);
    if (index < 0 || index >= count) {
      throw new Error(`gate audit: second-opinion key "${opinion.key}" is outside ${count} pairs`);
    }
    if (opinions.has(index)) {
      throw new Error(`gate audit: duplicate second opinion for pair ${index}`);
    }
    opinions.set(index, opinion);
  }

  const reviewerThreshold = input.reviewerThreshold ?? input.gateThreshold;
  const reviews = new Map<number, GateAuditSecondOpinion>();
  for (const review of input.reviewerOpinions ?? []) {
    const index = indexOfKey(review.key);
    if (index < 0 || index >= count) {
      throw new Error(`gate audit: reviewer key "${review.key}" is outside ${count} pairs`);
    }
    if (reviews.has(index)) {
      throw new Error(`gate audit: duplicate reviewer opinion for pair ${index}`);
    }
    reviews.set(index, review);
  }

  const promotionThreshold = input.promotionThreshold ?? input.gateThreshold;
  const populations = new Map<GateAuditPopulationName, { pairs: number; positives: number }>(
    GATE_AUDIT_POPULATIONS.map((name) => [name, { pairs: 0, positives: 0 }]),
  );
  const binKey = (side: 'above' | 'below' | 'beyond', bin: number): string => `${side}:${bin}`;
  const bins = new Map<string, { pairs: number; positives: number }>();
  for (const side of ['above', 'below', 'beyond'] as const) {
    for (let bin = 0; bin < 10; bin++) bins.set(binKey(side, bin), { pairs: 0, positives: 0 });
  }

  const rows: GateAuditRow[] = [];
  for (let index = 0; index < count; index++) {
    const base = input.base[index]!;
    const positive = input.positives[index]!;
    const found = sides.get(index);
    if (found === undefined) {
      const population = populationOf(
        base,
        null,
        'above',
        input.threshold,
        input.gateThreshold,
        input.beyondRejectBelow,
        promotionThreshold,
        false,
      );
      const cell = populations.get(population)!;
      cell.pairs++;
      if (positive) cell.positives++;
      rows.push({ index, base, verdict: null, side: 'unread', positive });
      continue;
    }
    const opinion = opinions.get(index);
    const review = reviews.get(index);
    const population = populationOf(
      base,
      found.score,
      found.side,
      input.threshold,
      input.gateThreshold,
      input.beyondRejectBelow,
      promotionThreshold,
      opinion?.recovered === true || review?.recovered === true,
    );
    const cell = populations.get(population)!;
    cell.pairs++;
    if (positive) cell.positives++;
    const bin = Math.min(9, Math.max(0, Math.floor(found.score * 10)));
    const binCell = bins.get(binKey(found.side, bin))!;
    binCell.pairs++;
    if (positive) binCell.positives++;
    rows.push({
      index,
      base,
      verdict: found.score,
      side: found.side,
      ...(found.cause === undefined ? {} : { cause: found.cause }),
      ...(opinion === undefined ? {} : { secondOpinion: opinion.score }),
      ...(opinion?.cause === undefined ? {} : { secondOpinionCause: opinion.cause }),
      ...(review === undefined ? {} : { reviewer: review.score }),
      ...(review?.cause === undefined ? {} : { reviewerCause: review.cause }),
      positive,
    });
  }

  return {
    threshold: input.threshold,
    gateThreshold: input.gateThreshold,
    beyondRejectBelow: input.beyondRejectBelow,
    promotionThreshold,
    secondOpinionThreshold,
    reviewerThreshold,
    populations: GATE_AUDIT_POPULATIONS.map((name) => ({
      population: name,
      pairs: populations.get(name)!.pairs,
      positives: populations.get(name)!.positives,
    })),
    bins: (['above', 'below', 'beyond'] as const).flatMap((side) =>
      Array.from({ length: 10 }, (_, bin) => ({
        side,
        lo: bin / 10,
        hi: (bin + 1) / 10,
        pairs: bins.get(binKey(side, bin))!.pairs,
        positives: bins.get(binKey(side, bin))!.positives,
      })),
    ),
    rows,
  };
}

/** Render the populated attribution rows as a Markdown table. */
export function renderGateAuditMarkdown(audit: GateAudit): string[] {
  const populated = audit.populations.filter((population) => population.pairs > 0);
  return [
    '| Gate audit population | Pairs | Positives |',
    '| --- | ---: | ---: |',
    ...populated.map(
      (population) =>
        `| ${population.population} | ${population.pairs} | ${population.positives} |`,
    ),
  ];
}
