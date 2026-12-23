/**
 * Contract tests for the generated competitor scripts.
 *
 * The bridge's fairness rests on two properties of the generated Python: it
 * runs exactly one scoring call (so the timing is the tool's, not the harness's
 * repeated sweeps) and it returns raw scored pairs (so the operating point is
 * chosen by the same code for every engine). Both are cheap to assert on the
 * generated text and expensive to notice when they regress — the previous
 * version looped over eleven thresholds and returned only the winner's metrics,
 * which hid the score distribution entirely.
 */
import { describe, it, expect } from 'vitest';
import {
  generateSplinkScript,
  generateGoldenMatchScript,
  COMPETITOR_FLOOR,
  SUPPORTED_SPLINK_MAJOR,
  SUPPORTED_GOLDENMATCH_MAJOR,
  SPLINK_SEEDS,
} from '../suites/competitors.js';
import { STANDARD_DATASETS } from '../configs/standard.js';

const dblp = STANDARD_DATASETS[0]!;

describe('SPLINK_SEEDS', () => {
  it('runs three distinct seeds so the mean has a spread to report', () => {
    expect(SPLINK_SEEDS).toEqual([42, 43, 44]);
    expect(new Set(SPLINK_SEEDS).size).toBe(3);
  });
});

describe('generateSplinkScript', () => {
  const script = generateSplinkScript(dblp);

  it('pins the supported major version', () => {
    expect(SUPPORTED_SPLINK_MAJOR).toBe(5);
    expect(script).toContain(`_major != ${SUPPORTED_SPLINK_MAJOR}`);
    expect(script).toContain('raise SystemExit');
  });

  it('registers both inputs with the backend before building the Linker', () => {
    // Splink 5 no longer accepts db_api= in the Linker constructor; inputs are
    // registered first and the Linker receives the resulting frames.
    expect(script).toContain('db_api = DuckDBAPI()');
    expect(script).toContain('db_api.register(left_df');
    expect(script).toContain('db_api.register(right_df');
    expect(script).toContain('splink_dataframe_or_dataframes=[left_sdf, right_sdf]');
    expect(script).not.toContain('db_api=DuckDBAPI(),');
    expect(script).not.toContain('input_table_aliases');
  });

  it('reads predictions with the Splink 5 row accessor', () => {
    expect(script).toContain('predictions.as_record_list()');
    expect(script).not.toContain('as_record_dict');
  });

  it('predicts once at the floor instead of once per threshold', () => {
    expect(script).toContain(`threshold_match_probability=${COMPETITOR_FLOOR}`);
    expect(script.match(/\.predict\(/g)).toHaveLength(1);
    expect(script).not.toContain('for cutoff in');
  });

  it('returns the raw scored pairs', () => {
    expect(script).toContain('"pairs": scored');
    expect(script).toContain('match_probability');
  });

  it('seeds the u-estimation sample so a rerun is reproducible', () => {
    expect(script).toContain('estimate_u_using_random_sampling(1e6, seed=42)');
    expect(generateSplinkScript(dblp, 43)).toContain(
      'estimate_u_using_random_sampling(1e6, seed=43)',
    );
  });

  it('keeps the compared field out of the blocking rules', () => {
    // Splink cannot estimate m/u for a comparison that also blocks; doing so
    // left the weights untrained and the inferred SQL invalid.
    const { primary } = dblp.competitorFields;
    expect(script).not.toContain(`block_on("${primary}")`);
    expect(script).toContain('block_on("bk_prefix")');
  });

  it('loads both sides with the dataset encoding', () => {
    expect(script).toContain(dblp.encoding);
    expect(script).toContain(dblp.leftPath);
    expect(script).toContain(dblp.rightPath!);
  });
});

describe('generateGoldenMatchScript', () => {
  const script = generateGoldenMatchScript(dblp);

  it('pins the supported major version', () => {
    expect(script).toContain(`_major != ${SUPPORTED_GOLDENMATCH_MAJOR}`);
  });

  it('calls dedupe_df exactly once and keeps its scores', () => {
    expect(script.match(/gm\.dedupe_df\(/g)).toHaveLength(1);
    expect(script).toContain('scored_pairs');
    expect(script).toContain('float(pair[2])');
  });

  it('drops same-side pairs, which the linkage ground truth cannot score', () => {
    expect(script).toContain('(left_idx < n_left) == (right_idx < n_left)');
    expect(script).toContain('continue');
  });

  it('returns the raw scored pairs', () => {
    expect(script).toContain('"pairs": scored');
  });
});
