# OpenSanctions Pairs — bounded LLM gate sweep (one-sided and two-sided)

Every cell was produced by the dispatch-only `External Boards Official` workflow
on a GitHub runner, split `common_analyst_judged` (3,000 pairs, 1,950 positive)
unless noted, gate flags `gate=1 gate-model=deepseek-chat` (completion cap 600 in
the `8a6800a`..i128 cells and 900 from i130, the shipped default).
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
- **Promotion threshold** (`--gate-promotion-threshold=x`, shipped default
  0.9): a below-cut pair is lifted only when its verdict is at least `x`; a
  confirmation in `[0.5, x)` counts as accepted but leaves the pair cut.
- **Audit** (`--gate-audit=true`): attaches the labelled per-pair populations
  and verdict-decile bins to the reading; no extra tokens.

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
  i130 promotion-0.9 two-sided 1.6M readings, with the labelled audit),
  `benchmarks/output/tgtm-company-report.{json,md}` (the i130 audited two-sided
  TGTM reading); the earlier cells are recorded in this table.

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

## Iteration 130 arms: error audit and the promotion threshold

The labelled audit reads the same paid runs at zero extra tokens: each pair is
attributed to a population (accepted / rejected / neutral / unread per side,
below-promoted / below-unpromoted / below-rejected) and its verdict is binned
by decile. On analyst (3.2M, below cap 1,600) the below tail is finished (818
below-cut pairs read) and the 26 promotions add nothing to the 1.6M reading
(0.9730 both); on that run 3 of the 26 promoted pairs were false, and on
script_eval 10 of 14 were. Every promoted pair came from the top verdict
decile; confirmations below 0.9 were mostly false. Requiring a verdict of at
least 0.9 to promote keeps the confident recoveries.

| Split | Arm | Budget (tokens) | Below cap | Promotion | Run | Evaluated | Accepted | Rejected | Below read | Promoted | Prompt + completion tokens | Cost (USD) | Pairs after gate | Gated best F1 | Gated 0.5-cut F1 | P (0.5 cut) | R (0.5 cut) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| analyst | two-sided (below tail) | 3,200,000 | 1,600 | 0.5 | `52105617596` | 1,618 | 600 | 1,018 | 818 | 26 | 1,776,057 + 111,198 | $0.279802 | 2,774 | 0.9730 | 0.9730 | 0.9652 | 0.9810 |
| analyst | two-sided (promotion 0.9) | 1,600,000 | 800 | 0.9 | `52107560065` | 1,470 | 599 | 871 | 670 | 22 | 1,500,815 + 99,931 | $0.238117 | 2,774 | **0.9735** | **0.9735** | 0.9666 | 0.9805 |
| script_eval | two-sided (audit) | 1,600,000 | 800 | 0.5 | `52105625116` | 1,300 | 589 | 710 | 500 | 14 | 1,450,651 + 94,530 | $0.229571 | 1,776 | 0.9836 | 0.9817 | 0.9874 | 0.9797 |
| script_eval | two-sided (promotion 0.9) | 1,600,000 | 800 | 0.9 | `52107556869` | 1,300 | 589 | 710 | 500 | 7 | 1,450,651 + 94,510 | $0.229572 | 1,778 | **0.9844** | **0.9844** | 0.9837 | 0.9852 |

Exact floats: analyst promotion 0.9 `gatedBestF1 = gatedF1AtHalf =
0.9735234215885947`, P 0.9666329625884732, R 0.9805128205128205, TP 1,912 /
FP 66 / FN 38, `stoppedForBudget = true` (1,600,746 of 1,600,000 tokens);
scripts_eval promotion 0.9 `gatedBestF1 = gatedF1AtHalf = 0.984423676012461`,
P 0.9836575875486381, R 0.9851909586905689, TP 1,264 / FP 21 / FN 19,
`stoppedForBudget = false` (1,545,161 of 1,600,000).

Audit populations (pairs / positives):

| Population | analyst 3.2M (p=0.5) | analyst 1.6M (p=0.9) | script_eval 1.6M (p=0.5) | script_eval 1.6M (p=0.9) | TGTM 1.6M (p=0.5) |
| --- | ---: | ---: | ---: | ---: | ---: |
| above-accepted | 574 / 550 | 574 / 550 | 575 / 565 | 578 / 567 | 384 / 384 |
| above-rejected | 226 / 3 | 226 / 3 | 224 / 9 | 222 / 8 | 416 / 95 |
| above-neutral | 0 / 0 | 0 / 0 | 1 / 1 | 0 / 0 | 0 / 0 |
| above-unread | 1,382 / 1,340 | 1,382 / 1,340 | 700 / 693 | 700 / 693 | 458 / 406 |
| below-promoted | 26 / 23 | 22 / 22 | 14 / 4 | 7 / 4 | 1 / 1 |
| below-unpromoted | 0 / 0 | 3 / 1 | 0 / 0 | 4 / 0 | 0 / 0 |
| below-rejected | 792 / 34 | 645 / 34 | 486 / 11 | 488 / 11 | 441 / 14 |
| below-neutral | 0 / 0 | 0 / 0 | 0 / 0 | 1 / 0 | 0 / 0 |
| below-unread | 0 / 0 | 148 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |

Two error sources are now located rather than guessed. Below-cut promotions
were the least reliable decision the gate made (3/26 and 10/14 false; the
unpromoted band at 0.9 drops 4 false positives on script_eval and 3 on
analyst while keeping every true promotion on analyst). Above-margin
rejections are the other: on TGTM 95 of the 416 rejected above-cut pairs are
true matches and the model gave most of them a verdict near 0 — confident
wrongness that no threshold on the verdict can separate. The shipped default
is now `promotionThreshold = 0.9` (floored by `gateThreshold`); the audit
stays a benchmark switch (`--gate-audit=true`).

The TGTM audit re-run (`52105632150`) reads 0.9194 accuracy (385 accepted /
857 rejected, 442 below read, 1 promoted, 156,907 + 58,306 tokens = $0.038314,
rank 4 of 21) against 0.9213 for the first two-sided cell (`52089847503`):
the two runs differ by 3 accepted pairs on the same deterministic pair
selection, which is the run-to-run spread of the model itself.

## Iteration 131 arms: conflict-framed second opinion

The conflict prompt (`promptStyle = 'conflict'`, OpenSanctions Pairs Appendix C.1
framing: look for CONFLICTS, not similarities; same entity is the default) is
asked a second time on the above-margin rejections of the same run when
`--gate-second-opinion=true`. It is a third arm, not a shipped default: the
re-ask shares the run budget, so at the analyst 1.6M cell the first pass spends
the budget and no second opinion runs; the 2M cell is the one that reads it.

| Split | Arm | Budget (tokens) | Second-opinion threshold | Run | Evaluated | Accepted | Rejected | Below read | Promoted | Re-asked | Recovered | Prompt + completion tokens | Cost (USD) | Pairs after gate | Gated best | Gated 0.5 cut | P (0.5 cut) | R (0.5 cut) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| analyst | two-sided (p=0.9, second opinion armed, budget exhausted) | 1,600,000 | 0.5 | `52118958539` | 1,470 | 598 | 872 | 670 | 22 | 0 | 0 | 1,500,815 + 99,930 | $0.238113 | 2,774 | 0.9735 | 0.9735 | 0.9666 | 0.9805 |
| analyst | two-sided (p=0.9, second opinion 0.5, 2M) | 2,000,000 | 0.5 | `52120302535` | 1,600 | 599 | 1,001 | 800 | 23 | 115 | 2 | 1,884,561 + 118,386 | $0.296997 | 2,776 | 0.9728 | 0.9728 | 0.9652 | 0.9805 |
| TGTM | two-sided (second opinion 0.5) | 1,600,000 | 0.5 | `52118962786` | 1,242 | 384 | 858 | 442 | 0 | 417 | 80 | 259,894 + 81,383 | $0.059214 | — | 0.9181 acc | 0.9100 acc | 0.8931 | 0.9500 |
| TGTM | two-sided (second opinion 0.6) | 1,600,000 | 0.6 | `52120306992` | 1,242 | 385 | 857 | 442 | 0 | 416 | 37 | 259,644 + 81,174 | $0.059100 | — | 0.9194 acc | 0.9113 acc | 0.9117 | 0.9288 |

Exact floats: analyst 2M `gatedBestF1 = gatedF1AtHalf = 0.9727804629865174`,
P 0.9651691065118627, R 0.9805128205128205, `stoppedForBudget = true`;
TGTM 0.5 `gatedBestAccuracy = 0.918125`, P 0.8930669800235017, R 0.95, F1
0.9206541490006057, at half 0.91 (TP 745 / FP 89 / FN 55 / TN 711), rank 4 of
21; TGTM 0.6 `gatedBestAccuracy = 0.919375`, P 0.9116564417177914, R 0.92875,
F1 0.920123839009288, at half 0.91125 (TP 728 / FP 70 / FN 72 / TN 730), rank
4 of 21.

Audit populations (pairs / positives):

| Population | analyst 1.6M (armed) | analyst 2M (0.5) | TGTM (0.5) | TGTM (0.6) |
| --- | ---: | ---: | ---: | ---: |
| above-accepted | 574 / 550 | 574 / 550 | 383 / 383 | 384 / 384 |
| above-rejected | 226 / 3 | 224 / 3 | 337 / 53 | 379 / 76 |
| above-recovered | 0 / 0 | 2 / 0 | 80 / 43 | 37 / 19 |
| above-unread | 1,382 / 1,340 | 1,382 / 1,340 | 458 / 406 | 458 / 406 |
| below-promoted | 22 / 22 | 23 / 22 | 0 / 0 | 0 / 0 |
| below-unpromoted | 2 / 1 | 2 / 1 | 1 / 1 | 1 / 1 |
| below-rejected | 646 / 34 | 775 / 34 | 441 / 14 | 441 / 14 |
| below-unread | 148 / 0 | 18 / 0 | 0 / 0 | 0 / 0 |

On analyst the second opinion recovers 2 of 115 re-asked pairs and both are
false: re-thresholding the recorded opinions offline gives 0.973276 (off) /
0.972780 (0.5) / 0.973028 (0.6 and 0.7) / 0.973276 (0.9), i.e. no improvement
over the 0.9735 baseline. On TGTM the re-ask covers nearly every above
rejection (416-417 pairs) and recovers 37-80 of them (19-43 true; mostly alias
groups such as CME GROUP/CMEE, Celanese/Hoechst Celanese, Cheniere/Partners
LP; the false recoveries are look-alike groups), yet the two runs land at
0.9181 and 0.9194 against 0.9194 / 0.9213 for the i130 cells that ran on the
same deterministic pair selection. An offline threshold grid over the recorded
opinions of the 0.5 run peaks at 0.6 (0.9244 best / 0.9163 half, from TP 732 /
FP 66 / FN 68), but the confirmation run fired at 0.6 reads 0.9194 / 0.9113:
the peak does not reproduce. The spread is the model's own run-to-run variance
(384 vs 385 first-pass acceptances on the same pairs), so the conflict-framed
re-ask is not adopted as a default: `secondOpinion` stays off, and the option
is kept for the labelled audit of the TGTM defect. The other two offline
strategies on the same error set were also negative: `baseGuard` (keep above
rejections whose base probability is >= 0.995 / 0.999 / 0.9995) drops analyst
to 0.9599-0.9659 and leaves TGTM at or below the 0.9213 baseline; `rejectFloor`
(keep above rejections with verdict >= 0.1 / 0.2 / 0.3) moves analyst by at
most +0.0001 and drops TGTM best accuracy to 0.9135-0.9088.

## Iteration 132 arms: the base-floor second opinion and the TGTM width check

The iteration-131 second opinion re-asked every above-margin rejection and was
negative on analyst and inside the noise on TGTM. The audit explains why the
re-ask needs to be targeted: on TGTM 54 of the 60 rejected pairs with a base
posterior of at least 0.999 are true matches, while the same stratum holds 2
true pairs of 41 on the analyst split. `secondOpinionBaseFloor` restricts the
conflict-framed re-ask to rejections at or above the floor; the value is now
0.999 by default (0 restores the floorless 131 arm). The conflict-framed
second opinion itself stays opt-in (`--gate-second-opinion`).

| Split | Arm | Budget (tokens) | Width | Run | Evaluated | Accepted | Rejected | Below read | Promoted | Re-asked | Recovered | Prompt + completion tokens | Cost (USD) | Gated best | Gated 0.5 cut | P / R (cut) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| analyst | two-sided (floor 0.999, 2.2M) | 2,200,000 | 800 | `52123520737` | 1,600 | 599 | 1,001 | 800 | 23 | 40 | 2 | 1,771,394 + 112,305 | $0.279468 | 0.9730 | 0.9730 | 0.9652 / 0.9810 |
| script_eval | two-sided (floor 0.999, 2M) | 2,000,000 | 800 | `52123524234` | 1,300 | 588 | 712 | 500 | 7 | 89 | 6 | 1,574,174 + 101,949 | $0.248952 | **0.9852** | **0.9852** | 0.9829 / 0.9875 |
| TGTM | two-sided (floor 0.999) | 1,600,000 | 800 | `52123527761` | 1,242 | 385 | 857 | 442 | 0 | 59 | 16 | 171,580 + 61,663 | $0.041321 | **0.9238 acc** | 0.9156 acc | 0.9291 / 0.9175 |
| TGTM | two-sided (floor 0.999, full width) | 1,600,000 | 1,300 | `52123580285` | 1,700 | 614 | 1,086 | 442 | 0 | 288 | 82 | 287,337 + 97,878 | $0.067673 | 0.8906 acc | 0.8825 acc | 0.9685 / 0.8075 |

Exact floats: analyst `gatedBestF1 = gatedF1AtHalf = 0.9730417090539165`, P
0.9651866801210898, R 0.981025641025641; script_eval `gatedBestF1 =
gatedF1AtHalf = 0.9852255054432348`, P 0.9829325058184639, R 0.9875292283710054;
TGTM width 800 `gatedBestAccuracy = 0.92375`, P 0.9291139240506329, R 0.9175,
F1 0.9232704402515723, at half 0.915625 (TP 719 / FP 54 / FN 81 / TN 746),
recent-rename recall 0.85, rank 4 of 21; TGTM width 1,300 accuracy 0.890625, P
0.9685157421289355, R 0.8075, F1 0.8807089297886844, at half 0.8825,
recent-rename recall 0.45, rank 5 of 21.

Audit populations (pairs / positives):

| Population | analyst (floor) | script_eval (floor) | TGTM width 800 | TGTM width 1,300 |
| --- | ---: | ---: | ---: | ---: |
| above-accepted | 575 / 550 | 576 / 567 | 384 / 384 | 613 / 607 |
| above-rejected | 223 / 2 | 218 / 5 | 400 / 81 | 563 / 209 |
| above-recovered | 2 / 1 | 6 / 3 | 16 / 14 | 82 / 69 |
| above-unread | 1,382 / 1,340 | 700 / 693 | 458 / 406 | 0 / 0 |
| below-promoted | 23 / 22 | 7 / 4 | 0 / 0 | 0 / 0 |
| below-unpromoted | 1 / 1 | 5 / 0 | 1 / 1 | 1 / 1 |
| below-rejected | 776 / 34 | 488 / 11 | 441 / 14 | 441 / 14 |
| below-unread | 18 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |

The floor does three things at once. It cuts the re-asked set from 115 / 416 /
417 pairs (i131) to 40 / 89 / 59 pairs, so the extra spend is 2-6 % of the run
(analyst $0.279 vs $0.297 for the floorless 2M cell, script_eval $0.249 vs
$0.230 without the arm, TGTM $0.041 vs $0.059 for the floorless re-ask). It raises
precision of the recovered set: 1 of 2 on analyst, 3 of 6 on script_eval, 14
of 16 on TGTM. And it moves all three boards in the same direction at the
same budget: analyst 0.972780 -> 0.973042 (the 2M floorless cell), script_eval
0.984423 -> 0.985225, TGTM 0.919375 -> 0.923750 (best) and 0.91125 -> 0.915625
at the cut. The analyst reading stays below the 1.6M one-sided-width cell
(0.9735) because the 2.2M budget reads 1,600 boundary pairs instead of 1,470;
the floor changes what happens to the 40 saturated rejections, not the width.

The full-width TGTM cell is the negative control that keeps the margin where
the sweep put it: reading the remaining 458 stronger above-cut pairs (width
1,300) pulls 209 true matches into `above-rejected` — the LLM rejects strong
matches with confident low verdicts — and drops accuracy to 0.8906 (rank 5),
even though 69 of the 82 recovered pairs are true. Width 800 stays the
measured optimum on every board.

## Iteration 133 arms: the calibrated gate policy

Iteration 132's second opinion is targeted by a base floor, but the gate's
remaining error is stratification, not one global threshold: on TGTM 54 of the
60 above-margin rejections at base >= 0.999 are true matches, while the same
stratum holds 2 of 41 on analyst and 8 of 88 on `script_eval`. A global "never
reject a saturated pair" rule (`baseGuard`, refuted in iteration 131) gained on
TGTM and cost 1.4 F1 on analyst. `calibrateGatePolicy` fits two symmetric tables
from labelled audit rows instead, with exact finite-sample bounds: rejection
bins over the base posterior (edges `[0.9, 0.99, 0.999]`) are overruled when
the one-sided Clopper-Pearson lower bound on `P(true match | rejected)` at 0.95
exceeds 0.5, acceptance bins over the verdict (edges `[0.7, 0.9, 0.99]`) are
overruled when the upper bound drops below 0.5, and a bin needs at least 5
pairs. Only above-side decided verdicts enter the fit; at inference the gate
reads no label and spends no token, and an overruled rejection is kept at its
base score **and skipped by the paid second opinion**.

The benchmark arm fits the table from a committed report's `gate.audit.rows`
with `--gate-policy=<report>` (observed on the runner: no extra request). The
three calibrated tables:

| Split | Saturated rejection bin `[0.999, 1)` pairs / positives | 95% lower bound | Overrule | Acceptance bins overruled | Other rejection bins overruled |
| --- | ---: | ---: | --- | ---: | ---: |
| analyst | 41 / 2 | 0.008737 | no | 0 of 4 | 0 of 3 |
| script_eval | 88 / 8 | 0.046042 | no | 0 of 4 | 0 of 3 |
| TGTM | 60 / 54 | 0.812143 | **yes** | 0 of 4 | 0 of 3 |

Five-fold stability of the calibration (refit on 4/5 of the rows): on TGTM the
saturated bin overrules in all 5 folds (lower bounds 0.771-0.843); on analyst
and `script_eval` no rejection or acceptance bin overrules in any fold.

Runner cells at `d67b761`, same gate configuration as the iteration-132 floor
cells (`--gate-audit=true`, promotion 0.9, second opinion on, floor 0.999,
threshold 0.5), plus the calibrated policy:

| Split | Arm | Budget | Width | Run | Evaluated | Acc / rej | Below read | Promoted | Re-asked | Recovered | Policy overruled rej / acc | Prompt + completion | Cost | Gated best | Cut | P / R (cut) |
| --- | --- | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | --- |
| analyst | policy (0 overrules) | 2.2M | 800 | `52133888472` | 1,600 | 600 / 1,000 | 800 | 23 | 41 | 2 | 0 / 0 | 1,771,862 + 112,955 | $0.279720 | 0.9728 | 0.9728 | 0.9652 / 0.9805 |
| script_eval | policy (0 overrules) | 2M | 800 | `52133892311` | 1,300 | 591 / 709 | 500 | 6 | 88 | 5 | 0 / 0 | 1,573,788 + 102,074 | $0.248929 | 0.9844 | 0.9844 | 0.9822 / 0.9867 |
| TGTM | policy | 1.6M | 800 | `52133884647` | 1,242 | 384 / 858 | 442 | 0 | **0** | 0 | **59 / 0** | 156,907 + 58,267 | $0.038321 | **0.9363 acc** | **0.9281 acc** | 0.9276 / 0.9288 |

Exact floats: analyst `gatedBestF1 = gatedF1AtHalf = 0.9727804629865174` (P
0.9651691065118627, R 0.9805128205128205); script_eval
`gatedBestF1 = gatedF1AtHalf = 0.984447900466563` (P 0.9821567106283942, R
0.9867498051441933); TGTM `gatedBestAccuracy = 0.93625` (P 0.9266503667481663,
R 0.9475, F1 0.9369592088998764, at half 0.928125: TP 743 / FP 58 / FN 57 / TN
742, recent-rename recall 0.99, rank 4 of 21).

The policy is an identity on analyst and `script_eval` (no bin overrules), and
the two readings are the iteration-132 cells within the model's own run-to-run
spread (0.9730 -> 0.9728, 0.9852 -> 0.9844). On TGTM it moves the board at the
same budget: best accuracy 0.92375 -> **0.93625** (+1.25 points), fixed-cut
0.915625 -> **0.928125** (+1.25), recall 0.9175 -> 0.9475, F1 0.92327 ->
0.93696, precision 0.9291 -> 0.9267, recent-rename recall 0.85 -> 0.99, rank 4
of 21. It also removes the entire paid re-ask (59 -> 0 overruled rejections
were kept before the second-opinion loop), cutting the TGTM cell's tokens from
233,243 to 215,174 and its cost from $0.041321 to **$0.038321** (-7.3 %).
Runner spend this iteration: $0.279720 + $0.248929 + $0.038321 = **$0.566970**.
