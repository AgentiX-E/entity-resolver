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
