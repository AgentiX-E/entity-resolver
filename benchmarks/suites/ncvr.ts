/**
 * NCVR 5-party — zero-config pairwise entity-matching board.
 *
 * The North Carolina Voter Registration archive (University of Leipzig,
 * Saeedi et al., CC BY 4.0) is five corrupted copies of one million voter
 * records; `recid` identifies the real person. The board scores a
 * deterministic labelled pair sample prepared by
 * `benchmarks/datasets/ncvr/prepare.py` with the shipped zero-config
 * Fellegi-Sunter stage: no labels drive estimation (EM sees the pairs as an
 * unlabelled candidate set), no tokens, no blocking.
 */
import * as fs from 'node:fs';
import { parseOpenSanctionsPairs, projectOpenSanctionsEntity } from './opensanctions.js';
import {
  cliFlag as flag,
  renderPairwiseMarkdown,
  scorePairwisePairs,
  type BoardBaseline,
  type PairwiseBoardReading,
  type PairwiseInput,
} from './pairwise-board.js';

export const NCVR_ARCHIVE_SHA256 =
  '4cecc0ddba08793befbc448696268bcf8a26e22e7fd7ff20a3cba327d9e1fd6c';

/** Reference rows from public NCVR benchmark reporting. */
export const NCVR_PUBLISHED_BASELINES: readonly BoardBaseline[] = [];

export type NcvrBoardReading = PairwiseBoardReading;

/** Score a prepared NCVR pair sample with the shipped zero-config FS pipeline. */
export async function scoreNcvrPairs(
  pairs: readonly PairwiseInput[],
  options: { readonly randomPairs?: number; readonly seed?: number } = {},
): Promise<NcvrBoardReading> {
  return scorePairwisePairs(pairs, options);
}

/** Render the NCVR board report as Markdown. */
export function renderNcvrMarkdown(
  reading: NcvrBoardReading & { readonly sample: string },
): string {
  return renderPairwiseMarkdown(
    'NCVR 5-party',
    reading,
    NCVR_PUBLISHED_BASELINES,
    'Published NCVR baseline',
  );
}

async function main(): Promise<void> {
  const dataPath = flag('data');
  if (dataPath === undefined) throw new Error('--data=<pairs.jsonl> is required');
  const pairs = parseOpenSanctionsPairs(fs.readFileSync(dataPath, 'utf8'));
  if (pairs.length === 0) throw new Error(`no labelled pairs in ${dataPath}`);
  const inputs: PairwiseInput[] = pairs.map((pair) => ({
    left: projectOpenSanctionsEntity(pair.left),
    right: projectOpenSanctionsEntity(pair.right),
    positive: pair.judgement === 'positive',
  }));
  const reading = await scoreNcvrPairs(inputs, {
    randomPairs: flag('random-pairs') === undefined ? undefined : Number(flag('random-pairs')),
  });
  const sample = flag('sample') ?? `${pairs.length} pairs`;
  const report = { ...reading, sample };
  const out = flag('out');
  const markdown = renderNcvrMarkdown(report);
  if (out !== undefined) {
    fs.writeFileSync(`${out}.json`, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    fs.writeFileSync(`${out}.md`, markdown, 'utf8');
  }
  console.log(markdown);
}

if (process.argv[1]?.endsWith('ncvr.ts')) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
