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
| `entities.jsonl.gz` | `{"id","name","primary"}` — all names/aliases joined, and the primary name |
| `pairs.jsonl.gz` | `{"left","right","judgement"}` — the 755,540 labelled pairs |
| `clusters.jsonl.gz` | `{"id","cluster"}` — the entity → cluster mapping |
| `meta.json` | counts, source count and the verified SHA-256 digests |

```bash
HF_TOKEN=... python3 benchmarks/datasets/opensanctions-blocking/prepare.py \
  --out-dir=/tmp/os-blocking
node --import tsx benchmarks/opensanctions-blocking.ts --dir=/tmp/os-blocking
```

The corpus contains real personal data and is never committed. The workflow
`.github/workflows/opensanctions-blocking.yml` runs both steps on a runner and
uploads the report artifact.
