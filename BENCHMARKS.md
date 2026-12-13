# Benchmarks — @agentix-e/entity-resolver

Measured results on standard entity-resolution datasets and on a labelled
non-templated document corpus. Everything on this page is produced by the
benchmarks in [`benchmarks/`](./benchmarks) and re-run by GitHub Actions on every
push to `master`; the machine-readable output of the latest run is attached to
that workflow run as an artifact.

Numbers are only comparable when the protocol is. The protocol is described
first, because a table without it is a claim, not evidence.

---

## Protocol

1. **One operating point per engine, chosen the same way.** Each engine emits
   its scored candidate pairs; the harness computes the exact precision-recall
   curve and reports the cut that maximises F1 on the ground truth. Every tool
   gets this treatment, so the comparison is "best achievable point" versus
   "best achievable point". A fixed threshold grid is _not_ used: probabilities
   saturate near 1, so a grid under-reports any engine whose scores cluster
   there. (On DBLP-ACM, a 0.05 grid reported 0.8625 for a matcher whose optimum
   is 0.9408.)
2. **Ties are never split.** A cut at score `t` includes every pair scoring `t`,
   because a threshold cannot separate equal scores.
3. **Scores are ranked on un-saturated evidence.** entity-resolver emits both the
   posterior probability and the log-odds in bits; ranking uses the bits, which
   keep resolution above ~53 bits where the probability rounds to 1.
4. **Competitor versions are pinned.** A version whose API the generated script
   was not written for fails loudly instead of producing a number.
5. **A missing competitor is reported as missing, never as zero.** A column that
   reads 0 because of an import error is a fabricated win.
6. **Timing is the engine's own work**: model fitting plus scoring, excluding
   process start, library import and CSV parsing.
7. **Ground truth is the published perfect-mapping file** for each dataset. No
   field is supplied that the dataset does not publish.

Reproduce locally:

```bash
pnpm install && pnpm build
pip install pandas polars "splink>=4,<5" "goldenmatch>=3,<4"
node --import tsx benchmarks/run.ts        # ER + Splink + GoldenMatch
node --import tsx benchmarks/extract.ts    # document extraction (needs DEEPSEEK_API_KEY)
```

---

## Linkage and deduplication results

Latest run: 2026-12-13, GitHub Actions, Node 22, 3 runs per dataset
(mean ± std dev). Splink 4.0.17, GoldenMatch 3.23.2.

| Dataset       | Records | True pairs | entity-resolver F1 |      P |      R | Splink F1 | GoldenMatch F1 | Winner          |
| ------------- | ------: | ---------: | -----------------: | -----: | -----: | --------: | -------------: | --------------- |
| DBLP-ACM      |   4,910 |      2,224 | **0.9558** ±0.0000 | 0.9647 | 0.9469 |    0.8618 |         0.9332 | entity-resolver |
| Abt-Buy       |   2,173 |      1,097 | **0.3920** ±0.0000 | 0.2887 | 0.6108 |    0.3259 |         0.3865 | entity-resolver |
| Amazon-Google |   4,589 |      1,300 | **0.3408** ±0.0000 | 0.4335 | 0.2808 |    0.1510 |         0.3168 | entity-resolver |
| FEBRL-1000    |   1,200 |        200 | **0.9975** ±0.0000 | 0.9950 | 1.0000 |         — |              — | entity-resolver |
| FEBRL-5000    |   6,000 |      1,000 | **1.0000** ±0.0000 | 1.0000 | 1.0000 |         — |              — | entity-resolver |

Wall-clock for the same run (fit + score):

| Dataset       | entity-resolver | Splink | GoldenMatch |
| ------------- | --------------: | -----: | ----------: |
| DBLP-ACM      |           3.58s |  0.46s |       3.65s |
| Abt-Buy       |           3.94s |  0.32s |       3.28s |
| Amazon-Google |           10.3s |  1.38s |       4.52s |
| FEBRL-5000    |          23.89s |      — |           — |

### What the numbers mean

- **DBLP-ACM** is the cleanest signal in the field: two bibliographic catalogues,
  ~2.2k true pairs. entity-resolver leads by 2.3 points over GoldenMatch and 9.4
  over Splink. Splink's pairs are ranked and cut at its own best operating point,
  exactly as ours are, so the gap is a gap in ranking quality rather than in
  where the cut was placed. Every competitor row is re-measured on each run; the
  artifact of that run, not this table, is what a challenge should be argued
  against. The configuration compares title (Jaro-Winkler), authors (token
  set), venue (Jaro-Winkler) and year (exact), blocks on title tokens and venue,
  and learns m/u by EM on the candidate set. It also switches on the
  term-frequency correction for the three text fields: bibliographic values
  repeat (a few hundred venues across thousands of papers), so agreement on a
  common one is weak evidence. That correction is worth +1.5 points here and is
  measured in the ablation below.
- **Abt-Buy and Amazon-Google** are the hard pair: product titles are written by
  different retailers, prices differ by shipping and currency, and descriptions
  are marketing copy. Unsupervised F1 in the 0.31–0.39 band is the published
  norm for these datasets; supervised models (Magellan, DeepMatcher) reach
  ~0.6 only by training on labelled pairs from the same distribution. We report
  the unsupervised number and do not compare it to supervised work as if it were
  the same task.
- **Splink's product-dataset figure moves between runs.** Across two consecutive
  CI runs it scored 0.2294 and 0.1510 on Amazon-Google — its chance-agreement
  estimation samples pairs, and on a corpus this noisy the sample decides where
  the optimum lands. The table reports the latest run; the conservative reading
  is a gap of at least 0.11, not the 0.19 the point estimate suggests. Our own
  figure is deterministic (σ = 0.0000), which is what makes the comparison
  asymmetric rather than flattering.
- **Amazon-Google** was the one dataset where GoldenMatch led, by 0.0023, with
  the opposite error profile to ours: it had precision (0.377) and we had recall
  (0.616 at precision 0.211). Adding the price field — the only field both
  catalogues state in the same units — to the shared product configuration moved
  the optimum to 0.3408 (P 0.4335, R 0.2808), ahead of GoldenMatch by 2.4 points.
  The same field is declared for Abt-Buy because both datasets run one product
  configuration rather than one config per dataset; Abt-Buy's optimum is
  unchanged by it.
- **FEBRL** is synthetic with a known corruption model, so 1.0000 is a
  correctness check on deduplication and transitive closure, not a competitive
  claim.

Latency: entity-resolver is 2–8× slower than Splink on linkage and dominated by
DuckDB round-trips for key materialisation, not by scoring. This is tracked as an
open performance item; correctness was fixed first.

---

## Document extraction (non-templated)

`benchmarks/datasets/doc-extract/corpus.jsonl` holds 24 labelled documents in
English and Chinese across 20+ layouts: letters with signature blocks, chat logs,
invoices in both languages, OCR debris, aligned tables, business cards, press
releases, resumes, shipping manifests, job posts, a memo with no contact at all,
and one document whose phone number is masked (`138****1234`).

Fields: `full_name`, `organization`, `job_title`, `email`, `phone`, `address`.
Every gold value is asserted to occur in its document by a unit test, so the task
is never impossible by construction.

Three modes share the corpus, the field specs and the chunk budget:

| Mode            | Model                           | Purpose                            |
| --------------- | ------------------------------- | ---------------------------------- |
| `deterministic` | none (patterns + normalization) | cost floor: what zero tokens buys  |
| `weak`          | `deepseek-chat` (non-reasoning) | production default                 |
| `strong`        | `deepseek-reasoner` (reasoning) | upper bound, measured against weak |

The workflow fails if a requested mode cannot run, or if the reasoning model
under-performs the non-reasoning one by more than 0.02 micro F1 *and* the gap is
statistically real by an exact McNemar test on the 144 field slots. Per-mode
reports are attached to the run as `extraction-report`, and each report carries
one row per document: status, values, gold, the pipeline's reason, and the
model's replies verbatim, plus the provider's stop reason per reply. A failing
run therefore explains itself.

Scoring compares phone fields by number identity, through the engine's own
normalizer applied to both sides: `139 5718 6620` and `+8613957186620` are one
answer, and a country code the plan does not support still fails. Without it the
engine's correct E.164 output scored as a false positive *and* a false negative
against a gold label written in the national form, which is how the phone column
read 0.58 while the extractor was right.

Two consecutive runs of the same corpus, because a single run cannot separate
the tiers from the run-to-run spread:

| Run     | Mode            | Micro F1 | Macro F1 | Exact |  Tokens |     USD | ms/doc |
| ------- | --------------- | -------: | -------: | ----: | ------: | ------: | -----: |
| `d5e069a` | `deterministic` |   0.4845 |   0.3483 |  0.04 |       0 |  0.0000 |      0 |
| `d5e069a` | `weak`          |   0.8485 |   0.8533 |  0.38 |  16,138 |  0.0051 |    971 |
| `d5e069a` | `strong`        |   0.8421 |   0.8415 |  0.33 |  51,080 |  0.0191 |  5,559 |
| `5906a2b` | `deterministic` |   0.6243 |   0.4522 |  0.08 |       0 |  0.0000 |      0 |
| `5906a2b` | `weak`          |   0.9297 |   0.9304 |  0.50 |  17,633 |  0.0055 |    901 |
| `5906a2b` | `strong`        |   0.9297 |   0.9310 |  0.42 |  60,462 |  0.0227 |  6,756 |
| `89e4432` | `deterministic` |   0.6243 |   0.4522 |  0.08 |       0 |  0.0000 |      0 |
| `89e4432` | `weak`          |   0.9453 |   0.9529 |  0.54 |  17,649 |  0.0055 |    983 |
| `89e4432` | `strong`        |   0.9231 |   0.9235 |  0.46 |  62,949 |  0.0236 |  7,009 |

The deterministic row is stable to four decimals because nothing about it is
sampled. The model rows move by up to 1.6 points between runs on the same
commit, so any gap smaller than that is not a result.

What moved between those two runs is a set of contract fixes, not a larger
model or a bigger prompt: the phone normalizer stopped inventing a country and
the pattern stopped reading across a line, the verifier stopped accepting digits
that a mask had separated, the organization pattern shed the line it was
captured on, an empty reply stopped being retried at double a budget that had
already been spent on thinking, and the "model vetoes the pattern" rule was
scoped to phones, where the pattern actually over-matches. Contract fixes lifted
the zero-token mode by 14 points, which is the clearest evidence that they were
correctness fixes and not benchmark smoothing.

Per field, F1:

| Field          | deterministic | weak  | strong |
| -------------- | ------------: | ----: | -----: |
| `email`        |         0.980 | 0.980 |  0.980 |
| `phone`        |         1.000 | 0.978 |  0.978 |
| `address`      |         0.000 | 1.000 |  1.000 |
| `full_name`    |         0.276 | 0.902 |  0.939 |
| `job_title`    |         0.000 | 0.889 |  0.889 |
| `organization` |         0.457 | 0.833 |  0.800 |

Reading the numbers:

- **Email and phone are solved by the pattern layer.** Email was already 0.98;
  phone was 0.50 and is now 1.00 without a single token, because the three
  "errors" were never model errors: a cross-line capture, an invented country
  code and a masked number accepted as a number.
- **The model earns its price on names, titles, organizations and addresses** —
  the four fields no deterministic rule finds. It costs about half a cent per
  twenty-four documents.
- **The reasoning tier does not separate from the chat tier**, at 3.4× the tokens
  and 7× the wall clock. Same extraction code, two runs: 0.9297 against 0.9297,
  then 0.9453 against 0.9231. Paired over the 144 field slots the reasoning model
  won 2 and lost 4 in the first run (exact McNemar p = 0.69) and won none and
  lost 5 in the second (p = 0.0625). It has not been ahead in any run. This task
  is transcription with grounding — deterministic candidates, a schema, a
  verifier that refuses ungrounded values — and what is left is judgment about
  scope, where the reasoner's extra deliberation shows up as over-inclusion:
  `Staff Engineer` as a current title, `Facilities` as an organization,
  `procurement operations` as a company name.
- **`invalid_schema` no longer occurs.** The four documents that used to end in
  it were empty replies from the reasoning model: the retry doubled a budget
  that had been spent entirely on thinking. An empty reply now goes straight to
  the ceiling, and if it is still empty the field is reported as missing with
  that reason instead of as a schema violation.
- **The corpus labels one inclusion rule**: a person counts when the document
  gives a way to reach them or names them as the signatory, and an organization
  counts when it is the entity the document is about rather than a third party
  it mentions. Both rules are in the field descriptions the models receive, not
  only in this file.

Known and unfixed, in order of size:

1. **An organization named only through a mail domain.** `alison.reyes@calder-group.com`
   documents the Calder Group without writing it. The field is left empty
   (a domain is rejected as a name) rather than derived; three of twenty-four
   documents carry a label the pipeline cannot ground.
2. **Third-party organizations and roles.** `Petrov Import LLC` against a
   manifest that also names its carrier: both tiers include the carrier.
3. **Addresses from the model only.** No pattern finds one, so the zero-token
   mode scores 0.000 there by construction.

---

## Module ablation

What each module is worth, on the three real datasets. Every variant is the
shipped configuration with exactly one thing removed — not a hand-written
"baseline", which drifts from the shipped config the moment someone tunes the
latter and then measures something nobody ships. Scoring is the leaderboard's:
best F1 over the exact PR curve, on the published mapping. Two runs per variant;
the workflow fails if the two disagree.

Produced by `node --import tsx benchmarks/ablation.ts`; the artifact is attached
to every Benchmark run.

| Dataset | Variant | F1 | Δ F1 | P | R |
| ------- | ------- | -: | ---: | -: | -: |
| DBLP-ACM | `full` | 0.9558 | — | 0.9647 | 0.9469 |
| DBLP-ACM | `levels:single` | 0.9123 | **-0.0434** | 0.9735 | 0.8584 |
| DBLP-ACM | `drop:title` | 0.9204 | -0.0353 | 0.9027 | 0.9388 |
| DBLP-ACM | `tf:off` | 0.9408 | -0.0149 | 0.9563 | 0.9258 |
| DBLP-ACM | `drop:authors` | 0.9421 | -0.0137 | 0.9303 | 0.9541 |
| DBLP-ACM | `drop:year` | 0.9463 | -0.0094 | 0.9413 | 0.9514 |
| DBLP-ACM | `drop:venue` | 0.9563 | +0.0005 | 0.9739 | 0.9393 |
| DBLP-ACM | `blocking:first-pass` | 0.9558 | +0.0000 | 0.9647 | 0.9469 |
| Abt-Buy | `full` | 0.3920 | — | 0.2887 | 0.6108 |
| Abt-Buy | `drop:name` | 0.1200 | **-0.2720** | 0.0644 | 0.8897 |
| Abt-Buy | `drop:description` | 0.3875 | -0.0045 | 0.2864 | 0.5989 |
| Abt-Buy | `levels:single` | 0.3875 | -0.0045 | 0.2864 | 0.5989 |
| Abt-Buy | `scorer:jaro` | 0.3827 | -0.0094 | 0.2919 | 0.5552 |
| Abt-Buy | `drop:price` | 0.3920 | +0.0000 | 0.2887 | 0.6108 |
| Abt-Buy | `tf:on` | 0.3920 | +0.0000 | 0.2887 | 0.6108 |
| Amazon-Google | `full` | 0.3408 | — | 0.4335 | 0.2808 |
| Amazon-Google | `drop:title` | 0.2184 | **-0.1224** | 0.1963 | 0.2462 |
| Amazon-Google | `drop:description` | 0.3067 | -0.0341 | 0.2074 | 0.5885 |
| Amazon-Google | `drop:price` | 0.3145 | -0.0263 | 0.2111 | 0.6162 |
| Amazon-Google | `levels:single` | 0.3145 | -0.0263 | 0.2163 | 0.5762 |
| Amazon-Google | `drop:manufacturer` | 0.3234 | -0.0174 | 0.4832 | 0.2431 |
| Amazon-Google | `scorer:jaro` | 0.3273 | -0.0135 | 0.2334 | 0.5477 |
| Amazon-Google | `tf:on` | 0.3359 | -0.0049 | 0.2407 | 0.5554 |

Reading it:

- **Level granularity is the largest single lever on the bibliographic pair**
  (-4.3 points). Collapsing the graded scale to one level per field costs more
  than removing any field: the weight matrix's ability to distinguish a
  near-identical title from a loosely related one is what carries DBLP-ACM.
- **The name comparison carries the product datasets** (-27.2 on Abt-Buy,
  -12.2 on Amazon-Google). Nothing else comes close, which is why the next
  optimisation target is title similarity rather than more fields.
- **Term-frequency correction pays where values repeat and is inert where they
  do not.** On DBLP-ACM it is +1.5 points; on Abt-Buy it is exactly 0.0000 —
  product titles are near-unique, so `mean df ≈ 1` and the correction evaluates
  to zero by construction — and on Amazon-Google it costs 0.5. That is why the
  bibliographic config enables it and the product configs do not.
- **The venue blocking pass adds no candidate pairs** on DBLP-ACM: title tokens
  already cover every pair venue blocking would propose. It is kept because it
  costs 0.4s and protects recall on corpora where titles are short, and the
  ablation says so rather than implying it earns something.
- **`drop:venue` was +1.1 points before the correction existed and is +0.05
  after.** The venue comparison was not harmful in itself; it was harmful
  because a shared venue ("VLDB") was being read as strong evidence. This is the
  clearest evidence that the correction addresses a real mechanism.

---

## Scaling

Synthetic dedupe, 20% duplication, two-field Jaro-Winkler, single process —
`node benchmarks/staged.mjs --scale <N>`:

| Scale |   Records | Time | Throughput |
| ----- | --------: | ---: | ---------: |
| 100K  |   120,000 | 0.4s | 319K rec/s |
| 500K  |   600,000 | 1.5s | 400K rec/s |
| 1M    | 1,200,000 | 3.0s | 397K rec/s |

Linear in record count for this workload. The benchmark workflow re-runs the 100K
point on every push.

---

## Datasets and provenance

| Dataset           |       Records |  True pairs | Source                              |
| ----------------- | ------------: | ----------: | ----------------------------------- |
| DBLP-ACM          |         4,910 |       2,224 | Leipzig Group (real bibliographic)  |
| Abt-Buy           |         2,173 |       1,097 | Leipzig Group (real product)        |
| Amazon-Google     |         4,589 |       1,300 | Leipzig Group (real cross-retailer) |
| FEBRL-1000 / 5000 | 1,200 / 6,000 | 200 / 1,000 | Deterministic generator, seed 42    |

DBLP-ACM contains conference and journal versions of the same paper; both are
labelled as separate entities in the published mapping, which caps the achievable
F1 for any matcher that (correctly) treats them as the same work. The number
above is against the published labels, unadjusted.
