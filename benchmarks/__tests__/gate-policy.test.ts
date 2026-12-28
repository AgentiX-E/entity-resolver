/**
 * Bench-side calibration loader: a labelled audit report turns into the gate
 * policy the boundary gate applies without labels at inference time.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadGatePolicyFromAudit } from '../lib/gate-policy.js';
import { gateOptionsFromFlags } from '../suites/pairwise-board.js';

const tempDirs: string[] = [];

function tempReport(content: unknown): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-policy-'));
  tempDirs.push(dir);
  const file = path.join(dir, 'report.json');
  fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content), 'utf-8');
  return file;
}

/** 40 above-side rejections at base 0.9995, 34 of them true matches (TGTM). */
function saturatedRows(): unknown[] {
  return Array.from({ length: 40 }, (_, i) => ({
    index: i,
    base: 0.9995,
    verdict: 0.05,
    side: 'above',
    positive: i < 34,
  }));
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('loadGatePolicyFromAudit', () => {
  it('fits the table from the gate audit of a gated report', () => {
    const file = tempReport({ gate: { audit: { rows: saturatedRows() } } });
    const policy = loadGatePolicyFromAudit(file);
    const saturated = policy.rejection.at(-1)!;
    expect(saturated.pairs).toBe(40);
    expect(saturated.positives).toBe(34);
    expect(saturated.overrule).toBe(true);
    // The same audit says every acceptance stratum is right: no acceptance acts.
    expect(policy.acceptance.every((bin) => !bin.overrule)).toBe(true);
  });

  it('accepts a bare rows array and a rows object', () => {
    const rows = saturatedRows();
    const bare = loadGatePolicyFromAudit(tempReport(rows));
    const wrapped = loadGatePolicyFromAudit(tempReport({ rows }));
    expect(bare.rejection.at(-1)!.overrule).toBe(true);
    expect(wrapped.rejection.at(-1)!.pairs).toBe(40);
  });

  it('drops unread rows, which carry no verdict', () => {
    const rows = [
      ...saturatedRows(),
      { index: 40, base: 0.9995, verdict: null, side: 'unread', positive: true },
    ];
    const policy = loadGatePolicyFromAudit(tempReport({ rows }));
    expect(policy.rejection.at(-1)!.pairs).toBe(40);
  });

  it('reports a missing, unreadable or row-less source', () => {
    expect(() => loadGatePolicyFromAudit('/nonexistent/gate-report.json')).toThrow(
      /--gate-policy: cannot read a JSON report/,
    );
    expect(() => loadGatePolicyFromAudit(tempReport('{not json'))).toThrow(/--gate-policy/);
    expect(() => loadGatePolicyFromAudit(tempReport({ gate: {} }))).toThrow(
      /--gate-policy: .* has no gate audit rows/,
    );
    expect(() => loadGatePolicyFromAudit(tempReport(42))).toThrow(/--gate-policy/);
  });
});

describe('gateOptionsFromFlags — the calibrated policy flag', () => {
  const read = (values: Record<string, string>) => (name: string) => values[name];
  const env = { DEEPSEEK_API_KEY: 'test-key' };

  it('loads the policy from --gate-policy=<report>', () => {
    const file = tempReport({ gate: { audit: { rows: saturatedRows() } } });
    const options = gateOptionsFromFlags(read({ gate: '1', 'gate-policy': file }), env);
    expect(options?.policy?.rejection.at(-1)?.overrule).toBe(true);
  });

  it('rejects an empty path', () => {
    expect(() => gateOptionsFromFlags(read({ gate: '1', 'gate-policy': '  ' }), env)).toThrow(
      /--gate-policy/,
    );
  });

  it('passes --gate-policy-rule=floor to the calibration', () => {
    // Twenty above-side acceptances at verdict 0.8, nine of them true: the
    // default rule keeps the 0.7-0.9 bin, the floor rule drops it.
    const audit = Array.from({ length: 20 }, (_, i) => ({
      index: i,
      base: 0.8,
      verdict: 0.8,
      side: 'above',
      positive: i < 9,
    }));
    const file = tempReport({ gate: { audit: { rows: audit } } });
    const risk = gateOptionsFromFlags(read({ gate: '1', 'gate-policy': file }), env);
    expect(risk?.policy?.acceptanceRule).toBe('risk');
    expect(risk?.policy?.acceptance.find((bin) => bin.lo === 0.7)?.overrule).toBe(false);
    const floor = gateOptionsFromFlags(
      read({ gate: '1', 'gate-policy': file, 'gate-policy-rule': 'floor' }),
      env,
    );
    expect(floor?.policy?.acceptanceRule).toBe('floor');
    expect(floor?.policy?.acceptance.find((bin) => bin.lo === 0.7)?.overrule).toBe(true);
  });

  it('passes --gate-policy-correction=holm to the calibration', () => {
    // Under the floor rule, three strong strata (p = 2^-100, 2^-50, 2^-40)
    // precede a perfect 7/7 bin (p = 0.0078125): Bonferroni drops the 7/7 bin,
    // Holm certifies it and keeps it.
    const strong = (count: number, verdict: number) =>
      Array.from({ length: count }, (_, i) => ({
        index: i,
        base: verdict < 0.5 ? 0.9995 : 0.8,
        verdict,
        side: 'above',
        positive: true,
      }));
    const audit = [
      ...strong(40, 0.05),
      ...strong(100, 0.995),
      ...strong(50, 0.95),
      ...strong(7, 0.75),
    ];
    const file = tempReport({ gate: { audit: { rows: audit } } });
    const bon = gateOptionsFromFlags(
      read({ gate: '1', 'gate-policy': file, 'gate-policy-rule': 'floor' }),
      env,
    );
    expect(bon?.policy?.correction).toBe('bonferroni');
    expect(bon?.policy?.acceptance.find((bin) => bin.lo === 0.7)?.overrule).toBe(true);
    const holm = gateOptionsFromFlags(
      read({
        gate: '1',
        'gate-policy': file,
        'gate-policy-rule': 'floor',
        'gate-policy-correction': 'holm',
      }),
      env,
    );
    expect(holm?.policy?.correction).toBe('holm');
    expect(holm?.policy?.acceptance.find((bin) => bin.lo === 0.7)?.overrule).toBe(false);
  });

  it('passes --gate-policy-correction=ebh to the calibration', () => {
    // Every stratum holds ten pairs, nine true: Holm certifies nothing
    // (p = 0.0107 > 0.00625) while the bin e-value 20.921 clears the e-BH
    // threshold 8 / (8 * 0.05) = 20 and certifies the whole family, so the
    // floor rule keeps every acceptance bin and overrules every rejection bin.
    const stratum = (base: number, verdict: number) =>
      Array.from({ length: 10 }, (_, i) => ({
        index: i,
        base,
        verdict,
        side: 'above',
        positive: i < 9,
      }));
    const audit = [
      ...[0.5, 0.95, 0.995, 0.9995].flatMap((base) => stratum(base, 0.1)),
      ...[0.6, 0.8, 0.95, 0.995].flatMap((verdict) => stratum(0.8, verdict)),
    ];
    const file = tempReport({ gate: { audit: { rows: audit } } });
    const ebh = gateOptionsFromFlags(
      read({
        gate: '1',
        'gate-policy': file,
        'gate-policy-rule': 'floor',
        'gate-policy-correction': 'ebh',
      }),
      env,
    );
    expect(ebh?.policy?.correction).toBe('ebh');
    expect(ebh?.policy?.rejection.every((bin) => bin.overrule)).toBe(true);
    expect(ebh?.policy?.acceptance.every((bin) => !bin.overrule)).toBe(true);
  });

  it('refuses an unknown correction or a correction without a policy', () => {
    const file = tempReport({ gate: { audit: { rows: [] } } });
    expect(() =>
      gateOptionsFromFlags(
        read({ gate: '1', 'gate-policy': file, 'gate-policy-correction': 'sidak' }),
        env,
      ),
    ).toThrow(/--gate-policy-correction must be/);
    expect(() =>
      gateOptionsFromFlags(read({ gate: '1', 'gate-policy-correction': 'holm' }), env),
    ).toThrow(/requires --gate-policy/);
  });

  it('refuses an unknown rule or a rule without a policy', () => {
    const file = tempReport({ gate: { audit: { rows: [] } } });
    expect(() =>
      gateOptionsFromFlags(
        read({ gate: '1', 'gate-policy': file, 'gate-policy-rule': 'mean' }),
        env,
      ),
    ).toThrow(/--gate-policy-rule must be/);
    expect(() =>
      gateOptionsFromFlags(read({ gate: '1', 'gate-policy-rule': 'floor' }), env),
    ).toThrow(/requires --gate-policy/);
  });
});
