# Chinese-Hospital-Aliases

Real-world Chinese hospital alias corpus derived from
[`pppfff/cn-hospital-aliases`](https://github.com/pppfff/cn-hospital-aliases)
release **v1.0.0**.

- **Source licence:** data CC BY 4.0, code MIT (attribution retained here).
- **Anchor registry:** NMPA/CFDI drug clinical-trial institution filings.
- **Subset:** the 749 aliases whose surface form contains Hanzi, mapped to
  their 346 registered institutions. Latin-only and English-variant aliases are
  excluded so the board measures Chinese alias handling rather than the English
  transliteration table.

## Files

| File | Rows | Columns |
| ---- | ---: | ------- |
| `left.csv` | 346 | `id,organization,city,province` |
| `right.csv` | 749 | `id,organization,city,province` |
| `perfect_mapping.csv` | 749 | `idLeft,idRight` |

`id` on the left is the source `institution_id` (`CNH-…`); the right ids are
stable positional ids (`H0000`…). `organization` on the left is the registered
institution name (parallel names kept verbatim), and on the right is the alias
string. `city` and `province` are copied from the source registry; a small
number of source rows have no city and keep the field empty.

## Alias mix

| Kind | Count |
| ---- | ----: |
| `parallel_name` | 280 |
| `official_variant` | 278 |
| `short_name` | 140 |
| `historical` | 34 |
| `campus` | 17 |

The corpus covers 30 provincial-level regions. It is used as a linkage board
(`Chinese-Hospital-Aliases`) to guard `cjk_org` against regressing on real
abbreviations, parallel names, parenthetical aliases, ordinal conflicts and
branch qualifiers.
