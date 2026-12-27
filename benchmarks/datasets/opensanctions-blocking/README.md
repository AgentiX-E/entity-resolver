# OpenSanctions corpus-scale blocking inputs

Prepared inputs for the corpus-scale blocking board
(`benchmarks/suites/opensanctions-blocking.ts`) of the gated OpenSanctions
Pairs release (`sanctions-er-anon/opensanctions_pairs`, commit
`602a2203a7f600564a149ffe487388f3306e0809`,
CC BY-NC 4.0): 755,540 labelled pairs, 1,002,093 entities in 459,763 clusters
over 293 sources.

`prepare.py` streams `pairs.json.gz` and `clusters/clusters.jsonl.gz` from the
Hub with the organisation `HF_TOKEN` (the pairs file falls back to the pinned
OpenSanctions snapshot when no token is present) and writes four compact,
git-ignored files into a scratch directory:

| File | Content |
| --- | --- |
| `entities.jsonl.gz` | `{"id","name","primary","generic"}` — all names/aliases joined, the primary name, and whether the caption is a schema label (e.g. `Occupancy`) rather than a name |
| `pairs.jsonl.gz` | `{"left","right","judgement"}` — the 755,540 labelled pairs |
| `clusters.jsonl.gz` | `{"id","cluster"}` — the entity → cluster mapping |
| `meta.json` | counts (including the placeholder-caption entity count), source count and the verified SHA-256 digests |

```bash
HF_TOKEN=... python3 benchmarks/datasets/opensanctions-blocking/prepare.py \
  --out-dir=/tmp/os-blocking
node --import tsx benchmarks/opensanctions-blocking.ts --dir=/tmp/os-blocking
```

The corpus contains real personal data and is never committed. Relationship
entities in the release (Occupancy, Succession, Ownership, Family, ...) carry
their schema label as the caption; the `generic` flag marks them so the board
can report the labelled pairs again over named entities only. The flag is
evaluation metadata and never enters a blocking key. Per strategy the report
also counts the named positives that share no key and keeps a bounded sample
of them (entity ids and primary names) so the residual blocking gap can be
inspected. The workflow `.github/workflows/opensanctions-blocking.yml` runs
both steps on a runner and uploads the report artifact.

`benchmarks/suites/opensanctions-blocking.ts` evaluates ten key families over the same
prepared corpus: `name_tokens` (shipped word tokens), `name_tokens_vocab` (corpus-wide
frequency ceiling), `name_trigrams`, `name_tokens_min4`, `primary_prefix3`,
`primary_prefix4`, `primary_exact`, `name_tokens_translit` (word tokens after the
deterministic `transliterate` transform bridging Cyrillic, Greek, Arabic and Hebrew to
Latin), `name_tokens_pinyin` (word tokens after the `pinyin` transform: Hanzi runs to
pinyin syllables plus a concatenated syllable token) and `name_tokens_boundary_free`
(word tokens after `compact_boundaries`: compact concatenations of digit-bearing
two/three-word windows). The transliterated family is the best-scoring pass on the
named-entity subset (0.9920 recall, 2,556 uncovered named positives vs 5,924 for plain
word tokens); pinyin covers 2 and compact boundaries 11 more of the plain word-token
residual at negligible candidate cost (reduction 0.807561 and 0.808070 respectively);
the remaining gap is translation and other-script pairs. The bounded uncovered-example
sample contains real names and therefore stays in the workflow artifact rather than in
the repository.
