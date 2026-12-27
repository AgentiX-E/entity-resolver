# OpenSanctions Pairs — bounded LLM gate budget sweep

Same code baseline for all four runs (the first three at `8a6800aeddf03e0a743e47fb496fb446beae6a2b` with `gate-pairs=400`, the fourth at `868207c` with `gate-pairs=800`), dispatch-only workflow `External Boards Official`, split `common_analyst_judged` (3,000 pairs, 1,950 positive), gate flags `gate=1 gate-max-tokens=600`. The baseline reading is bit-identical in every run: **0.9437 best F1** (P 0.9459 / R 0.9415) and **0.9163 at the fixed 0.5 cut** (P 0.8676 / R 0.9708), EM prior λ 0.730867.

| Budget (tokens) | Run | Pairs evaluated | Accepted | Rejected | Prompt + completion tokens | Cost (USD) | Pairs after gate | Gated best F1 | Gated 0.5 cut F1 | P | R |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 50,000 | `52082194608` | 30 | 3 | 27 | 53,760 + 2,464 | $0.008217 | 2,973 | 0.9437 | 0.9223 | 0.9459 / 0.8784 | 0.9415 / 0.9708 |
| 200,000 | `52083126722` | 195 | 53 | 142 | 188,277 + 14,277 | $0.030362 | 2,858 | 0.9484 | 0.9484 | 0.9275 | 0.9703 |
| 400,000 | `52082201330` | 340 | 149 | 191 | 378,534 + 24,167 | $0.059761 | 2,809 | 0.9602 | 0.9602 | 0.9503 | 0.9703 |
| 800,000 | `52084993191` | 800 | 571 | 229 | 582,132 + 50,536 | $0.095661 | 2,771 | **0.9685** | **0.9685** | 0.9677 | 0.9692 |

The first three runs stop at the token budget (`stoppedForBudget: true`); the 800k cell evaluates all 800 requested pairs and stops on the pair cap with 632,668 of 800,000 tokens spent (`stoppedForBudget: false`). Every run reports zero neutral, unparseable, circuit-open, failed and declined pairs. At the fixed 0.5 cut the gate raises precision (0.8676 → 0.9677) while keeping the base recall (0.9708 → 0.9692), so the gain is almost entirely removal of the base stage's boundary false positives; the 800-pair width removes 229 of them, 38 more than the 400-pair width, while precision rises 0.9503 → 0.9677 and recall moves 0.9703 → 0.9692.

The 800k run reads **0.9685**, clearing the published open-weights deepseek-r1-qwen-14b arm (0.9427) by 2.58 points and sitting 0.66 below gpt-4o (0.9751) — fifth on the published table behind the four frontier API models (gpt-5.2-pro 0.9805, claude-sonnet-4.5 0.9783, claude-opus-4.5 0.9775, gpt-4o 0.9751); the ungated zero-token stage (0.9437) is already above the production rule matcher nomenklatura RegressionV1 (0.8580) by 8.57 points.

Baseline note: the previously committed analyst-judged artifact was produced at `8d77788` and printed 0.9432 / 0.9180; `6995351` then tightened the numeric-field thresholds in `autoConfigure` (numeric `exact 0.98 / strong 0.95 / moderate 0.9 / weak 0.8`), which moves the same split to 0.9437 / 0.9163. The 0.9432 → 0.9437 step is the shipped configuration, not run noise: the three independent runner runs above reproduce every baseline digit, including λ, to full precision.

Artifacts: `benchmarks/output/opensanctions-analyst-judged-report.{json,md}` and `benchmarks/output/opensanctions-analyst-judged-gated-report.{json,md}` (the 800k reading). The 50k, 200k and 400k readings are recorded in this sweep table.
