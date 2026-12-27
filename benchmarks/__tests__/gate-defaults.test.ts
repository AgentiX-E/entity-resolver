/**
 * Product-side gate defaults and the dispatch-workflow defaults must agree.
 *
 * The sweep measured one optimum (800 boundary pairs under an 800,000-token
 * ceiling) and the shipped pipeline and both dispatch workflows have to adopt
 * it: a product that silently kept the old 400/200,000 defaults would ship a
 * configuration the benchmark never validated. This test reads the workflow
 * files and the built package so a drift fails CI instead of shipping.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GATE_TOKEN_BUDGET,
  DEFAULT_MAX_TOKENS_PER_PAIR,
  DEFAULT_PAIRS_PER_RUN,
  DEFAULT_PROMOTION_THRESHOLD,
  DEFAULT_REVIEWER_BASE_FLOOR,
  DEFAULT_SECOND_OPINION_BASE_FLOOR,
  PROMOTED_PROBABILITY,
  PROMOTED_WEIGHT_BITS,
} from '../../packages/entity-resolver/dist/index.js';

const root = path.resolve(import.meta.dirname, '../..');

describe('shipped gate defaults agree with the measured optimum', () => {
  it('adopts the 800-pair / 800k-token optimum', () => {
    expect(DEFAULT_PAIRS_PER_RUN).toBe(800);
    expect(DEFAULT_GATE_TOKEN_BUDGET).toBe(800_000);
    expect(DEFAULT_MAX_TOKENS_PER_PAIR).toBe(900);
    expect(DEFAULT_PROMOTION_THRESHOLD).toBe(0.9);
    expect(DEFAULT_SECOND_OPINION_BASE_FLOOR).toBe(0.999);
    expect(DEFAULT_REVIEWER_BASE_FLOOR).toBe(0.9);
  });

  it('keeps the two-sided promotion floor at one bit (2/3 probability)', () => {
    expect(PROMOTED_WEIGHT_BITS).toBe(1);
    expect(PROMOTED_PROBABILITY).toBeCloseTo(2 / 3, 12);
  });

  it('keeps every dispatch workflow on the shipped gate defaults', () => {
    for (const file of ['external-boards-official.yml', 'tgtm-company-board.yml']) {
      const text = fs.readFileSync(path.join(root, '.github/workflows', file), 'utf8');
      expect(text, file).toContain(`default: '${DEFAULT_PAIRS_PER_RUN}'`);
      expect(text, file).toContain(`default: '${DEFAULT_GATE_TOKEN_BUDGET}'`);
      expect(text, file).toContain(`|| '${DEFAULT_PAIRS_PER_RUN}'`);
      expect(text, file).toContain(`|| '${DEFAULT_GATE_TOKEN_BUDGET}'`);
      // The below-cut arm is opt-in and defaults to the measured one-sided gate.
      expect(text, file).toContain('--gate-below=');
      expect(text, file).toContain("default: '0'");
      // The beyond band and batching are measured arms, off unless asked for.
      expect(text, file).toContain('--gate-beyond=');
      expect(text, file).toContain('--gate-beyond-reject-below=');
      expect(text, file).toContain('--gate-promotion-threshold=');
      expect(text, file).toContain('gate_promotion_threshold:');
      // The second opinion is an opt-in arm: off unless a run asks for it.
      expect(text, file).toContain('--gate-second-opinion=');
      expect(text, file).toContain('--gate-second-opinion-threshold=');
      expect(text, file).toContain('--gate-second-opinion-floor=');
      expect(text, file).toContain('gate_second_opinion:');
      expect(text, file).toContain('gate_second_opinion_threshold:');
      expect(text, file).toContain('gate_second_opinion_floor:');
      expect(text, file).toContain("default: 'false'");
      expect(text, file).toContain(`--gate-max-tokens="\${GATE_MAX_TOKENS}"`);
      expect(text, file).toContain("default: '900'");
      expect(text, file).toContain(`default: '${DEFAULT_PROMOTION_THRESHOLD}'`);
      expect(text, file).toContain(`|| '${DEFAULT_PROMOTION_THRESHOLD}'`);
      expect(text, file).toContain('--gate-batch=');
      expect(text, file).toContain('--gate-audit=');
      expect(text, file).toContain("default: '0.5'");
      expect(text, file).toContain("default: '1'");
      // The audit rides along on any dispatch; it asks for no extra tokens.
      expect(text, file).toContain('gate_audit:');
      expect(text, file).toContain("default: 'false'");
      // The calibrated policy arm is opt-in and takes a labelled audit path.
      expect(text, file).toContain('gate_policy:');
      expect(text, file).toContain('--gate-policy=');
      // The independent reviewer is an opt-in arm on another vendor's model
      // and its own key, with the measured floor as the default.
      expect(text, file).toContain('gate_reviewer:');
      expect(text, file).toContain('gate_reviewer_provider:');
      expect(text, file).toContain('gate_reviewer_model:');
      expect(text, file).toContain('gate_reviewer_threshold:');
      expect(text, file).toContain('gate_reviewer_floor:');
      expect(text, file).toContain('--gate-reviewer=');
      expect(text, file).toContain('--gate-reviewer-provider=');
      expect(text, file).toContain('--gate-reviewer-model=');
      expect(text, file).toContain('--gate-reviewer-threshold=');
      expect(text, file).toContain('--gate-reviewer-floor=');
      expect(text, file).toContain('ZHIPU_API_KEY: ${{ secrets.ZHIPU_API_KEY }}');
      expect(text, file).toContain(`default: '${DEFAULT_REVIEWER_BASE_FLOOR}'`);
      expect(text, file).toContain("default: 'glm-4.7-flash'");
    }
  });
});
