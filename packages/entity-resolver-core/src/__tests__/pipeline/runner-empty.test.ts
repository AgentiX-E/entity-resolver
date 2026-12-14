/**
 * Degenerate inputs for `runPipeline`: an empty batch on both backends, and the
 * re-ranking defaults a caller gets when it only supplies a key.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import type { ISqlBackend, SqlRow } from '../../interfaces/ISqlBackend.js';
import { runPipeline } from '../../pipeline/runner.js';
import type { PipelineConfig } from '../../index.js';

const config: PipelineConfig = {
  blocking: { passes: [{ fields: ['name'], transforms: ['lowercase'] }] },
  comparisons: [
    {
      field: 'name',
      scorerName: 'jaro_winkler',
      levels: [
        { label: 'exact', threshold: 0.95 },
        { label: 'close', threshold: 0.8 },
      ],
    },
  ],
  matchThreshold: 0.5,
};

/** Backend that answers every query with nothing. */
const emptyBackend: ISqlBackend = {
  query: (): Promise<SqlRow[]> => Promise.resolve([]),
  createTempTable: (): Promise<void> => Promise.resolve(),
  streamToTable: (): Promise<void> => Promise.resolve(),
  rowCount: (): Promise<number> => Promise.resolve(0),
  dropTempTable: (): Promise<void> => Promise.resolve(),
  exec: (): Promise<void> => Promise.resolve(),
  close: (): Promise<void> => Promise.resolve(),
  createFunction: (): Promise<void> => Promise.resolve(),
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('runPipeline — empty batch', () => {
  it('rejects an empty batch on the in-memory path', async () => {
    await expect(runPipeline([], config)).rejects.toThrow(/non-empty array/);
  });

  it('reports a zero rate for an empty batch on the pushdown path', async () => {
    // The pushdown branch runs before validation, so this is the one path that
    // has to cope with an empty batch.
    const result = await runPipeline([], config, { sqlBackend: emptyBackend });
    expect(result.statistics.totalRecords).toBe(0);
    expect(result.statistics.matchRate).toBe(0);
    expect(result.diagnostics.unlinkableCount).toBe(0);
  });
});

describe('runPipeline — gate defaults', () => {
  it('applies its own boundary and budget when the caller only passes a key', async () => {
    const fetchStub = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: '{"score":0.61,"reasoning":"same person"}' } }],
            usage: { prompt_tokens: 9, completion_tokens: 3 },
          }),
          { status: 200 },
        ),
      ),
    );
    vi.stubGlobal('fetch', fetchStub);

    const onePair = [{ name: 'ann lee' }, { name: 'ann lee' }];
    const result = await runPipeline(onePair, {
      ...config,
      // No boundary, no pairs-per-run, no token ceiling: every default applies.
      boundaryGate: { apiKey: 'test-key', model: 'stub', apiBaseUrl: 'https://llm.invalid/v1' },
    });

    // One pair, one request — the boundary is the single pair nearest the
    // threshold, and the default budget is large enough to read it.
    expect(fetchStub).toHaveBeenCalledTimes(1);
    expect(result.boundaryGate?.evaluated).toBe(1);
    expect(result.boundaryGate?.accepted).toBe(1);
    // A confirmation keeps the calibrated score; 0.61 is only the model's.
    expect(result.scoredPairs).toHaveLength(1);
    expect(result.scoredPairs[0]?.probability).not.toBe(0.61);
  });
});
