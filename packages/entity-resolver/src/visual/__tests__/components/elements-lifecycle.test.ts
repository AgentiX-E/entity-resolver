// @vitest-environment jsdom
/**
 * Custom element lifecycle and data-binding paths, plus the remaining chart
 * branches (threshold straddling, colour switch, radar fallbacks).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  ErClusterExplorerElement,
  ErEvaluationRadarElement,
  ErHistogramElement,
  ErMuChartElement,
  ErWaterfallElement,
  registerAllElements,
} from '../../components/web/elements.js';
import { renderEvaluationRadarSvg, renderHistogramSvg } from '../../components/web/svg-charts.js';
import { buildHistogramData } from '../../data/api.js';
import type {
  ClusterExplorerData,
  HistogramData,
  MuChartData,
  WaterfallChartData,
} from '../../data/api.js';

const waterfall: WaterfallChartData = {
  recordPair: { idA: 0, idB: 1 },
  priorWeight: 0,
  bars: [
    {
      label: 'name',
      weight: 2,
      cumulative: 2,
      valueA: 'a',
      valueB: 'a',
      comparisonLevel: 'exact_match',
    },
  ],
  totalWeight: 2,
  matchProbability: 0.8,
};

const histogram: HistogramData = {
  bins: [
    { minWeight: -1, maxWeight: 0, count: 2 },
    { minWeight: 1, maxWeight: 2, count: 3 },
  ],
  threshold: 0.5,
  summary: { totalPairs: 5, aboveThreshold: 3, belowThreshold: 2 },
};

const mu: MuChartData = {
  fields: [
    {
      field: 'name',
      levels: [
        { label: 'exact', mProbability: 0.9, uProbability: 0.1, weight: 3.17 },
        { label: 'close', mProbability: 0.3, uProbability: 0.4, weight: -0.42 },
      ],
    },
  ],
  lambda: 0.5,
};

const clusters: ClusterExplorerData = {
  tree: {
    id: 'root',
    label: 'root',
    size: 3,
    cohesion: 0.9,
    children: [
      { id: 'c1', label: 'cluster-1', size: 2, cohesion: 0.8, children: [] },
      { id: 'r2', label: 'record-2', size: 1, cohesion: 0.5, children: [] },
    ],
  },
  totalClusters: 1,
  totalRecords: 3,
  singletonCount: 1,
};

describe('custom element lifecycle', () => {
  beforeEach(() => {
    registerAllElements();
  });

  it('is idempotent when registering twice', () => {
    expect(() => {
      registerAllElements();
    }).not.toThrow();
    expect(customElements.get('er-waterfall')).toBeDefined();
  });

  it('renders the empty state before data arrives', () => {
    const waterfallEl = new ErWaterfallElement();
    document.body.appendChild(waterfallEl);
    expect(waterfallEl.shadowRoot!.textContent).toContain('No waterfall data loaded.');

    const histEl = new ErHistogramElement();
    document.body.appendChild(histEl);
    expect(histEl.shadowRoot!.textContent).toContain('No histogram data loaded.');

    const clusterEl = new ErClusterExplorerElement();
    document.body.appendChild(clusterEl);
    expect(clusterEl.shadowRoot!.textContent).toContain('No cluster data loaded.');

    const muEl = new ErMuChartElement();
    document.body.appendChild(muEl);
    expect(muEl.shadowRoot!.textContent).toContain('No parameter data loaded.');

    const radarEl = new ErEvaluationRadarElement();
    document.body.appendChild(radarEl);
    expect(radarEl.shadowRoot!.textContent).toContain('No evaluation data.');
  });

  it('renders from the data property and re-renders on assignment', () => {
    const el = new ErWaterfallElement();
    document.body.appendChild(el);
    el.data = waterfall;
    expect(el.shadowRoot!.querySelector('svg')).not.toBeNull();
    el.data = null;
    expect(el.shadowRoot!.textContent).toContain('No waterfall data loaded.');
  });

  it('parses the data attribute and survives malformed JSON', () => {
    const el = new ErHistogramElement();
    document.body.appendChild(el);
    el.setAttribute('data', JSON.stringify(histogram));
    expect(el.shadowRoot!.querySelector('svg')).not.toBeNull();
    el.setAttribute('data', '{not json');
    expect(el.shadowRoot!.textContent).toContain('No histogram data loaded.');
    el.setAttribute('data', 'undefined');
    expect(el.shadowRoot!.textContent).toContain('No histogram data loaded.');
  });

  it('re-renders when the theme attribute changes', () => {
    const el = new ErEvaluationRadarElement();
    document.body.appendChild(el);
    el.data = { axes: [{ name: 'Pairwise F1', value: 0.9, maxValue: 1 }] };
    const before = el.shadowRoot!.innerHTML;
    el.setAttribute('theme', 'dark');
    expect(el.shadowRoot!.innerHTML).not.toHaveLength(0);
    expect(el.shadowRoot!.innerHTML.length).toBeGreaterThanOrEqual(before.length);
  });

  it('re-renders cluster and m/u elements on theme changes', () => {
    const clusterEl = new ErClusterExplorerElement();
    document.body.appendChild(clusterEl);
    clusterEl.data = clusters;
    clusterEl.setAttribute('theme', 'dark');
    expect(clusterEl.shadowRoot!.textContent).toContain('Cluster Explorer');

    const muEl = new ErMuChartElement();
    document.body.appendChild(muEl);
    muEl.data = mu;
    muEl.setAttribute('theme', 'dark');
    expect(muEl.shadowRoot!.textContent).toContain('name');
  });

  it('renders the cluster tree with nested indentation', () => {
    const el = new ErClusterExplorerElement();
    document.body.appendChild(el);
    el.data = clusters;
    const text = el.shadowRoot?.textContent ?? '';
    expect(text).toContain('Cluster Explorer');
    expect(text).toContain('1 clusters | 3 records | 1 singletons');
    expect(text).toContain('cluster-1');
  });

  it('shows a placeholder when the cluster tree is empty', () => {
    const el = new ErClusterExplorerElement();
    document.body.appendChild(el);
    el.data = {
      tree: { id: 'root', label: 'root', size: 0, cohesion: 0, children: [] },
      totalClusters: 0,
      totalRecords: 0,
      singletonCount: 0,
    };
    expect(el.shadowRoot!.textContent).toContain('No clusters to display');
  });

  it('renders the radar from its data attribute and exposes it back', () => {
    const el = new ErEvaluationRadarElement();
    document.body.appendChild(el);
    const radar = { axes: [{ name: 'Pairwise F1', value: 0.9, maxValue: 1 }] };
    el.setAttribute('data', JSON.stringify(radar));
    expect(el.shadowRoot!.querySelector('svg')).not.toBeNull();
    expect(el.data).toStrictEqual(radar);
  });

  it('exposes every chart through its data accessor', () => {
    const histEl = new ErHistogramElement();
    histEl.data = histogram;
    expect(histEl.data).toBe(histogram);

    const clusterEl = new ErClusterExplorerElement();
    clusterEl.data = clusters;
    expect(clusterEl.data).toBe(clusters);

    const muEl = new ErMuChartElement();
    muEl.data = mu;
    expect(muEl.data).toBe(mu);

    const waterfallEl = new ErWaterfallElement();
    waterfallEl.data = waterfall;
    expect(waterfallEl.data).toBe(waterfall);
  });

  it('renders the m/u table with one row per level', () => {
    const el = new ErMuChartElement();
    document.body.appendChild(el);
    el.data = mu;
    const text = el.shadowRoot?.textContent ?? '';
    expect(text).toContain('name');
    expect(text).toContain('exact');
    expect(text).toContain('3.17');
  });
});

describe('histogram chart branches', () => {
  it('draws the threshold marker even when no bins exist', () => {
    const svg = renderHistogramSvg({
      bins: [],
      threshold: 0.5,
      summary: { totalPairs: 0, aboveThreshold: 0, belowThreshold: 0 },
    });
    expect(svg.tagName).toBe('svg');
  });

  it('colours bins above the threshold green', () => {
    const svg = renderHistogramSvg(histogram);
    const fills = Array.from(svg.querySelectorAll('rect')).map((r) => r.getAttribute('fill'));
    expect(fills).toContain('#34a853');
    expect(fills).toContain('#1a73e8');
  });
});

describe('radar chart fallbacks', () => {
  it('falls back to zero when the Pairwise F1 axis is missing', () => {
    const svg = renderEvaluationRadarSvg({ axes: [{ name: 'ARI', value: 0.4, maxValue: 1 }] });
    expect(svg.textContent).toContain('0.00');
  });
});

describe('buildHistogramData threshold splitting', () => {
  const result = {
    clusters: new Map(),
    scoredPairs: [
      { leftId: 0, rightId: 1, score: 0.9, probability: 0.9 },
      { leftId: 1, rightId: 2, score: 0.2, probability: 0.2 },
    ],
    singletons: [],
    statistics: {
      totalRecords: 3,
      totalClusters: 0,
      matchedRecords: 0,
      matchRate: 0,
      averageClusterSize: 0,
      maxClusterSize: 0,
      executionTimeMs: 1,
    },
    diagnostics: {
      muParameters: new Map(),
      matchWeightDistribution: [
        { minWeight: -1, maxWeight: 1, count: 10 },
        { minWeight: 3, maxWeight: 3, count: 4 },
      ],
      unlinkableCount: 0,
    },
  };

  it('splits a bin that straddles the threshold', () => {
    // The {-1..1} bin splits evenly at 0; the {3..3} bin is entirely above.
    const data = buildHistogramData(result, 0);
    expect(data.summary.aboveThreshold).toBe(9);
    expect(data.summary.belowThreshold).toBe(5);
  });

  it('derives default bins from score-only pairs', () => {
    const scoreOnly = {
      ...result,
      scoredPairs: [{ leftId: 0, rightId: 1, score: 0.7 }],
      diagnostics: { ...result.diagnostics, matchWeightDistribution: [] },
    };
    const data = buildHistogramData(scoreOnly);
    expect(data.bins.length).toBeGreaterThan(0);
    expect(data.summary.totalPairs).toBe(1);
  });

  it('counts a zero-width bin at the threshold as above', () => {
    // At t=3 the zero-width bin counts as above and everything else as below.
    const data = buildHistogramData(result, 3);
    expect(data.summary.aboveThreshold).toBe(4);
    expect(data.summary.belowThreshold).toBe(10);
  });
});

describe('theme changes on the waterfall and histogram', () => {
  it('re-renders the waterfall when only the theme changes', () => {
    const el = new ErWaterfallElement();
    document.body.appendChild(el);
    el.setAttribute('data', JSON.stringify(waterfall));
    const before = el.shadowRoot!.innerHTML;

    el.setAttribute('theme', 'dark');

    expect(el.shadowRoot!.innerHTML).toBe(before);
  });

  it('re-renders the histogram when only the theme changes', () => {
    const el = new ErHistogramElement();
    document.body.appendChild(el);
    el.setAttribute('data', JSON.stringify(histogram));
    const before = el.shadowRoot!.innerHTML;

    el.setAttribute('theme', 'dark');

    expect(el.shadowRoot!.innerHTML).toBe(before);
  });
});
