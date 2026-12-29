// Guards between the dispatch inputs and the jobs they gate.
//
// A workflow_dispatch choice input is the API contract: a board that a job
// accepts but the choice list omits is rejected before any runner starts. The
// two-round job accepts `wdc-block-s` and `wdc-products`, so the choice list
// must expose both and the run step must map each to its dataset flag.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';

const workflowPath = fileURLToPath(
  new URL('../../.github/workflows/rule-distill-arm.yml', import.meta.url),
);
const workflow = readFileSync(workflowPath, 'utf8');

function boardOptions(text: string): string[] {
  const match = /^\s+board:\s*\n(?:.*\n)*?\s+options:\s*\n((?:\s+-\s+'.*'\s*\n)+)/m.exec(text);
  if (match === null) return [];
  return Array.from(match[1]!.matchAll(/-\s+'([^']+)'/g), (entry) => entry[1]!);
}

describe('rule-distill-arm dispatch inputs', () => {
  it('offers every board the two-round job accepts', () => {
    const options = boardOptions(workflow);
    expect(options).toContain('wdc-block-s');
    expect(options).toContain('wdc-products');
  });

  it('knows the same board set at the job condition', () => {
    expect(workflow).toContain("github.event.inputs.board == 'wdc-block-s'");
    expect(workflow).toContain("github.event.inputs.board == 'wdc-products'");
  });

  it('maps the WDC Products board to the Products dataset flag', () => {
    expect(workflow).toContain(
      'if [ "${BLUEPRINT_ROUNDS_BOARD}" = "wdc-products" ]; then DATASET=wdc-products; else DATASET=wdc-block-s; fi',
    );
    expect(workflow).toContain('--blueprint-rounds-dataset="${DATASET}"');
  });
});
