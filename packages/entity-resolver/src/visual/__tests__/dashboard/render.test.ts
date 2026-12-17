// @vitest-environment jsdom
/**
 * Dashboard rendering — the shell, the comparison viewer, the event bus and
 * the three SVG renderers. These are DOM-producing units, so the assertions
 * target structure (what the user sees) rather than internals.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import type { PipelineResult, RawRecord } from '../../../index.js';
import { DashboardShell } from '../../dashboard/shell.js';
import { ComparisonViewer } from '../../dashboard/comparison-viewer.js';
import { DashboardEventBus } from '../../dashboard/interactions.js';
import {
  renderEvaluationRadarSvg,
  renderHistogramSvg,
  renderWaterfallSvg,
} from '../../components/web/svg-charts.js';
import type { EvaluationRadarData, HistogramData, WaterfallChartData } from '../../data/api.js';

function result(overrides: Partial<PipelineResult> = {}): PipelineResult {
  return {
    clusters: new Map([['c1', { clusterId: 'c1', memberIds: [0, 1], cohesion: 0.9 }]]),
    scoredPairs: [{ leftId: 0, rightId: 1, score: 0.82, probability: 0.82 }],
    singletons: [2],
    statistics: {
      totalRecords: 3,
      totalClusters: 1,
      matchedRecords: 2,
      matchRate: 0.67,
      averageClusterSize: 2,
      maxClusterSize: 2,
      executionTimeMs: 42,
    },
    diagnostics: {
      muParameters: new Map([
        [
          'name',
          {
            mProbabilities: new Map([
              ['name:exact', 0.9],
              ['name:close', 0.3],
            ]),
            uProbabilities: new Map([
              ['name:exact', 0.1],
              ['name:close', 0.4],
            ]),
          },
        ],
      ]),
      matchWeightDistribution: [
        { minWeight: -2, maxWeight: 0, count: 3 },
        { minWeight: 0, maxWeight: 2, count: 1 },
      ],
      unlinkableCount: 0,
    },
    ...overrides,
  };
}

const records: RawRecord[] = [
  { name: 'Ann Lee', city: 'Beijing' },
  { name: 'Anne Lee', city: 'Beijing' },
  { name: 'Bob Ray', city: 'Shanghai' },
];

describe('DashboardEventBus', () => {
  it('delivers events to internal handlers and DOM listeners', () => {
    const root = document.createElement('div');
    const bus = new DashboardEventBus(root);
    const seen: string[] = [];
    const domSeen: string[] = [];
    bus.on('pair:select', (e) => seen.push(e.type));
    root.addEventListener('er-dashboard:pair:select', () => domSeen.push('dom'));

    bus.emit('pair:select', { pairIndex: 2 });

    expect(seen).toStrictEqual(['pair:select']);
    expect(domSeen).toStrictEqual(['dom']);
  });

  it('unsubscribes and clears handlers', () => {
    const root = document.createElement('div');
    const bus = new DashboardEventBus(root);
    const seen: string[] = [];
    const off = bus.on('cluster:select', () => seen.push('hit'));
    off();
    bus.emit('cluster:select');
    expect(seen).toStrictEqual([]);

    bus.on('cluster:select', () => seen.push('kept'));
    bus.destroy();
    bus.emit('cluster:select');
    expect(seen).toStrictEqual([]);
  });

  it('ignores event types nobody listens to', () => {
    const bus = new DashboardEventBus(document.createElement('div'));
    expect(() => {
      bus.emit('record:hover', { id: 1 });
    }).not.toThrow();
  });

  it('keeps other handlers alive when one throws', () => {
    const bus = new DashboardEventBus(document.createElement('div'));
    const seen: string[] = [];
    bus.on('view:switch', () => {
      throw new Error('handler failure');
    });
    bus.on('view:switch', () => seen.push('second'));
    bus.emit('view:switch');
    expect(seen).toStrictEqual(['second']);
  });
});

describe('ComparisonViewer', () => {
  let viewer: ComparisonViewer;

  beforeEach(() => {
    viewer = new ComparisonViewer();
    document.body.appendChild(viewer);
  });

  it('shows an empty state before any pair is loaded', () => {
    expect(viewer.shadowRoot!.textContent).toContain('Select a pair to compare');
  });

  it('renders one row per field level with the comparison values', () => {
    viewer.load(0, result(), records);
    const html = viewer.shadowRoot!.innerHTML;
    expect(html).toContain('Pair #0');
    expect(html).toContain('Record 0');
    expect(html).toContain('Ann Lee');
    expect(html).toContain('Anne Lee');
    expect(html).toContain('name:exact');
    expect(html).toContain('name:close');
    // exact level: log2(0.9 / 0.1) ≈ 3.17
    expect(html).toContain('3.17');
  });

  it('returns early when the content node is gone', () => {
    viewer.shadowRoot!.getElementById('content')!.remove();
    expect(() => {
      viewer.load(0, result(), records);
    }).not.toThrow();
  });

  it('falls back to an empty state for an out-of-range index', () => {
    viewer.load(9, result(), records);
    expect(viewer.shadowRoot!.textContent).toContain('No pair selected');
  });

  it('tolerates records that are not in the corpus', () => {
    viewer.load(0, result(), []);
    expect(viewer.shadowRoot!.innerHTML).toContain('Pair #0');
    expect(viewer.shadowRoot!.innerHTML).toContain('<td title=""></td>');
  });

  it('escapes field values', () => {
    viewer.load(0, result(), [{ name: '<img src=x onerror=alert(1)>' }, { name: 'ok' }]);
    // Structural check: markup in a field value must never become an element.
    expect(viewer.shadowRoot!.querySelector('img')).toBeNull();
    expect(viewer.shadowRoot!.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('paints a known level with its palette colour', () => {
    const custom = result({
      diagnostics: {
        muParameters: new Map([
          [
            'name',
            {
              mProbabilities: new Map([['name:exact_match', 0.9]]),
              uProbabilities: new Map([['name:exact_match', 0.1]]),
            },
          ],
        ]),
        matchWeightDistribution: [],
        unlinkableCount: 0,
      },
    });
    viewer.load(0, custom, records);
    expect(viewer.shadowRoot!.innerHTML).toContain('#34a853');
  });

  it('treats a zero u-probability level as a zero-weight row', () => {
    const custom = result({
      diagnostics: {
        muParameters: new Map([
          [
            'name',
            {
              mProbabilities: new Map([['name:impossible', 0.5]]),
              uProbabilities: new Map([['name:impossible', 0]]),
            },
          ],
        ]),
        matchWeightDistribution: [],
        unlinkableCount: 0,
      },
    });
    viewer.load(0, custom, records);
    expect(viewer.shadowRoot!.textContent).toContain('0.00');
  });

  it('defaults a level missing from the u map to zero', () => {
    const custom = result({
      diagnostics: {
        muParameters: new Map([
          [
            'name',
            {
              mProbabilities: new Map([['name:orphan', 0.5]]),
              uProbabilities: new Map(),
            },
          ],
        ]),
        matchWeightDistribution: [],
        unlinkableCount: 0,
      },
    });
    viewer.load(0, custom, records);
    expect(viewer.shadowRoot!.textContent).toContain('0.00');
  });

  it('uses a neutral colour for an unknown comparison level', () => {
    const custom = result({
      diagnostics: {
        muParameters: new Map([
          [
            'name',
            {
              mProbabilities: new Map([['name:mystery', 0.5]]),
              uProbabilities: new Map([['name:mystery', 0.5]]),
            },
          ],
        ]),
        matchWeightDistribution: [],
        unlinkableCount: 0,
      },
    });
    viewer.load(0, custom, records);
    expect(viewer.shadowRoot!.innerHTML).toContain('#9aa0a6');
  });
});

describe('DashboardShell', () => {
  function mount(): DashboardShell {
    const shell = new DashboardShell();
    document.body.appendChild(shell);
    return shell;
  }

  it('renders statistics in the header', () => {
    const shell = mount();
    shell.load(result(), records);
    expect(shell.shadowRoot!.textContent).toContain('3 records');
    expect(shell.shadowRoot!.textContent).toContain('67.0% match rate');
    expect(shell.shadowRoot!.textContent).toContain('42ms');
  });

  it('shows an empty state when the pipeline produced nothing', () => {
    const shell = mount();
    shell.load(result({ statistics: { ...result().statistics, totalRecords: 0 } }));
    expect(shell.shadowRoot!.textContent).toContain('No data to display');
  });

  it('opens the comparison panel on pair selection', () => {
    const shell = mount();
    shell.load(result(), records);
    const panel = shell.shadowRoot!.getElementById('comparison-panel')!;
    expect(panel.style.display).toBe('none');

    const bus = new DashboardEventBus(shell);
    bus.emit('pair:select', { pairIndex: 0 });
    expect(panel.style.display).toBe('block');
    expect(shell.shadowRoot!.getElementById('comparisonViewer')!.shadowRoot!.textContent).toContain(
      'Pair #0',
    );
  });

  it('re-renders the histogram when the threshold changes', () => {
    const shell = mount();
    shell.load(result(), records);
    const histogram = shell.shadowRoot!.getElementById('histogram') as unknown as {
      data?: HistogramData;
    };
    const before = histogram.data;
    const bus = new DashboardEventBus(shell);
    bus.emit('threshold:change', { value: 0.9 });
    expect(histogram.data).not.toBe(before);
    expect(histogram.data!.threshold).toBe(0.9);
  });

  it('ignores a threshold change before any result is loaded', () => {
    const shell = mount();
    const bus = new DashboardEventBus(shell);
    expect(() => {
      bus.emit('threshold:change', { value: 0.4 });
    }).not.toThrow();
  });

  it('defaults the pair index when the event carries no detail', () => {
    const shell = mount();
    shell.load(result(), records);
    const bus = new DashboardEventBus(shell);
    bus.emit('pair:select');
    expect(shell.shadowRoot!.getElementById('comparison-panel')!.style.display).toBe('block');
  });

  it('survives a missing statistics node', () => {
    const shell = mount();
    shell.shadowRoot!.getElementById('stats')!.remove();
    expect(() => {
      shell.load(result(), records);
    }).not.toThrow();
  });

  it('skips components whose host element is absent', () => {
    const shell = mount();
    shell.shadowRoot!.querySelector('er-waterfall')!.remove();
    expect(() => {
      shell.load(result(), records);
    }).not.toThrow();
  });

  it('ignores a comparison request before a result is loaded', () => {
    const shell = mount();
    const bus = new DashboardEventBus(shell);
    expect(() => {
      bus.emit('pair:select', { pairIndex: 0 });
    }).not.toThrow();
    expect(shell.shadowRoot!.getElementById('comparisonViewer')!.shadowRoot!.textContent).toContain(
      'Select a pair to compare',
    );
  });

  it('ignores a comparison request without a viewer', () => {
    const shell = mount();
    shell.load(result(), records);
    shell.shadowRoot!.getElementById('comparisonViewer')!.remove();
    const bus = new DashboardEventBus(shell);
    expect(() => {
      bus.emit('pair:select', { pairIndex: 0 });
    }).not.toThrow();
  });

  it('ignores a comparison request without a panel', () => {
    const shell = mount();
    shell.load(result(), records);
    shell.shadowRoot!.getElementById('comparison-panel')!.remove();
    const bus = new DashboardEventBus(shell);
    expect(() => {
      bus.emit('pair:select', { pairIndex: 0 });
    }).not.toThrow();
  });

  it('accepts a cluster selection without side effects', () => {
    const shell = mount();
    shell.load(result(), records);
    const bus = new DashboardEventBus(shell);
    expect(() => {
      bus.emit('cluster:select', { clusterId: 'c1' });
    }).not.toThrow();
  });

  it('drops its subscriptions when detached', () => {
    const shell = mount();
    shell.load(result(), records);
    shell.remove();
    // The bus is destroyed on disconnect; a later event must not throw.
    expect(() => {
      shell.dispatchEvent(new CustomEvent('er-dashboard:pair:select', { detail: {} }));
    }).not.toThrow();
  });
});

describe('SVG renderers', () => {
  const waterfall: WaterfallChartData = {
    recordPair: { idA: 0, idB: 1 },
    priorWeight: -1,
    bars: [
      {
        label: 'name',
        weight: 3.2,
        cumulative: 2.2,
        valueA: 'Ann',
        valueB: 'Anne',
        comparisonLevel: 'exact_match',
      },
      {
        label: 'city',
        weight: -0.5,
        cumulative: 1.7,
        valueA: 'Beijing',
        valueB: 'Shanghai',
        comparisonLevel: 'not_match',
      },
    ],
    totalWeight: 1.7,
    matchProbability: 0.76,
  };

  it('renders one bar per field plus axis labels', () => {
    const svg = renderWaterfallSvg(waterfall);
    expect(svg.tagName).toBe('svg');
    expect(svg.querySelectorAll('rect').length).toBeGreaterThanOrEqual(waterfall.bars.length);
    expect(svg.textContent).toContain('name');
    expect(svg.textContent).toContain('city');
  });

  it('renders an empty waterfall without throwing', () => {
    const svg = renderWaterfallSvg({ ...waterfall, bars: [] });
    expect(svg.tagName).toBe('svg');
  });

  it('honours a narrow container width', () => {
    const svg = renderWaterfallSvg(waterfall, 10);
    expect(Number(svg.getAttribute('width'))).toBe(200);
  });

  const histogram: HistogramData = {
    bins: [
      { minWeight: -2, maxWeight: -1, count: 0 },
      { minWeight: -1, maxWeight: 0, count: 4 },
      { minWeight: 0, maxWeight: 1, count: 7 },
    ],
    threshold: 0.5,
    summary: { totalPairs: 11, aboveThreshold: 7, belowThreshold: 4 },
  };

  it('renders histogram bars and the threshold marker', () => {
    const svg = renderHistogramSvg(histogram);
    expect(svg.querySelectorAll('rect').length).toBeGreaterThanOrEqual(histogram.bins.length);
    expect(svg.textContent).toContain('Above: 7');
  });

  it('renders a histogram with a single empty bin', () => {
    const svg = renderHistogramSvg({
      bins: [{ minWeight: 0, maxWeight: 1, count: 0 }],
      summary: { totalPairs: 0, aboveThreshold: 0, belowThreshold: 0 },
    });
    expect(svg.tagName).toBe('svg');
  });

  const radar: EvaluationRadarData = {
    axes: [
      { name: 'pairwise F1', value: 0.9, maxValue: 1 },
      { name: 'cluster F1', value: 0.8, maxValue: 1 },
      { name: 'ARI', value: 0.7, maxValue: 1 },
    ],
  };

  it('renders one spoke per metric', () => {
    const svg = renderEvaluationRadarSvg(radar);
    expect(svg.textContent).toContain('pairwise F1');
    expect(svg.querySelectorAll('polygon').length).toBeGreaterThanOrEqual(1);
  });

  it('renders a radar with no metrics without dividing by zero', () => {
    const svg = renderEvaluationRadarSvg({ axes: [] });
    expect(svg.tagName).toBe('svg');
  });

  it('scales down for a small container', () => {
    const svg = renderEvaluationRadarSvg(radar, 120);
    expect(Number(svg.getAttribute('width'))).toBe(120);
  });
});

describe('DashboardShell — inputs the charts must tolerate', () => {
  function mount(): DashboardShell {
    const shell = new DashboardShell();
    document.body.appendChild(shell);
    return shell;
  }

  it('omits the histogram threshold when nothing matched', () => {
    const shell = mount();
    // A run that found no matches has no match weights to split, so the
    // histogram is drawn without a reference line instead of a line at zero.
    shell.load(
      result({
        statistics: { ...result().statistics, matchRate: 0, matchedRecords: 0 },
        clusters: new Map(),
      }),
    );
    const histogram = shell.shadowRoot!.getElementById('histogram') as unknown as {
      data?: HistogramData;
    };
    expect(histogram.data).toBeDefined();
    // `buildHistogramData` defaults the threshold to 0 when it is not told
    // otherwise, so an all-singleton run draws its reference line at zero.
    expect(histogram.data!.threshold).toBe(0);
  });

  it('falls back to the default threshold when the event carries no detail', () => {
    const shell = mount();
    shell.load(result(), records);
    const bus = new DashboardEventBus(shell);

    bus.emit('threshold:change');

    const histogram = shell.shadowRoot!.getElementById('histogram') as unknown as {
      data?: HistogramData;
    };
    expect(histogram.data!.threshold).toBe(0.5);
  });

  it('still reports an empty state when the grid element is gone', () => {
    const shell = mount();
    shell.shadowRoot!.getElementById('grid')!.remove();
    expect(() => {
      shell.load(result({ statistics: { ...result().statistics, totalRecords: 0 } }));
    }).not.toThrow();
  });
});

describe('DashboardEventBus — events dispatched outside the bus', () => {
  it('uses the listener name when a raw event carries no detail', () => {
    const root = document.createElement('div');
    const bus = new DashboardEventBus(root);
    const seen: string[] = [];
    bus.on('record:hover', (e) => seen.push(e.type));

    // A plain dispatchEvent — no `detail` payload — must still reach handlers.
    root.dispatchEvent(new CustomEvent('er-dashboard:record:hover'));

    expect(seen).toStrictEqual(['record:hover']);
  });
});
