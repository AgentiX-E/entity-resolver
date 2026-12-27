# OpenSanctions Pairs — bounded LLM gate sweep (one-sided and two-sided)

Every cell was produced by the dispatch-only `External Boards Official` workflow
on a GitHub runner, split `common_analyst_judged` (3,000 pairs, 1,950 positive)
unless noted, gate flags `gate=1 gate-max-tokens=600 gate-model=deepseek-chat`.
The baseline reading is bit-identical in every run: **0.9437 best F1** (P 0.9459 /
R 0.9415) and **0.9163 at the fixed 0.5 cut** (P 0.8676 / R 0.9708), EM prior
lambda 0.730867.

Four arms are measured against the same baseline:

- **One-sided** (`--gate-below=0`, the shipped default): the `pairsPerRun`
  weakest pairs at or above the fixed 0.5 cut; a rejected verdict drops the pair.
- **Two-sided** (`--gate-below=N`): the same above-cut boundary plus the `N`
  strongest pairs strictly below the cut, read after the above pairs; a
  confirmed below-cut pair is promoted to one bit (2/3 probability), a rejected
  or neutral one keeps its lexical score.
- **Beyond** (`--gate-beyond=N --gate-beyond-reject-below=x`): the `N` pairs
  right after the margin, read with a stricter rejection rule that keeps a
  verdict in `[x, 0.5)` and counts it `uncertain`.
- **Batched** (`--gate-batch=k`): the one-sided arm with `k` pairs per prompt.

## common_analyst_judged (3,000 pairs, 1,950 positive)

| Arm | Budget (tokens) | Pairs cap | Below cap | Run | Evaluated | Accepted | Rejected | Promoted | Prompt + completion tokens | Cost (USD) | Pairs after gate | Gated best F1 | Gated 0.5-cut F1 | P (0.5 cut) | R (0.5 cut) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| one-sided | 50,000 | 400 | 0 | `52082194608` | 30 | 3 | 27 | 0 | 53,760 + 2,464 | $0.008217 | 2,973 | 0.9437 | 0.9223 | 0.8784 | 0.9708 |
| one-sided | 200,000 | 400 | 0 | `52083126722` | 195 | 53 | 142 | 0 | 188,277 + 14,277 | $0.030362 | 2,858 | 0.9484 | 0.9484 | 0.9275 | 0.9703 |
| one-sided | 400,000 | 400 | 0 | `52082201330` | 340 | 149 | 191 | 0 | 378,534 + 24,167 | $0.059761 | 2,809 | 0.9602 | 0.9602 | 0.9503 | 0.9703 |
| one-sided | 800,000 | 800 | 0 | `52084993191` | 800 | 571 | 229 | 0 | 582,132 + 50,536 | $0.095661 | 2,771 | **0.9685** | **0.9685** | 0.9677 | 0.9692 |
| one-sided | 1,600,000 | 1,600 | 0 | `52086783945` | 1,600 | 1,303 | 297 | 0 | 1,116,684 + 101,575 | $0.184802 | 2,703 | 0.9669 | 0.9669 | 0.9836 | 0.9508 |
| two-sided | 800,000 | 400 | 400 | `52090717581` | 610 | 208 | 402 | 8 | 760,413 + 44,809 | $0.119006 | 2,800 | 0.9635 | 0.9635 | 0.9538 | 0.9733 |
| two-sided | 1,600,000 | 800 | 800 | `52089834173` | 1,470 | 600 | 870 | 26 | 1,500,815 + 99,641 | $0.238019 | 2,774 | **0.9730** | **0.9730** | 0.9652 | 0.9810 |

The 50k / 200k / 400k / 800k / 1.6M one-sided cells are the budget sweep:
0.9437 -> 0.9484 -> 0.9602 -> 0.9685 -> 0.9669 at $0.0082 / $0.0304 / $0.0598 /
$0.0957 / $0.1848. 800 pairs under 800k tokens is the one-sided optimum; the
1.6M cell stops on the 1,600-pair cap with 1,218,259 of 1,600,000 tokens and
buys precision (0.9836) at a recall cost (0.9508).

The two-sided cells test whether reading the margin **below** the cut recovers
false negatives the one-sided gate cannot see. At the same 800k budget the
two-sided 400+400 arm (evaluated 610, 8 promoted) reads 0.9635 (P 0.9538 /
R 0.9733) against 0.9685 for the one-sided 800-pair arm: under a tight budget
precision still buys more F1 than recall recovery, which is why the shipped
default stays one-sided. With a 1.6M ceiling the two-sided 800+800 arm reads
**0.9730** (P 0.9652 / R 0.9810, 26 below-cut pairs confirmed and promoted of
670 read; 1470 of 1,600 requested pairs evaluated before the budget stopped it)
- the best measured reading on the split, 0.21 below gpt-4o (0.9751) and 0.75
below gpt-5.2-pro (0.9805). Against the one-sided 800-pair arm it adds 23 true
positives (FN 60 -> 37) and 6 false positives (FP 63 -> 69) at 2.5x the tokens.

## script_eval (2,000 pairs, 1,283 positive)

Baseline at `848f8c2`: **0.9470 best F1** (P 0.9269 / R 0.9680) and **0.9112 at
the fixed 0.5 cut**.

| Arm | Budget (tokens) | Pairs cap | Below cap | Run | Evaluated | Accepted | Rejected | Promoted | Prompt + completion tokens | Cost (USD) | Pairs after gate | Gated best F1 | Gated 0.5-cut F1 | P (0.5 cut) | R (0.5 cut) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| one-sided | 200,000 | 400 | 0 | `8a6800a` | 145 | 28 | 117 | 0 | 192,965 + 11,334 | $0.030193 | 1,883 | 0.9495 | 0.9495 | 0.9135 | 0.9883 |
| two-sided | 1,600,000 | 800 | 800 | `52089840820` | 1,300 | 587 | 713 | 11 | 1,450,651 + 94,183 | $0.229472 | 1,776 | **0.9836** | 0.9829 | 0.9814 | 0.9844 |

The two-sided arm exhausts the below tail (all 500 below-cut pairs of the split
read, 11 promoted, `stoppedForBudget: false`) and reads **0.9836 best / 0.9829
at the fixed 0.5 cut** (best P 0.9874 / R 0.9797; 0.5-cut P 0.9814 / R 0.9844)
from 0.9470 / 0.9112 - a +3.66 point gain over the ungated stage and +3.41 over
the one-sided 200k cell.

## TGTM Directory company matching (1,700 pairs, 1,600 test)

Baseline: **0.8475 accuracy** (P 0.8286 / R 0.8762 / F1 0.8518), 0.7575 at the
fixed 0.5 probability cut.

| Arm | Budget (tokens) | Pairs cap | Below cap | Run | Evaluated | Accepted | Rejected | Promoted | Prompt + completion tokens | Cost (USD) | Gated best accuracy | Gated best F1 | 0.5-cut accuracy | Rank |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| one-sided | 800,000 | 800 | 0 | `52086787110` | 800 | 384 | 416 | 0 | 100,239 + 38,773 | $0.024904 | 0.9194 | 0.9183 | 0.9113 | 4 / 21 |
| two-sided | 1,600,000 | 800 | 800 | `52089847503` | 1,242 | 388 | 854 | 1 | 156,907 + 58,333 | $0.038325 | **0.9213** | 0.9204 | 0.9138 | 4 / 21 |

The TGTM corpus has only 500 pairs below the 0.5 cut (442 of them read here) and
just one of them is a true match the model confirms: the below half buys +0.19
accuracy points (0.9194 -> 0.9213) for +$0.0134. On this board the recall tail
is almost empty - a direct measurement of how much below-cut recall is left to
recover.

## Method notes

- Every run reports zero neutral, unparseable, circuit-open, failed and declined
  pairs.
- `stoppedForBudget` is false only for the 800k one-sided cell (632,668 of
  800,000 tokens), the 1.6M one-sided cell (1,218,259 of 1,600,000), the 1.6M
  beyond cell (1,218,374 of 1,600,000), the 800k batched cell (584,760 of
  800,000), the script_eval two-sided cell (1,544,834 of 1,600,000) and the
  TGTM cells; the 800k two-sided cell and the two-sided 1.6M analyst cell stop
  on the token budget.
- A promoted pair is lifted to one bit (2/3 probability) and keeps its weight
  when that weight is higher, so the weight-ranked sweep and the fixed 0.5
  probability cut both count it as a match.
- Artifacts: `benchmarks/output/opensanctions-analyst-judged-gated-report.{json,md}`
  and `benchmarks/output/opensanctions-script_eval-gated-report.{json,md}` (the
  two-sided 1.6M readings), `benchmarks/output/tgtm-company-report.{json,md}`
  (the two-sided TGTM reading); the earlier cells are recorded in this table.

## Iteration 129 arms: beyond band and batched prompts

Both cells run on the same `common_analyst_judged` split and baseline (0.9437
best / 0.9163 at the fixed 0.5 cut).

| Arm | Budget (tokens) | Pairs / below / beyond | rejectBelow | Batch | Run | Evaluated | Accepted | Rejected | Uncertain | Promoted | Neutral | Prompt + completion tokens | Cost (USD) | Pairs after gate | Gated best F1 | Gated 0.5-cut F1 | P (0.5 cut) | R (0.5 cut) |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| beyond | 1,600,000 | 800 / 0 / 800 | 0.25 | 1 | `52097233816` | 1,600 | 1,301 | 297 | 2 | 0 | 0 | 1,116,684 + 101,690 | $0.184827 | 2,703 | 0.9674 | 0.9674 | 0.9841 | 0.9513 |
| batched | 800,000 | 800 / 0 / 0 | 0.5 | 5 | `52097242275` | 800 | 568 | 230 | 0 | 0 | 2 | 542,457 + 42,303 | $0.087804 | 2,770 | 0.9682 | 0.9682 | 0.9677 | 0.9687 |

The beyond cell reads the same 1,600 pairs as the one-sided 1.6M cell but only
rejects a beyond-margin verdict below 0.25; just **2** of the 800 beyond
verdicts fell in `[0.25, 0.5)`, so the reading is 0.9674 (TP 1,855, FP 30,
FN 95) against 0.9669 for the plain 1.6M cell - still 0.11 below the 800-pair
arm (0.9685). The model rejects true matches beyond the margin confidently;
the confidence rule cannot tell them apart from its correct rejections.

The batched cell saves 39,675 prompt tokens (6.8 %), 8,233 completion tokens
(16.3 %) and $0.007857 (8.2 %) against the single-pair 800-pair arm
(582,132 + 50,536, $0.095661) while F1 moves 0.9685 -> 0.9682 (568 vs 571
accepted, 2 declined neutral). The saving is small because the single-pair
prompt spends only ~60 tokens on instruction; the rendered record text
dominates (~728 -> 678 prompt tokens per pair), so BATCHER's 4x-7x reduction
does not transfer to this prompt shape. Both arms stay opt-in:
`beyondPairs = 0` and `pairsPerPrompt = 1` remain the shipped defaults.
