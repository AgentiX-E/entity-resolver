# TGTM Directory company-matching inputs

Pairs from the [TGTM Directory company-matching
board](https://thegtmdirectory.com/data/company-matching) (edition `2026-10`,
CC0-1.0): 1,700 labelled company pairs (1,600 test pairs across five groups
plus 100 recent renames).

`prepare.py` downloads `company-matching-pairs.json` (about 860 KB) into this
directory and verifies its SHA-256
(`625bab807348193ab0b14fed3d0be7cabf58790778d62fdf9a5f90381f052887`). The file
is not committed; the checksum pins the exact snapshot the board was measured
on.

```bash
python3 benchmarks/datasets/tgtm-company/prepare.py
node --import tsx benchmarks/tgtm-company.ts
```

The board projects the four published columns (`name`, `domain`, `city`,
`region`) onto the shipped zero-configuration pipeline: `autoConfigure` chooses
the comparisons, the Fellegi-Sunter fit is unsupervised and spends zero model
tokens. Accuracy is reported over the 1,600-pair test universe at the best
operating point and at the fixed 0.5 probability cut, with recent-rename
recall and without-alias accuracy as secondary readings. See
`benchmarks/suites/tgtm-company.ts` for the full protocol and
`benchmarks/output/tgtm-company-report.md` for the measured rows and the
published leaderboard snapshot.

The zero-config reading is 0.8475 accuracy (rank 10 of 21). An opt-in bounded LLM gate on the same runs through the
shipped boundary gate: it reads the weakest pairs at or above the fixed
0.5 probability cut (label-free, `--gate=1` with `DEEPSEEK_API_KEY` in the
environment). With the shipped default width (800 pairs) it lifts the board
to **0.9194 accuracy** (P 0.9307 / R 0.9063 / F1 0.9183, rank **4 of 21**,
recent-rename recall 0.80) and 0.9113 accuracy at the fixed 0.5 cut (0.7575
ungated), for 100,239 prompt + 38,773 completion tokens = $0.024904. A
400-pair cell reads 0.9169 accuracy (P 0.8855 / R 0.9575 / F1 0.9201, rank 4,
recent-rename recall 1.00) and 0.9087 at the fixed 0.5 cut for 50,073 + 19,002
tokens = $0.012336; the wider cell buys precision at some recall, the same
trade-off the OpenSanctions sweep shows. A two-sided arm (`--gate-below=800`)
also reads the 442 below-cut pairs (1,242 evaluated, 1 promoted): **0.9213
accuracy** (P 0.9309 / R 0.9100 / F1 0.9204, rank 4 of 21) and 0.9138 at the
fixed 0.5 cut for 156,907 + 58,333 tokens = $0.038325 — only one below-cut
pair in this corpus is a true match, so the below half buys +0.19 points. A
re-run with the labelled audit (`--gate-audit=true`, run `52105632150`) reads
0.9194 (385 accepted / 857 rejected, 156,907 + 58,306 tokens = $0.038314) and
locates the error: 95 of the 416 rejected above-cut pairs are true matches,
almost all given a verdict near 0 — confident wrongness that a verdict
threshold cannot separate.
A conflict-framed second opinion on the above-margin rejections
(`--gate-second-opinion=true`) re-asks 417 of the 858 rejected pairs at
threshold 0.5 and recovers 80 (43 true; 259,894 + 81,383 tokens = $0.059214)
for 0.9181 accuracy / 0.9100 at the cut, and 416 / 37 (19 true) at threshold
0.6 (259,644 + 81,174 tokens = $0.059100) for 0.9194 / 0.9113 — both inside
the model's run-to-run spread on the same pairs (0.9194-0.9213), so the
option stays off by default. The labelled audit counts the recovered pairs in
an `above-recovered` population (43 of 80 and 19 of 37 positive). Restricting
the re-ask to rejections at base >= 0.999 (`secondOpinionBaseFloor`, now the
default) re-asks 59 pairs and recovers 16 (14 true; 171,580 + 61,663 tokens =
$0.041321): **0.9238 accuracy** (P 0.9291 / R 0.9175 / F1 0.9233, rank 4 of
21), 0.9156 at the fixed 0.5 cut and recent-rename recall 0.85; a
full-width cell (1,300 pairs, 288 re-asked, 82 recovered of which 69 true)
reads 0.8906 (rank 5), so width 800 remains the optimum.
A calibrated gate policy fitted from a prior audit's labelled rows
(`--gate-policy=<report>`, `calibrateGatePolicy`) overrules the saturated
above-margin rejection stratum (60 pairs / 54 true) and keeps those pairs at
their base score without re-asking. The shipped table is a joint
selective-risk certificate (Bonferroni over the eight strata, local
confidence 0.99375, selective risk 1 - lower / upper against
`riskTolerance` 0.5; the bin's risk is 0.340). On the runner it reads
**0.93625 accuracy** (P 0.9267 / R 0.9475 / F1 0.93696, 0.928125 at the
fixed 0.5 cut, recent-rename recall 0.99, rank 4 of 21) with 59 rejections
overruled, 0 re-asks and 156,907 + 58,267 tokens = $0.038321 — +1.25 points
over the 0.9238 floor cell and 7.3 % cheaper. Re-measured under the shipped
joint certificate (`4fb836b`, runner `52150635427`) the arm overrules the
same 59 rejections and reads **0.935 accuracy** (P 0.9265 / R 0.945, F1
0.9356, 0.926875 at the cut, rank 4 of 21, 156,907 + 58,151 tokens =
$0.038269) — inside the model's run-to-run spread.
An independent cross-vendor reviewer on the above-margin rejections
(`--gate-reviewer=true`, Zhipu) is refuted at both tiers. GLM-4.7-Flash
free reviews 257 rejections and recovers 73, only 4 true (every score 0,
0.5 or 1): accuracy drops to **0.896875** (P 0.9228 / R 0.86625, rank 5 of
21, 178,845 + 65,638 tokens = $0.038322). Paid GLM-4.7 reviews 258 and
recovers 22 (10 true) for **0.935625** (P 0.9144 / R 0.96125, rank 4,
220,715 + 77,088 tokens = $0.117720, 3.1x the policy cell). The arm stays
off by default. Neutral re-asks and reviews are now counted by cause
(`secondOpinionUnparseable` / `CircuitOpen` / `RequestFailed` / `Declined`
and the `reviewer*` four) and printed in the markdown notes.
`--gate-policy`, `--gate-pairs`, `--gate-below`, `--gate-beyond`, `--gate-beyond-reject-below`,
`--gate-promotion-threshold`, `--gate-second-opinion`,
`--gate-second-opinion-threshold`, `--gate-second-opinion-floor`,
`--gate-batch`, `--gate-audit`,
`--gate-reviewer`, `--gate-reviewer-model`, `--gate-reviewer-threshold`,
`--gate-reviewer-floor`,
`--gate-budget`, `--gate-max-tokens` and `--gate-model` are
validated before a request is made; the board reports the baseline reading
unchanged so the gated arm never replaces the token-free headline.
