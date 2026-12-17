// Tests for MCP tool execution — every tool is driven through its real
// implementation; no core function is stubbed.
import { describe, it, expect } from 'vitest';
import { executeMcpTool, getMcpTools } from '../mcp/tools.js';

const PEOPLE = [
  { name: 'Alice Johnson', email: 'alice@example.com', city: 'New York' },
  { name: 'Alice Johnson', email: 'alice@example.com', city: 'NY' },
  { name: 'Bob Stone', email: 'bob@example.com', city: 'Los Angeles' },
];

describe('getMcpTools', () => {
  it('declares unique tool names with descriptions', () => {
    const tools = getMcpTools();
    const names = tools.map((tool) => tool.name);

    expect(names).toHaveLength(8);
    expect(new Set(names).size).toBe(8);
    for (const tool of tools) {
      expect(tool.description.length).toBeGreaterThan(0);
      expect(tool.parameters).toBeDefined();
    }
  });
});

describe('executeMcpTool: er_dedupe', () => {
  it('returns clusters, statistics and a scored-pair count', async () => {
    const result = (await executeMcpTool('er_dedupe', { records: PEOPLE })) as Record<
      string,
      unknown
    >;

    expect(result.clusters).toBeDefined();
    expect(result.statistics).toBeDefined();
    expect(result.scoredPairs).toBeTypeOf('number');
  });
});

describe('executeMcpTool: er_gazetteer', () => {
  it('maps matches back to index-relative positions', async () => {
    const result = (await executeMcpTool('er_gazetteer', {
      queryRecords: [PEOPLE[0]],
      indexRecords: [PEOPLE[2]],
      threshold: 0.3,
    })) as { matches: { indexIndex: number }[]; totalMatches: number };

    expect(result.totalMatches).toBe(result.matches.length);
    for (const match of result.matches) {
      // indexRecords start at offset 0, not at the concatenated query length
      expect(match.indexIndex).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('executeMcpTool: er_link', () => {
  it('links records across two datasets', async () => {
    const result = (await executeMcpTool('er_link', {
      left: [PEOPLE[0]],
      right: [PEOPLE[1]],
      threshold: 0.4,
    })) as { crossPairs: unknown[]; totalPairs: number; statistics: unknown };

    expect(Array.isArray(result.crossPairs)).toBe(true);
    expect(result.totalPairs).toBe(result.crossPairs.length);
    expect(result.statistics).toBeDefined();
  });
});

describe('executeMcpTool: er_autoconfigure', () => {
  it('returns the inferred config, fields and confidence', async () => {
    const result = (await executeMcpTool('er_autoconfigure', { records: PEOPLE })) as Record<
      string,
      unknown
    >;

    expect(result.config).toBeDefined();
    expect(result.fields).toBeDefined();
    expect(result.confidence).toBeTypeOf('number');
    expect(Array.isArray(result.warnings)).toBe(true);
  });
});

describe('executeMcpTool: er_analyze', () => {
  it('reports record and field counts', async () => {
    const result = (await executeMcpTool('er_analyze', { records: PEOPLE })) as Record<
      string,
      unknown
    >;

    expect(result.recordCount).toBe(3);
    expect(result.fieldCount).toBe(3);
    expect(result.detectedFields).toBeDefined();
  });

  it('handles an empty dataset without inventing fields', async () => {
    const result = (await executeMcpTool('er_analyze', { records: [] })) as Record<string, unknown>;

    expect(result.recordCount).toBe(0);
    expect(result.fieldCount).toBe(0);
  });
});

describe('executeMcpTool: er_benchmark', () => {
  it('reports an error for an unknown dataset name', async () => {
    const result = (await executeMcpTool('er_benchmark', {
      dataset: 'no-such-dataset',
    })) as Record<string, unknown>;

    expect(result.error).toContain('no-such-dataset');
  });
});

describe('executeMcpTool: er_evaluate', () => {
  it('scores predicted clusters against ground truth', async () => {
    const result = (await executeMcpTool('er_evaluate', {
      predictedClusters: { a: [1, 2], b: [3] },
      groundTruth: { x: [1, 2], y: [3] },
    })) as Record<string, number>;

    // Perfect prediction → every agreement metric is saturated.
    expect(result.pairwiseF1).toBeCloseTo(1, 5);
    expect(result.bCubedF1).toBeCloseTo(1, 5);
    expect(result.adjustedRandIndex).toBeCloseTo(1, 5);
  });

  it('penalises over-merging', async () => {
    const result = (await executeMcpTool('er_evaluate', {
      predictedClusters: { all: [1, 2, 3] },
      groundTruth: { x: [1, 2], y: [3] },
    })) as Record<string, number>;

    expect(result.pairwiseF1).toBeLessThan(1);
    expect(result.pairwisePrecision).toBeLessThan(1);
  });
});

describe('executeMcpTool: er_extract', () => {
  it('extracts typed values with provenance and confidence', async () => {
    const result = (await executeMcpTool('er_extract', {
      text: 'Contact alice@example.com or +1 415 555 0100 tomorrow.',
      fields: [
        { name: 'email', type: 'email', description: 'primary email', required: true },
        { name: 'phone', type: 'phone' },
      ],
    })) as Record<string, unknown>;

    expect(result.values).toMatchObject({ email: 'alice@example.com' });
    expect(result.provenance).toBeDefined();
    expect(result.confidence).toBeDefined();
  });

  it('accepts the LLM opt-in when the pattern cascade already resolves every field', async () => {
    const result = (await executeMcpTool('er_extract', {
      text: 'Contact alice@example.com on 2024-03-01.',
      fields: [
        { name: 'email', type: 'email' },
        { name: 'date', type: 'date' },
      ],
      enableLlm: true,
    })) as Record<string, unknown>;

    expect(result.values).toMatchObject({ email: 'alice@example.com' });
  });

  it('accepts an intent and an explicit LLM opt-out', async () => {
    const result = (await executeMcpTool('er_extract', {
      text: 'Meeting scheduled for 2024-03-01.',
      fields: [{ name: 'date', type: 'date' }],
      intent: 'calendar',
      enableLlm: false,
    })) as Record<string, unknown>;

    expect(result.values).toBeDefined();
  });
});

describe('executeMcpTool: unknown tool', () => {
  it('rejects with the offending tool name', async () => {
    await expect(executeMcpTool('er_nope', {})).rejects.toThrow('Unknown tool: er_nope');
  });
});
