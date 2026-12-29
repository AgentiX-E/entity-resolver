// Guards between the dispatch inputs and the jobs they gate.
//
// A workflow_dispatch choice input is the API contract: a board that a job
// accepts but the choice list omits is rejected before any runner starts. The
// two-round job accepts the WDC Block small board and the four WDC Products
// boards, so the choice list must expose all of them and the run step must map
// each to its dataset flag.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';

const workflowPath = fileURLToPath(
  new URL('../../.github/workflows/rule-distill-arm.yml', import.meta.url),
);
const workflow = readFileSync(workflowPath, 'utf8');

const ROUNDS_BOARDS = [
  'wdc-block-s',
  'wdc-products',
  'wdc-products-50cc',
  'wdc-products-20cc',
] as const;

function boardOptions(text: string): string[] {
  const match = /^\s+board:\s*\n(?:.*\n)*?\s+options:\s*\n((?:\s+-\s+'.*'\s*\n)+)/m.exec(text);
  if (match === null) return [];
  return Array.from(match[1]!.matchAll(/-\s+'([^']+)'/g), (entry) => entry[1]!);
}

describe('rule-distill-arm dispatch inputs', () => {
  it('offers every board the two-round job accepts', () => {
    const options = boardOptions(workflow);
    for (const board of ROUNDS_BOARDS) expect(options).toContain(board);
  });

  it('knows the same board set at the job condition', () => {
    for (const board of ROUNDS_BOARDS) {
      expect(workflow).toContain(`github.event.inputs.board == '${board}'`);
    }
  });

  it('maps each WDC board to its dataset flag', () => {
    for (const board of ['wdc-products', 'wdc-products-50cc', 'wdc-products-20cc'] as const) {
      expect(workflow).toContain(`${board}) DATASET=${board} ;;`);
    }
    expect(workflow).toContain('*) DATASET=wdc-block-s ;;');
    expect(workflow).toContain('--blueprint-rounds-dataset="${DATASET}"');
  });

  it('exposes the entity-round gate input and forwards it to the arm', () => {
    const gateInput = /^\s+blueprint_rounds_entity_gate:\s*\n(?:.*\n)*?\s+default:\s+'always'/m;
    expect(gateInput.test(workflow)).toBe(true);
    expect(workflow).toContain(
      "BLUEPRINT_ROUNDS_ENTITY_GATE: ${{ github.event.inputs.blueprint_rounds_entity_gate || 'always' }}",
    );
    expect(workflow).toContain(
      '--blueprint-rounds-entity-round-gate="${BLUEPRINT_ROUNDS_ENTITY_GATE}"',
    );
  });
});
