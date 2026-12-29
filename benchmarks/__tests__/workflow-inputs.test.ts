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
  'wdc-products-multi',
  'wdc-products-80cc-unseen',
  'wdc-products-80cc-halfseen',
  'wdc-products-50cc-halfseen',
  'wdc-products-20cc-halfseen',
  'wdc-products-50cc-unseen',
  'wdc-products-20cc-unseen',
  'wdc-block-m',
  'billiger-de',
  'billiger-de-20cc',
  'billiger-de-50cc',
  'billiger-de-unseen',
  'billiger-de-en-unseen',
  'billiger-de-valid',
  'billiger-de-cross-deen',
  'billiger-de-cross-ende',
  'billiger-de-cross-enen',
  'billiger-de-cross-random',
] as const;

function boardOptions(text: string): string[] {
  const match = /^\s+board:\s*\n(?:.*\n)*?\s+options:\s*\n((?:\s+-\s+'.*'\s*\n)+)/m.exec(text);
  if (match === null) return [];
  return Array.from(match[1]!.matchAll(/-\s+'([^']+)'/g), (entry) => entry[1]!);
}

/** Top-level `workflow_dispatch` input names (six-space indented keys). */
function dispatchInputs(text: string): string[] {
  const block = /^\s{2}workflow_dispatch:\s*\n\s{4}inputs:\s*\n((?:.*\n)*?)\S/m.exec(text);
  if (block === null) return [];
  return Array.from(block[1]!.matchAll(/^\s{6}([a-z_]+):\s*$/gm), (entry) => entry[1]!);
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
    for (const board of [
      'wdc-products',
      'wdc-products-50cc',
      'wdc-products-20cc',
      'wdc-products-multi',
      'wdc-products-80cc-unseen',
      'wdc-products-80cc-halfseen',
      'wdc-products-50cc-halfseen',
      'wdc-products-20cc-halfseen',
      'wdc-products-50cc-unseen',
      'wdc-products-20cc-unseen',
      'wdc-block-m',
      'billiger-de',
      'billiger-de-20cc',
      'billiger-de-50cc',
      'billiger-de-unseen',
      'billiger-de-en-unseen',
      'billiger-de-valid',
      'billiger-de-cross-deen',
      'billiger-de-cross-ende',
      'billiger-de-cross-enen',
      'billiger-de-cross-random',
    ] as const) {
      expect(workflow).toContain(`${board}) DATASET=${board} ;;`);
    }
    expect(workflow).toContain('*) DATASET=wdc-block-s ;;');
    expect(workflow).toContain('--blueprint-rounds-dataset="${DATASET}"');
  });

  it('downloads the WDC Block medium tables only for that board', () => {
    // The medium archive is 39 MB and not checked in, so the runner fetches it
    // behind a board guard instead of paying the download on every dispatch.
    expect(workflow).toContain("if: github.event.inputs.board == 'wdc-block-m'");
    expect(workflow).toContain('python3 benchmarks/datasets/wdc-block-m/prepare.py');
    expect(workflow).toContain(
      'if [ "${BLUEPRINT_ROUNDS_BOARD}" = "wdc-block-m" ]; then EXTRA+=(--blueprint-rounds-include-labelled-records=1); fi',
    );
  });

  it('downloads the Billiger.de split only for the Billiger boards', () => {
    expect(workflow).toContain(
      "if: github.event.inputs.board == 'billiger-de' || github.event.inputs.board == 'billiger-de-20cc' || github.event.inputs.board == 'billiger-de-50cc' || github.event.inputs.board == 'billiger-de-unseen' || github.event.inputs.board == 'billiger-de-en-unseen' || github.event.inputs.board == 'billiger-de-valid' || github.event.inputs.board == 'billiger-de-cross-deen' || github.event.inputs.board == 'billiger-de-cross-ende' || github.event.inputs.board == 'billiger-de-cross-enen' || github.event.inputs.board == 'billiger-de-cross-random'",
    );
    expect(workflow).toContain('python3 benchmarks/datasets/billiger-de/prepare.py "${SPLIT}"');
    expect(workflow).toContain('billiger-de-20cc) SPLIT=20cc050un ;;');
    expect(workflow).toContain('billiger-de-50cc) SPLIT=50cc050un ;;');
    expect(workflow).toContain('billiger-de-unseen) SPLIT=80cc100un ;;');
    expect(workflow).toContain('billiger-de-en-unseen) SPLIT=en-80cc100un ;;');
    expect(workflow).toContain('billiger-de-valid) SPLIT=valid-80cc000un ;;');
    expect(workflow).toContain('billiger-de-cross-deen) SPLIT=cross-de-en ;;');
    expect(workflow).toContain('billiger-de-cross-ende) SPLIT=cross-en-de ;;');
    expect(workflow).toContain('billiger-de-cross-enen) SPLIT=cross-en-en ;;');
    expect(workflow).toContain('billiger-de-cross-random) SPLIT=cross-random ;;');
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

  it('offers the per-pair protocol as variants of the same job', () => {
    // The dispatch limit is 25 inputs, so the protocol rides the variant
    // choice instead of adding three new inputs: the variant sets PROTOCOL
    // and PAIRWISE_STYLE, and the run step forwards both flags.
    for (const variant of [
      'pairwise-similarity',
      'pairwise-conflict',
      'pairwise-anchored',
      'pairwise-rule-guided',
      'pairwise-rule-card',
      'pairwise-rule-guided-swap',
      'pairwise-rule-guided-think',
      'pairwise-anchored-frozen',
      'pairwise-rule-guided-crosslingual',
      'pairwise-rule-guided-swap-xling',
      'pairwise-rule-guided-escalate',
      'pairwise-rule-guided-swap-escalate',
    ]) {
      expect(workflow).toContain(`- '${variant}'`);
      expect(workflow).toContain(`${variant}) PROMPT_STYLE=plain`);
    }
    expect(workflow).toContain('PROTOCOL=two-round');
    expect(workflow).toContain('--blueprint-rounds-protocol="${PROTOCOL}"');
    expect(workflow).toContain('--blueprint-rounds-pairwise-prompt-style="${PAIRWISE_STYLE}"');
    expect(workflow).toContain(
      'pairwise-rule-guided-swap) PROMPT_STYLE=plain; CODE_HINTS=1; VALUE_CHARS=80; PROTOCOL=pairwise; PAIRWISE_STYLE=rule-guided; PAIRWISE_BIDIRECTIONAL=1 ;;',
    );
    expect(workflow).toContain(
      'pairwise-rule-guided-think) PROMPT_STYLE=plain; CODE_HINTS=1; VALUE_CHARS=80; PROTOCOL=pairwise; PAIRWISE_STYLE=rule-guided; PAIRWISE_THINKING=enabled; DECISION_MAX_TOKENS=4000 ;;',
    );
    expect(workflow).toContain(
      'if [ "${PAIRWISE_BIDIRECTIONAL}" = "1" ]; then EXTRA+=(--blueprint-rounds-pairwise-bidirectional=1); fi',
    );
    expect(workflow).toContain(
      'if [ -n "${PAIRWISE_THINKING}" ]; then EXTRA+=(--blueprint-rounds-pairwise-thinking="${PAIRWISE_THINKING}"); fi',
    );
    expect(workflow).toContain(
      'if [ -n "${DECISION_MAX_TOKENS}" ]; then EXTRA+=(--blueprint-rounds-decision-max-tokens="${DECISION_MAX_TOKENS}"); fi',
    );
    expect(workflow).toContain(
      'pairwise-anchored-frozen) PROMPT_STYLE=plain; CODE_HINTS=1; VALUE_CHARS=80; PROTOCOL=pairwise; PAIRWISE_STYLE=anchored; PAIRWISE_CARD_FILE=benchmarks/cards/billiger-de-identity-card.txt ;;',
    );
    expect(workflow).toContain(
      'if [ -n "${PAIRWISE_CARD_FILE}" ]; then EXTRA+=(--blueprint-rounds-pairwise-card-file="${PAIRWISE_CARD_FILE}"); fi',
    );
    expect(workflow).toContain(
      'pairwise-rule-guided-crosslingual) PROMPT_STYLE=plain; CODE_HINTS=1; VALUE_CHARS=80; PROTOCOL=pairwise; PAIRWISE_STYLE=rule-guided; PAIRWISE_CROSS_LINGUAL=1 ;;',
    );
    expect(workflow).toContain(
      'pairwise-rule-guided-swap-xling) PROMPT_STYLE=plain; CODE_HINTS=1; VALUE_CHARS=80; PROTOCOL=pairwise; PAIRWISE_STYLE=rule-guided; PAIRWISE_BIDIRECTIONAL=1; PAIRWISE_CROSS_LINGUAL=1 ;;',
    );
    expect(workflow).toContain(
      'if [ -n "${PAIRWISE_CROSS_LINGUAL}" ]; then EXTRA+=(--blueprint-rounds-pairwise-cross-lingual=1); fi',
    );
    expect(workflow).toContain(
      'pairwise-rule-guided-escalate) PROMPT_STYLE=plain; CODE_HINTS=1; VALUE_CHARS=80; PROTOCOL=pairwise; PAIRWISE_STYLE=rule-guided; PAIRWISE_ESCALATION=conflict ;;',
    );
    expect(workflow).toContain(
      'pairwise-rule-guided-swap-escalate) PROMPT_STYLE=plain; CODE_HINTS=1; VALUE_CHARS=80; PROTOCOL=pairwise; PAIRWISE_STYLE=rule-guided; PAIRWISE_BIDIRECTIONAL=1; PAIRWISE_ESCALATION=conflict ;;',
    );
    expect(workflow).toContain(
      'if [ -n "${PAIRWISE_ESCALATION}" ]; then EXTRA+=(--blueprint-rounds-pairwise-escalation="${PAIRWISE_ESCALATION}"); fi',
    );
    expect(workflow).toContain('benchmarks/output/*-pairwise-decision-report.json');
  });

  it('stays within the 25-input workflow_dispatch limit', () => {
    // GitHub rejects the whole workflow once a dispatch declares more than 25
    // inputs; the arm keeps concurrency fixed in the environment instead.
    const inputs = dispatchInputs(workflow);
    expect(inputs.length).toBeGreaterThan(20);
    expect(inputs.length).toBeLessThanOrEqual(25);
    expect(inputs).not.toContain('blueprint_rounds_concurrency');
    expect(workflow).toContain("BLUEPRINT_ROUNDS_CONCURRENCY: '12'");
  });
});
