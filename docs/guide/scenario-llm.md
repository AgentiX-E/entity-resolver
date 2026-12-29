# LLM-Assisted Entity Resolution

String scorers measure how two strings look. They cannot tell a product from its
accessory: `Acme Widget` and `Acme Widget with stand` share almost every token
and are different things, while `IBM` and `International Business Machines` share
almost none and are the same. A model can read the pair and decide.

This guide covers the shipped path for that — the **boundary gate** — and the
lower-level scoring primitive underneath it. It also says what does _not_ work,
because three plausible designs were measured and rejected, and the numbers are
the reason this page looks the way it does.

## What the model is worth

On the standard linkage benchmarks, with DeepSeek as the model:

| Dataset                         | Pipeline alone | With the gate | Net of a same-size re-cut | Tokens | Cost  |
| ------------------------------- | -------------- | ------------- | ------------------------- | ------ | ----- |
| Abt-Buy (`deepseek-chat`)       | 0.5603         | **0.6343**    | +9.89 pts                 | 145K   | ¥0.18 |
| Abt-Buy (`deepseek-reasoner`)   | 0.5603         | **0.6412**    | +12.58 pts                | 234K   | ¥0.34 |
| Amazon-Google (`deepseek-chat`) | 0.5343         | **0.5673**    | +3.71 pts                 | 144K   | ¥0.18 |

The "same-size re-cut" column is the honest one. Dropping pairs always raises
precision, so the gate's gain only counts if it beats discarding the _same
number_ of pairs by score alone. That control is what the last column measures.

The reasoning model buys 0.0069 F1 for 61% more tokens: real, but not the
default. Start with `deepseek-chat`.

## The gate

```typescript
import { runPipeline } from '@agentix-e/entity-resolver';

const result = await runPipeline(records, {
  blocking: { passes: [{ fields: ['city'], transforms: ['lowercase'] }] },
  comparisons: [
    {
      field: 'name',
      scorerName: 'jaro_winkler',
      levels: [
        { label: 'exact_match', threshold: 0.99 },
        { label: 'strong_match', threshold: 0.85 },
        { label: 'moderate_match', threshold: 0.7 },
      ],
    },
  ],
  matchThreshold: 0.7,

  // The gate. The key is injected — it is never read from the environment.
  boundaryGate: {
    apiKey: process.env['DEEPSEEK_API_KEY']!,
    pairsPerRun: 800, // the cost dial (the shipped default)
  },
});

console.log(result.boundaryGate);
```

What it does:

1. Selects the `pairsPerRun` **weakest pairs at or above `matchThreshold`** — the
   margin of the decision, where a rejection can actually change the result. A
   pair below the threshold is already not a match; a verdict about it would be a
   no-op.
2. Asks the model about each one (or about a small group per prompt when
   `pairsPerPrompt` is set above 1).
3. Drops the pairs the model rejects. Keeps the rest **at their original
   score**.
4. Reports what it read, what it decided, and what it cost.

It never re-ranks. The Fellegi-Sunter score is calibrated; a model's 1–10
enthusiasm is not, and mixing the two scales loses more than it gains.

Optional arms widen the boundary or the question, and are off by default because
they were measured, not assumed:

- `belowPairs`: read that many strongest pairs strictly **below** the cut after
  the margin; a confirmed below-cut pair is promoted to one bit (2/3
  probability) instead of dropped. `promotionThreshold` (default: 0.9, floored by
  `gateThreshold`) sets the verdict a below-cut confirmation needs to promote:
  those confirmations measured far less reliable than the margin's (3/26 and
  10/14 false on the two OpenSanctions splits), and 0.9 improved both splits on
  offline replay and on the runner (0.9730 -> 0.9735 analyst, 0.9836 -> 0.9844
  `script_eval` at the same 1.6M budget).
- `beyondPairs` + `beyondRejectBelow`: read that many pairs right after the
  margin, keeping any verdict in `[beyondRejectBelow, 0.5)` unchanged and
  counting it `uncertain`. On OpenSanctions Pairs the beyond-margin rejections
  were confident, not uncertain, so the band did not recover the true matches
  it dropped; `beyondPairs` stays 0.
- `secondOpinion`: re-ask only the above-margin pairs the first pass **rejected**
  with the conflict-framed prompt (`promptStyle: 'conflict'`: contradiction
  detection, the default is the same entity unless an explicit conflict is
  found — the OpenSanctions Pairs Appendix C.1 framing). A second opinion at or
  above `secondOpinionThreshold` (default: `gateThreshold`) overrules the
  rejection and keeps the pair at its base score; a neutral or lower re-ask
  leaves the rejection standing. This targets the one scored error the audit
  located: confident rejections of strong lexical matches (95 of 416 rejected
  above-cut pairs on the TGTM board were true matches, almost all with a verdict
  near 0), where more of the same question cannot help. Costs one extra request
  per rejected pair, counted in the same token budget. The iteration-131 arm
  showed the re-ask alone does not move accuracy: on TGTM it recovers true
  aliases and false look-alikes in equal measure (0.9181-0.9194 against
  0.9194-0.9213 on the same pairs), and on analyst both of its recoveries were
  false. `secondOpinionBaseFloor` (default: 0.999) restricts the re-ask to
  rejections whose base posterior is at or above the floor: the audit found
  the recoverable error is one stratum — on the TGTM board 54 of the 60
  rejected pairs at base >= 0.999 are true matches — so the floor both
  targets the re-read and caps its spend (pass 0 to re-ask every rejection,
  the iteration-131 arm). With the 0.999 floor the runner reads TGTM 0.9194 ->
  0.92375 accuracy, `script_eval` 0.9844 -> 0.9852 and analyst 0.9728 -> 0.9730
  at the same budget. `secondOpinion` itself stays off by default: an extra
  paid read is opt-in. The measured runner reading is recorded in
  `BENCHMARKS.md`.
- `policy`: a **calibrated gate policy** (`calibrateGatePolicy`, exported),
  fitted from labelled audit rows of an earlier gated run. Miscalibration is
  not one global property: on the TGTM board 54 of the 60 above-margin
  rejections at base >= 0.999 were true matches, on the OpenSanctions analyst
  split only 2 of 41 were — so a single global "never reject a saturated pair"
  rule gains on one board and loses on the other. The policy learns the
  answer per stratum with exact finite-sample bounds: a rejection bin (over
  the base posterior, default edges `[0.9, 0.99, 0.999]`) is overruled when
  the one-sided Clopper-Pearson lower bound on `P(true match | rejected)` at
  `confidence` (default 0.95) exceeds 0.5, and an acceptance bin (over the
  verdict, default edges `[0.7, 0.9, 0.99]`) is overruled when the upper bound
  falls below 0.5. By default the table is a **joint certificate**: every
  bound is Bonferroni-corrected over the `strata` candidate bins of both
  tables (8 with the default edges), so all bounds hold simultaneously with
  probability at least `confidence` rather than one at a time. Each bin
  carries the resulting selective-risk bound `risk` (error probability of
  acting on it: `1 - lower` for a rejection, `upper` for an acceptance), and
  it overrules only when `pairs >= minSupport` (default 5) and
  `risk < riskTolerance` (default 0.5). Pass `joint: false` for the marginal
  per-stratum table. `acceptanceRule` chooses which acceptance bound acts:
  `'risk'` (default) drops a bin only when its upper bound on
  `P(true match | accepted)` is below `riskTolerance` (certified more likely
  wrong than right); `'floor'` keeps a bin only when its lower bound reaches
  `1 - riskTolerance`, so the surviving accepted pairs are certified more
  likely true than false and every other bin with enough support is dropped
  (`--gate-policy-rule=floor` on the benchmark side). On the runner the floor
  rule reads analyst 0.9744 F1 (against 0.9728), `script_eval` 0.9840
  (against 0.9844) and leaves TGTM unchanged at 0.9375 accuracy because every
  TGTM acceptance bin is certified; the default stays `'risk'`. `correction`
  chooses how the joint certificate is corrected: `'bonferroni'` (default)
  tests every stratum at `1 - (1 - confidence) / strata`, while `'holm'`
  (`--gate-policy-correction=holm` on the benchmark side) runs Holm's
  step-down over the exact one-sided binomial p-values of the same family
  (the i-th smallest p-value faces `(1 - confidence) / (strata - i + 1)`),
  which certifies everything Bonferroni does and can certify more; each bin
  carries its exact `pValue` either way. `'ebh'` (`--gate-policy-correction=ebh`)
  runs the e-BH procedure over each bin's mixture likelihood-ratio `eValue` —
  the equal-weight mean of `(p1 / 0.5)^k ((1 - p1) / 0.5)^(n - k)` over the
  fixed grid `{0.6, 0.7, 0.8, 0.9}` (mirrored to `{0.4, 0.3, 0.2, 0.1}` for the
  upper-bound acceptance test), a valid e-value under the composite null — and
  certifies the largest `k` whose k-th e-value reaches
  `strata / (k * (1 - confidence))`; it controls the family-wise error at
  `1 - confidence` under arbitrary dependence, but neither procedure dominates
  the other (a 10-of-10 bin is certified by Holm and misses e-BH's threshold
  160, while eight 9-of-10 bins clear e-BH's threshold 20 together and Holm
  certifies none of them). On the three committed audits all three corrections
  decide every bin identically (the p-values and e-values fall far from the
  thresholds), so the default stays `'bonferroni'`. An overruled rejection is
  kept at its base score and is **not** re-asked: there is nothing left to
  ask. In production the table is applied by comparison — no label and no
  token — and is built by the caller from its own audit, e.g.
  `calibrateGatePolicy(auditRows)`; the benchmark side fits it from a
  report's `gate.audit.rows` via `--gate-policy=<report>`. The report adds
  `policyOverruledRejections` and `policyOverruledAcceptances`.
- `reviewer`: re-ask above-margin rejections with an **independent reviewer**
  from another vendor — by default Zhipu GLM-4.7-Flash (free), which needs its
  own `reviewerApiKey` and is refused when `reviewerProvider` equals the first
  pass's provider. It asks the same conflict-framed question as the second
  opinion, so a rejection survives only when two independent models agree it
  stands; the reviewer runs first and a rejection it recovers is not re-asked
  by the same-model second opinion. `reviewerThreshold` (default
  `gateThreshold`) is the score it needs to overrule a rejection and
  `reviewerBaseFloor` (default 0.9) limits the review to confident rejections
  (pass 0 to review every rejection). Zhipu requests carry
  `thinking: { type: 'disabled' }` because the GLM-4.7 family thinks by default
  and a thinking turn spends the completion cap before it writes the JSON
  verdict; no other provider sees the field. The reviewer never inherits the
  first pass's base URL; `reviewerBaseUrl` or `reviewerModel` selects another
  gateway or a paid GLM model, priced per model id (`glm-4.7-flash` is free,
  `glm-4.7-flashx` $0.07/$0.40, `glm-4.7` $0.60/$2.20 per 1M tokens). On the
  runner the arm is refuted at both tiers: GLM-4.7-Flash recovered 73 of 257
  TGTM reads (4 true) and 25 of 157 analyst reads (none true), dropping TGTM
  from 0.9363 to 0.8969 accuracy and analyst from 0.9728 to 0.9674 F1;
  GLM-4.7 recovered 22 of 258 (10 true) on TGTM at 3.1x cost and 2 of 157
  (none true) on analyst at 1.6x cost, no better than the same-run baseline;
  on `script_eval` GLM-4.7-Flash reviewed 170 and recovered 35 (2 true),
  dropping F1 from 0.9844 to 0.9731, while 59 of the 170 requests failed
  (`reviewerRequestFailed`). `reviewer` therefore stays off by default; the
  measured reading is recorded in `BENCHMARKS.md`.

### The report

```typescript
interface BoundaryGateReport {
  mode: 'gate' | 'replace';
  threshold: number; // the decision boundary the run was drawn around
  pairsPerRun: number;
  evaluated: number; // pairs actually sent
  accepted: number; // verdicts that confirmed
  rejected: number; // verdicts that removed a pair
  neutral: number; // verdicts that decided nothing
  unparseable: number; //   …because the reply had no usable score
  circuitOpen: number; //   …because the breaker was open
  requestFailed: number; //   …because the request failed
  declined: number; //   …because the model would not commit
  belowPairs: number; // below-cut pairs requested (0 when one-sided)
  belowEvaluated: number; //   …and actually read
  promoted: number; // confirmed below-cut pairs lifted to one bit
  promotionThreshold: number; // verdict a below-cut pair needed to be lifted
  beyondPairs: number; // beyond-margin pairs requested (0 when off)
  beyondEvaluated: number; //   …and actually read
  uncertain: number; // beyond verdicts kept on an unsure rejection
  secondOpinionEvaluated: number; // above-cut rejections re-asked (0 when off)
  secondOpinionRecovered: number; //   …and the overruled rejections kept
  secondOpinionThreshold: number; // verdict a second opinion needed to overrule
  secondOpinionBaseFloor: number; // base a rejection needed to be re-asked (default 0.999)
  secondOpinionUnparseable: number; // neutral re-asks by cause (abstained, not rejected)
  secondOpinionCircuitOpen: number;
  secondOpinionRequestFailed: number;
  secondOpinionDeclined: number;
  reviewerEvaluated: number; // above-cut rejections sent to the independent reviewer (0 when off)
  reviewerRecovered: number; //   …and the rejections it overruled
  reviewerThreshold: number; // verdict the reviewer needed to overrule
  reviewerBaseFloor: number; // base a rejection needed for review (default 0.9)
  reviewerUnparseable: number; // neutral reviews by cause (abstained, not rejected)
  reviewerCircuitOpen: number;
  reviewerRequestFailed: number;
  reviewerDeclined: number;
  policyOverruledRejections: number; // above-margin rejections a calibrated policy kept
  policyOverruledAcceptances: number; // acceptances a calibrated policy dropped
  promptTokens: number;
  completionTokens: number;
  costUSD: number;
  stoppedForBudget: boolean;
}
```

The neutral columns exist so a broken run cannot read as a confident one.
A gate that reports `rejected: 0, neutral: 140, unparseable: 140` did not improve
precision — it failed, loudly, and left every pair where the lexical matcher put
it. The same split exists for the second opinion and the reviewer: a neutral
re-ask or review abstains and the first rejection stands, and the eight
stage-specific columns say whether the stage failed (`requestFailed`,
`circuitOpen`, `unparseable`) or the model truly declined. The markdown
reports and the CLI summary print the split next to `recovered`, so a failed
reviewer arm cannot read as a measured zero-recovery cell.

The outcome also exposes the raw `verdicts` array — `{ key, score, side, cause? }`
in read order. The report tallies a run; the trail lets a caller join each
decision back to its pair, which is what an audit of false positives and false
negatives needs, and what lets a paid run be replayed offline against a
different rule. When `secondOpinion` is on, `outcome.secondOpinions` carries the
conflict-framed re-ask of each above-cut rejection — `{ key, score, recovered,
cause? }` — so the audit can attribute a pair to `above-recovered` instead of
`above-rejected`, and the replay can price the rule without paying again. The
independent reviewer's answers travel the same way in
`outcome.reviewerOpinions`.

## Blueprint-style rule distillation

The gate spends tokens per boundary pair. A different split, after Tang and
Kejriwal's _Blueprint_ (arXiv:2612.38044), spends **one** hosted "design"
call per dataset and executes the result locally with zero further tokens:
the model writes an identity card and a deterministic rule policy over the
shipped comparators, and a local evaluator runs the rules on every pair.

```typescript
import {
  createLLMProvider,
  distillRulePolicy,
  evaluateRulePolicy,
} from '@agentix-e/entity-resolver';

const provider = createLLMProvider({
  kind: 'deepseek',
  model: 'deepseek-chat',
  apiKey: process.env['DEEPSEEK_API_KEY']!,
});

const { policy, usage, projection } = await distillRulePolicy(provider, {
  records, // raw records; pseudonymized before anything leaves the process
  pairs, // optional unlabeled near-duplicate evidence pairs
  maxRecords: 400,
  maxPairs: 100,
  seed: 20261228,
  maxTokens: 2000,
  fields: ['name', 'domain', 'city'], // optional allowlist
  maxValueChars: 80, // code-point cap per string (default 80)
  maxArrayItems: 4, // item cap per array (default 4)
  maxPayloadChars: 160_000, // serialized payload budget (default 160,000)
});

const verdict = evaluateRulePolicy(policy, left, right, baseProbability);
// verdict.probability, verdict.firedRule, verdict.verdict
```

By default `evaluateRulePolicy` blends a fired rule's verdict with the base
score in log-odds space (`{ blend: 'logodds' }`): the verdict contributes its
log-likelihood ratio `log(c / (1 - c))` (a no_match verdict contributes the
negated log-odds of `1 - c`), which leaves a 0.5-confidence rule inert and a
confident base score confident. A fixed-confidence override re-ranks an
already calibrated Fellegi–Sunter posterior and measurably loses best F1; the
other two blends stay available through
`evaluateRulePolicy(policy, left, right, baseProbability, { blend })` as
`override` (rule confidence replaces the base) and `monotone` (a match can
only raise the base, a no_match can only lower it), and the benchmark arm
reports all three from one design call at zero extra token cost.

What leaves the machine is pseudonymized: `pseudonymizeSample` substitutes
every Unicode letter and numeric character with a same-script, same-case
character under a seeded derangement, so lengths, punctuation and shared
prefixes survive. `assertPseudonymizedLeakFree` enforces the paper's Eq. (2)
at token level per record (or both sides of a pair) — a substring inside a
longer synthetic token is not a leak — and the sample retries a derived seed
if a synthetic token collides with an original token.

The same design call can also return the blocking part of the policy tuple:
`blockingKeys` (shape-preserving key functions over one field: `value`,
`digits`, `token`, `prefix`, `suffix`) and `entityTypes` (Unicode regex
classifiers over shape). Both are optional and validated strictly;
`blockingKeyFor`, `blockingKeysFor`, `classifyRecord` and `typesCompatible`
execute them with zero tokens. On WDC Block small one design call ($0.0099)
returns five keys that block 25,000,000 pairs to 270,507 candidates (reduction
0.9892) at pair completeness 0.6580 — below BM25 (k=50) 0.9686 at 250,000
candidates, so the arm is a measured negative result for shape-key blocking on
reworded titles. Annotation columns such as `cluster_id` are excluded from the
design payload and from execution, because a key on them would read the
dataset's cluster labels. See `BENCHMARKS.md` for the tables and the per-key
ablation.

Blueprint's execution side is two anchored rounds, and the package exposes each
part separately so a caller can run them without a board harness. The record
round builds BM25 top-k lists over `title`/`brand`/`description` with
`buildNeighbourLists`, keeps mutual neighbours with `mutualNeighbourLists`
(own list first, then records listing it, capped at 59; a record with no mutual
neighbour costs no call), and asks the model to pick only from each candidate
list with `buildAnchoredDecisionPrompt` / `resolveAnchoredCandidates`
(`{"selected":[...]}`; an unparseable reply selects nothing). With
`writeRepresentative` on, the reply takes the paper's Appendix A.2 shape
`{"selected":[...],"rep":{...}}`: the model writes one canonical merged record
for the cluster (the fullest correct value per attribute, normalized; the
target's values when nothing is selected), and `resolveAnchoredCandidates`
returns it as `representative`, each value truncated to `maxValueChars` and a
non-object or empty `rep` dropped. The anchored
prompt takes `promptStyle: 'plain' | 'codes' | 'full'` (default `plain`) and
`codeHints`; the `codes` style adds a model-code rule and, with `codeHints`
on, appends each record's letter-digit signature from `modelCodeTokens`
(` | codes=5d,eos5d`). The `full` style states the paper's complete anchored
rules (a qualifier on one side only rejects, numeric attributes weigh
asymmetrically, a contradicted model code is not selected unless the rest of
the record makes identity certain, a wrong match cannot be undone) and gives
the identity card precedence over them. `distillRulePolicy` takes
`cardStyle: 'sentence' | 'structured'` (default `sentence`): the structured
card has four labelled parts (IDENTIFIES, HARMLESS, VARIANT, SAME MEANS, at
most 120 words). On WDC Block small the structured card shifts the operating
point to precision: across six seeds P mean 0.8147 / R mean 0.7910 against
0.7894 / 0.8140 for the sentence card, a ~2.5-point precision-for-recall trade
at the same F1 (0.8025 ± 0.0070 vs 0.8014 ± 0.0034, Welch t 0.32, p ≈ 0.76; the
first three seeds averaged 0.8059 and the next three 0.7990, so the +0.45-point
hint did not replicate); the default stays `sentence` and the switch stays
available. The `full`
rules move the other way (P 0.7726 / R 0.8360, F1 0.8031) and override the
structured card when combined (0.7981), so it is not the default. On WDC Block small the `codes` style reads 0.7367 F1
with signatures and 0.7249 rule only against a plain seed spread of
0.7277–0.7409, at 22% more prompt tokens, so `plain` is the measured default
and the switch stays available for boards whose identifiers are not mixed
letter-digit codes. Rendering 48 instead of 80 characters saves 15.5% of the
prompt tokens but loses 4.66 F1 points. Scoring the record-round partition
alone reads 0.7972 F1 against 0.7385 after the entity round, so the entity
round's merges are the largest single F1 loss on that board. A zero-token gate
sweep over every entity merge (shared selective keys, record-round blocker
score order statistics, title token Jaccard) confirms it: the strongest gate
(title Jaccard >= 0.5) reaches 0.7856 F1 against 0.8008 for the record round
alone, so the measured recommendation is to stop after the record round
(disable the entity round) until its decisions are fixed. Two seeds read
0.8008 and 0.8043 F1 for $2.94 against $3.24 with the entity round on; the
same sweep over record merges finds no gate that beats the unfiltered LLM
selection (all accepted edges 0.8043, best alternative 0.7572; a later run
adds the mutual-direction gate, 82,168 of 89,479 entries selected from both
records' lists, P 0.8892 / R 0.6580 / F1 0.7563). Three seeds now read
0.7969–0.8043 F1 (mean 0.8014, sd 0.0034; same-seed reruns differ 0.0039), and
neither wider candidate lists (k=30, cap 80: reach 0.9040, F1 0.7981) nor
`pairDedupe` (each unordered pair decided once: $1.96, F1 0.7597) improves
the score, so k=20 / cap 59 with unfiltered selections stays the default.
Selected edges merge transitively. A second design call, `prepareBlockingKeyDesign` plus
`designBlockingKeys`, reads pseudonymized evidence from the record round (the
most divergent pair of each merged cluster, kept-apart pairs and random
records) and returns 3–4 `blockingKeys`. The entity round groups records into
clusters, replaces each cluster by a representative — `mergeRepresentative`
(the longest non-empty value per field), or with `writeRepresentative` on the
model-written `rep` of the cluster's members (94% of clusters; singleton
clusters with no decision fall back to the deterministic merge), drops key
strings held by more than `selectivity` (default 50) units, and runs the same
anchored decision over units sharing a selective key. Model-written
representatives halve the entity-round loss (plain/sentence 0.8080 → 0.7635,
6.55 → 4.45 points; structured card 0.8043 → 0.7717, 8.19 → 3.26) without
removing it, so record-only stays the recommendation and the entity round off
by default. Merges are never revoked; the final partition is the transitive
closure of both rounds.

The benchmark arm (`benchmarks/blueprint-rounds.ts`, `--blueprint-rounds=1`)
wraps both rounds with a hard `--blueprint-rounds-token-budget`, a concurrency
limit and a report that scores the final partition against the official WDC
Block small labelled pairs next to the zero-token base cut. OpenSanctions
replay uses the shared pairwise board: `--blueprint-semantic=1` with
`--blueprint-semantic-card-file=<rule-distill-report.json>` re-decides the
boundary candidates under the distilled identity card.

The design payload is projected before pseudonymization: an optional `fields`
allowlist, a code-point `maxValueChars`, `maxArrayItems`, and a serialized
`maxPayloadChars` budget that drops trailing pairs then trailing records.
On OpenSanctions analyst this cut the design call from 602,906 + 1,440 tokens
($0.169) to 80,512 + 1,512 tokens ($0.023, -86.6%) with the same 0.9437 best
F1; `projection` reports what was dropped.

The anchor can also drive execution. `scoreWithLLM` and `runBoundaryGate`
accept `promptStyle: 'anchored'` together with `identityCard`; the prompt
applies the card as the definition of a match and keeps the same `score`
contract. On TGTM a label-free boundary band of 160 candidates read best
accuracy 0.8481 (vs 0.8475 base; 0.5-cut accuracy 0.7719 vs 0.7575) for
29,465 + 7,751 tokens ($0.0063); 400 candidates read 0.8475 best and 0.8050
at the 0.5 cut for $0.0177.

The deterministic rule arm is no longer a negative result: with the default
`logodds` blend it matches or slightly beats the zero-token base on all five
OpenSanctions splits (analyst 0.9441 vs 0.9437 best F1; script_eval 0.9478 vs
0.9470; entity_disjoint 0.9041 vs 0.9013; source_disjoint 0.9780 = base;
temporal 0.9312 vs 0.9316) and reaches base parity on TGTM (accuracy 0.8475,
rank 10 of 21, F1 0.8518) for one design call at about $0.003; the earlier
losses came from the fixed-confidence override blend. The anchored semantic
arm lifts harder: 800 boundary candidates read 0.9665 best F1 on analyst,
0.9671 on script_eval, 0.9223 on entity_disjoint, 0.9814 on source_disjoint
and 0.9425 on temporal for $0.054–$0.162 per split. The documented reason is
structural — Blueprint's execution is a local _model_ applying the identity
card in record and entity rounds, not a threshold list. The APIs are exported
and the benchmark arms stay opt-in and off by default. See `BENCHMARKS.md` for
the full tables.

## Why not a score band

The obvious design is "send pairs scoring between 0.3 and 0.7". It is wrong for a
reason that only shows up on real data: the posterior is **bimodal**, not
bell-shaped. On Abt-Buy the median pair scores 0.0038 and the F1-optimal cut sits
at 0.9437 — the 90th percentile. A `[0.4, 0.8]` band selects _zero_ of 400 pairs,
and the feature silently does nothing while looking enabled.

Selecting from the accepted margin needs no knowledge of the distribution,
because the threshold is already the operating point — and being one-sided is not
a refinement, it is the difference between spending a budget on decisions and
spending it on no-ops.

## Why not let the model re-score

Substituting the model's score for the pipeline's was measured against the same
re-cut control and **lost**: the apparent gain was re-thresholding in disguise.
Gating asks one question — does this pair belong at all — and leaves the ranking
of survivors alone. `mode: 'replace'` exists for ablation; it is not recommended.

## Cost control

Cost is linear in `pairsPerRun` and the F1 return is concave, so the right value
is found by measuring, not by maximising. The shipped default is
`pairsPerRun: 800`, and `buildPipelineConfig` pairs it with a `tokenBudget` of
800,000 when `useLLM` is on: 800 pairs is the width that measured best on the
OpenSanctions analyst-judged split (0.9437 -> 0.9685 best F1, $0.0957) and
800,000 tokens bounds it. Three settings bound it:

```typescript
boundaryGate: {
  apiKey,
  pairsPerRun: 400,         // pairs read per run (default 800)
  maxTokensPerPair: 900,    // completion ceiling per pair — see below
  tokenBudget: 400_000,     // hard stop for the whole run (default in buildPipelineConfig: 800_000)
}
```

`tokenBudget` is checked between round trips, so the overshoot is at most one
batch of five pairs. When it stops, the unread pairs keep their lexical scores
and `stoppedForBudget` says so.

`maxTokensPerPair` defaults to 900 because a reasoning model needs room to think
before it emits its JSON. At 200 tokens, 56% of `deepseek-reasoner` replies were
truncated — and a truncated reply is not an abstention, which is exactly why the
neutral causes are counted separately now. The cap is per pair: with
`pairsPerPrompt: k` the request ceiling is `k * maxTokensPerPair` so a group
cannot truncate its JSON array back to a single-pair budget. `pairsPerPrompt`
defaults to 1; batching five pairs per prompt was measured as an 8.2 % cost
saving with a -0.03 point F1 move on the analyst split, so it stays opt-in.

### Failure behaviour

The gate is fail-open by construction:

- A provider error stops the run; unread pairs keep their scores.
- An open circuit breaker produces neutral verdicts; those pairs are kept.
- A reply with no usable score is `unparseable`; the pair is kept.

Recall is never spent on a failure the model did not express an opinion about.

## The scoring primitive

`scoreWithLLM` is the layer under the gate. Use it when you want to own the merge
step — a custom rule, a different cut, an audit report.

```typescript
import { scoreWithLLM } from '@agentix-e/entity-resolver';

const verdicts = await scoreWithLLM(pairs, records, {
  apiKey: process.env['DEEPSEEK_API_KEY']!,
  model: 'deepseek-chat',
  maxTokens: 900,
  // No band: score exactly the pairs passed in. A band, when you give one, is
  // applied here and nowhere else.
});

for (const v of verdicts) {
  console.log(v.leftId, v.rightId, v.llmScore, v.neutralCause ?? 'answered', v.reasoning);
}
```

Each verdict carries:

- `originalScore` — what the pipeline said.
- `llmScore` — the model's answer, or `0.5` when it did not answer.
- `neutralCause` — `unparseable` | `circuitOpen` | `requestFailed` | `declined`,
  present only on a neutral verdict. Read this field rather than matching the
  message text: the cause is part of the contract, the wording is not.

### Choosing the pairs yourself

If you select your own boundary, use the same rule the gate uses:

```typescript
import { selectBoundaryPairs, applyGate } from '@agentix-e/entity-resolver';

const boundary = selectBoundaryPairs(result.scoredPairs, 0.7, 50);
const verdicts = await scoreWithLLM(boundary, records, { apiKey, model: 'deepseek-chat' });
const gated = applyGate(
  result.scoredPairs,
  verdicts.map((v) => ({
    key: `${v.leftId}:${v.rightId}`,
    score: v.llmScore,
    cause: v.neutralCause,
  })),
);
```

### Measured settings for one-pair matching

When you score one record pair per call — the shape the WDC Products and
Billiger.de benchmarks use — four options change the reading. Each number
below is a full-board measurement (4,427 labelled pairs, Billiger.de
80cc/050un, `deepseek-chat` at temperature 0), not an assumption; the
benchmark log in [`BENCHMARKS.md`](../../BENCHMARKS.md) holds the reports.

| Option                       | Reading                                                       | What it costs              |
| ---------------------------- | ------------------------------------------------------------- | -------------------------- |
| `promptStyle: 'rule-guided'` | de **75.85** vs the default `similarity` **46.36**            | same prompt, no extra call |
| `bidirectional: true`        | de 75.85 → **78.03** (+2.18), en→de 71.89 → **78.08** (+6.19) | two calls per pair         |
| `crossLingual: true`         | en→de 71.89 → **75.21** (+3.32); de 75.85 → 75.92 (+0.07)     | same call, one sentence    |
| `thinking: 'enabled'`        | **−9.12** F1 (76.54 → 67.42 on a 487-pair slice)              | ~2x cost                   |

Read the first row as the important one: on product matching the plain
"are these the same entity?" question is close to useless — the model needs
the identity rules of the domain (`rule-guided`: variants are different
products, a conflict in an identifying attribute is not a match, missing
attributes are not a conflict) and answers with a score that separates. The
rule-guided framing is not universal: on the WDC Products boards the
identity-card style (`anchored`, with a distilled card) beats it by ~8.7 F1,
which is why no style is the default and the numbers are the guide.

`bidirectional` is the one flag worth its double cost when pairs matter more
than tokens: the same pair scored in the two record orders differs in ~1.5%
of cases, and those flips are concentrated in the cross-language and
hard-negative margin, so averaging the two orders moves F1 up on every board
measured (de, en→de, de→en, random, 20cc). It is off by default because it
doubles the bill and `pairsPerPrompt` must stay 1 while it is on.

`crossLingual` adds one sentence to the prompt: the two records may be
written in different languages, so compare what they mean, not the language
they are in. It recovers most of the en→de loss at a single-pass cost and
does nothing for same-language pairs, so set it when a table mixes
languages.

A useful null result, so that it is not tried again: re-asking the pairs the
first pass read as "no match" with the conflict-framed prompt (which defaults
to a match unless it finds an explicit contradiction) does not help. On a
validation split the second opinion raised F1 by +8.7, but on the test boards
the same cut lowered it by 10.9 (de) and 13.3 (en→de): the conflict framing
answers "no conflict" for variants, and its promoted pairs are only
16–24% positive against the >64% a promotion would have to reach. Even the
board's own best cut stays below the primary reading. Two of three ideas
worth measuring — the language note and the swapped order — pay; the third
does not, and the report says so.

## Linkage (two sources)

Each side's ids are pool-local, so the gate rebases the right-hand ids internally
and maps the verdicts back. Nothing changes in the call:

```typescript
import { runSqlLinkage } from '@agentix-e/entity-resolver';

const linked = await runSqlLinkage(leftRecords, rightRecords, config, backend);
// linked.pairs — filtered by the gate
// linked.boundaryGate — what it cost
```

The in-memory `linkRecords` takes the same `boundaryGate` option on its
`RecordLinkConfig`; it gates the scored cross pairs and returns the report on
`result.boundaryGate`. Gazetteer matching has no gate.

## Providers

The gate is provider-agnostic: `deepseek` (default), `openai`, `anthropic`,
`ollama`, `zhipu`, or any OpenAI-compatible endpoint via `provider: 'custom'`
plus `apiBaseUrl`.

```typescript
// A local model: no per-token cost, no data leaves the machine.
boundaryGate: {
  apiKey: 'ollama',
  provider: 'ollama',
  model: 'llama3.1:8b',
  apiBaseUrl: 'http://localhost:11434/v1',
}
```

The API key is always passed in. It is never read from the environment by the
library, so where it comes from — and whether it exists at all — stays your
decision.

## CLI

`dedupe` and `match` (alias `link`) expose the gate as opt-in flags. The key is
read from `DEEPSEEK_API_KEY` — never from a flag — and every limit defaults to
the shipped, measured value, so the CLI cannot drift from the library. The
independent reviewer, when enabled, reads its own `ZHIPU_API_KEY`:

```bash
export DEEPSEEK_API_KEY=sk-...
entity-resolver dedupe people.csv --use-llm
entity-resolver match left.csv right.csv --use-llm \
  --gate-pairs 800 --gate-below 800 --gate-promotion-threshold 0.9 --gate-budget 1600000
```

| Flag                                | Meaning                                                                                 | Default               |
| ----------------------------------- | --------------------------------------------------------------------------------------- | --------------------- |
| `--use-llm`                         | turn the boundary gate on (`--use-llm=false` keeps it off)                              | off                   |
| `--llm-model <id>`                  | model id                                                                                | provider chat model   |
| `--gate-pairs N`                    | boundary pairs read per run                                                             | 800                   |
| `--gate-below N`                    | strongest pairs below the cut to read too                                               | 0                     |
| `--gate-promotion-threshold N`      | verdict a below-cut pair needs to be promoted (0.5-1)                                   | 0.9                   |
| `--gate-second-opinion`             | re-ask above-cut rejections with the conflict prompt                                    | off                   |
| `--gate-second-opinion-threshold N` | verdict a second opinion needs to keep a rejected pair (0-1)                            | `gateThreshold` (0.5) |
| `--gate-second-opinion-floor N`     | only re-ask rejections whose base probability is >= N (0 = all)                         | 0.999                 |
| `--gate-reviewer`                   | re-ask above-cut rejections with the independent Zhipu reviewer (reads `ZHIPU_API_KEY`) | off                   |
| `--gate-reviewer-model <id>`        | reviewer model id                                                                       | `glm-4.7-flash`       |
| `--gate-reviewer-threshold N`       | verdict the reviewer needs to keep a rejected pair (0-1)                                | `gateThreshold` (0.5) |
| `--gate-reviewer-floor N`           | only review rejections whose base probability is >= N (0 = all)                         | 0.9                   |
| `--gate-budget N`                   | total token ceiling for the run                                                         | 800000                |
| `--gate-max-tokens N`               | completion cap per pair                                                                 | 900                   |
| `--gate-batch N`                    | pairs per prompt                                                                        | 1                     |

## Operational notes

- **Concurrency.** `batchSize` (default 5) is the number of pairs in flight;
  with `pairsPerPrompt` at its default of 1 each request carries one pair, so a
  failure costs one verdict, not a batch. With batching, one failed prompt marks
  all pairs it carried as `requestFailed` but counts as one provider failure.
- **Retries.** Transient failures (429, 500, 502, 503) back off exponentially.
  Authentication failures (401, 403) are never retried.
- **Circuit breaker.** After `circuitBreakerThreshold` consecutive failures the
  breaker opens and verdicts come back neutral. `resetCircuitBreaker()` clears it.
- **Determinism.** Pair selection is deterministic — ties break on pair key — so
  two runs over the same pairs read the same pairs. The model's answers are not
  deterministic; expect a few points of run-to-run spread in the F1 delta.

## Logging

```typescript
const logger: ILogger = {
  info: (msg, ctx) => console.log(`[INFO] ${msg}`, ctx),
  warn: (msg, ctx) => console.warn(`[WARN] ${msg}`, ctx),
  error: (msg, ctx) => console.error(`[ERROR] ${msg}`, ctx),
  debug: (msg, ctx) => console.debug(`[DEBUG] ${msg}`, ctx),
};

await runPipeline(records, { ...config, boundaryGate: { apiKey, pairsPerRun: 50 } }, { logger });
```

A completed run logs one `Boundary gate complete` line with the counts and the
token spend; a stopped run logs `Boundary gate stopped on a provider error` with
how many pairs had been read.
