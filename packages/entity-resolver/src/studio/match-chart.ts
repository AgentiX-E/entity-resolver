/**
 * Match Weight Histogram — lightweight visualization component.
 *
 * Renders a CSS-only bar chart showing the distribution of match
 * weights (probability scores) from the pipeline output.
 *
 * Usage: append to any container element.
 *   import { renderMatchChart } from './match-chart.js';
 *   renderMatchChart(container, scoredPairs);
 */

/** Bin edges for the ten histogram buckets covering [0, 1]. */
const BIN_EDGES = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0] as const;

/**
 * Index of the bucket a score belongs to.
 *
 * Scores outside [0, 1] are clamped to the edge buckets so a mis-calibrated
 * pipeline is visible rather than silently dropped; non-finite scores are
 * ignored.
 */
function binIndex(score: number): number | null {
  if (!Number.isFinite(score)) return null;
  const bucketCount = BIN_EDGES.length - 1;
  const last = bucketCount - 1;
  const raw = Math.floor(score * bucketCount);
  if (raw < 0) return 0;
  if (raw > last) return last;
  return raw;
}

export function renderMatchChart(container: HTMLElement, pairs: { score: number }[]): void {
  const counts = new Array<number>(BIN_EDGES.length - 1).fill(0);
  for (const p of pairs) {
    const idx = binIndex(p.score);
    if (idx !== null) counts[idx]!++;
  }

  const maxCount = Math.max(1, ...counts);
  const bars = counts
    .map(
      (c, i) =>
        `<div style="display:flex;align-items:center;margin:4px 0;font-size:12px;font-family:monospace">
          <span style="width:55px;text-align:right;margin-right:8px">${BIN_EDGES[i]!.toFixed(1)}-${BIN_EDGES[i + 1]!.toFixed(1)}</span>
          <div style="flex:1;height:18px;background:#e5e7eb;border-radius:3px;overflow:hidden">
            <div style="height:100%;width:${String(Math.round((c / maxCount) * 100))}%;background:linear-gradient(90deg,#3b82f6,#16a34a);min-width:${String(c > 0 ? 2 : 0)}px;border-radius:3px"></div>
          </div>
          <span style="width:40px;margin-left:6px;color:#6b7280">${String(c)}</span>
        </div>`,
    )
    .join('');

  container.innerHTML = `
    <div style="font-family:system-ui,sans-serif;padding:16px;background:white;border-radius:8px;border:1px solid #e5e7eb">
      <h3 style="font-size:14px;font-weight:600;margin:0 0 12px">Match Weight Distribution</h3>
      ${bars}
      <div style="margin-top:8px;font-size:11px;color:#9ca3af">${String(pairs.length)} pairs · bins: score range → count</div>
    </div>`;
}
