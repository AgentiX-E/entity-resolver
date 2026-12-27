/**
 * The gate audit is the evidence behind a gate report: which populations hold
 * the errors, how verdicts are calibrated per side, and the per-pair rows that
 * let a paid run be replayed offline.
 */
import { describe, expect, it } from 'vitest';
import {
  GATE_AUDIT_POPULATIONS,
  buildGateAudit,
  renderGateAuditMarkdown,
} from '../lib/gate-audit.js';

const base = [0.8, 0.6, 0.6, 0.9, 0.45, 0.4, 0.4, 0.1, 0.7, 0.7, 0.7, 0.7];
const positives = [true, false, true, true, true, false, false, false, true, false, true, true];
const verdicts = [
  { key: '0:0', score: 0.95, side: 'above' as const },
  { key: '1:1', score: 0.1, side: 'above' as const },
  { key: '2:2', score: 0.5, side: 'above' as const, cause: 'declined' },
  { key: '4:4', score: 0.8, side: 'below' as const },
  { key: '5:5', score: 0.2, side: 'below' as const },
  { key: '6:6', score: 0.5, side: 'below' as const, cause: 'unparseable' },
  { key: '8:8', score: 0.3, side: 'beyond' as const },
  { key: '9:9', score: 0.15, side: 'beyond' as const },
  { key: '10:10', score: 0.8, side: 'beyond' as const },
  { key: '11:11', score: 0.5, side: 'beyond' as const, cause: 'declined' },
];

function build() {
  return buildGateAudit({
    base,
    positives,
    threshold: 0.5,
    gateThreshold: 0.5,
    beyondRejectBelow: 0.2,
    verdicts,
  });
}

describe('buildGateAudit', () => {
  it('attributes every pair to the population the gate left it in', () => {
    const audit = build();
    const counts = Object.fromEntries(
      audit.populations.map((p) => [p.population, [p.pairs, p.positives]]),
    );
    expect(counts['above-accepted']).toStrictEqual([1, 1]);
    expect(counts['above-rejected']).toStrictEqual([1, 0]);
    expect(counts['above-neutral']).toStrictEqual([1, 1]);
    expect(counts['above-unread']).toStrictEqual([1, 1]);
    expect(counts['below-promoted']).toStrictEqual([1, 1]);
    expect(counts['below-rejected']).toStrictEqual([1, 0]);
    expect(counts['below-neutral']).toStrictEqual([1, 0]);
    expect(counts['below-unread']).toStrictEqual([1, 0]);
    expect(counts['beyond-accepted']).toStrictEqual([1, 1]);
    expect(counts['beyond-uncertain']).toStrictEqual([1, 1]);
    expect(counts['beyond-rejected']).toStrictEqual([1, 0]);
    expect(counts['beyond-neutral']).toStrictEqual([1, 1]);
    expect(audit.populations).toHaveLength(GATE_AUDIT_POPULATIONS.length);

    const totalPairs = audit.populations.reduce((sum, p) => sum + p.pairs, 0);
    expect(totalPairs).toBe(base.length);
    expect(audit.rows).toHaveLength(base.length);
  });

  it('bins the verdicts per side at decile resolution with positives', () => {
    const audit = build();
    const bin = (side: string, lo: number) =>
      audit.bins.find((b) => b.side === side && b.lo === lo)!;
    // Above: 0.95 in [0.9, 1.0), 0.1 in [0.1, 0.2), 0.5 in [0.5, 0.6).
    expect(bin('above', 0.9)).toMatchObject({ pairs: 1, positives: 1, hi: 1 });
    expect(bin('above', 0.1)).toMatchObject({ pairs: 1, positives: 0 });
    expect(bin('above', 0.5)).toMatchObject({ pairs: 1, positives: 1 });
    // Below: 0.8, 0.2, 0.5.
    expect(bin('below', 0.8)).toMatchObject({ pairs: 1, positives: 1 });
    expect(bin('below', 0.2)).toMatchObject({ pairs: 1, positives: 0 });
    expect(bin('below', 0.5)).toMatchObject({ pairs: 1, positives: 0 });
    // Beyond: 0.3, 0.15, 0.8, 0.5.
    expect(bin('beyond', 0.3)).toMatchObject({ pairs: 1, positives: 1 });
    expect(bin('beyond', 0.1)).toMatchObject({ pairs: 1, positives: 0 });
    expect(audit.bins).toHaveLength(30);
    expect(audit.threshold).toBe(0.5);
    expect(audit.gateThreshold).toBe(0.5);
    expect(audit.beyondRejectBelow).toBe(0.2);
    expect(audit.promotionThreshold).toBe(0.5);
  });

  it('separates a below confirmation under the promotion threshold from a promotion', () => {
    const audit = buildGateAudit({
      base: [0.3, 0.3, 0.3],
      positives: [true, true, false],
      threshold: 0.5,
      gateThreshold: 0.5,
      beyondRejectBelow: 0.5,
      promotionThreshold: 0.9,
      verdicts: [
        { key: '0:0', score: 0.7, side: 'below' },
        { key: '1:1', score: 0.9, side: 'below' },
        { key: '2:2', score: 0.4, side: 'below' },
      ],
    });
    const counts = Object.fromEntries(
      audit.populations.map((p) => [p.population, [p.pairs, p.positives]]),
    );
    expect(audit.promotionThreshold).toBe(0.9);
    expect(counts['below-unpromoted']).toStrictEqual([1, 1]);
    expect(counts['below-promoted']).toStrictEqual([1, 1]);
    expect(counts['below-rejected']).toStrictEqual([1, 0]);
  });

  it('keeps a replayable row per pair, including unread ones', () => {
    const audit = build();
    expect(audit.rows[0]).toStrictEqual({
      index: 0,
      base: 0.8,
      verdict: 0.95,
      side: 'above',
      positive: true,
    });
    expect(audit.rows[2]).toStrictEqual({
      index: 2,
      base: 0.6,
      verdict: 0.5,
      side: 'above',
      cause: 'declined',
      positive: true,
    });
    expect(audit.rows[3]).toStrictEqual({
      index: 3,
      base: 0.9,
      verdict: null,
      side: 'unread',
      positive: true,
    });
  });

  it('treats an omitted side as the above margin', () => {
    const audit = buildGateAudit({
      base: [0.7],
      positives: [true],
      threshold: 0.5,
      gateThreshold: 0.5,
      beyondRejectBelow: 0.5,
      verdicts: [{ key: '0:0', score: 0.9 }],
    });
    expect(audit.rows[0]!.side).toBe('above');
    expect(audit.populations.find((p) => p.population === 'above-accepted')!.pairs).toBe(1);
  });

  it('fails loudly on a verdict that cannot be joined to a pair', () => {
    const input = {
      base: [0.7, 0.3],
      positives: [true, false],
      threshold: 0.5,
      gateThreshold: 0.5,
      beyondRejectBelow: 0.5,
    };
    expect(() =>
      buildGateAudit({ ...input, verdicts: [{ key: '0:0', score: 0.9 }], positives: [true] }),
    ).toThrow(/differ in length/);
    expect(() => buildGateAudit({ ...input, verdicts: [{ key: 'nope', score: 0.9 }] })).toThrow(
      /not an indexed board pair/,
    );
    expect(() => buildGateAudit({ ...input, verdicts: [{ key: ':1', score: 0.9 }] })).toThrow(
      /not an indexed board pair/,
    );
    expect(() => buildGateAudit({ ...input, verdicts: [{ key: '-1:0', score: 0.9 }] })).toThrow(
      /not an indexed board pair/,
    );
    expect(() => buildGateAudit({ ...input, verdicts: [{ key: '9:9', score: 0.9 }] })).toThrow(
      /outside 2 pairs/,
    );
    expect(() =>
      buildGateAudit({
        ...input,
        verdicts: [
          { key: '0:0', score: 0.9 },
          { key: '0:0', score: 0.1 },
        ],
      }),
    ).toThrow(/duplicate verdict/);
  });

  it('attributes a rejection a second opinion overruled to above-recovered', () => {
    const audit = buildGateAudit({
      base,
      positives,
      threshold: 0.5,
      gateThreshold: 0.5,
      beyondRejectBelow: 0.2,
      secondOpinionThreshold: 0.6,
      verdicts,
      secondOpinions: [
        { key: '1:1', score: 0.9, recovered: true },
        // A neutral first verdict stays neutral: a re-ask cannot reclassify it.
        { key: '2:2', score: 0.7, recovered: true },
      ],
    });
    const counts = Object.fromEntries(
      audit.populations.map((p) => [p.population, [p.pairs, p.positives]]),
    );
    expect(audit.secondOpinionThreshold).toBe(0.6);
    expect(counts['above-recovered']).toStrictEqual([1, 0]);
    expect(counts['above-rejected']).toStrictEqual([0, 0]);
    expect(counts['above-neutral']).toStrictEqual([1, 1]);
    expect(audit.rows[1]).toMatchObject({ index: 1, secondOpinion: 0.9 });
    expect(audit.rows[2]).toMatchObject({ index: 2, secondOpinion: 0.7 });
    expect(audit.rows[0]).not.toHaveProperty('secondOpinion');
    const totalPairs = audit.populations.reduce((sum, p) => sum + p.pairs, 0);
    expect(totalPairs).toBe(base.length);
  });

  it('keeps the second opinion recovery from touching a below-cut row', () => {
    const audit = buildGateAudit({
      base: [0.3],
      positives: [true],
      threshold: 0.5,
      gateThreshold: 0.5,
      beyondRejectBelow: 0.5,
      verdicts: [{ key: '0:0', score: 0.8, side: 'below' }],
      secondOpinions: [{ key: '0:0', score: 0.95, recovered: true }],
    });
    expect(audit.populations.find((p) => p.population === 'below-promoted')!.pairs).toBe(1);
    expect(audit.populations.find((p) => p.population === 'above-recovered')!.pairs).toBe(0);
    expect(audit.secondOpinionThreshold).toBe(0.5);
  });

  it('attributes a reviewer recovery to above-recovered and keeps its score on the row', () => {
    const audit = buildGateAudit({
      base,
      positives,
      threshold: 0.5,
      gateThreshold: 0.5,
      beyondRejectBelow: 0.2,
      reviewerThreshold: 0.7,
      verdicts,
      reviewerOpinions: [
        { key: '1:1', score: 0.85, recovered: true },
        // A neutral first verdict stays neutral: a review cannot reclassify it.
        { key: '2:2', score: 0.9, recovered: true },
      ],
    });
    const counts = Object.fromEntries(
      audit.populations.map((p) => [p.population, [p.pairs, p.positives]]),
    );
    expect(audit.reviewerThreshold).toBe(0.7);
    expect(counts['above-recovered']).toStrictEqual([1, 0]);
    expect(counts['above-rejected']).toStrictEqual([0, 0]);
    expect(counts['above-neutral']).toStrictEqual([1, 1]);
    expect(audit.rows[1]).toMatchObject({ index: 1, reviewer: 0.85 });
    expect(audit.rows[2]).toMatchObject({ index: 2, reviewer: 0.9 });
    expect(audit.rows[0]).not.toHaveProperty('reviewer');
    // The default threshold follows the gate threshold like the second opinion's.
    expect(build().reviewerThreshold).toBe(0.5);
  });

  it('keeps the cause of a neutral re-ask on the audit row', () => {
    const audit = buildGateAudit({
      base,
      positives,
      threshold: 0.5,
      gateThreshold: 0.5,
      beyondRejectBelow: 0.2,
      verdicts,
      secondOpinions: [{ key: '1:1', score: 0.5, recovered: false, cause: 'unparseable' }],
      reviewerOpinions: [{ key: '1:1', score: 0.5, recovered: false, cause: 'requestFailed' }],
    });
    expect(audit.rows[1]).toMatchObject({
      index: 1,
      verdict: 0.1,
      secondOpinion: 0.5,
      secondOpinionCause: 'unparseable',
      reviewer: 0.5,
      reviewerCause: 'requestFailed',
    });
    // A neutral re-ask abstains: the rejection stands.
    expect(audit.populations.find((p) => p.population === 'above-rejected')!.pairs).toBe(1);
    // Non-neutral or absent opinions carry no cause field.
    expect(audit.rows[0]).not.toHaveProperty('secondOpinionCause');
    expect(audit.rows[0]).not.toHaveProperty('reviewerCause');
  });

  it('fails loudly on a reviewer opinion that cannot be joined to a pair', () => {
    const input = {
      base: [0.7, 0.3],
      positives: [true, false],
      threshold: 0.5,
      gateThreshold: 0.5,
      beyondRejectBelow: 0.5,
      verdicts: [{ key: '0:0', score: 0.1 }],
    };
    expect(() =>
      buildGateAudit({
        ...input,
        reviewerOpinions: [{ key: '9:9', score: 0.9, recovered: true }],
      }),
    ).toThrow(/reviewer key .* outside 2 pairs/);
    expect(() =>
      buildGateAudit({
        ...input,
        reviewerOpinions: [
          { key: '0:0', score: 0.9, recovered: true },
          { key: '0:0', score: 0.8, recovered: true },
        ],
      }),
    ).toThrow(/duplicate reviewer opinion/);
  });

  it('fails loudly on a second opinion that cannot be joined to a pair', () => {
    const input = {
      base: [0.7, 0.3],
      positives: [true, false],
      threshold: 0.5,
      gateThreshold: 0.5,
      beyondRejectBelow: 0.5,
      verdicts: [{ key: '0:0', score: 0.1 }],
    };
    expect(() =>
      buildGateAudit({
        ...input,
        secondOpinions: [{ key: '9:9', score: 0.9, recovered: true }],
      }),
    ).toThrow(/second-opinion key .* outside 2 pairs/);
    expect(() =>
      buildGateAudit({
        ...input,
        secondOpinions: [
          { key: '0:0', score: 0.9, recovered: true },
          { key: '0:0', score: 0.8, recovered: true },
        ],
      }),
    ).toThrow(/duplicate second opinion/);
  });
});

describe('renderGateAuditMarkdown', () => {
  it('renders only the populated populations', () => {
    const audit = buildGateAudit({
      base: [0.8, 0.3],
      positives: [true, false],
      threshold: 0.5,
      gateThreshold: 0.5,
      beyondRejectBelow: 0.5,
      verdicts: [{ key: '0:0', score: 0.9, side: 'above' }],
    });
    const lines = renderGateAuditMarkdown(audit);
    expect(lines[0]).toBe('| Gate audit population | Pairs | Positives |');
    expect(lines[1]).toBe('| --- | ---: | ---: |');
    expect(lines).toContain('| above-accepted | 1 | 1 |');
    expect(lines).toContain('| below-unread | 1 | 0 |');
    expect(lines.some((line) => line.includes('above-rejected'))).toBe(false);
  });
});
