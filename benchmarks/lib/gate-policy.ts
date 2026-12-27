/**
 * Bench-side calibration of a gate policy from a labelled audit report.
 *
 * The product gate applies the calibrated table without reading a label or
 * spending a token; only this benchmark helper fits it, from the audit rows of
 * an earlier gated run (`gate.audit.rows` of a report, an `audit.rows` object
 * or a bare rows array). Fitting is therefore a labelled calibration step, and
 * the report states which file supplied the rows. The product defaults apply:
 * the bounds are a joint (Bonferroni-corrected) selective-risk certificate at
 * the requested confidence with a 0.5 risk tolerance.
 */
import fs from 'node:fs';
import {
  calibrateGatePolicy,
  type GatePolicy,
  type GatePolicyOptions,
  type GatePolicyRow,
} from '../../packages/entity-resolver/dist/index.js';

/** The subset of an audit row the calibration reads. */
interface RawAuditRow {
  readonly base: number;
  readonly verdict: number | null;
  readonly side?: 'above' | 'below' | 'beyond' | 'unread';
  readonly positive: boolean;
}

/** Find the audit rows in a report, an audit object, or a bare rows array. */
function auditRows(value: unknown, source: string): readonly RawAuditRow[] {
  if (Array.isArray(value)) return value as readonly RawAuditRow[];
  if (typeof value !== 'object' || value === null) {
    throw new Error(`--gate-policy: ${source} does not contain audit rows`);
  }
  const record = value as Record<string, unknown>;
  const gate = record['gate'];
  const gateObject =
    typeof gate === 'object' && gate !== null ? (gate as Record<string, unknown>) : undefined;
  const candidate = gateObject?.['audit'] ?? record['audit'] ?? record;
  const rows =
    typeof candidate === 'object' && candidate !== null
      ? (candidate as Record<string, unknown>)['rows']
      : undefined;
  if (!Array.isArray(rows)) {
    throw new Error(`--gate-policy: ${source} has no gate audit rows`);
  }
  return rows as readonly RawAuditRow[];
}

/**
 * Fit a gate policy from the audit rows in `sourcePath`.
 *
 * `unread` audit rows have no verdict and are dropped by the calibration like
 * unread pairs; the other sides keep the exact meaning they have in the gate.
 */
export function loadGatePolicyFromAudit(
  sourcePath: string,
  options: GatePolicyOptions = {},
): GatePolicy {
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(sourcePath, 'utf-8'));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`--gate-policy: cannot read a JSON report at ${sourcePath}: ${reason}`);
  }
  const rows: GatePolicyRow[] = auditRows(parsed, sourcePath).map((row) => ({
    base: row.base,
    verdict: row.verdict,
    ...(row.side === undefined || row.side === 'unread' ? {} : { side: row.side }),
    positive: row.positive,
  }));
  return calibrateGatePolicy(rows, options);
}
