# MaDI-Bench entity-matching stage inputs

Base-task inputs of [MaDI-Bench](https://github.com/wbsg-uni-mannheim/MaDI-Bench)
(Steiner, Peeters and Bizer, University of Mannheim, 2026, arXiv:2606.30371),
pinned at commit `062058d09c8abd97026e6d4e9908b433753f58d3`.

`prepare.py` downloads the gold schema mapping, the source tables and the
test/validation pair splits of the companies, games, music and products base
tasks (~26 MB) into this directory. The files are not committed: the upstream
repository is ~1.8 GB and its task files are versioned by that commit.

```bash
python3 benchmarks/datasets/madi-em/prepare.py
node --import tsx benchmarks/madi-em.ts
```

The board measures the entity-matching stage only: sources are projected onto
the target schema with the task's gold mapping and compared on raw values
(`autoConfigure` + supervised-free Fellegi-Sunter EM). For products a second
arm runs the same pipeline over records cleaned by the generic unit/text rules
in `benchmarks/lib/products-normalization.ts` (bench-side only; no rule enters
the product). Schema matching, value normalization, blocking and data fusion
remain reported by the upstream benchmark. See `benchmarks/suites/madi-em.ts`
for the full protocol and `benchmarks/output/madi-em-report.md` for the measured
rows.
