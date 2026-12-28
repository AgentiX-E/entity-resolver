# entity-resolver

**Entity resolution for Node.js and the browser — DuckDB-powered, TypeScript-first.**

Identifies duplicate records across datasets without unique identifiers. Runs Fellegi-Sunter probabilistic matching with DuckDB SQL pushdown. Verified linear O(N) scaling from 1K to 1M records at ~400K rec/s (20% duplication rate).

```bash
npm install @agentix-e/entity-resolver
```

One package, one install. Features are exposed as subpath entry points so you only
pull in the code your runtime needs:

| Import                               | Runtime                          | Adds                                                                                    |
| ------------------------------------ | -------------------------------- | --------------------------------------------------------------------------------------- |
| `@agentix-e/entity-resolver`         | any JS runtime                   | core engine: pipeline, scorers, blocking, clustering, evaluation, PPRL, active learning |
| `@agentix-e/entity-resolver/node`    | Node.js                          | DuckDB / PostgreSQL stores, `resolveStorage`, SQL backends                              |
| `@agentix-e/entity-resolver/browser` | browser                          | IndexedDB + DuckDB WASM stores, `resolveBrowserStorage`, worker pool                    |
| `@agentix-e/entity-resolver/extract` | any JS runtime                   | document and text entity extraction (patterns + ONNX + LLM)                             |
| `@agentix-e/entity-resolver/visual`  | browser / DOM                    | diagnostic data API, headless state machines, Web Components                            |
| `@agentix-e/entity-resolver/studio`  | browser / DOM                    | interactive pair-review session for human-in-the-loop labeling                          |
| `@agentix-e/entity-resolver/server`  | Node.js                          | stateless HTTP / MCP service                                                            |
| `@agentix-e/entity-resolver/cli`     | Node.js (bin: `entity-resolver`) | command-line tool                                                                       |

Optional model runtimes (`@xenova/transformers`, `@huggingface/transformers`,
`gliner`, `@duckdb/duckdb-wasm`) are optional peer dependencies; install only the
ones your workload uses. The package never loads them unless you call the
corresponding feature.

## Performance

| Scale  | Records       | Time     | Throughput     |
| ------ | ------------- | -------- | -------------- |
| 100K   | 120,000       | 0.4s     | 319K rec/s     |
| 500K   | 600,000       | 1.5s     | 400K rec/s     |
| **1M** | **1,200,000** | **3.0s** | **397K rec/s** |

_2-field jaro_winkler, DuckDB SQL pushdown, 20% duplication rate. Measured with warm-up, 3-iteration mean. Higher duplication rates yield lower throughput (see [BENCHMARKS.md](BENCHMARKS.md) for high-density benchmarks at ~28K rec/s)._

## Quick Start

```ts
import { runPipeline, autoConfigure } from '@agentix-e/entity-resolver';
import { NodeDuckDBBackend } from '@agentix-e/entity-resolver/node';

const records = [
  { name: 'John Smith', city: 'NYC' },
  { name: 'Jon Smith', city: 'NYC' },
  { name: 'Jane Doe', city: 'LA' },
];

// Auto-detect fields and blocking strategy
const { config } = autoConfigure(records);

// Fast path: in-memory pipeline (<10K records)
const result = await runPipeline(records, config);

// Scale path: DuckDB SQL pushdown (≥10K records)
const be = new NodeDuckDBBackend(':memory:');
const sqlResult = await runPipeline(records, config, { sqlBackend: be });
await be.close();
```

## Persistence Layer

Persistence is contract-first: the root entry point defines `IEntityStore` and
`IStorageProvider` plus `StorageRegistry`/`resolveEntityStore`, and imports no
database driver. The runtime entry points provide environment defaults and allow
hosts to inject their own engine without coupling the pipeline to a database:

```ts
import { resolveStorage } from '@agentix-e/entity-resolver/node';

// Node default: embedded DuckDB (in-memory unless duckdbPath is set)
const { store, persistent, degraded } = await resolveStorage();

// Durable embedded file, or PostgreSQL
const durable = await resolveStorage({ backend: 'duckdb', duckdbPath: './er.duckdb' });
const pg = await resolveStorage({
  backend: 'postgres',
  pgConfig: { host: 'pg.internal', database: 'er', user: 'er', password: process.env.PG_PASSWORD },
});

// Host-defined engine: inject a ready store or an IStorageProvider
const custom = await resolveStorage({
  store: myEntityStore,
  backend: 'my-engine',
  persistent: true,
});
```

The `browser` entry point mirrors the same contract with `resolveBrowserStorage()`
(`memory` / `indexeddb` / `duckdb-wasm`), defaulting `'auto'` to durable
IndexedDB. DuckDB WASM gains opt-in OPFS persistence (`persistence: 'opfs'`).
Resolution results report `backend`, `persistent` and `degraded`; failed engines
fall back to memory unless `fallbackToMemory: false`.
See [docs/guide/storage-backends.md](docs/guide/storage-backends.md).

## Features

**Pipeline:**

- Fellegi-Sunter Expectation-Maximization with m/u probability estimation
- DuckDB SQL pushdown: blocking → comparison → scoring in C++ engine
- Inline prefix filter prevents O(N²) pair explosion on diverse datasets
- Automatic configuration detection from dataset field types
- Deterministic result projection: `toCanonicalResult(result)` sorts every collection and drops the wall-clock field, so `JSON.stringify(...)` is reproducible across runs

**Comparators (27 entries, 26 measures):**
`exact` · `levenshtein` · `damerau_levenshtein` · `jaro` · `jaro_winkler` · `dice` · `jaccard` · `overlap` · `lcs` · `soundex` · `double_metaphone` · `token_sort` · `token_set` · `digit_token_set` · `cjk_pinyin` · `cjk_org` · `cjk_stroke` · `tfidf_cosine` · `qgram_tfidf` · `qgram_jaccard` · `ensemble` · `org_ensemble` · `alias_set` · `numeric_diff` · `date_diff` · `boolean_match` · `radial`

Two pipeline-fitted comparators sit outside the registry: `idf_cosine` (corpus-weighted token cosine) and `embedding_cosine` (provider-agnostic embedding cosine over an injected `IEmbeddingProvider`, optionally composing several `textFields` into one text, budget-guarded and cached per text; JS and DuckDB paths agree). `withSemanticView` appends a calibrated `embedding_cosine` view (title-only or composed `title + description`) from the shipped `TITLE_SEMANTIC_LEVELS` / `COMPOSED_SEMANTIC_LEVELS` ladders — the same constants the embedding study measures — and returns a copy without mutating the input; `withCompositeSemanticView` is the measured composite view as the default semantic preset. Separately, `withContinuousAggregation` / `continuousAggregation` fits a label-free exponential tilt on the raw comparison scores (chance distribution estimated from random record pairs, zero labels, zero provider calls): it was positive on the pre-digit-ladder WDC Products multi-class grid, but on the current configuration (digit-run ladder and the five-level pair-wise title ladder) it is negative on both grids (mean -0.1222 pair F1 on the nine pair-wise cells; -0.0940 F1 / -0.0348 B-cubed on the nine multi-class cells, 0/9 cells each) and remains an explicit experimental opt-in, not a shipped default (see `BENCHMARKS.md`). `mergePolicy: 'unique'` swaps the default connected-components closure for greedy one-to-one matching (`uniqueMapping`, dispatched by the exported `clusterScoredPairs` on both the in-memory and SQL pushdown paths): **+0.0407 mean B-cubed at the best point (9/9 cells)** and +0.0115 at the fixed cut on the WDC Products multi-class grid, zero tokens; opt-in because one-to-one caps an entity at two records (see `BENCHMARKS.md`). The in-memory, SQL pushdown and streaming SQL paths now share one parameter-estimation chain (same candidate pairs, same deterministic chance sample, same prior clamp) and agree to 1.4e-6 on weight and to the bit on cut and pair count; `sql-parity.test.ts` pins it on a real DuckDB.

**CJK & cross-script linkage:**

- Embedded OpenCC Traditional→Simplified, pypinyin and Hepburn/Revised-Romanization tables (no runtime I/O)
- Shared CJK-aware tokenizer (overlapping bigrams, voiced kana preserved) across the JS and DuckDB SQL paths
- `cjk_pinyin` scorer linking Hanzi, pinyin, kana, Hangul and romaji spellings in either name order; `cjk_org` scorer comparing legal-form-stripped brand cores across scripts and abbreviations; `cjk_stroke` visual scorer comparing per-character stroke sequences (a 20,901-character embedded decomposition table) across OCR-style glyph confusions; `stroke` blocking transform emitting full and single-stroke-deletion stroke keys; `cjk_fold` and `cjk_romanize` blocking transforms
- Chinese-variants benchmark: 1.0000 F1 vs Splink 0.4918 and GoldenMatch 0.2000-0.3019 (the zero-config controller is environment-dependent there; 0.3019 in CI)
- Japanese/Korean-variants benchmark: 1.0000 F1 vs Splink 0.1550 and GoldenMatch 0.1053
- Chinese-hospital-aliases benchmark: 0.9330 F1 vs Splink 0.6736 and GoldenMatch 0.0000 (0 pairs predicted)
- Chinese-field-ambiguity benchmark: 1.0000 F1; every dropped comparison costs 0.2857 F1 (Splink 1.0000, GoldenMatch 0.5556)
- Chinese-glyph-variants benchmark: 1.0000 F1 vs Splink 0.6466 and GoldenMatch 0.8350; the `cjk_stroke` ladder scores 1.0000 where `cjk_pinyin` 0.9381, `jaro_winkler` 0.9235 and `token_set` 0.7917, and the `stroke` blocking transform recovers 8 opaque pairs plain blocking misses (see `BENCHMARKS.md`)

**Person-record and product linkage:**

- FEBRL-3 / FEBRL-4 (the published FEBRL generator, Christen and Churches 2004): 0.9982 / 0.9996 F1 vs Splink 0.8690 / 0.8884 and GoldenMatch 0.9731 / 0.9911; zero labels, zero tokens
- Zero-config on retail catalogues: `autoConfigure` no longer treats a uniquely-valued title or description as a surrogate key, types long digit-bearing `name` columns as product titles and adds a digit-token comparison for model-number-heavy titles, lifting Abt-Buy zero-config F1 from 0.0334 to **0.6342** (tuned 0.6481)
- Organization-core and catalogue-schema scoring: `org_ensemble` scores the raw ensemble and the legal-form/parenthetical-gloss-stripped core (shared with the SQL scalar UDF path), credit columns (`artist`, `performer`, `composer`) type as `name`, bracket-list columns are multi-valued `token_sort`, schema-named model/part numbers compare exactly and unit-suffixed integer columns (`storage_gb`, `read_speed_mb_s`, ...) are `numeric` — lifting MaDI-Bench to **0.9133 / 0.7387 / 0.9843 / 0.7534** (companies / games / music / products) and iTunes-Amazon zero-config 0.8525 → **0.8667**, with Abt-Buy 0.6342, Amazon-Google 0.5126, Walmart-Amazon 0.6647 and Dn7 0.5734 unchanged
- Zero-config on heterogeneous schemas: `detectFields` takes the union of every record's keys (a column absent from the first record no longer disappears from the configuration) and integer amounts and three-digit prices stay `numeric` instead of being typed `phone`/`postcode`; lifts the MaDI-Bench companies domain from 0.8202 to **0.8384** with the classic boards unchanged
- Walmart-Amazon-Dn7 (Papadakis Zenodo 7252010; 2,554 x 22,074, 153 test-split positives, schema without `category`): zero-config **0.5734** F1 after unwrapping the CSV's double-quote layer (0.3087 without), tuned (six-level title ladder + exact `modelno` + BM25 `topk` k=20) **0.6403** (P 0.7120 / R 0.5817, 153/153 positives in 27,230 candidates) vs Splink 5.0.0 0.1448 and GoldenMatch 3.28.0 0.4013
- MaDI-Bench entity-matching stage (2026, pinned commit `062058d0`; gold schema mapping, raw values, zero labels, zero tokens): best F1 **0.9133 / 0.7387 / 0.9843 / 0.7776** on companies / games / music / products against the paper's P2 0.8929 / 0.6730 / 0.9484 / 0.8548 and P3 LLM 0.9068 / 0.6315 / 0.9810 / 0.6600 — ahead of both paper arms on companies, games and music, ahead of P3 on products and 0.0772 below P2 there; the board runs as the dispatch-only `MaDI Board` workflow on the runner (5 min 53 s, zero tokens, same readings; see `BENCHMARKS.md`)
- Numeric field threshold ladder from the MaDI products evidence: numeric columns compare at `0.98 / 0.95 / 0.9 / 0.8` (a 20–40% value difference lands in `not_match` instead of scoring as a weak match), lifting MaDI-Bench products to **0.7801 best / 0.7686 validation-calibrated** (0.7500 / 0.7538 / 0.8364 per source pair) with companies 0.9133, games 0.7387, music 0.9843 / 0.9748 and all 33 standard-board readings unchanged; the `MaDI Board` dispatch re-reads the same figures on the runner; a bench-side products value-normalisation arm (the paper's `lib/products_normalization.py` unit, bus/interface and inch-form-factor rules, never in the product) is **rejected**: the products macro moves 0.7801 → 0.7772 (−0.0029; 0.7672 validation-calibrated), consistent with the upstream `stage_2_norm_selection.json` where per-attribute normalisation is vacuous (spread 0.00078 < ε 0.005, `applied_to_downstream: false`), so the remaining products gap is representational rather than unit or text canonicalisation
- Un-saturated scored-pair weight: `linkRecords` and `gazetteerMatch` now emit `ScoredPair.weight` (posterior log-odds in bits) beside the saturated probability — the field was already declared and consumed downstream but never populated; the MaDI board scores the full candidate set (`matchThreshold: 0`) and applies its validation cut on the same weight ranking, lifting products from 0.7682 to **0.7776** (0.7500 / 0.7538 / 0.8288, val-calibrated 0.7660) with companies 0.9133, games 0.7387, music 0.9843 and all five classic zero-config boards unchanged
- OpenSanctions Pairs official frozen splits (2026, 755,540 expert-labelled sanction/OSINT pairs, 293 sources; authors' `eval/build_splits.py`, all six split checksums reproduced on the runner from snapshot sha256 `4044cf5f…`): zero-config Fellegi-Sunter stage **0.9437 best F1** (P 0.9459 / R 0.9415, zero tokens; 0.9432 before `6995351` tightened numeric thresholds, bit-identical across three runner runs) on the 3,000-pair analyst-judged split — **8.57 points above** the published production rule matcher (nomenklatura RegressionV1 0.8580, zero tokens), above Llama-3.1-8B (0.7653), gpt-5-nano (0.8957) and deepseek-r1-qwen-14b (0.9427, by 0.10), below gpt-4o (0.9751) through gpt-5.2-pro (0.9805) — plus 0.9439 / 0.9013 / 0.9780 / 0.9316 / 0.9470 on analyst+auto-merge / entity-disjoint / source-disjoint / temporal / script-eval (all six splits refreshed at `868207c`); multi-valued name (alias-list) columns score the best member pair by token Jaccard (`alias_set` over `token_set`: 0.8503 token_sort → 0.8735 token_set → 0.9240 ensemble members → **0.9437**), fixed 0.5 cut 0.9163, gated HF `sample_1000` 0.9503. The opt-in bounded LLM gate runs on the runner through the shipped fail-open boundary gate (label-free 0.5 boundary, 400-pair cap); a budget sweep evaluates 30 / 195 / 340 / 800 of 400 / 400 / 400 / 800 pairs at 50k / 200k / 400k / 800k tokens (53,760 + 2,464 / 188,277 + 14,277 / 378,534 + 24,167 / 582,132 + 50,536 tokens, $0.008217 / $0.030362 / $0.059761 / $0.095661) and reads **0.9437 / 0.9484 / 0.9602 / 0.9685 best and 0.9223 / 0.9484 / 0.9602 / 0.9685 at the fixed 0.5 cut** — the 800k budget clears deepseek-r1-qwen-14b (0.9427) by 2.58 points, sits 0.66 below gpt-4o (0.9751), keeps the base recall (0.9692 vs 0.9708) and lifts precision from 0.8676 to 0.9677; a 1,600-pair cell (1,600,000 tokens, $0.184802) lifts precision to 0.9836 but drops recall to 0.9508 and F1 to 0.9669, so 800 pairs is the measured optimum and the shipped gate defaults adopt it (`800` pairs / `800,000` tokens; `benchmarks/output/opensanctions-gate-budget-sweep.{json,md}`); a two-sided arm (`--gate-below=N`, `belowPairs`) reads the margin below the fixed 0.5 cut after the above pairs and promotes a confirmed pair to one bit (2/3 probability): at the same 800k budget it reads 0.9635 (400+400, 610 evaluated, 8 promoted, $0.119006) — worse than the one-sided 800-pair arm, so the shipped default stays one-sided — but **0.9735** at 1.6M tokens with the shipped 0.9 promotion threshold (800+800, 1,470 evaluated, 670 below-cut pairs read, 22 promoted all true, 1,500,815 + 99,931 tokens = $0.238117; P 0.9666 / R 0.9805; 0.9730 with every confirmation promoted), 0.16 below gpt-4o (0.9751) and 0.70 below gpt-5.2-pro (0.9805); on script_eval the two-sided 1.6M arm reads **0.9844 best = 0.9844 at the fixed 0.5 cut** (1,300 evaluated, 500 below-cut pairs, 7 promoted, 1,450,651 + 94,510 tokens = $0.229572) from 0.9470 / 0.9112; the labelled per-pair audit (`--gate-audit=true`, no extra tokens) located the two error sources: below-cut promotions were the least reliable verdicts the gate made (requiring a verdict >= 0.9 to promote moved analyst 0.9730 -> 0.9735 and script_eval 0.9836 -> 0.9844, now the shipped `promotionThreshold` default) and above-margin rejections are confident wrongness (on TGTM 95 of 416 rejected above-cut pairs are true matches); the same 200k budget on the script_eval split (145 of 400 pairs, 192,965 + 11,334 tokens, $0.030193) at `8a6800a` reads **0.9495 best and 0.9495 at the fixed 0.5 cut** from 0.9466 / 0.9096 at that commit (0.9470 / 0.9112 after the `868207c` refresh), and the gate inputs (`gate_split`, `gate_pairs`, `gate_below`, `gate_beyond`, `gate_beyond_reject_below`, `gate_promotion_threshold`, `gate_second_opinion`, `gate_second_opinion_threshold`, `gate_second_opinion_floor`, `gate_batch`, `gate_audit`, `gate_budget`, `gate_max_tokens`, `gate_model`, `gate_policy`, `gate_policy_rule`, `gate_policy_correction`) are dispatch parameters; a beyond-margin arm with a stricter rejection rule (`--gate-beyond=800 --gate-beyond-reject-below=0.25`, 1,600 pairs at 1.6M tokens) reads 0.9674 (2 uncertain, P 0.9841 / R 0.9513, $0.184827) — the model's beyond-margin rejections are confident, not uncertain, so the band cannot rescue the true matches it drops, and the default stays `beyondPairs = 0`; a batched-prompt arm (`--gate-batch=5`, 800 pairs / 800k tokens) reads 0.9682 ($0.087804, 542,457 + 42,303 tokens, 2 declined) vs 0.9685 / $0.095661 single-pair — an 8.2% saving from sharing a ~60-token instruction, far below BATCHER's 4x-7x because the record text dominates, so `pairsPerPrompt = 1` stays the default; a conflict-framed second opinion on the above-margin rejections (`--gate-second-opinion`, OpenSanctions Pairs Appendix C.1 prompt framing) re-asks 115 of them at the 2M analyst arm and recovers 2 (both false, F1 0.9728 vs 0.9735) and 416-417 on TGTM recovering 37-80 (19-43 true; 0.9181-0.9194 accuracy against 0.9194-0.9213 for the i130 cells on the same pairs), so the re-ask is within run-to-run noise and `secondOpinion` stays off (the labelled audit gains an `above-recovered` population, 14 in all); restricting the re-ask to rejections whose base posterior is >= 0.999 (`secondOpinionBaseFloor`, now the default when the arm is on) cuts the re-asked set to 40 / 89 / 59 pairs and moves all three boards the same way: analyst 0.9728 -> 0.9730, script_eval 0.9844 -> **0.9852** ($0.248952), TGTM 0.9194 -> **0.9238 accuracy** ($0.041321, 16 recovered of 59, 14 true, P 0.9291 / R 0.9175, rank 4 of 21), while widening the TGTM gate to 1,300 pairs drops it to 0.8906 (rank 5) and A calibrated gate policy (`calibrateGatePolicy`: a joint selective-risk certificate — Bonferroni over the eight base/verdict strata, exact one-sided Clopper-Pearson bounds, local confidence 0.99375, each bin's risk `1 - lower` / `upper` below `riskTolerance` 0.5, fitted from each report's labelled audit rows and applied with `--gate-policy=<report>`, no label or token at inference) overrules the saturated TGTM rejections (59 pairs / 53 true, risk 0.240; five-fold refits overrule in every fold, 0.214-0.296) and nothing on analyst or `script_eval` (2/41 and 8/88, risk 0.997 / 0.969); on the runner the policy arm reads TGTM **0.9363 accuracy** (best; P 0.9267 / R 0.9475 / F1 0.9370, 0.9281 at the cut, recent-rename recall 0.99, rank 4 of 21, 59 rejections overruled, 0 re-asks, 156,907 + 58,267 tokens = $0.038321; +1.25 points over 0.9238 and -7.3 % cost) while analyst and script_eval stay at 0.9728 and 0.9844 with zero overrules, and re-measured under the shipped joint certificate (`4fb836b`) TGTM reads **0.935 accuracy** (rank 4, same 59 overrules, $0.038269); an independent cross-vendor reviewer arm on the above-margin rejections is **refuted at both tiers**: free GLM-4.7-Flash recovers 73 of 257 TGTM reads (4 true; accuracy 0.9363 -> **0.8969**, rank 5), 25 of 157 analyst reads (0 true; F1 0.9728 -> 0.9674) and 35 of 170 script_eval reads (2 true; F1 0.9844 -> **0.9731**; the 59 neutral reviews are request failures, now counted by cause), paid GLM-4.7 recovers 22 of 258 (10 true) on TGTM for 0.9356 at 3.1x cost ($0.117720) and 2 of 157 (0 true) on analyst at 1.6x cost ($0.440643), so the arm stays off by default; neutral re-asks and reviews are counted by cause on the report (`secondOpinion*` / `reviewer*` four each) and on the audit row (`Cause`), and printed by the CLI and markdown; an acceptance-rule option (`acceptanceRule` default `'risk'`; `'floor'` keeps an accepted bin only when the joint lower bound on `P(true match | accepted)` reaches `1 - riskTolerance`, `--gate-policy-rule=floor` on the runner `52164009202` / `52164012552` / `52164015935`) reads **analyst 0.9744 F1** (P 0.9729 / R 0.9759, 26 acceptances overruled, 1,771,394 + 112,902 tokens = $0.279621, 0.07 below gpt-4o 0.9751), `script_eval` **0.9840** (P 0.9852 / R 0.9829, 9 overruled, -0.04 against 0.9844) and TGTM **0.9375 accuracy** (rank 4, 0 acceptances overruled — a certified-precision board is unaffected either way), so the floor is opt-in and `'risk'` stays the default; every bin also carries its exact binomial `pValue` and mixture likelihood-ratio `eValue`, `correction: 'holm'` runs Holm's step-down and `correction: 'ebh'` the e-BH procedure over the same eight strata (all three corrections decide identically on the three committed audits, so `'bonferroni'` stays the default); Run by the dispatch-only `External Boards Official` workflow; remaining gap to the LLM frontier is cross-script aliasing and generic role-name aliases (see `BENCHMARKS.md`); a **named-entity subset** reading re-scores the same 5,000-pair runner sample on the 4,900 pairs whose two endpoints carry a name caption (the release's relationship entities carry their schema label as caption): **0.9581 best / 0.9556 at the fixed 0.5 cut** against 0.9484 / 0.9466 on the full sample, so the sample reading is not inflated by schema-label placeholders
- OpenSanctions corpus-scale blocking board (commit `602a2203` of the gated release: 1,002,093 entities, 459,763 clusters, 755,540 labelled pairs, 293 sources, pairs sha256 `4044cf5f…`): the shipped word-token keys keep **0.9755** of all labelled positives — 0.9815 on the named-entity subset of 493,341 pairs — and prune 0.1730 (0.1675) of negatives, while the shipped corpus-wide frequency ceiling (10,021 records at 1M) drops 11 tokens (including the placeholder `occupancy`), makes 508,058 entities emit no key and keeps **0.9767** of named positives in 967.8M raw candidate pairs (99.81% reduction vs the 502.09B Cartesian space; 0.5473 of all positives, the placeholder pairs being unmatchable by any frequency-safe token); `primary_exact` keeps 0.7344 (0.5447) at 0.9666 (0.9671) prune; the unpruned raw sum is 96.37B pairs (80.81% reduction) and **92.8% of it is one key** (`occupancy`, 422,942 entities) because 505,425 entities (50.4% of the corpus) are relationship entities whose caption is their schema label; a seventh family, the shipped character tri-gram tokenisation (`name_trigrams`), reads 0.9714 named recall (below the word-token pass) at 0.0987 negative prune and a 703.0B raw block-pair sum — larger than the 502.09B Cartesian space because `name:pan` alone holds 447,856 entities — so tri-gram blocking is rejected at corpus scale; an eighth family, word tokens after deterministic Cyrillic / Greek / Arabic / Hebrew transliteration (`name_tokens_translit`, `transliterate` blocking transform), bridges cross-script pairs at blocking time and lifts named recall to **0.9920** (cluster recall 0.9790) at 0.1513 negative prune and the same 0.81 raw reduction, cutting uncovered named positives from 5,924 to **2,556** (0.80% of named positives); the residual is dominated by word-boundary differences (`RA NAM 3` vs `Ranam 3`), translated aliases and Hanzi↔pinyin romanisation (`杨慧` vs `Yang Hui`); two further shipped transforms are measured on the same board — `pinyin` (Hanzi runs expanded to pinyin syllables plus a concatenated syllable token) covers 2 residual named positives on top of plain word tokens (misses 5,924 → 5,922 at 0.807561 reduction) and `compact_boundaries` (compact two/three-word windows containing a digit) covers 11 (misses 5,924 → 5,913 at the unchanged 0.808070 reduction and 0.1730 prune), both far below the transliteration family but with negligible candidate cost; the dispatch-only `OpenSanctions Corpus Blocking` workflow runs all ten key families on the runner in about 6 min, zero tokens
- Provider-agnostic embedding comparator, Zhipu Embedding-3 arm (opt-in `--provider=zhipu`, dispatch input `embedding_provider=zhipu`; 2,048-d, API key only injected for that dispatch): 18 WDC Products cells, 931,545 input tokens = **CNY 0.4658** at CNY 0.5 per million tokens, reads mean ΔF1 title **+0.0021** (7/9) and composite **+0.0084** (8/9) on the pair-wise grid (local ONNX bge-small -0.0059 / +0.0062) and **+0.0061 / +0.0115** on the multi-class grid (local +0.0057 / +0.0076), with B³ -0.0006 / -0.0026. The node `ApiEmbeddingProvider` now rejects a non-2xx response with its status and body, declares `Content-Length` instead of streaming chunked (Zhipu rejects chunked bodies with code 1210), and takes `maxInputChars` (surrogate-safe truncation; Zhipu arm caps at 5,000 chars against the 3,072-token single-text ceiling). Artifact: `benchmarks/output/embedding-report-zhipu.{json,md}`
- NCVR 5-party official archive (Leipzig benchmark, 5 x 1,000,000 voter rows; fetched from a public GitHub LFS mirror, sha256 `4cecc0dd…`, after the Leipzig host timed out): 20,000 pairs (10,000 positive from shared `recid`, 10,000 same-surname-block negatives, seed 42) read **0.9930 best F1** (P 0.9938 / R 0.9923, λ 0.9819, 1.6 s, zero tokens) with zero-config `name:alias_set`, `firstName` / `lastName` ensembles, `address` token-sort and Jaro-Winkler `postcode`; the fixed 0.5 cut saturates at 0.6677 on block negatives, while the random-negative variant reads **0.9997 best F1** and **0.9996 at the fixed 0.5 cut** (λ 0.5002, 1.6 s) — the EM prior is calibrated for an unbiased pair sample
- Keyed-catalogue neighbour budget: when a schema carries a non-unique `identifier` column, the automatic BM25 `topk` pass scales its per-record neighbour list as `ceil(64,000 / records)` (floor 20, cap 41); this lifts MaDI-Bench products from 0.7534 to **0.7682** (0.7500 / 0.7288 / 0.8257), while identifier-free classic boards keep their tuned 20 and read Abt-Buy 0.6342, Amazon-Google 0.5126, Walmart-Amazon 0.6647, Dn7 0.5734 and iTunes-Amazon 0.8667 unchanged (an ungated 60-neighbour budget cost Abt-Buy 0.6272, Walmart 0.6624 and Dn7 0.5704 and was rejected)
- WDC Products nine pair-wise cells: 0.5211 mean F1 with the five-level title ladder and the digit-run blocking pass (Splink 0.2595, GoldenMatch 0.3242); nine multi-class cells 0.4707 mean pair F1 (Splink 0.2131, GoldenMatch 0.1036)
- WDC Block small (the SC-Block blocking benchmark, 5,000 x 5,000 offers): the shipped passes keep 472/500 positive test pairs in 302,270 candidates (98.79% reduction) and score 0.5160 F1 on the 4,500 labelled pairs; the opt-in `topk` ranked-retrieval pass (title words plus embedded digit runs) keeps 491/500 (0.9820) in 244,783 candidates with cosine ranking and **492/500 (0.9840) at the same 244,783 with BM25 ranking** (`scoring: 'bm25'`), above the published BM25 0.9686 at 250k and SC-Block 0.9350 at 70k; the trigram-key pass (`tokenization: 'trigram'`, the BM25-3 key family) reads 0.9680 at 249,948 (k=50) and 0.9860 at 499,788 (k=100), below the word+digit pass (see `BENCHMARKS.md`)
- WDC Block medium (5,000 x 200,000 offers, 1,000M pairs): the shipped passes keep 498/500 positives (0.9960) in 11,436,262 candidates (98.86% reduction); the label-free `topk` pass reads 0.9660 (483/500) at 499,890 candidates with cosine ranking and **0.9760 (488/500) with BM25 ranking** — 0.0016 from the published BM25 0.9776 at 500k, and above BM25-3 0.9395 at 500k and SC-Block 0.9193 at 100k / 0.8655 at 500k; adding `description` to the pass loses 3.2 points at the same budget (0.9340 at 500k) and 17× the time, so the title-only keys stand; trigram keys lose 1–2 points at every budget (0.8220 / 0.9260 / 0.9580 at k=20/50/100) at 122 s per k; `scoring` and `tokenization` are opt-in and the shipped token passes are unchanged
- WDC Block large (100,000 x 2,000,000 offers, 200,000,000,000 pairs): the label-free BM25 `topk` pass (title words plus embedded digit runs, k=50) keeps **427/500 positives (0.8540) in 4,999,226 candidates** (99.9975% reduction) in 25.5 min at 2.16 GB RSS — +2.22 points over the published BM25 row (83.18% at 20M) at the same k; a label-free two-stage rerank (reciprocal rank fusion of title BM25 and local ONNX `bge-small` title cosine over a top-200 / top-500 pool, selectable top-50) raises that to **445/500 (0.8900) / 447/500 (0.8940) at the same 5M budget**, 0.0006 behind the supervised SC-Block large dev set (89.46% at 5M); the rerank now ships as an opt-in `rerank` option on a `topk` pass with an injectable embedding provider and the same text budget/cache guard as `embedding_cosine`, on both the in-memory and the DuckDB SQL backends (zero tokens with local ONNX; neutral on the saturated WDC Block small row, 492/500); the bounded heap selection behind this run keeps the WDC Block small and medium candidate sets identical and cuts the small k=50 scoring stage from 0.43 s to 0.17 s (see `BENCHMARKS.md`)
- Classic blocking board (Abt-Buy 1,081 x 1,092, 1,097 matches; Amazon-Google 1,363 x 3,226, 1,300 matches; Walmart-Amazon 2,554 x 22,074, 193 test-split positives): the shipped token pass keeps 976/1,097 (0.8897) in 15,163 candidates, 1,222/1,300 (0.9400) in 30,799 and 192/193 (0.9948) in 754,986; the label-free word+digit BM25 `topk` pass reads 0.9936 at 21,385, 0.9838 at 25,347 and **0.9896 at 30,648 (k=12 on Walmart-Amazon — equal to the published BM25-3 and above the supervised SC-Block 0.9689 at the same candidate set)** then 1.0000 at 127,700, beating every published self-supervised blocker at the same operating point; the trigram BM25-3 replica reads Walmart-Amazon 0.9741 at 30,648 (k=12, three pairs behind the published BM25-3), 0.9948 at 51,080 and 1.0000 at 127,700, Amazon-Google 0.9954 at 135,570 and Abt-Buy 0.9617 at 5,405, while supervised SC-Block (0.9951/0.9957) and BM25-3 stay ahead on the two complete-mapping boards; the opt-in embedding rerank on those `topk` passes (pool 50, rrfK 20, local ONNX, zero tokens, same candidate counts) lifts them to Abt-Buy 0.9854 (k=8) / 0.9927 (k=10) / 0.9964 (k=20) and Amazon-Google 0.9346 (k=5) / 0.9700 (k=8) / 0.9785 (k=10) (see `BENCHMARKS.md` and `benchmarks/output/blocking-classic-report.md`)
- NCVR replica (North Carolina voter registration, 10,000 voters x 3 deterministic corruptions, 30,000 records / 30,000 true pairs; the official Leipzig archive stays unreachable): label-free `topk` BM25 dedupe blocking reads 0.9070 at k=50 (932,156 candidates) and **0.9858** with birth year and county added (k=20, 429,403); end-to-end Fellegi-Sunter EM reads **0.9706 F1 (P 0.9797 / R 0.9616) at 429,403 candidates in 11.4 s**, ahead of Splink 5.0.0 (0.9038) and GoldenMatch 3.28.0 zero-config (0.6495) on the same protocol; `autoConfigure` no longer turns a third name field into a Soundex blocking fallback; it switches to a ranked `topk` BM25 pass on corpora of 500+ records with category exact comparisons and no double-counting TF default, grading the schema-named postcode with Jaro-Winkler lifting zero-config F1 from 0.8611 to **0.9778** (P 0.9882 / R 0.9677, 408,392 candidates, 23.5 s, above the hand-tuned 0.9706) and FEBRL-5000 from 0.9970 to 1.0000 (see `BENCHMARKS.md`)
- Bounded LLM boundary gate (opt-in via `useLLM`; zero tokens when off): on the current multi-class configuration the 400-pair cap adds +0.0499 / +0.0401 / +0.0325 B³ on three splits while same-size score cuts lose B³; all nine caps cost 862,422 tokens ($0.1378, ≈¥0.99)
- Blueprint-style rule distillation (opt-in `--rule-distill=1`; dispatch-only `Rule-Distillation Arm` workflow with 23 inputs; zero tokens at inference): one hosted design call over 400 form-preserving pseudonymized records and 100 unlabeled near-duplicate pairs returns an identity card plus up to 24 ordered rules over the shipped comparators or `@base`, executed locally by `evaluateRulePolicy` (`distillRulePolicy`, `pseudonymizeSample`, `Pseudonymizer`, `assertPseudonymizedLeakFree` exported). Pseudonymization covers every Unicode letter and numeric character by script and case; the leak check is token-level per record or pair (paper Eq. 2) and retries a derived seed on a collision. `evaluateRulePolicy` blends a fired verdict with the base score in log-odds space by default (`{ blend: 'logodds' }`; `'override'` and `'monotone'` stay available and the arm reports all three from one design call at zero extra cost). Readings under the default blend match or beat the base: OpenSanctions analyst **0.9441 best F1 vs 0.9437 base** (0.5 cut 0.9163; 22 rules, 1,359 fired, $0.002989), script_eval **0.9478 vs 0.9470** (24 rules, 762 fired, $0.003098), entity_disjoint **0.9041 vs 0.9013**, source_disjoint **0.9780 = base**, temporal **0.9312 vs 0.9316**, TGTM **0.8475 best accuracy, rank 10 of 21** (F1 0.8518, 24 rules, 652 fired, $0.001273) against the 0.8475 zero-token base — the fixed-confidence `override` blend was the source of the earlier 0.9221 / 0.9239 / 0.6913 losses (see `BENCHMARKS.md`)
- Blueprint design-payload projection and identity-card anchored execution: `distillRulePolicy` now projects each record before pseudonymization (`fields` allowlist, `maxValueChars` 80 code points, `maxArrayItems` 4) and trims the serialized payload to `maxPayloadChars` (default 160,000, dropping trailing pairs then trailing records); the result reports `projection` counts. On OpenSanctions the same readings now cost **80,512 + 1,512 tokens = $0.0231** on analyst (was 602,906 + 1,440 = $0.169, **-86.6%**; at-0.5 0.9177) and **82,078 + 1,307 tokens = $0.0235** on script_eval (was 753,336 + 1,654 = $0.212, **-89.1%**; at-0.5 0.9112 = base); the best-F1 column of those runs was affected by the stale-weight bug corrected in i144 (see the corrected reruns above). The LLM scorer and boundary gate gain `promptStyle: 'anchored'` with `identityCard`, and the TGTM benchmark runs a Blueprint-style semantic execution arm (`--blueprint-semantic=1`): the 160 or 400 boundary candidates closest to the 0.5 cut (label-free) are re-decided under the distilled card in `mode: 'replace'`. Measured on TGTM: 160 candidates cost 29,465 + 7,751 tokens ($0.0063) and read best accuracy 0.8481 (rank 10 of 21; 0.5-cut accuracy 0.7719 vs 0.7575 base); 400 candidates cost 83,839 + 21,348 tokens ($0.0177) and read best accuracy 0.8475 = base with 0.5-cut accuracy **0.8050** (+0.0475). Semantic execution lifts calibration at the fixed cut but does not beat the base best operating point — replacing calibrated probabilities re-ranks rather than adds evidence (see `BENCHMARKS.md`).
- Blueprint design-side blocking keys and entity-type classifiers (`blockingKeys`, `entityTypes`, the paper's K and kappa): `parseRulePolicy` accepts up to 8 shape-based blocking-key functions (`value`, `digits`, `token`, `prefix`, `suffix` over one field) and up to 12 Unicode-regex entity types, and `blockingKeyFor`/`blockingKeysFor`/`classifyRecord`/`typesCompatible` execute them locally. The WDC Block small arm (`--blueprint-blocking=1`, board `wdc-block-s` in the `Rule-Distillation Arm` workflow) spends one design call (34,369 + 1,082 tokens = **$0.0099**) and executes at zero further tokens: 5 blocking keys over 5,000 × 5,000 pairs give **270,507 candidates**, reduction ratio **0.9892**, pair completeness **0.6580** (329/500 positives) — below BM25 (k=50) 0.9686 at 250,000 candidates and SC-Block (small dev) 0.7175 at 250,000. A first run read 0.8600 only because the design picked `cluster_id`, which is the dataset's cluster annotation (all 500 positives share it); the arm now excludes annotation columns from the design payload and drops any key returned on them. The parser also repairs raw regex backslashes in completions (`\p{L}` written without JSON escaping) and drops a redundant `width` on non-width modes instead of rejecting the whole design (see `BENCHMARKS.md`).
- Blueprint two-round execution and anchored gate replay (i144): `semantic-rounds.ts` exports the deterministic parts and the two hosted steps — `buildNeighbourLists` (BM25 top-k, k=20, smoothed idf, six-decimal tie-break), `mutualNeighbourLists` (own then reverse lists, cap 59), `buildAnchoredDecisionPrompt` / `resolveAnchoredCandidates` (answer restricted to the numbered candidate list), `mergeRepresentative`, `prepareBlockingKeyDesign` / `designBlockingKeys` (second design call over pseudonymized record-round evidence), plus `designBlockingKeys` selectivity and entity-round support. On WDC Block small (`--blueprint-rounds=1`, all 10,000 records, deepseek-chat) the two-round arm runs 9,886 record-round lists and 1,399 entity-round lists (7,932 + 257 merges, 2,068 → 1,811 clusters), 11,287 calls, 16,078,063 + 210,886 tokens, **$3.251792**, and reads **P 0.6478 / R 0.8680 / F1 0.7419** (accuracy 0.9329, reach 0.9660) against the zero-token base best 0.5081 — 5.8 points below the paper's gpt-oss-120b 0.800 and 2.6 below supervised SC-Block+Ditto 0.768. On OpenSanctions the same anchored gate over the boundary pairs reads **0.9665** best F1 (800 candidates) on analyst and **0.9671** on script_eval for $0.162 / $0.157. The runs fixed a stale-weight best-cut bug (`rewriteScores`, commit `6f43810`), raised the design completion cap to 2,000 and retried invalid design completions (`withDesignRetry`, 3 attempts), and sized the WDC / semantic budgets at 40M / 2M tokens (see `BENCHMARKS.md`).
- Model-code prompt, value-cap cost arm and record-round ablation (i146): `buildAnchoredDecisionPrompt` takes `promptStyle: 'plain' | 'codes'` and `codeHints` (`modelCodeTokens` exported for the letter-digit signature), the arm exposes the matching flags, the workflow gains a `blueprint_rounds_variant` input (`default`, `codes`, `codes-rule`, `codes-compact`, `compact`) with the variant in its concurrency group, and every WDC run scores the record-round partition alone (`evaluationAfterRecordRound`); the new `opensanctions-common_auto_merge` board completes all six official OpenSanctions splits. Five parallel variants on seed 20261228 read plain/80 **0.7385** F1 (record round only **0.7972**), codes+hints 0.7367, codes rule only 0.7249, codes/48 0.7075 and plain/48 0.6919 at $2.72–$3.67: the model-code prompt is inside the seed spread at +22% tokens (refuted, `plain` stays default), the 48-character cap saves 15.5% of tokens for −4.66 F1 (rejected), and the entity round costs 5.9 F1 points (recall +7.8, precision −15.5) so record-only already matches the paper's 0.800; `common_auto_merge` (all-positive) reads base 1.0000 best F1 and 0.9029 at the 0.5 cut, rule arm 1.0000, anchored 0.9691 / 0.9696; 5,358 product tests, coverage 98.73 / 96.52 / 98.81 / 99.31, bench 516 tests, `blueprint-rounds-arm.ts` 99.78 / 99.60 / 100 / 100, spend $16.13
- Rule-blend fusion, cross-split anchored replay and two-round variance (i145): the log-odds rule blend became the product default (commit `acc529f`) after the same design policy showed `override` losing to the base while `monotone` and `logodds` recover it; `withDesignRetry` now retries at temperature 0.3 (`d29c9f6`) and the design cap rose to 3,000 tokens (`7fa8a4f`). The arm workflow covers three more official OpenSanctions splits: anchored 800 candidates read **0.9223** best F1 on entity_disjoint (base 0.9013; +2.10), **0.9814** on source_disjoint (base 0.9780), **0.9425** on temporal (base 0.9316) for $0.054–$0.080 per 800-candidate run. Entity-round candidate ranking now uses the record-round blocker score (`837a9c0`); three full WDC Block small runs on the final code (seeds 20261228–30) read F1 **0.7277 / 0.7409 / 0.7307** (mean 0.7331, range 1.32 points), precision 0.6155–0.6211, recall 0.8900–0.9180, reach 0.9640 / 0.9740 / 0.9700 (record 0.8380, entity 0.9100–0.9380 vs 0.8940 with the Jaccard tie-break), at $3.23 / $3.24 / $3.21 per run; the blocker-score tie-break raises entity-round reach but leaves F1 inside the seed spread (see `BENCHMARKS.md`).

**Non-templated document extraction (`@agentix-e/entity-resolver/extract`):**

- Pattern-first extraction of `full_name`, `organization`, `job_title`, `email`, `phone`, `address` from free-form documents; the model is asked only for fields the pattern layer cannot resolve, and every value is verified against the text
- Deterministic layer 1.0000 micro F1 on six labelled corpora at zero tokens; on the 48-document semantic-trap reasoning corpus the weak tier scores 0.9646 and the reasoning tier 1.0000 (+0.0354, `--strong-gate=require` passed), against 0.9444 for a one-prompt zero-shot chat baseline and 0.41–0.51 for four open-source NER engines; identifier-labelled phone numbers and dated employer-first CV roles are refused at zero tokens in every tier
- Provider-agnostic `LlmProvider`/`EmbeddingProvider` contracts with weak and reasoning tiers measured on the same pipeline

**Scoring:**

- WASM Rust scorers (~5x speedup verified per scorer) via `strsimkit`
- Native JS fallback via `fastest-levenshtein`
- SQL-native via DuckDB UDFs

**Uniquely Browser-Capable:**

- Durable IndexedDB storage and DuckDB WASM with optional OPFS persistence
- Web Worker pool for parallel scoring
- Privacy-Preserving Record Linkage (PPRL)
- MCP integration for AI-assisted matching

## Architecture

One package, layered modules. The root entry point is the stateless engine and
depends on no runtime or database driver; each subpath adds one environment or
surface and is only pulled in when imported.

```
@agentix-e/entity-resolver                     core engine (zero I/O, DI contracts)
├── ./node                                     DuckDB · PostgreSQL · SQL backends
├── ./browser                                  IndexedDB · DuckDB WASM · Web Workers
├── ./extract                                  pattern + ONNX + LLM extraction cascade
├── ./visual                                   data API · headless · Web Components
│   └── ./studio                               interactive pair-review
├── ./server                                   REST + MCP (depends on node)
└── ./cli                                      command-line (bin: entity-resolver)
```

WASM scorer binaries are bundled inside the package and loaded at runtime with a
transparent pure-JS fallback. The Rust source lives in `packages/entity-resolver-native`
and is built for contributors; consumers never install a native package.

## Benchmark

```bash
node benchmarks/run.mjs 500K     # synthetic benchmark
node benchmarks/leipzig.mjs       # DBLP-ACM, Amazon-Google
python3 benchmarks/staged_bench.py  # Splink comparison
```

| Dataset                  | Records   |  ER  | Splink |
| ------------------------ | --------- | :--: | :----: |
| DBLP-ACM                 | 4,910     | 3.5s |  3.8s  |
| Synthetic 500K (20% dup) | 600,000   | 1.5s |  0.6s  |
| Synthetic 1M (20% dup)   | 1,200,000 | 3.0s |   —    |

See [BENCHMARKS.md](BENCHMARKS.md) for the full, protocol-defined results.

## vs Splink

|                    | entity-resolver | Splink |
| ------------------ | --------------- | :----: |
| Browser/WASM       | ✅              |   ❌   |
| PPRL               | ✅              |   ❌   |
| MCP                | ✅              |   ❌   |
| Comparison types   | 23              |   19   |
| Visual diagnostics | ✅              |   ✅   |
| Backends           | DuckDB + PG     |   5    |

## License

MIT
