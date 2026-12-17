/**
 * Dependency monitor — keeps both vulnerability auditors honest on a schedule.
 *
 * Two sources answer "is the dependency graph vulnerable?" from different
 * advisory databases (see docs/guide/security.md):
 *   1. `pnpm audit --json` reads the lockfile CI actually installs.
 *   2. GitHub Dependabot alerts read GitHub's advisory database against the
 *      default-branch dependency graph.
 *
 * Policy (matching the written security guidance):
 *   - A high/critical advisory in the lockfile audit blocks (exit 1), because
 *     the lockfile is the graph the build uses.
 *   - Open Dependabot alerts are reported in the run summary and as workflow
 *     warnings, never as a build gate: alert state lags branch analysis and
 *     can be stale against a lockfile that already moved.
 *   - A missing/disabled Dependabot API is recorded honestly, not treated as
 *     "zero alerts" or as a failed build.
 *
 * Usage: node --import tsx scripts/dependency-monitor.ts
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

export type Severity = 'info' | 'low' | 'moderate' | 'high' | 'critical';

export interface SeverityCounts {
  info: number;
  low: number;
  moderate: number;
  high: number;
  critical: number;
}

export interface AuditAdvisory {
  readonly id: number | string;
  readonly moduleName: string;
  readonly title: string;
  readonly severity: string;
  readonly vulnerableVersions?: string;
  readonly patchedVersions?: string;
  readonly url?: string;
}

export interface AuditSummary {
  readonly counts: SeverityCounts;
  readonly total: number;
  readonly advisories: readonly AuditAdvisory[];
  readonly dependencies: number;
}

export interface DependabotAlert {
  readonly number: number;
  readonly packageName: string;
  readonly severity: string;
  readonly vulnerableRange: string;
  readonly ghsaId: string;
}

export interface DependabotSummary {
  readonly available: boolean;
  readonly alerts: readonly DependabotAlert[];
  readonly reason?: string;
}

export interface MonitorInput {
  readonly audit: AuditSummary;
  readonly dependabot: DependabotSummary;
}

export interface MonitorResult {
  /** True when the lockfile audit has high or critical advisories. */
  readonly blocking: boolean;
  /** High/critical count in the lockfile audit, the build gate. */
  readonly blockingCount: number;
  /** Open Dependabot alerts (reported, never gating). */
  readonly openAlerts: number;
  readonly warnings: readonly string[];
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

const EMPTY_COUNTS: SeverityCounts = {
  info: 0,
  low: 0,
  moderate: 0,
  high: 0,
  critical: 0,
};

function numberOrZero(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function readCounts(raw: unknown): SeverityCounts {
  if (typeof raw !== 'object' || raw === null) return { ...EMPTY_COUNTS };
  const record = raw as Record<string, unknown>;
  return {
    info: numberOrZero(record['info']),
    low: numberOrZero(record['low']),
    moderate: numberOrZero(record['moderate']),
    high: numberOrZero(record['high']),
    critical: numberOrZero(record['critical']),
  };
}

/**
 * Parse the JSON emitted by `pnpm audit --json`.
 *
 * Throws when the payload is not a JSON object, so a crashed audit can never
 * be mistaken for "zero vulnerabilities".
 */
export function parseAuditReport(jsonText: string): AuditSummary {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText) as unknown;
  } catch (error) {
    throw new Error(`Audit output is not valid JSON: ${String(error)}`);
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Audit output is not a JSON object');
  }
  const root = parsed as Record<string, unknown>;
  const metadata = (root['metadata'] ?? {}) as Record<string, unknown>;
  const counts = readCounts(metadata['vulnerabilities']);
  const advisoriesRaw = root['advisories'];
  const advisories: AuditAdvisory[] = [];
  if (
    typeof advisoriesRaw === 'object' &&
    advisoriesRaw !== null &&
    !Array.isArray(advisoriesRaw)
  ) {
    for (const [key, value] of Object.entries(advisoriesRaw as Record<string, unknown>)) {
      if (typeof value !== 'object' || value === null) continue;
      const entry = value as Record<string, unknown>;
      const advisory: AuditAdvisory = {
        id: typeof entry['id'] === 'number' || typeof entry['id'] === 'string' ? entry['id'] : key,
        moduleName: typeof entry['module_name'] === 'string' ? entry['module_name'] : key,
        title: typeof entry['title'] === 'string' ? entry['title'] : 'unknown advisory',
        severity: typeof entry['severity'] === 'string' ? entry['severity'] : 'unknown',
        ...(typeof entry['vulnerable_versions'] === 'string'
          ? { vulnerableVersions: entry['vulnerable_versions'] }
          : {}),
        ...(typeof entry['patched_versions'] === 'string'
          ? { patchedVersions: entry['patched_versions'] }
          : {}),
        ...(typeof entry['url'] === 'string' ? { url: entry['url'] } : {}),
      };
      advisories.push(advisory);
    }
  }
  const total = counts.info + counts.low + counts.moderate + counts.high + counts.critical;
  return {
    counts,
    total,
    advisories,
    dependencies: numberOrZero(metadata['dependencies']),
  };
}

/**
 * Turn a Dependabot alerts API response into a summary.
 *
 * Non-2xx responses become `{ available: false, reason }`: Dependabot alerts
 * may be disabled or the token may not have security-events access. That is a
 * monitoring-visibility gap, not a vulnerability finding.
 */
export function parseDependabotResponse(status: number, bodyText: string): DependabotSummary {
  if (status < 200 || status >= 300) {
    return {
      available: false,
      alerts: [],
      reason: `HTTP ${status}: ${bodyText.slice(0, 200).trim()}`,
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(bodyText) as unknown;
  } catch {
    return { available: false, alerts: [], reason: 'response was not valid JSON' };
  }
  if (!Array.isArray(parsed)) {
    return { available: false, alerts: [], reason: 'response was not an array' };
  }
  const alerts: DependabotAlert[] = [];
  for (const item of parsed) {
    if (typeof item !== 'object' || item === null) continue;
    const record = item as Record<string, unknown>;
    const advisory = asRecord(record['security_advisory']);
    const securityVulnerability = asRecord(record['security_vulnerability']);
    const vulnerability = asRecord(
      Array.isArray(advisory['vulnerabilities']) ? advisory['vulnerabilities'][0] : undefined,
    );
    const dependency = asRecord(record['dependency']);
    const pkg = asRecord(dependency['package']);
    const svPkg = asRecord(securityVulnerability['package']);
    const packageName =
      typeof pkg['name'] === 'string'
        ? pkg['name']
        : typeof svPkg['name'] === 'string'
          ? svPkg['name']
          : 'unknown';
    const vulnerableRange =
      typeof securityVulnerability['vulnerable_version_range'] === 'string'
        ? securityVulnerability['vulnerable_version_range']
        : typeof vulnerability['vulnerable_version_range'] === 'string'
          ? vulnerability['vulnerable_version_range']
          : 'unknown';
    const severity =
      typeof securityVulnerability['severity'] === 'string'
        ? securityVulnerability['severity']
        : typeof advisory['severity'] === 'string'
          ? advisory['severity']
          : 'unknown';
    alerts.push({
      number: numberOrZero(record['number']),
      packageName,
      severity,
      vulnerableRange,
      ghsaId: typeof advisory['ghsa_id'] === 'string' ? advisory['ghsa_id'] : 'unknown',
    });
  }
  return { available: true, alerts };
}

/** Evaluate the monitor policy over both auditor reports. */
export function evaluateMonitor(input: MonitorInput): MonitorResult {
  const blockingCount = input.audit.counts.high + input.audit.counts.critical;
  const warnings: string[] = [];
  if (blockingCount > 0) {
    warnings.push(
      `Lockfile audit has ${blockingCount} high/critical advisor${blockingCount === 1 ? 'y' : 'ies'}: release blocker`,
    );
  }
  if (input.dependabot.available) {
    const severeAlerts = input.dependabot.alerts.filter(
      (alert) => alert.severity === 'high' || alert.severity === 'critical',
    ).length;
    if (severeAlerts > 0) {
      warnings.push(
        `GitHub reports ${severeAlerts} open high/critical Dependabot alert${severeAlerts === 1 ? '' : 's'}; reconcile against the lockfile before changing pins`,
      );
    }
  } else {
    warnings.push(
      `Dependabot alerts not readable (${input.dependabot.reason ?? 'unknown reason'}); lockfile audit is the active signal`,
    );
  }
  return {
    blocking: blockingCount > 0,
    blockingCount,
    openAlerts: input.dependabot.available ? input.dependabot.alerts.length : 0,
    warnings,
  };
}

function severityTable(counts: SeverityCounts): string {
  return [
    '| Severity | Count |',
    '|----------|-------|',
    `| critical | ${counts.critical} |`,
    `| high | ${counts.high} |`,
    `| moderate | ${counts.moderate} |`,
    `| low | ${counts.low} |`,
    `| info | ${counts.info} |`,
  ].join('\n');
}

/** Render the markdown report written to `GITHUB_STEP_SUMMARY`. */
export function renderSummaryMarkdown(input: MonitorInput, result: MonitorResult): string {
  const lines: string[] = [];
  lines.push('## Dependency monitor');
  lines.push('');
  lines.push(`Lockfile dependencies audited: ${input.audit.dependencies}`);
  lines.push('');
  lines.push('### Lockfile audit (`pnpm audit`)');
  lines.push('');
  lines.push(severityTable(input.audit.counts));
  lines.push('');
  if (input.audit.advisories.length > 0) {
    lines.push('| Package | Severity | Title | Vulnerable | Patched |');
    lines.push('|---------|----------|-------|------------|---------|');
    for (const advisory of input.audit.advisories) {
      lines.push(
        `| ${advisory.moduleName} | ${advisory.severity} | ${advisory.title} | ${advisory.vulnerableVersions ?? '—'} | ${advisory.patchedVersions ?? '—'} |`,
      );
    }
    lines.push('');
  }
  lines.push('### GitHub Dependabot alerts');
  lines.push('');
  if (!input.dependabot.available) {
    lines.push(`Not readable: ${input.dependabot.reason ?? 'unknown reason'}`);
    lines.push('');
  } else if (input.dependabot.alerts.length === 0) {
    lines.push('No open alerts.');
    lines.push('');
  } else {
    lines.push('| # | Package | Severity | Vulnerable range | Advisory |');
    lines.push('|---|---------|----------|------------------|----------|');
    for (const alert of input.dependabot.alerts) {
      lines.push(
        `| ${alert.number} | ${alert.packageName} | ${alert.severity} | ${alert.vulnerableRange} | ${alert.ghsaId} |`,
      );
    }
    lines.push('');
  }
  lines.push('### Policy');
  lines.push('');
  lines.push(
    result.blocking
      ? `**Blocking:** ${result.blockingCount} high/critical advisor${result.blockingCount === 1 ? 'y' : 'ies'} in the lockfile audit.`
      : '**Clear:** no high/critical advisories in the lockfile audit.',
  );
  lines.push(
    'Open Dependabot alerts are reported for reconciliation and never gate the build (alert state can lag the branch graph).',
  );
  lines.push('');
  if (result.warnings.length > 0) {
    lines.push('### Warnings');
    lines.push('');
    for (const warning of result.warnings) lines.push(`- ${warning}`);
    lines.push('');
  }
  return lines.join('\n');
}

function runPnpmAudit(): AuditSummary {
  const result = spawnSync('pnpm', ['audit', '--json', '--audit-level=high'], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  const stdout = result.stdout ?? '';
  if (stdout.trim().length === 0) {
    throw new Error(
      `pnpm audit produced no JSON output (status ${String(result.status)}): ${(result.stderr ?? '').slice(0, 400)}`,
    );
  }
  return parseAuditReport(stdout);
}

async function fetchDependabotAlerts(): Promise<DependabotSummary> {
  const repository = process.env['GITHUB_REPOSITORY'];
  if (!repository) {
    return { available: false, alerts: [], reason: 'GITHUB_REPOSITORY is not set' };
  }
  const token = process.env['GITHUB_TOKEN'];
  if (!token) {
    return { available: false, alerts: [], reason: 'GITHUB_TOKEN is not set' };
  }
  const url = `https://api.github.com/repos/${repository}/dependabot/alerts?state=open&per_page=100`;
  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'entity-resolver-dependency-monitor',
      },
    });
    return parseDependabotResponse(response.status, await response.text());
  } catch (error) {
    return {
      available: false,
      alerts: [],
      reason: `request failed: ${String(error)}`,
    };
  }
}

async function main(): Promise<number> {
  let audit: AuditSummary;
  try {
    audit = runPnpmAudit();
  } catch (error) {
    console.error(`Dependency monitor failed to audit the lockfile: ${String(error)}`);
    return 1;
  }
  const dependabot = await fetchDependabotAlerts();
  const input: MonitorInput = { audit, dependabot };
  const result = evaluateMonitor(input);
  const markdown = renderSummaryMarkdown(input, result);

  console.log(markdown);
  for (const warning of result.warnings) {
    console.log(`::warning::${warning}`);
  }
  const summaryPath = process.env['GITHUB_STEP_SUMMARY'];
  if (summaryPath) {
    appendFileSync(summaryPath, `${markdown}\n`);
  }
  return result.blocking ? 1 : 0;
}

// Run the CLI only when this module is executed directly (tests import it).
if (process.argv[1] && process.argv[1].endsWith('dependency-monitor.ts')) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      console.error(`Dependency monitor crashed: ${String(error)}`);
      process.exitCode = 1;
    },
  );
}
