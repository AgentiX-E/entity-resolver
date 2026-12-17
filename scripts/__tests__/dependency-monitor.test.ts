import { describe, it, expect } from 'vitest';
import {
  evaluateMonitor,
  parseAuditReport,
  parseDependabotResponse,
  renderSummaryMarkdown,
} from '../dependency-monitor.js';

const cleanAudit = {
  actions: [],
  advisories: {},
  metadata: {
    vulnerabilities: { info: 0, low: 0, moderate: 0, high: 0, critical: 0 },
    dependencies: 42,
  },
};

describe('parseAuditReport', () => {
  it('parses a clean audit report', () => {
    const audit = parseAuditReport(JSON.stringify(cleanAudit));
    expect(audit.total).toBe(0);
    expect(audit.dependencies).toBe(42);
    expect(audit.advisories).toStrictEqual([]);
  });

  it('extracts advisories and severity counts', () => {
    const audit = parseAuditReport(
      JSON.stringify({
        advisories: {
          '1001': {
            id: 1001,
            module_name: 'left-pad',
            title: 'Prototype pollution',
            severity: 'high',
            vulnerable_versions: '<1.2.3',
            patched_versions: '>=1.2.3',
            url: 'https://example.test/advisory',
          },
        },
        metadata: {
          vulnerabilities: { info: 0, low: 1, moderate: 2, high: 1, critical: 0 },
          dependencies: 7,
        },
      }),
    );
    expect(audit.total).toBe(4);
    expect(audit.advisories).toHaveLength(1);
    expect(audit.advisories[0]).toMatchObject({
      moduleName: 'left-pad',
      severity: 'high',
      vulnerableVersions: '<1.2.3',
      patchedVersions: '>=1.2.3',
    });
  });

  it('throws on non-JSON or non-object output', () => {
    expect(() => parseAuditReport('not json')).toThrow('not valid JSON');
    expect(() => parseAuditReport('[]')).toThrow('not a JSON object');
    expect(() => parseAuditReport('null')).toThrow('not a JSON object');
  });
});

describe('parseDependabotResponse', () => {
  it('maps a successful alert payload', () => {
    const summary = parseDependabotResponse(
      200,
      JSON.stringify([
        {
          number: 12,
          dependency: { package: { name: 'minimist' } },
          security_vulnerability: { severity: 'high', vulnerable_version_range: '<1.2.6' },
          security_advisory: { ghsa_id: 'GHSA-xxxx', severity: 'moderate', vulnerabilities: [] },
        },
      ]),
    );
    expect(summary.available).toBe(true);
    expect(summary.alerts).toStrictEqual([
      {
        number: 12,
        packageName: 'minimist',
        severity: 'high',
        vulnerableRange: '<1.2.6',
        ghsaId: 'GHSA-xxxx',
      },
    ]);
  });

  it('falls back to advisory package/vulnerability fields', () => {
    const summary = parseDependabotResponse(
      200,
      JSON.stringify([
        {
          number: 3,
          security_vulnerability: { package: { name: 'foo' } },
          security_advisory: {
            severity: 'critical',
            vulnerabilities: [{ vulnerable_version_range: '<=1.0.0' }],
          },
        },
      ]),
    );
    expect(summary.alerts[0]).toMatchObject({
      packageName: 'foo',
      severity: 'critical',
      vulnerableRange: '<=1.0.0',
      ghsaId: 'unknown',
    });
  });

  it('reports an unavailable API without inventing zero alerts', () => {
    expect(parseDependabotResponse(403, '{"message":"disabled"}')).toStrictEqual({
      available: false,
      alerts: [],
      reason: 'HTTP 403: {"message":"disabled"}',
    });
    expect(parseDependabotResponse(200, 'not-json').available).toBe(false);
    expect(parseDependabotResponse(200, '{}').available).toBe(false);
  });
});

describe('evaluateMonitor and renderSummaryMarkdown', () => {
  it('does not block on a clean lockfile and readable zero alerts', () => {
    const input = {
      audit: parseAuditReport(JSON.stringify(cleanAudit)),
      dependabot: { available: true, alerts: [] },
    };
    const result = evaluateMonitor(input);
    expect(result).toStrictEqual({
      blocking: false,
      blockingCount: 0,
      openAlerts: 0,
      warnings: [],
    });
    const md = renderSummaryMarkdown(input, result);
    expect(md).toContain('**Clear:**');
    expect(md).toContain('No open alerts.');
  });

  it('blocks on high/critical lockfile advisories', () => {
    const input = {
      audit: parseAuditReport(
        JSON.stringify({
          ...cleanAudit,
          metadata: {
            vulnerabilities: { info: 0, low: 0, moderate: 0, high: 2, critical: 1 },
            dependencies: 5,
          },
        }),
      ),
      dependabot: { available: true, alerts: [] },
    };
    const result = evaluateMonitor(input);
    expect(result.blocking).toBe(true);
    expect(result.blockingCount).toBe(3);
    expect(result.warnings[0]).toContain('3 high/critical');
    expect(renderSummaryMarkdown(input, result)).toContain('**Blocking:**');
  });

  it('reports but never blocks on open Dependabot alerts', () => {
    const input = {
      audit: parseAuditReport(JSON.stringify(cleanAudit)),
      dependabot: {
        available: true,
        alerts: [
          {
            number: 1,
            packageName: 'bar',
            severity: 'high',
            vulnerableRange: '<2.0.0',
            ghsaId: 'GHSA-bar',
          },
        ],
      },
    };
    const result = evaluateMonitor(input);
    expect(result.blocking).toBe(false);
    expect(result.openAlerts).toBe(1);
    expect(result.warnings[0]).toContain('reconcile against the lockfile');
    const md = renderSummaryMarkdown(input, result);
    expect(md).toContain('| 1 | bar | high | <2.0.0 | GHSA-bar |');
  });

  it('records an unavailable Dependabot API as a visibility warning', () => {
    const input = {
      audit: parseAuditReport(JSON.stringify(cleanAudit)),
      dependabot: { available: false, alerts: [], reason: 'HTTP 403: disabled' },
    };
    const result = evaluateMonitor(input);
    expect(result.blocking).toBe(false);
    expect(result.openAlerts).toBe(0);
    expect(result.warnings[0]).toContain('Dependabot alerts not readable');
    expect(renderSummaryMarkdown(input, result)).toContain('Not readable: HTTP 403: disabled');
  });
});
